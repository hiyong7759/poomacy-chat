const state = {
  user: null,
  bootstrapRequired: false,
  bootstrapTokenRequired: false,
  conversations: [],
  currentConversation: null,
  streamController: null,
  runningPollTimer: null,
  streamingText: "",
  streamingStatus: "응답 생성 중",
  streamingTrace: [],
  eventsBound: false,
  drafts: new Map(),
  toastTimer: null,
  conversationQuery: "",
  conversationSearchResults: null,
  conversationSearchLoading: false,
  conversationSearchTimer: null,
  conversationSearchRequestId: 0,
  companyDocuments: [],
  companyDocumentSearchResults: [],
  companyDocumentSearchLoading: false,
  companyDocumentSearchTimer: null,
  companyDocumentSearchRequestId: 0,
  expandedVersionPanels: new Set(),
  expandedTracePanels: new Set(),
  expandedFeedbackPanels: new Set(),
  dragDepth: 0,
  conversationFilters: {
    dateFrom: "",
    dateTo: "",
    bookmarked: false
  },
  pendingAttachments: [],
  modelPresets: [],
  selectedModel: ""
};

const DEFAULT_EMAIL_DOMAIN = "deonaeun.com";
const IMPROVEMENT_FEEDBACK_REASONS = Object.freeze([
  { id: "incorrect", label: "내용 오류" },
  { id: "missing_evidence", label: "근거 부족" },
  { id: "missed_intent", label: "의도 불일치" },
  { id: "too_vague", label: "너무 모호함" },
  { id: "format_issue", label: "형식 불편" }
]);
const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_CHARS = 12000;
const MAX_TOTAL_ATTACHMENT_CHARS = 40000;
const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DATA_URL_CHARS = 3 * 1024 * 1024;
const MAX_DOCUMENT_FILE_BYTES = 4 * 1024 * 1024;
const MAX_COMPANY_DOCUMENT_FILE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);
const SUPPORTED_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const BINARY_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
]);
const BINARY_DOCUMENT_EXTENSIONS = new Set([".pdf", ".xlsx"]);
const SUPPORTED_TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".json",
  ".csv",
  ".log",
  ".js",
  ".ts",
  ".tsx",
  ".jsx",
  ".css",
  ".html",
  ".xml",
  ".yml",
  ".yaml",
  ".py",
  ".java",
  ".go",
  ".rs",
  ".c",
  ".cpp",
  ".h",
  ".sql"
]);
const SUPPORTED_COMPANY_DOCUMENT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".json",
  ".csv",
  ".log",
  ".html",
  ".xml",
  ".yml",
  ".yaml",
  ".sql",
  ".pdf",
  ".xlsx"
]);
const MODEL_SELECTION_STORAGE_KEY = "poomacy-chat-model-selection";
const DEFAULT_MODEL_PRESETS = Object.freeze([
  { label: "기본", description: "모든 채팅", model: "" },
  { label: "빠른", description: "단순한 질문", model: "gpt-5-mini" },
  { label: "고품질", description: "복잡한 질문", model: "gpt-5" }
]);

const els = {
  authScreen: document.querySelector("#authScreen"),
  authForm: document.querySelector("#authForm"),
  authSubtitle: document.querySelector("#authSubtitle"),
  authError: document.querySelector("#authError"),
  nameInput: document.querySelector("#nameInput"),
  emailInput: document.querySelector("#emailInput"),
  passwordInput: document.querySelector("#passwordInput"),
  bootstrapTokenLabel: document.querySelector("#bootstrapTokenLabel"),
  bootstrapTokenInput: document.querySelector("#bootstrapTokenInput"),
  appShell: document.querySelector("#appShell"),
  modelLabel: document.querySelector("#modelLabel"),
  userLabel: document.querySelector("#userLabel"),
  accountButton: document.querySelector("#accountButton"),
  documentLibraryButton: document.querySelector("#documentLibraryButton"),
  adminButton: document.querySelector("#adminButton"),
  logoutButton: document.querySelector("#logoutButton"),
  newChatButton: document.querySelector("#newChatButton"),
  conversationSearchInput: document.querySelector("#conversationSearchInput"),
  conversationDateFrom: document.querySelector("#conversationDateFrom"),
  conversationDateTo: document.querySelector("#conversationDateTo"),
  conversationBookmarkFilter: document.querySelector("#conversationBookmarkFilter"),
  conversationList: document.querySelector("#conversationList"),
  titleInput: document.querySelector("#titleInput"),
  statusLine: document.querySelector("#statusLine"),
  copyConversationButton: document.querySelector("#copyConversationButton"),
  intelligenceButton: document.querySelector("#intelligenceButton"),
  selectedModelLabel: document.querySelector("#selectedModelLabel"),
  intelligencePanel: document.querySelector("#intelligencePanel"),
  closeIntelligenceButton: document.querySelector("#closeIntelligenceButton"),
  selectedModelDescription: document.querySelector("#selectedModelDescription"),
  selectedModelValue: document.querySelector("#selectedModelValue"),
  modelPresetList: document.querySelector("#modelPresetList"),
  bookmarkConversationButton: document.querySelector("#bookmarkConversationButton"),
  deleteChatButton: document.querySelector("#deleteChatButton"),
  messages: document.querySelector("#messages"),
  composer: document.querySelector("#composer"),
  attachmentTray: document.querySelector("#attachmentTray"),
  messageInput: document.querySelector("#messageInput"),
  responseStyleSelect: document.querySelector("#responseStyleSelect"),
  temperatureInput: document.querySelector("#temperatureInput"),
  maxTokensInput: document.querySelector("#maxTokensInput"),
  fileInput: document.querySelector("#fileInput"),
  attachButton: document.querySelector("#attachButton"),
  artifactDeckButton: document.querySelector("#artifactDeckButton"),
  artifactPageButton: document.querySelector("#artifactPageButton"),
  artifactDocButton: document.querySelector("#artifactDocButton"),
  sendButton: document.querySelector("#sendButton"),
  stopButton: document.querySelector("#stopButton"),
  adminPanel: document.querySelector("#adminPanel"),
  closeAdminButton: document.querySelector("#closeAdminButton"),
  userForm: document.querySelector("#userForm"),
  userFormMessage: document.querySelector("#userFormMessage"),
  userList: document.querySelector("#userList"),
  feedbackList: document.querySelector("#feedbackList"),
  adminStats: document.querySelector("#adminStats"),
  documentPanel: document.querySelector("#documentPanel"),
  closeDocumentButton: document.querySelector("#closeDocumentButton"),
  companyDocumentForm: document.querySelector("#companyDocumentForm"),
  companyDocumentFileInput: document.querySelector("#companyDocumentFileInput"),
  companyDocumentMessage: document.querySelector("#companyDocumentMessage"),
  companyDocumentSearchInput: document.querySelector("#companyDocumentSearchInput"),
  companyDocumentSearchButton: document.querySelector("#companyDocumentSearchButton"),
  companyDocumentResults: document.querySelector("#companyDocumentResults"),
  companyDocumentList: document.querySelector("#companyDocumentList"),
  accountPanel: document.querySelector("#accountPanel"),
  closeAccountButton: document.querySelector("#closeAccountButton"),
  passwordForm: document.querySelector("#passwordForm"),
  passwordMessage: document.querySelector("#passwordMessage")
};

init();

async function init() {
  bindEvents();
  const me = await api("/api/me");
  state.user = me.user;
  state.bootstrapRequired = me.bootstrapRequired;
  state.bootstrapTokenRequired = Boolean(me.bootstrapTokenRequired);

  if (!state.user) {
    renderAuth();
    return;
  }

  await loadApp();
}

function bindEvents() {
  if (state.eventsBound) return;
  state.eventsBound = true;

  els.authForm.addEventListener("submit", handleAuth);
  els.emailInput.addEventListener("blur", applyDefaultEmailDomainToInput);
  els.logoutButton.addEventListener("click", logout);
  els.newChatButton.addEventListener("click", createConversation);
  els.conversationSearchInput.addEventListener("input", () => {
    scheduleConversationSearch(els.conversationSearchInput.value);
  });
  for (const filterInput of [
    els.conversationDateFrom,
    els.conversationDateTo,
    els.conversationBookmarkFilter
  ]) {
    if (filterInput) {
      filterInput.addEventListener("input", scheduleFilteredConversationSearch);
      filterInput.addEventListener("change", scheduleFilteredConversationSearch);
    }
  }
  els.copyConversationButton.addEventListener("click", copyCurrentConversation);
  els.intelligenceButton?.addEventListener("click", toggleIntelligencePanel);
  els.closeIntelligenceButton?.addEventListener("click", closeIntelligencePanel);
  els.modelPresetList?.addEventListener("click", handleModelPresetClick);
  document.addEventListener("click", handleGlobalClick);
  document.addEventListener("keydown", handleGlobalKeydown);
  els.bookmarkConversationButton.addEventListener("click", toggleConversationBookmark);
  els.deleteChatButton.addEventListener("click", deleteCurrentConversation);
  els.composer.addEventListener("submit", sendMessage);
  els.attachButton.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", handleFileSelection);
  els.artifactDeckButton.addEventListener("click", () => insertArtifactPrompt("html_presentation"));
  els.artifactPageButton.addEventListener("click", () => insertArtifactPrompt("html_page"));
  els.artifactDocButton.addEventListener("click", () => insertArtifactPrompt("markdown_document"));
  bindAttachmentDropEvents();
  els.stopButton.addEventListener("click", stopStream);
  els.messageInput.addEventListener("input", () => {
    saveDraft();
    resizeComposer();
  });
  els.messageInput.addEventListener("keydown", handleComposerKeydown);
  els.titleInput.addEventListener("change", saveTitle);
  els.messages.addEventListener("click", handleMessageAction);
  els.documentLibraryButton.addEventListener("click", openCompanyDocuments);
  els.closeDocumentButton.addEventListener("click", () => {
    els.documentPanel.hidden = true;
  });
  els.companyDocumentForm.addEventListener("submit", uploadCompanyDocuments);
  els.companyDocumentSearchInput.addEventListener("input", scheduleCompanyDocumentSearch);
  els.companyDocumentSearchButton.addEventListener("click", searchCompanyDocuments);
  els.accountButton.addEventListener("click", openAccount);
  els.adminButton.addEventListener("click", openAdmin);
  els.closeAdminButton.addEventListener("click", () => {
    els.adminPanel.hidden = true;
  });
  els.userForm.addEventListener("submit", createUser);
  els.userForm.addEventListener("invalid", handleUserFormInvalid, true);
  els.closeAccountButton.addEventListener("click", () => {
    els.accountPanel.hidden = true;
  });
  els.passwordForm.addEventListener("submit", changePassword);
  updateAttachmentTray();
}

async function handleAuth(event) {
  event.preventDefault();
  els.authError.textContent = "";
  applyDefaultEmailDomainToInput();
  const payload = {
    name: els.nameInput.value.trim(),
    email: normalizeLoginEmail(els.emailInput.value),
    password: els.passwordInput.value
  };
  if (state.bootstrapRequired && (state.bootstrapTokenRequired || els.bootstrapTokenInput?.value)) {
    payload.bootstrapToken = els.bootstrapTokenInput.value;
  }
  const endpoint = state.bootstrapRequired ? "/api/bootstrap" : "/api/login";

  try {
    const data = await api(endpoint, { method: "POST", body: payload });
    state.user = data.user;
    state.bootstrapRequired = false;
    state.bootstrapTokenRequired = false;
    await loadApp();
  } catch (error) {
    els.authError.textContent = error.message;
  }
}

