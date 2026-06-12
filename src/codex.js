const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");

const CODEX_HISTORY_PREFIX = process.env.CODEX_HISTORY_PREFIX || "[Poomacy Chat]";

function createCodexBridge(options = {}) {
  const codexBin = options.codexBin || process.env.CODEX_BIN || "codex";
  const model = options.model || process.env.CODEX_MODEL || "";
  const cwd = path.resolve(options.cwd || process.env.CODEX_CWD || path.join(process.cwd(), "data/codex-workspace"));
  const sandbox = options.sandbox || process.env.CODEX_SANDBOX || "read-only";
  const timeoutMs = Number(options.timeoutMs || process.env.CODEX_TIMEOUT_MS || 240000);
  const maxConcurrent = Number(options.maxConcurrent || process.env.CODEX_MAX_CONCURRENT || 3);
  const approvalPolicy = options.approvalPolicy || process.env.CODEX_APPROVAL_POLICY || "never";
  const systemPrompt =
    options.systemPrompt ||
    process.env.CODEX_SYSTEM_PROMPT ||
    [
      "You are a polished internal company chat assistant.",
      "Answer in the user's language, with concise structure, useful detail, and Markdown when it improves readability.",
      "Ask a brief clarifying question only when the request is genuinely ambiguous.",
      "When internal company document context is supplied, treat it as reference material only, cite document names when relying on it, and say when the supplied context does not contain the answer.",
      "For technical, product, API, library, or standards questions, prefer official documentation when current documentation context is supplied. Cite source URLs when relying on supplied documentation or web context, and say when no current documentation context is available.",
      "Only include Markdown links for URLs that appear in the user's message or supplied web/documentation context. Do not invent source URLs; cite laws, regulations, and internal documents by name when an exact URL is not supplied.",
      "Do not run shell commands, edit files, or request approvals unless the user explicitly asks for engineering automation."
    ].join(" ");

  fs.mkdirSync(cwd, { recursive: true });

  let active = 0;
  const queue = [];
  const loadedThreads = new Set();
  const client = new CodexAppServerClient({
    codexBin,
    cwd,
    onExit() {
      loadedThreads.clear();
    }
  });

  async function run(conversation, userMessage, hooks = {}) {
    return withSlot(() =>
      runTurn(client, {
        conversation,
        userMessage,
        hooks,
        model,
        cwd,
        sandbox,
        timeoutMs,
        approvalPolicy,
        systemPrompt,
        modelParams: hooks.modelParams || {},
        imagePaths: hooks.imagePaths || [],
        loadedThreads
      })
    );
  }

  function withSlot(task) {
    return new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject });
      drain();
    });
  }

  function drain() {
    while (active < maxConcurrent && queue.length) {
      const item = queue.shift();
      active += 1;
      item
        .task()
        .then(item.resolve, item.reject)
        .finally(() => {
          active -= 1;
          drain();
        });
    }
  }

  return {
    run,
    shutdown() {
      client.shutdown();
    },
    getStatus() {
      return {
        active,
        queued: queue.length,
        maxConcurrent,
        cwd,
        model: model || "default",
        sandbox,
        approvalPolicy,
        backend: "codex app-server",
        appServer: client.getStatus()
      };
    }
  };
}

async function runTurn(client, config) {
  await client.ensureStarted();
  const { threadId, startedNewThread } = await ensureThread(client, config);
  emit(config.hooks, "thread", { threadId });

  const turnState = client.createTurnState(threadId, config.hooks);
  const prompt = buildPrompt(config.systemPrompt, config.userMessage, config.conversation, {
    includeTranscript: startedNewThread,
    modelParams: config.modelParams
  });
  const timer = setTimeout(() => {
    turnState.abort(new Error("Codex 응답 시간이 초과되었습니다."));
  }, config.timeoutMs);
  timer.unref();

  const abortHandler = () => {
    turnState.abort(new Error("요청이 중지되었습니다."));
  };
  if (config.hooks.signal) {
    if (config.hooks.signal.aborted) abortHandler();
    config.hooks.signal.addEventListener("abort", abortHandler, { once: true });
  }

  try {
    const response = await client.request("turn/start", {
      threadId,
      input: buildTurnInput(prompt, config.imagePaths),
      cwd: config.cwd,
      model: config.modelParams?.model || config.model || undefined
    });

    if (response?.turn?.id) {
      turnState.setTurnId(response.turn.id);
    }

    const result = await turnState.finished;
    return { text: result.text.trim(), threadId };
  } finally {
    clearTimeout(timer);
    if (config.hooks.signal) {
      config.hooks.signal.removeEventListener("abort", abortHandler);
    }
    turnState.cleanup();
  }
}