function applyDefaultEmailDomainToInput() {
  const normalized = normalizeLoginEmail(els.emailInput.value);
  if (normalized) els.emailInput.value = normalized;
}

function normalizeLoginEmail(value) {
  const email = String(value || "").trim();
  if (!email) return "";
  if (!email.includes("@")) return `${email}@${DEFAULT_EMAIL_DOMAIN}`;
  if (email.endsWith("@")) return `${email}${DEFAULT_EMAIL_DOMAIN}`;
  return email;
}

function renderAuth() {
  els.authScreen.hidden = false;
  els.appShell.hidden = true;
  els.authSubtitle.textContent = state.bootstrapRequired ? "관리자 계정 생성" : "로그인";
  els.nameInput.closest("label").hidden = !state.bootstrapRequired;
  els.passwordInput.autocomplete = state.bootstrapRequired ? "new-password" : "current-password";
  if (els.bootstrapTokenLabel) els.bootstrapTokenLabel.hidden = !state.bootstrapRequired || !state.bootstrapTokenRequired;
  if (els.bootstrapTokenInput) els.bootstrapTokenInput.required = state.bootstrapRequired && state.bootstrapTokenRequired;
}

async function loadApp() {
  els.authScreen.hidden = true;
  els.appShell.hidden = false;
  els.userLabel.textContent = `${state.user.name} (${state.user.role})`;
  const isAdmin = state.user.role === "admin";
  els.adminButton.hidden = !isAdmin;
  els.documentLibraryButton.hidden = !isAdmin;

  const status = await api("/api/status");
  els.modelLabel.textContent = `${status.codex.model} · ${status.codex.backend}`;
  setupModelControls(status.modelPresets || []);

  await refreshConversations();
  if (state.conversations.length) {
    await openConversation(state.conversations[0].id);
  } else {
    await createConversation();
  }

  if (isCompanyDocumentRoute()) {
    await openCompanyDocuments();
  }
}

async function refreshConversations() {
  const data = await api(`/api/conversations${buildConversationFilterQuery(false)}`);
  state.conversations = data.conversations;
  renderConversationList();
}

function renderConversationList() {
  els.conversationList.innerHTML = "";
  const isSearching = Boolean(state.conversationQuery);
  const conversations = isSearching ? state.conversationSearchResults || [] : state.conversations;

  if (state.conversationSearchLoading) {
    const loading = document.createElement("div");
    loading.className = "conversation-empty";
    loading.textContent = "검색 중";
    els.conversationList.append(loading);
    return;
  }

  if (!conversations.length) {
    const empty = document.createElement("div");
    empty.className = "conversation-empty";
    empty.textContent = isSearching ? "검색 결과 없음" : "대화 없음";
    els.conversationList.append(empty);
    return;
  }

  for (const conversation of conversations) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "conversation-item";
    if (state.currentConversation?.id === conversation.id) button.classList.add("active");
    const marker = conversation.bookmarked ? " · 북마크" : "";
    button.innerHTML = `
      <strong>${escapeHtml(conversation.title)}${marker}</strong>
      <small>${escapeHtml(conversation.snippet || conversation.lastMessage || "대화 없음")}</small>
    `;
    button.addEventListener("click", () => openConversation(conversation.id));
    els.conversationList.append(button);
  }
}

function scheduleConversationSearch(value) {
  state.conversationQuery = value.trim();
  clearTimeout(state.conversationSearchTimer);

  if (!state.conversationQuery && !hasConversationFilters()) {
    state.conversationSearchRequestId += 1;
    state.conversationSearchResults = null;
    state.conversationSearchLoading = false;
    renderConversationList();
    return;
  }

  state.conversationSearchLoading = true;
  renderConversationList();
  state.conversationSearchTimer = setTimeout(searchConversations, 180);
}

function scheduleFilteredConversationSearch() {
  state.conversationFilters = readConversationFilters();
  scheduleConversationSearch(els.conversationSearchInput.value);
}

async function searchConversations() {
  const query = state.conversationQuery;
  const requestId = ++state.conversationSearchRequestId;

  try {
    const data = await api(`/api/conversations/search${buildConversationFilterQuery(true, query)}`);
    if (requestId !== state.conversationSearchRequestId) return;
    state.conversationSearchResults = data.conversations || [];
  } catch (error) {
    if (requestId !== state.conversationSearchRequestId) return;
    state.conversationSearchResults = [];
    setStatus(`검색 오류: ${error.message}`);
  } finally {
    if (requestId === state.conversationSearchRequestId) {
      state.conversationSearchLoading = false;
      renderConversationList();
    }
  }
}

function readConversationFilters() {
  return {
    dateFrom: els.conversationDateFrom?.value || "",
    dateTo: els.conversationDateTo?.value || "",
    bookmarked: Boolean(els.conversationBookmarkFilter?.checked)
  };
}

function hasConversationFilters() {
  const filters = state.conversationFilters;
  return Boolean(filters.dateFrom || filters.dateTo || filters.bookmarked);
}

function buildConversationFilterQuery(includeQuery = true, query = state.conversationQuery) {
  const params = new URLSearchParams();
  const filters = state.conversationFilters;
  if (includeQuery && query) params.set("q", query);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.bookmarked) params.set("bookmarked", "1");
  const text = params.toString();
  return text ? `?${text}` : "";
}

async function createConversation() {
  saveDraft();
  clearConversationSearch();
  const data = await api("/api/conversations", { method: "POST", body: { title: "새 대화" } });
  await refreshConversations();
  await openConversation(data.conversation.id);
}

function clearConversationSearch() {
  state.conversationQuery = "";
  state.conversationFilters = {
    dateFrom: "",
    dateTo: "",
    bookmarked: false
  };
  state.conversationSearchResults = null;
  state.conversationSearchLoading = false;
  state.conversationSearchRequestId += 1;
  clearTimeout(state.conversationSearchTimer);
  els.conversationSearchInput.value = "";
  if (els.conversationDateFrom) els.conversationDateFrom.value = "";
  if (els.conversationDateTo) els.conversationDateTo.value = "";
  if (els.conversationBookmarkFilter) els.conversationBookmarkFilter.checked = false;
}

async function openConversation(id) {
  saveDraft();
  const data = await api(`/api/conversations/${encodeURIComponent(id)}`);
  applyConversation(data.conversation);
  restoreDraft();
  setStatus(currentConversationHasRunningTurn() ? "응답 생성 중" : "대기 중");
}

function applyConversation(conversation) {
  state.currentConversation = conversation;
  els.titleInput.value = conversation.title;
  renderConversationList();
  renderMessages();
  syncRunningConversationState();
  updateConversationActions();
}

async function saveTitle() {
  if (!state.currentConversation) return;
  const title = els.titleInput.value.trim() || "새 대화";
  const data = await api(`/api/conversations/${encodeURIComponent(state.currentConversation.id)}`, {
    method: "PATCH",
    body: { title }
  });
  state.currentConversation = data.conversation;
  await refreshConversations();
  updateConversationActions();
}

async function toggleConversationBookmark() {
  if (!state.currentConversation || isTurnActive()) return;
  const nextValue = !Boolean(state.currentConversation.bookmarked);
  const data = await api(`/api/conversations/${encodeURIComponent(state.currentConversation.id)}`, {
    method: "PATCH",
    body: { bookmarked: nextValue }
  });
  state.currentConversation = data.conversation;
  await refreshConversations();
  renderConversationList();
  updateConversationActions();
  showToast(nextValue ? "북마크에 추가되었습니다." : "북마크가 해제되었습니다.");
}

async function deleteCurrentConversation() {
  if (!state.currentConversation || isTurnActive()) return;
  if (!confirm(`"${state.currentConversation.title}" 대화를 삭제할까요?`)) return;

  await api(`/api/conversations/${encodeURIComponent(state.currentConversation.id)}`, { method: "DELETE" });
  state.drafts.delete(state.currentConversation.id);
  state.currentConversation = null;
  await refreshConversations();
  if (state.conversations.length) {
    await openConversation(state.conversations[0].id);
  } else {
    await createConversation();
  }
}

async function copyCurrentConversation() {
  if (!state.currentConversation?.messages?.length) return;
  await copyText(formatConversationMarkdown(state.currentConversation));
  showToast("대화가 복사됨");
}

function insertArtifactPrompt(kind) {
  if (isTurnActive()) return;
  const source = els.messageInput.value.trim();
  const subject = source || "[여기에 주제, 원고, 요구사항을 입력]";
  const templates = {
    html_presentation: [
      "다음 내용을 바탕으로 완성 HTML 발표자료 아티팩트를 만들어줘.",
      "",
      "산출물 요구사항:",
      "- 단일 index.html로 저장해 바로 열 수 있는 self-contained HTML",
      "- 16:9 슬라이드덱, 8~12장 구성",
      "- 키보드 이전/다음 이동, 진행률, 인쇄/발표 모드 고려",
      "- 표지, 문제 정의, 핵심 메시지, 근거, 실행 계획, 마무리 슬라이드 포함",
      "- 발표 현장에서 바로 쓸 수 있도록 문구를 다듬고 시각 계층을 명확히 구성",
      "- 최종 답변은 하나의 ```html 코드블록만 제공",
      "",
      "내용:",
      subject
    ],
    html_page: [
      "다음 내용을 바탕으로 완성 HTML 페이지 아티팩트를 만들어줘.",
      "",
      "산출물 요구사항:",
      "- 단일 index.html로 저장해 바로 열 수 있는 self-contained HTML",
      "- 반응형 레이아웃, 접근성, 의미 있는 섹션 구조",
      "- 실제 서비스/제품 페이지처럼 완성도 있는 카피와 UI 상태 포함",
      "- 외부 API나 빌드 도구 없이 브라우저에서 바로 실행",
      "- 최종 답변은 하나의 ```html 코드블록만 제공",
      "",
      "내용:",
      subject
    ],
    markdown_document: [
      "다음 내용을 바탕으로 완성 Markdown 문서 아티팩트를 만들어줘.",
      "",
      "산출물 요구사항:",
      "- .md 파일로 바로 저장 가능한 독립 문서",
      "- 제목, 요약, 본문 섹션, 체크리스트/표/액션 아이템을 적절히 구성",
      "- 독자가 바로 실행하거나 공유할 수 있는 문서 품질로 작성",
      "- 최종 답변은 하나의 ```markdown 코드블록만 제공",
      "",
      "내용:",
      subject
    ]
  };
  els.messageInput.value = templates[kind].join("\n");
  saveDraft();
  resizeComposer();
  els.messageInput.focus();
  if (!source) {
    const markerIndex = els.messageInput.value.indexOf(subject);
    if (markerIndex !== -1) {
      els.messageInput.setSelectionRange(markerIndex, markerIndex + subject.length);
    }
  }
}

function renderMessages() {
  els.messages.innerHTML = "";
  const messages = state.currentConversation?.messages || [];
  if (!messages.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<strong>무엇을 도와드릴까요?</strong>";
    els.messages.append(empty);
    return;
  }
  for (const message of messages) appendMessageNode(message, isAssistantMessageRunning(message));
  scrollMessages();
}