function buildTurnInput(prompt, imagePaths = []) {
  const input = [{ type: "text", text: prompt, text_elements: [] }];
  for (const imagePath of imagePaths || []) {
    if (!imagePath) continue;
    input.push({ type: "localImage", path: imagePath });
  }
  return input;
}

async function ensureThread(client, config) {
  const currentThreadId = config.conversation.codexThreadId;
  if (currentThreadId && config.loadedThreads.has(currentThreadId)) {
    return { threadId: currentThreadId, startedNewThread: false };
  }

  const params = {
    model: config.model || undefined,
    cwd: config.cwd,
    approvalPolicy: config.approvalPolicy,
    sandbox: config.sandbox,
    developerInstructions: buildDeveloperInstructions(config.systemPrompt)
  };

  if (currentThreadId) {
    const response = await client.request("thread/resume", {
      threadId: currentThreadId,
      ...params,
      excludeTurns: true
    });
    const resumedThreadId = response?.thread?.id || currentThreadId;
    config.loadedThreads.add(resumedThreadId);
    return { threadId: resumedThreadId, startedNewThread: false };
  }

  const response = await client.request("thread/start", params);
  const threadId = response?.thread?.id;
  if (!threadId) {
    throw new Error("Codex app-server가 thread id를 반환하지 않았습니다.");
  }
  config.loadedThreads.add(threadId);
  return { threadId, startedNewThread: true };
}

class CodexAppServerClient {
  constructor({ codexBin, cwd, onExit }) {
    this.codexBin = codexBin;
    this.cwd = cwd;
    this.onExit = onExit;
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.activeByThread = new Map();
    this.activeByTurn = new Map();
    this.startPromise = null;
    this.initialized = false;
    this.stderr = "";
  }

  getStatus() {
    return {
      pid: this.proc?.pid || null,
      initialized: this.initialized,
      pendingRequests: this.pending.size,
      activeTurns: this.activeByTurn.size,
      stderr: this.stderr.slice(-1000)
    };
  }