function appendMessageNode(message, streaming = false) {
  const node = document.createElement("article");
  node.className = `message ${message.role}${streaming ? " streaming" : ""}`;
  node.dataset.messageId = message.id || (streaming ? "streaming" : "");
  node.innerHTML = `
    <div class="message-head">
      <span class="avatar">${message.role === "user" ? "U" : "AI"}</span>
      <span>${message.role === "user" ? "사용자" : "Assistant"}</span>
    </div>
    <div class="message-content">
      <div class="message-trace" hidden></div>
      <div class="message-body"></div>
      <div class="message-attachments"></div>
      <div class="message-actions"></div>
      <div class="feedback-panel" hidden></div>
      <div class="version-panel" hidden></div>
    </div>
  `;

  const body = node.querySelector(".message-body");
  const attachments = node.querySelector(".message-attachments");
  body.innerHTML = streaming && !message.content
    ? renderThinking(message.trace?.at(-1)?.detail || state.streamingStatus)
    : `${renderContent(message.content || "")}${streaming && message.content ? '<span class="stream-cursor"></span>' : ""}`;
  renderTracePanel(node, message);
  attachments.innerHTML = renderAttachments(message.attachments || []);
  attachments.hidden = !message.attachments?.length;
  node.querySelector(".message-actions").innerHTML = renderMessageActions(message, streaming);
  renderFeedbackPanel(node, message);
  renderVersionPanel(node, message);
  els.messages.append(node);
  scrollMessages();
  return node;
}

function renderMessageActions(message, streaming) {
  if (streaming || !message.id || !message.content) return "";
  const copyLabel = message.role === "assistant" ? "답변 복사" : "메시지 복사";
  const actions = [renderActionButton("copy-message", copyLabel, "copy")];
  if (Array.isArray(message.versions) && message.versions.length) {
    const selected = state.expandedVersionPanels.has(message.id) ? "selected" : "";
    actions.push(
      renderActionButton("version-message", `버전 ${message.versions.length}개 보기`, "history", {
        selected,
        badge: message.versions.length
      })
    );
  }
  if (message.role === "user") actions.push(renderActionButton("edit-message", "메시지 수정", "edit"));
  if (message.role === "assistant") {
    actions.push(renderActionButton("artifact-md", "Markdown 파일 생성", "file-text"));
    actions.push(renderActionButton("artifact-html", "HTML 파일 생성", "file-code"));
    actions.push(
      renderActionButton("feedback-up", "도움됨: 좋은 답변 사례로 저장", "thumbs-up", {
        selected: message.feedback?.rating === "up"
      })
    );
    actions.push(
      renderActionButton("feedback-down", "개선 필요: 사유 남기기", "thumbs-down", {
        selected: message.feedback?.rating === "down"
      })
    );
    actions.push(renderActionButton("regenerate-message", "답변 재생성", "refresh"));
  }
  return actions.join("");
}

function renderActionButton(action, label, icon, options = {}) {
  const classes = ["message-action-button"];
  if (options.selected) classes.push("selected");
  const attrs = options.attrs ? ` ${options.attrs}` : "";
  return `
    <button
      type="button"
      class="${classes.join(" ")}"
      data-action="${escapeAttribute(action)}"
      aria-label="${escapeAttribute(label)}"
      title="${escapeAttribute(label)}"${attrs}
    >
      ${iconSvg(icon)}
      ${options.badge ? `<span class="action-badge" aria-hidden="true">${escapeHtml(options.badge)}</span>` : ""}
      <span class="sr-only">${escapeHtml(label)}</span>
    </button>
  `;
}

function renderFeedbackPanel(node, message) {
  const panel = node.querySelector(".feedback-panel");
  const isOpen = message.id && state.expandedFeedbackPanels.has(message.id);
  panel.hidden = !isOpen || message.role !== "assistant";
  if (panel.hidden) {
    panel.innerHTML = "";
    return;
  }

  const existingNote = message.feedback?.rating === "down" ? message.feedback.note || "" : "";
  panel.innerHTML = `
    <div class="feedback-panel-head">
      <strong>개선 필요 사유</strong>
      <small>사유 또는 메모를 남기면 답변 품질 점검에 반영됩니다.</small>
    </div>
    <div class="feedback-reason-grid">
      ${IMPROVEMENT_FEEDBACK_REASONS.map(
        (reason) => `
          <label>
            <input type="checkbox" name="feedbackReason" value="${escapeAttribute(reason.label)}">
            <span>${escapeHtml(reason.label)}</span>
          </label>
        `
      ).join("")}
    </div>
    <textarea class="feedback-note" rows="3" maxlength="500" placeholder="예: 취업규칙 근거가 빠졌어요, 표로 비교해주면 좋겠어요">${escapeHtml(existingNote)}</textarea>
    <div class="feedback-panel-actions">
      <button type="button" class="ghost-button" data-action="feedback-cancel">취소</button>
      <button type="button" class="primary-button" data-action="feedback-submit">저장</button>
    </div>
  `;
}

function iconSvg(name) {
  const common = 'class="action-icon" viewBox="0 0 24 24" aria-hidden="true"';
  const icons = {
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 3v6h6"></path><path d="M12 7v5l3 2"></path>',
    edit: '<path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>',
    lightbulb: '<path d="M9 18h6"></path><path d="M10 22h4"></path><path d="M8 14.7A7 7 0 1 1 16 14.7V16H8Z"></path>',
    "file-text": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"></path><path d="M14 2v6h6"></path><path d="M8 13h8"></path><path d="M8 17h5"></path>',
    "file-code": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"></path><path d="M14 2v6h6"></path><path d="m10 13-2 2 2 2"></path><path d="m14 17 2-2-2-2"></path>',
    "thumbs-up": '<path d="M7 10v12"></path><path d="M15 5.5 14 10h5.5a2 2 0 0 1 1.9 2.6l-2.1 7A2 2 0 0 1 17.4 21H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3a2 2 0 0 0 1.8-1.1L12 3a2.8 2.8 0 0 1 3 2.5Z"></path>',
    "thumbs-down": '<path d="M17 14V2"></path><path d="M9 18.5 10 14H4.5a2 2 0 0 1-1.9-2.6l2.1-7A2 2 0 0 1 6.6 3H20a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3a2 2 0 0 0-1.8 1.1L12 21a2.8 2.8 0 0 1-3-2.5Z"></path>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.4 6.4"></path><path d="M3 12A9 9 0 0 1 18.4 5.6"></path><path d="M18 2v4h4"></path><path d="M6 22v-4H2"></path>',
    check: '<path d="M20 6 9 17l-5-5"></path>',
    x: '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'
  };
  return `<svg ${common} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.copy}</svg>`;
}

function renderTracePanel(node, message) {
  const panel = node.querySelector(".message-trace");
  if (!panel) return;
  const trace = normalizeMessageTrace(message.trace);
  panel.hidden = message.role !== "assistant" || !trace.length;
  if (panel.hidden) {
    panel.innerHTML = "";
    return;
  }

  const isStreaming = node.classList.contains("streaming");
  const isOpen = isStreaming || (message.id && state.expandedTracePanels.has(message.id));
  const duration = formatTraceDuration(trace, isStreaming);
  panel.classList.toggle("expanded", Boolean(isOpen));
  panel.innerHTML = `
    <${isStreaming ? "div" : "button"} class="trace-head" ${isStreaming ? "" : `type="button" data-action="trace-message" aria-expanded="${isOpen ? "true" : "false"}"`}>
      <span class="trace-dot" aria-hidden="true"></span>
      <strong>${escapeHtml(duration)}</strong>
      <small>${trace.length}단계 ${isStreaming ? "진행 중" : isOpen ? "접기" : "펼치기"}</small>
    </${isStreaming ? "div" : "button"}>
    ${isOpen ? renderTraceList(trace) : ""}
  `;
}

function renderTraceList(trace) {
  return `
    <ol class="trace-list">
      ${trace.map((item) => `
        <li class="trace-item ${escapeAttribute(item.status || "done")}">
          <span class="trace-marker" aria-hidden="true"></span>
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            ${item.detail ? `<p>${escapeHtml(item.detail)}</p>` : ""}
            ${item.items?.length ? `<ul>${item.items.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul>` : ""}
          </div>
        </li>
      `).join("")}
    </ol>
  `;
}

function renderVersionPanel(node, message) {
  const panel = node.querySelector(".version-panel");
  const versions = Array.isArray(message.versions) ? message.versions : [];
  const isOpen = message.id && state.expandedVersionPanels.has(message.id);
  panel.hidden = !isOpen || !versions.length;
  if (panel.hidden) {
    panel.innerHTML = "";
    return;
  }

  const previous = versions[versions.length - 1];
  panel.innerHTML = `
    <div class="version-compare">
      <section>
        <strong>${escapeHtml(versionLabel(previous, versions.length))}</strong>
        <small>${escapeHtml(formatDateTime(previous.createdAt))}</small>
        <div class="version-body">${renderContent(previous.content || "(empty)")}</div>
      </section>
      <section>
        <strong>현재</strong>
        <small>${escapeHtml(formatDateTime(message.updatedAt || message.createdAt))}</small>
        <div class="version-body">${renderContent(message.content || "(empty)")}</div>
      </section>
    </div>
    <div class="version-history">
      ${versions
        .map(
          (version, index) => `
            <details>
              <summary>${escapeHtml(versionLabel(version, index + 1))} · ${escapeHtml(formatDateTime(version.createdAt))}</summary>
              <div class="version-body">${renderContent(version.content || "(empty)")}</div>
            </details>
          `
        )
        .join("")}
    </div>
  `;
}