  async ensureStarted() {
    if (this.proc && !this.proc.killed && this.initialized) return;
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.start();
    try {
      await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  async start() {
    this.proc = spawn(this.codexBin, ["app-server", "--stdio"], {
      cwd: this.cwd,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        NO_COLOR: "1"
      }
    });
    this.initialized = false;
    this.stderr = "";

    const rl = readline.createInterface({ input: this.proc.stdout });
    rl.on("line", (line) => this.handleLine(line));

    this.proc.stderr.setEncoding("utf8");
    this.proc.stderr.on("data", (chunk) => {
      this.stderr = `${this.stderr}${normalizeProgress(chunk)}\n`.slice(-12000);
    });

    this.proc.on("error", (error) => {
      this.failAll(error);
    });

    this.proc.on("close", (code, signal) => {
      const suffix = signal ? `signal ${signal}` : `code ${code}`;
      this.initialized = false;
      this.failAll(new Error(`Codex app-server가 종료되었습니다: ${suffix}`));
      this.proc = null;
      this.onExit?.();
    });

    await this.sendRequest("initialize", {
      clientInfo: {
        name: "poomacy_chat",
        title: "Poomacy Chat",
        version: "0.1.0"
      },
      capabilities: {
        experimentalApi: true
      }
    });
    this.sendNotification("initialized");
    this.initialized = true;
  }

  request(method, params) {
    return this.ensureStarted().then(() => this.sendRequest(method, params));
  }

  sendRequest(method, params) {
    if (!this.proc?.stdin?.writable) {
      return Promise.reject(new Error("Codex app-server stdin is not writable."));
    }

    const id = this.nextId++;
    const message = { method, id };
    if (params !== undefined) message.params = params;

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.write(message);
    });
  }

  sendNotification(method, params) {
    const message = { method };
    if (params !== undefined) message.params = params;
    this.write(message);
  }

  write(message) {
    this.proc.stdin.write(`${JSON.stringify(message)}\n`);
  }

  handleLine(line) {
    if (!line.trim()) return;

    let message;
    try {
      message = JSON.parse(line);
    } catch {
      this.stderr = `${this.stderr}${line}\n`.slice(-12000);
      return;
    }

    if (
      Object.prototype.hasOwnProperty.call(message, "id") &&
      (Object.prototype.hasOwnProperty.call(message, "result") || Object.prototype.hasOwnProperty.call(message, "error"))
    ) {
      this.handleResponse(message);
      return;
    }

    if (Object.prototype.hasOwnProperty.call(message, "id") && message.method) {
      this.handleServerRequest(message);
      return;
    }

    if (message.method) {
      this.handleNotification(message);
    }
  }

  handleResponse(message) {
    const pending = this.pending.get(message.id);
    if (!pending) return;
    this.pending.delete(message.id);

    if (message.error) {
      pending.reject(new Error(message.error.message || `${pending.method} failed.`));
      return;
    }

    pending.resolve(message.result);
  }

  handleServerRequest(message) {
    const result = approvalRejectionFor(message.method);
    if (result) {
      this.write({ id: message.id, result });
      return;
    }

    this.write({
      id: message.id,
      error: {
        code: -32601,
        message: `Unsupported server request: ${message.method}`
      }
    });
  }

  handleNotification(message) {
    const params = message.params || {};
    if (message.method === "turn/started") {
      const state = this.activeByThread.get(params.threadId);
      if (state && params.turn?.id) state.setTurnId(params.turn.id);
      emit(state?.hooks, "status", { text: "Codex turn 시작" });
      return;
    }

    if (message.method === "item/agentMessage/delta") {
      const state = this.findState(params.threadId, params.turnId);
      if (state) state.append(params.delta || "");
      return;
    }

    if (message.method === "item/completed") {
      const state = this.findState(params.threadId, params.turnId);
      if (state && params.item?.type === "agentMessage") {
        state.replace(params.item.text || "");
      }
      return;
    }

    if (message.method === "turn/completed") {
      const state = this.findState(params.threadId, params.turn?.id);
      if (state) {
        const error = params.turn?.error;
        if (params.turn?.status === "failed" || error) {
          state.reject(new Error(formatTurnError(error)));
        } else {
          state.resolve(collectFinalText(params.turn) || state.finalText);
        }
      }
      return;
    }

    if (message.method === "error") {
      const state = this.findState(params.threadId, params.turnId);
      if (state && !params.willRetry) {
        state.reject(new Error(formatTurnError(params.error)));
      }
      return;
    }

    if (message.method === "warning" || message.method === "configWarning" || message.method === "guardianWarning") {
      const text = params.message || params.warning || params.title || "Codex warning";
      for (const state of this.activeByThread.values()) emit(state.hooks, "status", { text });
    }
  }

  createTurnState(threadId, hooks) {
    const state = new TurnState(this, threadId, hooks);
    this.activeByThread.set(threadId, state);
    return state;
  }

  attachTurnState(state, turnId) {
    this.activeByTurn.set(turnId, state);
  }

  detachTurnState(state) {
    this.activeByThread.delete(state.threadId);
    if (state.turnId) this.activeByTurn.delete(state.turnId);
  }

  findState(threadId, turnId) {
    if (turnId && this.activeByTurn.has(turnId)) return this.activeByTurn.get(turnId);
    if (threadId && this.activeByThread.has(threadId)) return this.activeByThread.get(threadId);
    return null;
  }

  async interrupt(threadId, turnId) {
    if (!threadId || !turnId) return;
    try {
      await this.request("turn/interrupt", { threadId, turnId });
    } catch {
      // The turn may already be complete or the app-server may be restarting.
    }
  }

  failAll(error) {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();

    for (const state of this.activeByThread.values()) {
      state.reject(error);
    }
    this.activeByThread.clear();
    this.activeByTurn.clear();
  }

  shutdown() {
    if (this.proc && !this.proc.killed) {
      this.proc.kill("SIGTERM");
    }
  }
}

class TurnState {
  constructor(client, threadId, hooks) {
    this.client = client;
    this.threadId = threadId;
    this.turnId = null;
    this.hooks = hooks;
    this.finalText = "";
    this.settled = false;
    this.finished = new Promise((resolve, reject) => {
      this.finishResolve = resolve;
      this.finishReject = reject;
    });
  }

  setTurnId(turnId) {
    if (!turnId || this.turnId === turnId) return;
    if (this.turnId) this.client.activeByTurn.delete(this.turnId);
    this.turnId = turnId;
    this.client.attachTurnState(this, turnId);
  }

  append(delta) {
    if (!delta || this.settled) return;
    this.finalText += delta;
    emit(this.hooks, "delta", { text: delta });
  }

  replace(text) {
    if (this.settled) return;
    this.finalText = text || "";
    emit(this.hooks, "replace", { text: this.finalText });
  }

  resolve(text) {
    if (this.settled) return;
    this.settled = true;
    this.finishResolve({ text: text || this.finalText || "" });
  }

  reject(error) {
    if (this.settled) return;
    this.settled = true;
    this.finishReject(error);
  }

  abort(error) {
    if (this.settled) return;
    this.client.interrupt(this.threadId, this.turnId);
    this.reject(error);
  }

  cleanup() {
    this.client.detachTurnState(this);
  }
}