async function sendMessage(event) {
  event.preventDefault();
  if (!state.currentConversation || isTurnActive()) return;

  const content = els.messageInput.value.trim();
  const localAttachments = [...state.pendingAttachments];
  const attachments = localAttachments.map((attachment) => ({
    name: attachment.name,
    type: attachment.type,
    size: attachment.size,
    content: attachment.content,
    previewUrl: attachment.previewUrlForServer || ""
  }));
  if (!content && !attachments.length) return;

  const conversationId = state.currentConversation.id;
  state.drafts.delete(conversationId);
  els.messageInput.value = "";
  state.pendingAttachments = [];
  updateAttachmentTray();
  resizeComposer();
  clearEmptyState();
  setStatus("생각 중");

  const localUserMessage = {
    id: `local_${Date.now()}`,
    role: "user",
    content,
    attachments: localAttachments,
    createdAt: new Date().toISOString()
  };
  state.currentConversation.messages.push(localUserMessage);
  appendMessageNode(localUserMessage);
  const streamingNode = appendMessageNode({ role: "assistant", content: "" }, true);

  await streamAssistantRequest({
    url: `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
    body: { content, attachments, modelParams: getModelParams() },
    conversationId,
    streamingNode,
    localUserId: localUserMessage.id
  });
}

function handleComposerKeydown(event) {
  if (event.key !== "Enter" || event.isComposing) return;

  if (event.shiftKey || event.altKey) {
    event.preventDefault();
    insertComposerNewline();
    return;
  }

  event.preventDefault();
  els.composer.requestSubmit();
}

function insertComposerNewline() {
  const input = els.messageInput;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  input.value = `${input.value.slice(0, start)}\n${input.value.slice(end)}`;
  input.selectionStart = start + 1;
  input.selectionEnd = start + 1;
  saveDraft();
  resizeComposer();
}

async function stopStream() {
  const conversationId = state.currentConversation?.id;
  if (!conversationId || !isTurnActive()) return;
  setStatus("중지 요청 중");
  try {
    await api(`/api/conversations/${encodeURIComponent(conversationId)}/turn/stop`, { method: "POST" });
  } catch (error) {
    showToast(error.message || "응답 중지를 요청하지 못했습니다.");
  }
  if (state.streamController) {
    state.streamController.abort();
    scheduleRunningConversationPoll(300);
  } else {
    setStatus("중지 요청됨");
    scheduleRunningConversationPoll(300);
  }
}

function setStreaming(isStreaming) {
  const active = Boolean(isStreaming) || currentConversationHasRunningTurn();
  els.sendButton.disabled = active || (!els.messageInput.value.trim() && !state.pendingAttachments.length);
  els.attachButton.disabled = active;
  els.artifactDeckButton.disabled = active;
  els.artifactPageButton.disabled = active;
  els.artifactDocButton.disabled = active;
  els.stopButton.hidden = !active;
  els.deleteChatButton.disabled = active;
  updateConversationActions();
  els.composer.classList.toggle("is-streaming", active);
  els.messages.classList.toggle("is-streaming", active);
}

async function handleFileSelection() {
  const files = Array.from(els.fileInput.files || []);
  els.fileInput.value = "";
  if (!files.length) return;

  await addFiles(files);
}

function bindAttachmentDropEvents() {
  for (const eventName of ["dragenter", "dragover"]) {
    els.composer.addEventListener(eventName, handleAttachmentDrag);
  }
  for (const eventName of ["dragleave", "drop"]) {
    els.composer.addEventListener(eventName, handleAttachmentDragEnd);
  }
}

function handleAttachmentDrag(event) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = isTurnActive() ? "none" : "copy";
  if (isTurnActive()) return;
  if (event.type === "dragenter") state.dragDepth += 1;
  els.composer.classList.add("is-dragging");
}

function handleAttachmentDragEnd(event) {
  if (!isFileDrag(event)) return;
  event.preventDefault();

  if (event.type === "drop") {
    const files = Array.from(event.dataTransfer?.files || []);
    state.dragDepth = 0;
    els.composer.classList.remove("is-dragging");
    if (isTurnActive()) {
      showToast("응답 생성 중에는 첨부할 수 없습니다.");
      return;
    }
    addFiles(files);
    return;
  }

  state.dragDepth = Math.max(0, state.dragDepth - 1);
  if (!state.dragDepth) {
    els.composer.classList.remove("is-dragging");
  }
}

function isFileDrag(event) {
  return Array.from(event.dataTransfer?.types || []).includes("Files");
}

async function addFiles(files) {
  if (!files.length) return;
  try {
    const nextAttachments = [...state.pendingAttachments];
    for (const file of files) {
      if (nextAttachments.length >= MAX_ATTACHMENTS) {
        throw new Error(`첨부 파일은 최대 ${MAX_ATTACHMENTS}개까지 보낼 수 있습니다.`);
      }
      if (!isSupportedAttachmentFile(file)) {
        throw new Error(`${file.name} 파일 형식은 아직 지원하지 않습니다.`);
      }

      const isImage = isSupportedImageFile(file);
      const isBinaryDocument = isBinaryDocumentFile(file);
      const fileType = inferAttachmentType(file);
      let content = "";
      let previewUrl = "";

      if (isImage) {
        if (file.size > MAX_IMAGE_FILE_BYTES) {
          throw new Error(`이미지 파일은 최대 ${Math.round(MAX_IMAGE_FILE_BYTES / 1024 / 1024)}MB까지 보낼 수 있습니다.`);
        }
        previewUrl = await readAsDataURL(file);
        content = previewUrl.length <= MAX_IMAGE_DATA_URL_CHARS ? previewUrl : `이미지 첨부 파일: ${file.name}`;
      } else if (isBinaryDocument) {
        if (file.size > MAX_DOCUMENT_FILE_BYTES) {
          throw new Error(`문서 파일은 최대 ${Math.round(MAX_DOCUMENT_FILE_BYTES / 1024 / 1024)}MB까지 보낼 수 있습니다.`);
        }
        content = await readAsDataURL(file);
      } else {
        content = await file.text();
      }

      if (!content.length) {
        throw new Error(`${file.name} 파일 내용이 비어 있습니다.`);
      }
      nextAttachments.push({
        name: file.name,
        type: fileType,
        size: file.size,
        content,
        previewUrl,
        previewUrlForServer: previewUrl.length <= MAX_IMAGE_DATA_URL_CHARS ? previewUrl : ""
      });
    }
    const totalChars = nextAttachments.reduce(
      (sum, attachment) => sum + (isImageAttachment(attachment) || isBinaryDocumentAttachment(attachment) ? 0 : attachment.content.length),
      0
    );
    if (totalChars > MAX_TOTAL_ATTACHMENT_CHARS) {
      throw new Error(`첨부 파일 전체 내용은 최대 ${MAX_TOTAL_ATTACHMENT_CHARS}자까지 보낼 수 있습니다.`);
    }
    state.pendingAttachments = nextAttachments;
    updateAttachmentTray();
  } catch (error) {
    showToast(error.message);
  }
}

function updateAttachmentTray() {
  els.attachmentTray.innerHTML = "";
  els.attachmentTray.hidden = !state.pendingAttachments.length;

  for (const attachment of state.pendingAttachments) {
    const preview = attachment.previewUrl || "";
    const thumbnail = isImageAttachment(attachment) && preview ? `<img src="${escapeAttribute(preview)}" alt="${escapeAttribute(attachment.name)}">` : "";
    const chip = document.createElement("span");
    chip.className = "attachment-chip";
    chip.innerHTML = `
      ${thumbnail}
      <span>${escapeHtml(attachment.name)}</span>
      <small>${formatBytes(attachment.size)}</small>
      <button type="button" aria-label="첨부 제거">×</button>
    `;
    chip.querySelector("button").addEventListener("click", () => {
      state.pendingAttachments = state.pendingAttachments.filter((item) => item !== attachment);
      updateAttachmentTray();
    });
    els.attachmentTray.append(chip);
  }

  updateComposerState();
}

function openAccount() {
  els.passwordForm.reset();
  els.passwordMessage.textContent = "";
  els.passwordMessage.classList.remove("error");
  els.accountPanel.hidden = false;
}

async function handleMessageAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  if (action === "copy-code") {
    await copyText(decodeURIComponent(button.dataset.code || ""));
    showToast("복사됨");
    return;
  }

  if (action === "retry-last") {
    await retryFromUserMessage(button.dataset.userMessageId || "");
    return;
  }

  const messageNode = button.closest(".message");
  const messageId = messageNode?.dataset.messageId;
  const message = findMessage(messageId);
  if (!message) return;

  if (action === "copy-message") {
    await copyText(message.content);
    showToast("복사됨");
    return;
  }

  if (action === "version-message") {
    toggleVersionPanel(messageId);
    return;
  }
  if (action === "trace-message") {
    toggleTracePanel(messageId);
    return;
  }

  if (action === "feedback-up") {
    try {
      await sendFeedback(message, "up");
    } catch (error) {
      showToast(error.message || "피드백을 저장하지 못했습니다.");
    }
    return;
  }

  if (action === "feedback-down") {
    toggleFeedbackPanel(messageId);
    return;
  }

  if (action === "feedback-cancel") {
    hideFeedbackPanel(messageId);
    return;
  }

  if (action === "feedback-submit") {
    await submitImprovementFeedback(messageId);
    return;
  }

  if (action === "artifact-md" || action === "artifact-html") {
    await createArtifactFile(message, action === "artifact-html" ? "html" : "markdown");
    return;
  }

  if (isTurnActive()) return;

  if (action === "edit-message") {
    startInlineEdit(message);
    return;
  }

  if (action === "cancel-edit") {
    renderMessages();
    return;
  }

  if (action === "save-edit") {
    await submitInlineEdit(messageId);
    return;
  }

  if (action === "regenerate-message") {
    await regenerateAssistantMessage(messageId);
  }
}

function toggleVersionPanel(messageId) {
  const message = findMessage(messageId);
  if (!message) return;
  if (state.expandedVersionPanels.has(messageId)) {
    state.expandedVersionPanels.delete(messageId);
  } else {
    state.expandedVersionPanels.add(messageId);
  }
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  if (!node) return;
  node.querySelector(".message-actions").innerHTML = renderMessageActions(message, false);
  renderVersionPanel(node, message);
}

function toggleTracePanel(messageId) {
  const message = findMessage(messageId);
  if (!message?.trace?.length) return;
  if (state.expandedTracePanels.has(messageId)) {
    state.expandedTracePanels.delete(messageId);
  } else {
    state.expandedTracePanels.add(messageId);
  }
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  if (node) renderTracePanel(node, message);
}

function toggleFeedbackPanel(messageId) {
  const message = findMessage(messageId);
  if (!message || message.role !== "assistant") return;
  if (state.expandedFeedbackPanels.has(messageId)) {
    state.expandedFeedbackPanels.delete(messageId);
  } else {
    state.expandedFeedbackPanels.add(messageId);
  }
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  if (!node) return;
  renderFeedbackPanel(node, message);
  if (state.expandedFeedbackPanels.has(messageId)) {
    node.querySelector(".feedback-note")?.focus();
  }
}

function hideFeedbackPanel(messageId) {
  const message = findMessage(messageId);
  state.expandedFeedbackPanels.delete(messageId);
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  if (node && message) renderFeedbackPanel(node, message);
}

async function submitImprovementFeedback(messageId) {
  const message = findMessage(messageId);
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  if (!message || !node) return;

  const note = collectImprovementFeedbackNote(node);
  if (!note) {
    showToast("개선 사유나 메모를 입력해 주세요.");
    node.querySelector(".feedback-note")?.focus();
    return;
  }

  try {
    await sendFeedback(message, "down", note);
    state.expandedFeedbackPanels.delete(messageId);
  } catch (error) {
    showToast(error.message || "피드백을 저장하지 못했습니다.");
  }
}

function collectImprovementFeedbackNote(node) {
  const reasons = Array.from(node.querySelectorAll('input[name="feedbackReason"]:checked'))
    .map((input) => input.value.trim())
    .filter(Boolean);
  const memo = node.querySelector(".feedback-note")?.value.replace(/\s+/g, " ").trim() || "";
  if (!reasons.length && !memo) return "";
  return [reasons.length ? `사유: ${reasons.join(", ")}` : "", memo ? `메모: ${memo}` : ""].filter(Boolean).join(" / ");
}

function startInlineEdit(message) {
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(message.id)}"]`);
  if (!node) return;

  const body = node.querySelector(".message-body");
  const actions = node.querySelector(".message-actions");
  body.innerHTML = "";

  const editor = document.createElement("textarea");
  editor.className = "message-editor";
  editor.value = message.content;
  body.append(editor);
  actions.innerHTML = `
    ${renderActionButton("save-edit", "수정 저장", "check")}
    ${renderActionButton("cancel-edit", "수정 취소", "x")}
  `;
  editor.focus();
  editor.selectionStart = editor.value.length;
  editor.selectionEnd = editor.value.length;
  editor.style.height = "auto";
  editor.style.height = `${Math.min(220, editor.scrollHeight)}px`;
  editor.addEventListener("input", () => {
    editor.style.height = "auto";
    editor.style.height = `${Math.min(220, editor.scrollHeight)}px`;
  });
}

async function submitInlineEdit(messageId) {
  const node = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  const editor = node?.querySelector(".message-editor");
  const content = editor?.value.trim();
  if (!content || !state.currentConversation) return;

  const conversationId = state.currentConversation.id;
  const messageIndex = state.currentConversation.messages.findIndex((message) => message.id === messageId);
  if (messageIndex === -1) return;

  state.currentConversation.messages[messageIndex].content = content;
  state.currentConversation.messages = state.currentConversation.messages.slice(0, messageIndex + 1);
  renderMessages();
  setStatus("생각 중");
  const streamingNode = appendMessageNode({ role: "assistant", content: "" }, true);

  await streamAssistantRequest({
    url: `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/edit`,
    body: { content, modelParams: getModelParams() },
    conversationId,
    streamingNode
  });
}

async function regenerateAssistantMessage(messageId) {
  if (!state.currentConversation) return;

  const conversationId = state.currentConversation.id;
  const assistantIndex = state.currentConversation.messages.findIndex((message) => message.id === messageId);
  const userIndex = state.currentConversation.messages
    .slice(0, assistantIndex)
    .map((message, index) => ({ message, index }))
    .reverse()
    .find((item) => item.message.role === "user")?.index;

  if (assistantIndex === -1 || userIndex === undefined) return;

  const streamingNode = els.messages.querySelector(`[data-message-id="${cssEscape(messageId)}"]`);
  if (!streamingNode) {
    renderMessages();
  }
  setStatus("생각 중");
  const targetNode = streamingNode || appendMessageNode({ role: "assistant", content: "" }, true);
  targetNode.classList.add("streaming");
  targetNode.querySelector(".message-actions").innerHTML = "";
  updateStreamingNode(targetNode, "", true);

  await streamAssistantRequest({
    url: `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/regenerate`,
    body: { modelParams: getModelParams() },
    conversationId,
    streamingNode: targetNode
  });
}

async function retryFromUserMessage(messageId) {
  if (!messageId || !state.currentConversation || isTurnActive()) return;

  const messageIndex = state.currentConversation.messages.findIndex((message) => message.id === messageId);
  if (messageIndex === -1) return;

  const message = state.currentConversation.messages[messageIndex];
  if (message.role !== "user" || message.id.startsWith("local_")) return;

  const conversationId = state.currentConversation.id;
  state.currentConversation.messages = state.currentConversation.messages.slice(0, messageIndex + 1);
  renderMessages();
  setStatus("생각 중");
  const streamingNode = appendMessageNode({ role: "assistant", content: "" }, true);

  await streamAssistantRequest({
    url: `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(message.id)}/edit`,
    body: { content: message.content, modelParams: getModelParams() },
    conversationId,
    streamingNode
  });
}

async function streamAssistantRequest({ url, body, conversationId, streamingNode, localUserId = "", initialStatus = "" }) {
  setStreaming(true);
  state.streamingText = "";
  state.streamingStatus = initialStatus || inferStreamingStatus(body?.content || "", body?.attachments || []);
  state.streamingTrace = [];
  setStatus(state.streamingStatus);
  updateStreamingNode(streamingNode, "", true);
  state.streamController = new AbortController();
  let finalConversation = null;
  let lastUserMessageId = localUserId || findLastUserMessage()?.id || "";

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
      signal: state.streamController.signal
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: response.statusText }));
      throw new Error(error.error || response.statusText);
    }

    await readEventStream(response, (eventName, payload) => {
      if (eventName === "conversation" && payload.conversation) {
        finalConversation = payload.conversation;
      }
      if (eventName === "message" && payload.role === "user" && payload.message) {
        lastUserMessageId = payload.message.id;
        reconcileUserMessage(localUserId, payload.message);
      }
      if (eventName === "delta") {
        state.streamingText += payload.text || "";
        updateStreamingNode(streamingNode, state.streamingText, true);
      }
      if (eventName === "replace") {
        state.streamingText = payload.text || "";
        updateStreamingNode(streamingNode, state.streamingText, true);
      }
      if (eventName === "status" && payload.text) {
        const nextStatus = normalizeStatus(payload.text);
        state.streamingStatus = nextStatus;
        setStatus(nextStatus);
        if (!state.streamingText) updateStreamingNode(streamingNode, "", true);
      }
      if (eventName === "trace") {
        mergeStreamingTrace(payload.event || payload);
        renderTracePanel(streamingNode, { role: "assistant", trace: state.streamingTrace });
      }
      if (eventName === "message" && payload.role === "assistant") {
        if (payload.message?.id) streamingNode.dataset.messageId = payload.message.id;
        if (payload.message?.status && payload.message.status !== "running") {
          streamingNode.classList.remove("streaming");
        }
        updateStreamingNode(streamingNode, payload.message.content || "");
        renderTracePanel(streamingNode, payload.message);
      }
      if (eventName === "done") {
        finalConversation = payload.conversation || finalConversation;
        setStatus("응답 완료");
      }
      if (eventName === "error") throw new Error(payload.error || "응답 생성 실패");
    });

    if (finalConversation && state.currentConversation?.id === conversationId) {
      applyConversation(finalConversation);
    } else if (state.currentConversation?.id === conversationId) {
      await openConversation(conversationId);
    }
    await refreshConversations();
  } catch (error) {
    if (error.name === "AbortError") {
      markStreamingError(streamingNode, "응답이 중지되었습니다.", lastUserMessageId);
      setStatus("중지됨");
    } else {
      markStreamingError(streamingNode, `오류: ${error.message}`, lastUserMessageId);
      setStatus("오류 발생");
    }
  } finally {
    state.streamController = null;
    state.streamingTrace = [];
    setStreaming(false);
    updateComposerState();
  }
}

function reconcileUserMessage(localUserId, savedMessage) {
  const messages = state.currentConversation?.messages || [];
  let index = localUserId ? messages.findIndex((message) => message.id === localUserId) : -1;

  if (index === -1) {
    index = messages.findIndex((message) => message.id === savedMessage.id);
  }

  if (index === -1) {
    messages.push(savedMessage);
  } else {
    messages[index] = savedMessage;
  }

  if (localUserId) {
    const node = els.messages.querySelector(`[data-message-id="${cssEscape(localUserId)}"]`);
    if (node) {
      node.dataset.messageId = savedMessage.id;
      node.querySelector(".message-actions").innerHTML = renderMessageActions(savedMessage, false);
    }
  }
}

function markStreamingError(node, text, userMessageId) {
  updateStreamingNode(node, text);
  node.classList.add("error");

  const actions = node.querySelector(".message-actions");
  if (actions && userMessageId && !userMessageId.startsWith("local_")) {
    actions.innerHTML = renderActionButton("retry-last", "다시 시도", "refresh", {
      attrs: `data-user-message-id="${escapeAttribute(userMessageId)}"`
    });
  }
}

function updateStreamingNode(node, text, showCursor = false) {
  const body = node.querySelector(".message-body");
  if (!text) {
    body.innerHTML = renderThinking(state.streamingStatus);
    node.classList.add("thinking");
  } else {
    node.classList.remove("thinking");
    body.innerHTML = `${renderContent(text)}${showCursor ? '<span class="stream-cursor"></span>' : ""}`;
  }
  scrollMessages();
}

function mergeStreamingTrace(rawEvent) {
  const [event] = normalizeMessageTrace([rawEvent]);
  if (!event) return;
  const index = state.streamingTrace.findIndex((item) => item.id === event.id);
  if (index === -1) {
    state.streamingTrace.push(event);
  } else {
    state.streamingTrace[index] = event;
  }
  state.streamingTrace = state.streamingTrace.slice(-30);
}

async function openCompanyDocuments() {
  if (state.user?.role !== "admin") {
    showToast("관리자만 문서 관리에 접근할 수 있습니다.");
    return;
  }
  els.documentPanel.hidden = false;
  els.companyDocumentForm.hidden = false;
  els.companyDocumentMessage.textContent = "";
  els.companyDocumentMessage.classList.toggle("error", false);
  await refreshCompanyDocuments();
  renderCompanyDocumentSearchResults();
  els.companyDocumentSearchInput.focus();
}

async function refreshCompanyDocuments() {
  const data = await api("/api/company-documents");
  state.companyDocuments = data.documents || [];
  renderCompanyDocumentList();
}

function renderCompanyDocumentList() {
  els.companyDocumentList.innerHTML = "";

  if (!state.companyDocuments.length) {
    const empty = document.createElement("div");
    empty.className = "feedback-empty";
    empty.textContent = "등록 문서 없음";
    els.companyDocumentList.append(empty);
    return;
  }

  for (const companyDocument of state.companyDocuments) {
    const row = document.createElement("div");
    row.className = "user-row document-row";
    row.innerHTML = `
      <div>
        <strong>${escapeHtml(companyDocument.name)}</strong>
        <small>${escapeHtml(formatCompanyDocumentMeta(companyDocument))}</small>
        ${companyDocument.extractionQuality?.warning ? `<p class="document-warning">${escapeHtml(companyDocument.extractionQuality.warning)}</p>` : ""}
        ${companyDocument.preview ? `<p>${escapeHtml(companyDocument.preview)}</p>` : ""}
      </div>
      ${state.user?.role === "admin" ? '<button class="danger-button" type="button">삭제</button>' : ""}
    `;
    const deleteButton = row.querySelector("button");
    if (deleteButton) {
      deleteButton.addEventListener("click", async () => {
        if (!confirm(`"${companyDocument.name}" 문서를 삭제할까요?`)) return;
        await api(`/api/company-documents/${encodeURIComponent(companyDocument.id)}`, { method: "DELETE" });
        await refreshCompanyDocuments();
        await searchCompanyDocuments();
        showToast("문서가 삭제되었습니다.");
      });
    }
    els.companyDocumentList.append(row);
  }
}

async function uploadCompanyDocuments(event) {
  event.preventDefault();
  if (state.user?.role !== "admin") return;

  const files = Array.from(els.companyDocumentFileInput.files || []);
  if (!files.length) {
    setCompanyDocumentMessage("업로드할 문서를 선택해 주세요.", true);
    return;
  }

  const submitButton = els.companyDocumentForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setCompanyDocumentMessage("문서 업로드 중", false);

  try {
    let uploaded = 0;
    for (const file of files) {
      const payload = await readCompanyDocumentUpload(file);
      await api("/api/company-documents", {
        method: "POST",
        body: payload
      });
      uploaded += 1;
    }
    els.companyDocumentFileInput.value = "";
    setCompanyDocumentMessage(`${uploaded}개 문서를 업로드했습니다.`, false);
    await refreshCompanyDocuments();
    if (els.companyDocumentSearchInput.value.trim()) await searchCompanyDocuments();
    showToast("회사 문서 업로드 완료");
  } catch (error) {
    setCompanyDocumentMessage(error.message || "문서를 업로드하지 못했습니다.", true);
  } finally {
    submitButton.disabled = false;
  }
}