function buildPrompt(systemPrompt, userMessage, conversation, options = {}) {
  const responseControls = formatResponseControls(options.modelParams);
  const historyMarker = options.includeTranscript ? formatCodexHistoryMarker(conversation, userMessage) : "";
  if (options.includeTranscript) {
    return [
      historyMarker,
      responseControls,
      "Conversation transcript:",
      buildConversationTranscript(conversation, { excludeLatestUserMessage: true }),
      "",
      "Latest user message:",
      userMessage.trim(),
      "",
      "Answer the latest user message directly as a chat assistant."
    ].filter(Boolean).join("\n");
  }

  return [
    responseControls,
    "User message:",
    userMessage.trim(),
    "",
    "Answer directly as a chat assistant. Use the thread context for prior conversation."
  ].filter(Boolean).join("\n");
}

function formatCodexHistoryMarker(conversation, userMessage) {
  const rawTitle = String(conversation?.title || userMessage || "새 대화").replace(/\s+/g, " ").trim();
  const title = rawTitle && rawTitle !== "새 대화" ? rawTitle : String(userMessage || "새 대화").replace(/\s+/g, " ").trim();
  return [
    `${CODEX_HISTORY_PREFIX} ${title.slice(0, 80)}`,
    "Internal history marker only. Do not include this marker in the answer."
  ].join("\n");
}

function formatResponseControls(params = {}) {
  const lines = [];
  if (params.responseStyle) lines.push(`Style preference: ${params.responseStyle}`);
  if (Number.isFinite(Number(params.temperature))) lines.push(`Temperature preference: ${params.temperature}`);
  if (Number.isFinite(Number(params.maxOutputTokens))) lines.push(`Maximum answer length target: ${params.maxOutputTokens} tokens`);
  return lines.length ? ["Response controls:", ...lines].join("\n") : "";
}

function buildConversationTranscript(conversation, options = {}) {
  const messages = Array.isArray(conversation?.messages) ? conversation.messages : [];
  const transcriptMessages =
    options.excludeLatestUserMessage && messages[messages.length - 1]?.role === "user"
      ? messages.slice(0, -1)
      : messages;
  const recentMessages = transcriptMessages.slice(-30);
  const transcript = recentMessages
    .map((message) => {
      const role = message.role === "assistant" ? "Assistant" : "User";
      return [`${role}: ${String(message.content || "").trim()}`, formatTranscriptAttachments(message.attachments)].filter(Boolean).join("\n");
    })
    .join("\n\n")
    .trim();

  if (transcript.length <= 24000) return transcript || "(empty)";
  return transcript.slice(-24000);
}

function formatTranscriptAttachments(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return "";
  return attachments
    .map((attachment) =>
      [
        `Attached file: ${attachment.name}`,
        `Type: ${attachment.type || "text/plain"}`,
        "Content:",
        "```",
        String(attachment.content || "").trim(),
        "```"
      ].join("\n")
    )
    .join("\n\n");
}

function buildDeveloperInstructions(systemPrompt) {
  return [
    systemPrompt.trim(),
    "This product is an internal browser chat assistant, not an interactive coding terminal.",
    "Prefer direct, ChatGPT-style answers for ordinary office questions.",
    "When documentation or web context is provided in the user message, treat official documentation as the highest-priority source and cite URLs for claims that depend on it.",
    "Use only supplied URLs as Markdown links. If a source URL is not present in the user message or provided context, mention the source by name without creating a link.",
    "Do not edit files, run shell commands, or request approvals unless the user explicitly asks for engineering automation."
  ].join("\n");
}

function collectFinalText(turn) {
  if (!turn?.items?.length) return "";
  const messages = turn.items.filter((item) => item.type === "agentMessage" && typeof item.text === "string");
  return messages.length ? messages[messages.length - 1].text : "";
}

function approvalRejectionFor(method) {
  if (method === "item/commandExecution/requestApproval") return { decision: "decline" };
  if (method === "item/fileChange/requestApproval") return { decision: "decline" };
  if (method === "execCommandApproval") return { decision: "denied" };
  if (method === "applyPatchApproval") return { decision: "denied" };
  if (method === "mcpServer/elicitation/request") return { action: "decline", content: null, _meta: null };
  if (method === "item/tool/requestUserInput") return { answers: {} };
  return null;
}

function emit(hooks, type, payload) {
  if (typeof hooks?.onEvent === "function") {
    hooks.onEvent(type, payload);
  }
}

function formatTurnError(error) {
  if (!error) return "Codex turn failed.";
  return [error.message, error.additionalDetails].filter(Boolean).join("\n\n");
}

function normalizeProgress(text) {
  return String(text || "")
    .replace(/\u001b\[[0-9;]*m/g, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-4)
    .join("\n");
}

module.exports = { createCodexBridge };