async function readCompanyDocumentUpload(file) {
  if (!isSupportedCompanyDocumentFile(file)) {
    throw new Error(`${file.name} 파일 형식은 문서 관리에서 아직 지원하지 않습니다.`);
  }
  if (file.size > MAX_COMPANY_DOCUMENT_FILE_BYTES) {
    throw new Error(`회사 문서는 최대 ${Math.round(MAX_COMPANY_DOCUMENT_FILE_BYTES / 1024 / 1024)}MB까지 업로드할 수 있습니다.`);
  }

  const isBinaryDocument = isBinaryDocumentFile(file);
  return {
    name: file.name,
    type: inferAttachmentType(file),
    size: file.size,
    content: isBinaryDocument ? await readAsDataURL(file) : await file.text()
  };
}

function isSupportedCompanyDocumentFile(file) {
  const type = String(file.type || "").toLowerCase();
  const extension = fileExtension(file.name);
  if (isSupportedImageFile(file)) return false;
  if (isBinaryDocumentFile(file)) return true;
  if (type.startsWith("text/") || type === "application/json") return true;
  return SUPPORTED_COMPANY_DOCUMENT_EXTENSIONS.has(extension);
}

function setCompanyDocumentMessage(text, isError) {
  els.companyDocumentMessage.textContent = text || "";
  els.companyDocumentMessage.classList.toggle("error", Boolean(isError));
}

function scheduleCompanyDocumentSearch() {
  clearTimeout(state.companyDocumentSearchTimer);
  const query = els.companyDocumentSearchInput.value.trim();
  if (!query) {
    state.companyDocumentSearchRequestId += 1;
    state.companyDocumentSearchResults = [];
    state.companyDocumentSearchLoading = false;
    renderCompanyDocumentSearchResults();
    return;
  }

  state.companyDocumentSearchLoading = true;
  renderCompanyDocumentSearchResults();
  state.companyDocumentSearchTimer = setTimeout(searchCompanyDocuments, 180);
}

async function searchCompanyDocuments() {
  const query = els.companyDocumentSearchInput.value.trim();
  const requestId = ++state.companyDocumentSearchRequestId;
  clearTimeout(state.companyDocumentSearchTimer);

  if (!query) {
    state.companyDocumentSearchResults = [];
    state.companyDocumentSearchLoading = false;
    renderCompanyDocumentSearchResults();
    return;
  }

  state.companyDocumentSearchLoading = true;
  renderCompanyDocumentSearchResults();

  try {
    const data = await api(`/api/company-documents/search?q=${encodeURIComponent(query)}`);
    if (requestId !== state.companyDocumentSearchRequestId) return;
    state.companyDocumentSearchResults = data.results || [];
  } catch (error) {
    if (requestId !== state.companyDocumentSearchRequestId) return;
    state.companyDocumentSearchResults = [];
    setCompanyDocumentMessage(`검색 오류: ${error.message}`, true);
  } finally {
    if (requestId === state.companyDocumentSearchRequestId) {
      state.companyDocumentSearchLoading = false;
      renderCompanyDocumentSearchResults();
    }
  }
}

function renderCompanyDocumentSearchResults() {
  const query = els.companyDocumentSearchInput.value.trim();
  els.companyDocumentResults.innerHTML = "";

  if (!query) {
    const empty = document.createElement("div");
    empty.className = "document-empty";
    empty.textContent = "검색어를 입력하면 문서 조각을 찾습니다.";
    els.companyDocumentResults.append(empty);
    return;
  }

  if (state.companyDocumentSearchLoading) {
    const loading = document.createElement("div");
    loading.className = "document-empty";
    loading.textContent = "검색 중";
    els.companyDocumentResults.append(loading);
    return;
  }

  if (!state.companyDocumentSearchResults.length) {
    const empty = document.createElement("div");
    empty.className = "document-empty";
    empty.textContent = "검색 결과 없음";
    els.companyDocumentResults.append(empty);
    return;
  }

  for (const result of state.companyDocumentSearchResults) {
    const item = document.createElement("article");
    item.className = "document-result";
    const location = formatCompanyDocumentLocation(result);
    item.innerHTML = `
      <div>
        <strong>${escapeHtml(result.name)}</strong>
        <small>${escapeHtml([formatCompanyDocumentMeta(result), location].filter(Boolean).join(" · "))}</small>
      </div>
      <p>${escapeHtml(result.snippet || "")}</p>
    `;
    els.companyDocumentResults.append(item);
  }
}

function formatCompanyDocumentMeta(companyDocument) {
  const parts = [
    formatBytes(companyDocument.size || 0),
    `${Number(companyDocument.contentLength || 0).toLocaleString("ko-KR")}자`
  ];
  if (companyDocument.chunkCount) parts.push(`${companyDocument.chunkCount}조각`);
  const date = formatDateTime(companyDocument.updatedAt || companyDocument.createdAt);
  if (date) parts.push(date);
  return parts.join(" · ");
}

function formatCompanyDocumentLocation(result) {
  const parts = [];
  if (result.chunkTitle) parts.push(result.chunkTitle);
  if (Array.isArray(result.path) && result.path.length) parts.push(result.path.join(" > "));
  if (result.rowNumber) parts.push(`${result.rowNumber}행`);
  if (Array.isArray(result.matchTypes) && result.matchTypes.length) parts.push(result.matchTypes.join("+"));
  return parts.join(" · ");
}

function isCompanyDocumentRoute() {
  return /^\/(?:company-)?documents?\/?$/i.test(window.location.pathname);
}

async function openAdmin() {
  els.adminPanel.hidden = false;
  await Promise.all([refreshUsers(), refreshFeedback(), refreshAdminStats()]);
}

async function refreshAdminStats() {
  if (!els.adminStats) return;
  const data = await api("/api/admin/stats");
  const stats = data.stats || {};
  const cards = [
    ["사용자", `${stats.users?.active || 0}/${stats.users?.total || 0}`, "활성/전체"],
    ["대화", stats.conversations?.total || 0, `${stats.conversations?.bookmarked || 0} 북마크`],
    ["메시지", stats.messages?.total || 0, `${stats.messages?.assistant || 0} 답변`],
    ["피드백", `${Math.round((stats.feedback?.rate || 0) * 100)}%`, `${stats.feedback?.total || 0}건`],
    ["중단", `${Math.round((stats.turns?.stopRate || 0) * 100)}%`, `${stats.turns?.stopped || 0}건`],
    ["실패", `${Math.round((stats.turns?.failureRate || 0) * 100)}%`, `${stats.turns?.failed || 0}건`],
    ["회사 문서", stats.companyDocuments?.total || 0, `${Number(stats.companyDocuments?.characters || 0).toLocaleString("ko-KR")}자`]
  ];
  els.adminStats.innerHTML = cards
    .map(
      ([label, value, hint]) => `
        <div class="stat-card">
          <small>${escapeHtml(label)}</small>
          <strong>${escapeHtml(value)}</strong>
          <span>${escapeHtml(hint || "")}</span>
        </div>
      `
    )
    .join("");
}

async function refreshUsers() {
  const data = await api("/api/admin/users");
  els.userList.innerHTML = "";
  for (const user of data.users) {
    const row = document.createElement("div");
    row.className = "user-row";
    row.innerHTML = `
      <div>
        <strong>${escapeHtml(user.name)}</strong>
        <small>${escapeHtml(user.email)} / ${escapeHtml(user.role === "admin" ? "관리자" : "사용자")} / ${user.active ? "활성" : "비활성"}</small>
      </div>
      <div class="row-actions">
        <button class="ghost-button" type="button" data-action="export">백업</button>
        <button class="ghost-button" type="button" data-action="toggle-active">${user.active ? "비활성" : "활성"}</button>
        <button class="danger-button" type="button" data-action="delete">데이터 삭제</button>
      </div>
    `;
    row.querySelector('[data-action="export"]').addEventListener("click", () => exportUserData(user));
    row.querySelector('[data-action="toggle-active"]').addEventListener("click", async () => {
      await api(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        body: { active: !user.active }
      });
      await Promise.all([refreshUsers(), refreshAdminStats()]);
    });
    row.querySelector('[data-action="delete"]').addEventListener("click", () => deleteUserData(user));
    els.userList.append(row);
  }
}

async function exportUserData(user) {
  const data = await api(`/api/admin/users/${encodeURIComponent(user.id)}/export`);
  const json = JSON.stringify(data.data || {}, null, 2);
  downloadTextFile(json, `${safeFileName(user.email)}-backup.json`, "application/json;charset=utf-8");
  showToast("사용자 데이터 백업 완료");
}

async function deleteUserData(user) {
  const confirmValue = prompt(`삭제하려면 이메일을 입력하세요: ${user.email}`) || "";
  if (confirmValue.trim().toLowerCase() !== user.email) return;
  await api(`/api/admin/users/${encodeURIComponent(user.id)}/data`, {
    method: "DELETE",
    body: { confirm: confirmValue }
  });
  await Promise.all([refreshUsers(), refreshFeedback(), refreshAdminStats()]);
  showToast("사용자 데이터가 삭제되었습니다.");
}

async function refreshFeedback() {
  const data = await api("/api/admin/feedback");
  els.feedbackList.innerHTML = "";
  const feedback = data.feedback || [];

  if (!feedback.length) {
    const empty = document.createElement("div");
    empty.className = "feedback-empty";
    empty.textContent = "피드백 없음";
    els.feedbackList.append(empty);
    return;
  }

  for (const item of feedback) {
    const row = document.createElement("article");
    row.className = `feedback-row ${item.rating}`;
    row.innerHTML = `
      <div>
        <strong>${item.rating === "up" ? "도움됨" : "개선 필요"} · ${escapeHtml(item.conversation?.title || "삭제된 대화")}</strong>
        <small>${escapeHtml(item.user?.email || "알 수 없음")} / ${formatDateTime(item.updatedAt)}</small>
      </div>
      <p>${escapeHtml(item.message?.content || "")}</p>
      ${item.note ? `<small>${escapeHtml(item.note)}</small>` : ""}
    `;
    els.feedbackList.append(row);
  }
}

async function createUser(event) {
  event.preventDefault();
  const form = new FormData(els.userForm);
  const submitButton = els.userForm.querySelector('button[type="submit"]');
  setUserFormMessage("사용자 추가 중", false);
  if (submitButton) submitButton.disabled = true;

  try {
    const payload = Object.fromEntries(form.entries());
    payload.email = String(payload.email || "").trim();
    payload.name = String(payload.name || "").trim();
    await api("/api/admin/users", {
      method: "POST",
      body: payload
    });
    els.userForm.reset();
    await Promise.all([refreshUsers(), refreshAdminStats()]);
    setUserFormMessage("사용자가 추가되었습니다.", false);
    showToast("사용자 추가 완료");
  } catch (error) {
    setUserFormMessage(error.message || "사용자를 추가하지 못했습니다.", true);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

function handleUserFormInvalid(event) {
  const field = event.target;
  if (field?.name === "email") {
    setUserFormMessage("사용자 이메일을 올바르게 입력해 주세요.", true);
    return;
  }
  if (field?.name === "password") {
    setUserFormMessage("초기 비밀번호는 8자 이상이어야 합니다.", true);
    return;
  }
  setUserFormMessage("필수 입력값을 확인해 주세요.", true);
}

function setUserFormMessage(text, isError) {
  if (!els.userFormMessage) return;
  els.userFormMessage.textContent = text || "";
  els.userFormMessage.classList.toggle("error", Boolean(isError));
}

async function changePassword(event) {
  event.preventDefault();
  els.passwordMessage.textContent = "";
  els.passwordMessage.classList.remove("error");
  const form = new FormData(els.passwordForm);

  try {
    await api("/api/me/password", {
      method: "POST",
      body: Object.fromEntries(form.entries())
    });
    els.passwordForm.reset();
    els.passwordMessage.textContent = "비밀번호가 변경되었습니다.";
    showToast("비밀번호 변경 완료");
  } catch (error) {
    els.passwordMessage.classList.add("error");
    els.passwordMessage.textContent = error.message;
  }
}

async function sendFeedback(message, rating, note = "") {
  if (!state.currentConversation) return;

  const data = await api(
    `/api/conversations/${encodeURIComponent(state.currentConversation.id)}/messages/${encodeURIComponent(message.id)}/feedback`,
    {
      method: "POST",
      body: { rating, note }
    }
  );
  message.feedback = data.feedback;
  state.expandedFeedbackPanels.delete(message.id);
  renderMessages();
  showToast(rating === "up" ? "도움됨으로 저장됨" : "개선 피드백 저장됨");
}

async function createArtifactFile(message, format) {
  if (!state.currentConversation || !message?.id) return;
  try {
    const data = await api(
      `/api/conversations/${encodeURIComponent(state.currentConversation.id)}/messages/${encodeURIComponent(message.id)}/artifact`,
      {
        method: "POST",
        body: { format }
      }
    );
    const artifact = data.artifact || {};
    downloadTextFile(artifact.content || "", artifact.filename || `artifact.${format === "html" ? "html" : "md"}`, artifact.mimeType);
    showToast(format === "html" ? "HTML 파일 생성 완료" : "MD 파일 생성 완료");
  } catch (error) {
    showToast(error.message);
  }
}

async function logout() {
  await api("/api/logout", { method: "POST" });
  state.user = null;
  state.currentConversation = null;
  state.drafts.clear();
  await init();
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function getModelParams() {
  const params = {};
  if (els.responseStyleSelect?.value) params.responseStyle = els.responseStyleSelect.value;
  if (els.maxTokensInput?.value) params.maxOutputTokens = Number(els.maxTokensInput.value);
  if (state.selectedModel) params.model = state.selectedModel;
  return params;
}

function setupModelControls(modelPresets = []) {
  if (!els.modelPresetList) return;
  const stored = readModelSelection();
  state.modelPresets = normalizeModelPresets(modelPresets);
  state.selectedModel = state.modelPresets.some((preset) => preset.model === stored.model) ? stored.model : "";
  renderModelPresetList();
  updateModelSelectionSummary();
}

function normalizeModelPresets(modelPresets) {
  const presets = Array.isArray(modelPresets) ? modelPresets : [];
  const cleaned = presets
    .map((preset, index) => ({
      label: normalizeModelLabel(preset, index),
      description: describeModelPreset(preset, index),
      model: String(preset?.model || "").trim().slice(0, 80)
    }))
    .filter((preset) => preset.label);
  const combined = cleaned.length ? [...cleaned] : [];
  for (const fallback of DEFAULT_MODEL_PRESETS) {
    if (!combined.some((preset) => preset.model === fallback.model)) combined.push(fallback);
  }
  return combined;
}

function normalizeModelLabel(preset, index) {
  const label = String(preset?.label || "").trim();
  if (label) return label.slice(0, 40);
  if (!String(preset?.model || "").trim()) return "기본";
  return index === 1 ? "빠른" : index === 2 ? "고품질" : "모델";
}

function describeModelPreset(preset, index) {
  const label = String(preset?.label || "").trim();
  const value = `${label} ${preset?.model || ""}`.toLowerCase();
  if (!String(preset?.model || "").trim()) return "모든 채팅";
  if (/빠른|instant|mini|fast|flash|haiku/.test(value)) return "단순한 질문";
  if (/고품질|pro|thinking|deep|5$|opus/.test(value)) return "복잡한 질문";
  return index === 1 ? "단순한 질문" : "선택 모델";
}

function renderModelPresetList() {
  if (!els.modelPresetList) return;
  els.modelPresetList.innerHTML = "";
  for (const preset of state.modelPresets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "model-preset-option";
    button.dataset.model = preset.model;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", preset.model === state.selectedModel ? "true" : "false");

    const text = document.createElement("span");
    const label = document.createElement("strong");
    const description = document.createElement("small");
    label.textContent = preset.label;
    description.textContent = preset.description;
    text.append(label, description);

    const marker = document.createElement("span");
    marker.className = "model-preset-check";
    marker.textContent = preset.model === state.selectedModel ? "✓" : "";

    button.append(text, marker);
    els.modelPresetList.append(button);
  }
}

function handleModelPresetClick(event) {
  const option = event.target.closest(".model-preset-option");
  if (!option) return;
  selectModelPreset(option.dataset.model || "");
  closeIntelligencePanel();
}

function selectModelPreset(model) {
  state.selectedModel = String(model || "");
  saveModelSelection();
  renderModelPresetList();
  updateModelSelectionSummary();
}

function selectedModelPreset() {
  return state.modelPresets.find((preset) => preset.model === state.selectedModel) || state.modelPresets[0] || {
    label: "기본",
    description: "모든 채팅",
    model: ""
  };
}

function updateModelSelectionSummary() {
  const preset = selectedModelPreset();
  if (els.selectedModelLabel) els.selectedModelLabel.textContent = preset.label;
  if (els.selectedModelDescription) els.selectedModelDescription.textContent = preset.description;
  if (els.selectedModelValue) els.selectedModelValue.textContent = preset.label;
  if (els.intelligenceButton) {
    els.intelligenceButton.title = `모델: ${preset.label}`;
  }
}

function toggleIntelligencePanel(event) {
  event?.stopPropagation();
  if (!els.intelligencePanel) return;
  if (els.intelligencePanel.hidden) openIntelligencePanel();
  else closeIntelligencePanel();
}

function openIntelligencePanel() {
  if (!els.intelligencePanel) return;
  els.intelligencePanel.hidden = false;
  els.intelligenceButton?.setAttribute("aria-expanded", "true");
}

function closeIntelligencePanel() {
  if (!els.intelligencePanel) return;
  els.intelligencePanel.hidden = true;
  els.intelligenceButton?.setAttribute("aria-expanded", "false");
}

function handleGlobalClick(event) {
  if (els.intelligencePanel?.hidden) return;
  if (els.intelligencePanel?.contains(event.target) || els.intelligenceButton?.contains(event.target)) return;
  closeIntelligencePanel();
}

function handleGlobalKeydown(event) {
  if (event.key === "Escape") closeIntelligencePanel();
}

function saveModelSelection() {
  try {
    localStorage.setItem(MODEL_SELECTION_STORAGE_KEY, JSON.stringify({ model: state.selectedModel }));
  } catch {
    // Browser storage is optional.
  }
}

function readModelSelection() {
  try {
    return JSON.parse(localStorage.getItem(MODEL_SELECTION_STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

async function readEventStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    for (const rawEvent of events) {
      const parsed = parseSse(rawEvent);
      if (parsed) onEvent(parsed.event, parsed.data);
    }
  }
}

function parseSse(rawEvent) {
  const lines = rawEvent.split("\n");
  const eventLine = lines.find((line) => line.startsWith("event:"));
  const dataLines = lines.filter((line) => line.startsWith("data:"));
  if (!eventLine || !dataLines.length) return null;
  return {
    event: eventLine.slice(6).trim(),
    data: JSON.parse(dataLines.map((line) => line.slice(5).trim()).join("\n"))
  };
}

function renderContent(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let textChunk = [];

  function flushTextChunk() {
    if (!textChunk.length) return;
    blocks.push(renderTextChunk(textChunk));
    textChunk = [];
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = line.match(/^\s*```([A-Za-z0-9_+#.-]*)\s*$/);
    if (!fence) {
      textChunk.push(line);
      continue;
    }

    flushTextChunk();
    const language = fence[1] || "code";
    const codeLines = [];
    index += 1;
    while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
      codeLines.push(lines[index]);
      index += 1;
    }
    blocks.push(renderCodeBlock(codeLines.join("\n"), language));
  }

  flushTextChunk();
  return blocks.join("");
}

function renderAttachments(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return "";
  return attachments
    .map(
      (attachment) => `
        <div class="message-attachment">
          <strong>${escapeHtml(attachment.name)}</strong>
          ${renderAttachmentBody(attachment)}
        </div>
      `
    )
    .join("");
}

function renderAttachmentBody(attachment) {
  const imageSource = attachment.previewUrl || attachment.content || "";
  if (isImageAttachment(attachment) && isImageDataUrl(imageSource)) {
    return `
      <figure class="attachment-media">
        <img class="message-image" src="${escapeAttribute(imageSource)}" alt="${escapeAttribute(attachment.name)}">
      </figure>
      <small>${escapeHtml(attachment.type || "image/*")} · ${formatBytes(attachment.size)}</small>
    `;
  }
  return `<small>${escapeHtml(attachment.type || "text/plain")} · ${formatBytes(attachment.size)}</small>`;
}

function isImageAttachment(attachment) {
  const type = String(attachment?.type || "");
  return type.startsWith("image/");
}

function isBinaryDocumentAttachment(attachment) {
  const type = String(attachment?.type || "").toLowerCase();
  const extension = fileExtension(attachment?.name || "");
  return BINARY_DOCUMENT_TYPES.has(type) || BINARY_DOCUMENT_EXTENSIONS.has(extension);
}

function isSupportedAttachmentFile(file) {
  const type = String(file.type || "").toLowerCase();
  const extension = fileExtension(file.name);
  if (isSupportedImageFile(file) || isBinaryDocumentFile(file)) return true;
  if (type.startsWith("text/") || type === "application/json") return true;
  return SUPPORTED_TEXT_EXTENSIONS.has(extension);
}

function isSupportedImageFile(file) {
  const type = String(file.type || "").toLowerCase();
  const extension = fileExtension(file.name);
  return SUPPORTED_IMAGE_TYPES.has(type) || SUPPORTED_IMAGE_EXTENSIONS.has(extension);
}

function isBinaryDocumentFile(file) {
  const type = String(file.type || "").toLowerCase();
  const extension = fileExtension(file.name);
  return BINARY_DOCUMENT_TYPES.has(type) || BINARY_DOCUMENT_EXTENSIONS.has(extension);
}

function inferAttachmentType(file) {
  const type = String(file.type || "").toLowerCase();
  if (type) return type;
  return mimeForExtension(fileExtension(file.name)) || "text/plain";
}

function fileExtension(name) {
  const value = String(name || "").toLowerCase();
  const dotIndex = value.lastIndexOf(".");
  return dotIndex === -1 ? "" : value.slice(dotIndex);
}

function mimeForExtension(extension) {
  return {
    ".csv": "text/csv",
    ".gif": "image/gif",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".json": "application/json",
    ".md": "text/markdown",
    ".markdown": "text/markdown",
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".txt": "text/plain",
    ".webp": "image/webp",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  }[extension] || "";
}

function isImageDataUrl(value) {
  return /^data:image\//i.test(String(value || "").slice(0, 30));
}

async function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("파일 읽기 실패"));
    reader.readAsDataURL(file);
  });
}

function renderTextChunk(lines) {
  const chunks = [];
  let chunk = [];

  function flushChunk() {
    if (!chunk.length) return;
    chunks.push(renderParagraphLikeBlock(chunk));
    chunk = [];
  }

  for (const line of lines) {
    if (!line.trim()) {
      flushChunk();
      continue;
    }
    chunk.push(line);
  }
  flushChunk();
  return chunks.join("");
}

function renderParagraphLikeBlock(lines) {
  const heading = lines.length === 1 && lines[0].match(/^(#{1,3})\s+(.+)$/);
  if (heading) {
    const level = heading[1].length + 1;
    return `<h${level}>${renderInline(heading[2])}</h${level}>`;
  }

  if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
    return `<ul>${lines.map((line) => `<li>${renderInline(line.replace(/^\s*[-*]\s+/, ""))}</li>`).join("")}</ul>`;
  }

  if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line))) {
    return `<ol>${lines.map((line) => `<li>${renderInline(line.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
  }

  if (lines.every((line) => /^\s*>\s?/.test(line))) {
    const quote = lines.map((line) => renderInline(line.replace(/^\s*>\s?/, ""))).join("<br>");
    return `<blockquote>${quote}</blockquote>`;
  }

  return `<p>${lines.map(renderInline).join("<br>")}</p>`;
}

function renderCodeBlock(code, language) {
  const encodedCode = encodeURIComponent(code);
  return `
    <figure class="code-block">
      <figcaption>
        <span>${escapeHtml(language)}</span>
        ${renderActionButton("copy-code", "코드 복사", "copy", {
          attrs: `data-code="${escapeAttribute(encodedCode)}"`
        })}
      </figcaption>
      <pre><code>${escapeHtml(code)}</code></pre>
    </figure>
  `;
}

function renderInline(text) {
  const segments = String(text).split(/(`[^`]+`)/g);
  return segments
    .map((segment) => {
      if (segment.startsWith("`") && segment.endsWith("`") && segment.length > 1) {
        return `<code>${escapeHtml(segment.slice(1, -1))}</code>`;
      }
      return renderInlineText(segment);
    })
    .join("");
}

function renderInlineText(text) {
  let output = "";
  const linkPattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g;
  let lastIndex = 0;
  let match;

  while ((match = linkPattern.exec(text)) !== null) {
    output += renderBasicInline(text.slice(lastIndex, match.index));
    output += `<a href="${escapeAttribute(match[2])}" target="_blank" rel="noreferrer">${renderBasicInline(match[1])}</a>`;
    lastIndex = match.index + match[0].length;
  }

  output += renderBasicInline(text.slice(lastIndex));
  return output;
}

function renderBasicInline(text) {
  return escapeHtml(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function renderThinking(statusText = "응답 생성 중") {
  const text = normalizeStatus(statusText || "응답 생성 중");
  return `
    <span class="thinking-indicator" aria-label="${escapeAttribute(text)}">
      <span class="thinking-text">${escapeHtml(text)}</span>
    </span>
  `;
}

function normalizeStatus(text) {
  const value = String(text || "").trim();
  if (!value) return "응답 생성 중";
  if (/이미지|image|localImage/i.test(value)) return "이미지 분석 중";
  if (/회사\s*문서|사내\s*문서|company document/i.test(value)) return "회사 문서 검색 중";
  if (/공식\s*문서|official documentation|documentation|docs/i.test(value)) return "공식 문서 확인 중";
  if (/웹\s*검색|web search|search/i.test(value)) return "웹 검색 중";
  if (/URL|페이지|문서\s*요약|fetch/i.test(value)) return "자료 요약 중";
  if (/발표자료|프레젠테이션|프리젠테이션|슬라이드|slide|deck/i.test(value)) return "발표자료 구성 중";
  if (/아티팩트|artifact|발표자료|슬라이드|HTML|Markdown/i.test(value)) return "아티팩트 구성 중";
  if (/도구|tool/i.test(value)) return "도구 결과 반영 중";
  if (/분석/i.test(value)) return value;
  if (/turn|app-server|Codex|응답/i.test(value)) return "응답 생성 중";
  return value;
}

function inferStreamingStatus(content, attachments = []) {
  const text = String(content || "");
  const files = Array.isArray(attachments) ? attachments : [];
  if (files.some(isImageAttachment)) return "이미지 분석 중";
  if (files.some(isDocumentLikeAttachment)) return "첨부 문서 분석 중";
  if (/(발표자료|프레젠테이션|프리젠테이션|슬라이드|피치덱|아티팩트|artifact|html|markdown|md\s*문서)/i.test(text)) {
    return "아티팩트 구성 중";
  }
  if (/(회사\s*문서|사내\s*문서|취업규칙|사규|규정|휴가|연차|복리후생|급여|수당|근무|재택|출장|경조)/i.test(text)) {
    return "회사 문서 검색 중";
  }
  if (/(공식\s*문서|공식문서|웹\s*검색|검색해|찾아줘|최신|최근|docs?|documentation|reference|레퍼런스)/i.test(text)) {
    return "자료 검색 중";
  }
  if (/(분석|검토|요약|비교|추출|정리)/i.test(text)) return "요청 분석 중";
  if (/(코드|구현|개발|수정|버그|테스트|리팩터|api|컴포넌트)/i.test(text)) return "코드 생성 중";
  return "응답 생성 중";
}

function isDocumentLikeAttachment(attachment) {
  const extension = fileExtension(attachment?.name || "");
  const type = String(attachment?.type || "").toLowerCase();
  return isBinaryDocumentAttachment(attachment) || type === "text/csv" || extension === ".csv" || extension === ".md" || extension === ".markdown";
}

function isAssistantMessageRunning(message) {
  return message?.role === "assistant" && message.status === "running";
}

function currentConversationHasRunningTurn() {
  return Boolean(state.currentConversation?.messages?.some(isAssistantMessageRunning));
}

function isTurnActive() {
  return Boolean(state.streamController) || currentConversationHasRunningTurn();
}

function syncRunningConversationState() {
  const hasRunningTurn = currentConversationHasRunningTurn();
  if (!state.streamController) setStreaming(hasRunningTurn);
  if (hasRunningTurn && !state.streamController) {
    setStatus("응답 생성 중");
    scheduleRunningConversationPoll();
  } else if (!hasRunningTurn) {
    clearRunningConversationPoll();
  }
}

function scheduleRunningConversationPoll(delay = 1500) {
  clearTimeout(state.runningPollTimer);
  state.runningPollTimer = setTimeout(pollRunningConversation, delay);
}

function clearRunningConversationPoll() {
  clearTimeout(state.runningPollTimer);
  state.runningPollTimer = null;
}

async function pollRunningConversation() {
  state.runningPollTimer = null;
  const conversationId = state.currentConversation?.id;
  if (!conversationId || state.streamController) return;

  try {
    const data = await api(`/api/conversations/${encodeURIComponent(conversationId)}`);
    if (state.currentConversation?.id !== conversationId) return;
    applyConversation(data.conversation);
    if (currentConversationHasRunningTurn()) {
      scheduleRunningConversationPoll();
    } else {
      setStatus("응답 완료");
    }
  } catch (error) {
    setStatus("진행 상태 확인 실패");
    scheduleRunningConversationPoll(3000);
  }
}

function findMessage(messageId) {
  return state.currentConversation?.messages?.find((message) => message.id === messageId) || null;
}

function findLastUserMessage() {
  return [...(state.currentConversation?.messages || [])].reverse().find((message) => message.role === "user") || null;
}

function saveDraft() {
  if (!state.currentConversation || isTurnActive()) return;
  state.drafts.set(state.currentConversation.id, els.messageInput.value);
}

function restoreDraft() {
  els.messageInput.value = state.drafts.get(state.currentConversation?.id) || "";
  resizeComposer();
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function downloadTextFile(content, filename, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function showToast(text) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.append(toast);
  }
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 1300);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}

function cssEscape(value) {
  if (window.CSS?.escape) return CSS.escape(value);
  return String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}

function clearEmptyState() {
  const empty = els.messages.querySelector(".empty-state");
  if (empty) empty.remove();
}

function setStatus(text) {
  els.statusLine.textContent = text;
}

function scrollMessages() {
  els.messages.scrollTop = els.messages.scrollHeight;
}

function resizeComposer() {
  els.messageInput.style.height = "auto";
  els.messageInput.style.height = `${Math.min(180, els.messageInput.scrollHeight)}px`;
  updateComposerState();
}

function updateComposerState() {
  els.sendButton.disabled =
    isTurnActive() || (!els.messageInput.value.trim() && !state.pendingAttachments.length);
}

function updateConversationActions() {
  const disabled = isTurnActive() || !state.currentConversation?.messages?.length;
  els.copyConversationButton.disabled = disabled;
  els.bookmarkConversationButton.disabled = !state.currentConversation || isTurnActive();
  els.bookmarkConversationButton.classList.toggle("selected", Boolean(state.currentConversation?.bookmarked));
  els.bookmarkConversationButton.textContent = state.currentConversation?.bookmarked ? "북마크됨" : "북마크";
}

function formatConversationMarkdown(conversation) {
  const title = conversation.title || "대화";
  const lines = [`# ${title}`, ""];

  for (const message of conversation.messages || []) {
    const label = message.role === "assistant" ? "Assistant" : "User";
    lines.push(`## ${label}`, "");
    lines.push(String(message.content || "").trim() || "(empty)");
    for (const attachment of message.attachments || []) {
      lines.push("");
      lines.push(`### Attached file: ${attachment.name}`);
      lines.push("");
      lines.push("```");
      lines.push(String(attachment.content || "").trim());
      lines.push("```");
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

function safeFileName(value) {
  return String(value || "conversation")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80) || "conversation";
}

function versionLabel(version, index) {
  const reason = version?.reason === "regenerate" ? "재생성 전" : version?.reason === "edit" ? "수정 전" : "이전";
  return `${reason} ${index}`;
}

function normalizeMessageTrace(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      const title = String(item?.title || "").trim();
      if (!title) return null;
      const items = Array.isArray(item?.items)
        ? item.items.map((value) => String(value || "").trim()).filter(Boolean).slice(0, 8)
        : [];
      const status = ["running", "done", "error"].includes(item?.status) ? item.status : "done";
      return {
        id: String(item?.id || `trace_${index + 1}`),
        title,
        detail: String(item?.detail || "").trim(),
        items,
        status,
        createdAt: item?.createdAt || ""
      };
    })
    .filter(Boolean)
    .slice(0, 30);
}

function formatTraceDuration(trace, isStreaming = false) {
  const times = trace
    .map((item) => Date.parse(item.createdAt || ""))
    .filter((value) => Number.isFinite(value));
  if (!times.length) return isStreaming ? "작업 중" : "작업 완료";
  const start = Math.min(...times);
  const end = isStreaming ? Date.now() : Math.max(...times);
  const totalSeconds = Math.max(1, Math.round((end - start) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const duration = minutes ? `${minutes}분 ${seconds}초` : `${seconds}초`;
  return `${duration} 동안 작업${isStreaming ? " 중" : ""}`;
}

function formatBytes(size) {
  const bytes = Number(size) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}
