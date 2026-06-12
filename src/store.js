const fs = require("node:fs");
const path = require("node:path");
const { makeId, makeToken } = require("./auth");

function createStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  ensurePrivateDirectory(dataDir);

  const usersPath = path.join(dataDir, "users.json");
  const sessionsPath = path.join(dataDir, "sessions.json");
  const conversationsPath = path.join(dataDir, "conversations.json");
  const feedbackPath = path.join(dataDir, "feedback.json");
  const auditPath = path.join(dataDir, "audit-events.json");
  const companyDocumentsPath = path.join(dataDir, "company-documents.json");
  for (const filePath of [usersPath, sessionsPath, conversationsPath, feedbackPath, auditPath, companyDocumentsPath]) {
    ensurePrivateFile(filePath);
  }

  const state = {
    users: readJson(usersPath, []),
    sessions: readJson(sessionsPath, []),
    conversations: readJson(conversationsPath, []),
    feedback: readJson(feedbackPath, []),
    auditEvents: readJson(auditPath, []),
    companyDocuments: readJson(companyDocumentsPath, [])
  };

  function persistUsers() {
    writeJson(usersPath, state.users);
  }

  function persistSessions() {
    writeJson(sessionsPath, state.sessions);
  }

  function persistConversations() {
    writeJson(conversationsPath, state.conversations);
  }

  function persistFeedback() {
    writeJson(feedbackPath, state.feedback);
  }

  function persistAuditEvents() {
    writeJson(auditPath, state.auditEvents);
  }

  function persistCompanyDocuments() {
    writeJson(companyDocumentsPath, state.companyDocuments);
  }

  if (migrateCompanyDocumentsInPlace()) {
    persistCompanyDocuments();
  }

  function migrateCompanyDocumentsInPlace() {
    let changed = false;
    for (const document of state.companyDocuments) {
      if (!Array.isArray(document.chunks) || document.chunkVersion !== COMPANY_DOCUMENT_CHUNK_VERSION) {
        document.chunks = buildCompanyDocumentChunks(document);
        document.chunkVersion = COMPANY_DOCUMENT_CHUNK_VERSION;
        changed = true;
      }
    }
    return changed;
  }

  function listUsers() {
    return state.users.map(publicUser);
  }

  function userCount() {
    return state.users.length;
  }

  function findUserById(id) {
    return state.users.find((user) => user.id === id) || null;
  }

  function findUserByEmail(email) {
    const normalized = normalizeEmail(email);
    return state.users.find((user) => user.email === normalized) || null;
  }

  function createUser({ email, name, passwordHash, role = "user", active = true }) {
    const normalized = normalizeEmail(email);
    if (!normalized) throw new Error("Email is required.");
    if (findUserByEmail(normalized)) throw new Error("User already exists.");

    const now = new Date().toISOString();
    const user = {
      id: makeId("usr"),
      email: normalized,
      name: name?.trim() || normalized,
      passwordHash,
      role: role === "admin" ? "admin" : "user",
      active: Boolean(active),
      createdAt: now,
      updatedAt: now
    };

    state.users.push(user);
    persistUsers();
    return publicUser(user);
  }

  function updateUser(id, patch) {
    const user = findUserById(id);
    if (!user) return null;

    if (typeof patch.name === "string") user.name = patch.name.trim() || user.email;
    if (typeof patch.active === "boolean") user.active = patch.active;
    if (patch.role === "admin" || patch.role === "user") user.role = patch.role;
    if (typeof patch.passwordHash === "string") user.passwordHash = patch.passwordHash;

    user.updatedAt = new Date().toISOString();
    persistUsers();
    return publicUser(user);
  }

  function createSession(userId, ttlMs) {
    const now = Date.now();
    const session = {
      id: makeId("ses"),
      token: makeToken(),
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMs).toISOString()
    };

    state.sessions.push(session);
    pruneSessions();
    persistSessions();
    return session;
  }

  function findSession(token) {
    if (!token) return null;
    pruneSessions();
    const session = state.sessions.find((item) => item.token === token);
    if (!session) return null;
    const user = findUserById(session.userId);
    if (!user || !user.active) return null;
    return { session, user };
  }

  function deleteSession(token) {
    const before = state.sessions.length;
    state.sessions = state.sessions.filter((session) => session.token !== token);
    if (state.sessions.length !== before) persistSessions();
  }

  function deleteSessionsForUser(userId, keepToken = "") {
    const before = state.sessions.length;
    state.sessions = state.sessions.filter(
      (session) => session.userId !== userId || (keepToken && session.token === keepToken)
    );
    if (state.sessions.length !== before) persistSessions();
  }

  function pruneSessions() {
    const now = Date.now();
    const before = state.sessions.length;
    state.sessions = state.sessions.filter((session) => Date.parse(session.expiresAt) > now);
    if (state.sessions.length !== before) persistSessions();
  }

  function listConversations(userId, filters = {}) {
    const normalizedFilters = normalizeConversationFilters(filters);
    return state.conversations
      .filter((conversation) => conversation.userId === userId)
      .filter((conversation) => conversationMatchesFilters(conversation, normalizedFilters))
      .sort(sortConversations)
      .map(summaryConversation);
  }

  function searchConversations(userId, queryOrFilters, limit = 25) {
    const filters = typeof queryOrFilters === "object" && queryOrFilters !== null
      ? normalizeConversationFilters(queryOrFilters)
      : normalizeConversationFilters({ query: queryOrFilters });
    const hasQuery = Boolean(filters.query);
    const hasFilter = hasConversationFilter(filters);
    if (!hasQuery && !hasFilter) return [];

    return state.conversations
      .filter((conversation) => conversation.userId === userId)
      .map((conversation) => searchConversation(conversation, filters))
      .filter(Boolean)
      .sort(sortConversations)
      .slice(0, limit);
  }

  function findConversation(userId, id) {
    return state.conversations.find((conversation) => conversation.userId === userId && conversation.id === id) || null;
  }

  function createConversation(userId, title = "새 대화") {
    const now = new Date().toISOString();
    const conversation = {
      id: makeId("cnv"),
      userId,
      title: sanitizeTitle(title),
      codexThreadId: null,
      tags: [],
      pinned: false,
      bookmarked: false,
      preserved: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
      messages: []
    };

    state.conversations.push(conversation);
    persistConversations();
    return conversation;
  }

  function updateConversation(userId, id, patch) {
    const conversation = findConversation(userId, id);
    if (!conversation) return null;

    if (typeof patch.title === "string") conversation.title = sanitizeTitle(patch.title);
    if (typeof patch.codexThreadId === "string") conversation.codexThreadId = patch.codexThreadId;
    if (patch.codexThreadId === null) conversation.codexThreadId = null;
    if (Array.isArray(patch.tags)) conversation.tags = normalizeTags(patch.tags);
    if (typeof patch.pinned === "boolean") conversation.pinned = patch.pinned;
    if (typeof patch.bookmarked === "boolean") conversation.bookmarked = patch.bookmarked;
    if (typeof patch.preserved === "boolean") conversation.preserved = patch.preserved;
    if (typeof patch.archived === "boolean") conversation.archived = patch.archived;

    conversation.updatedAt = new Date().toISOString();
    persistConversations();
    return conversation;
  }

  function updateMessage(userId, conversationId, messageId, patch) {
    const conversation = findConversation(userId, conversationId);
    if (!conversation) return null;

    const message = conversation.messages.find((item) => item.id === messageId);
    if (!message) return null;

    if (typeof patch.content === "string") {
      if (!patch.skipArchive) archiveMessageVersion(message, "edit");
      message.content = patch.content;
      if (message.role === "user" && conversation.messages.find((item) => item.role === "user")?.id === message.id) {
        conversation.title = makeMessageTitle(message);
      }
    }

    if (Object.prototype.hasOwnProperty.call(patch, "judgment")) {
      const judgment = normalizeMessageJudgment(patch.judgment);
      if (judgment) {
        message.judgment = judgment;
      } else {
        delete message.judgment;
      }
    }

    if (Object.prototype.hasOwnProperty.call(patch, "trace")) {
      const trace = normalizeMessageTrace(patch.trace);
      if (trace.length) {
        message.trace = trace;
      } else {
        delete message.trace;
      }
    }

    if (Object.prototype.hasOwnProperty.call(patch, "status")) {
      const status = normalizeMessageStatus(patch.status);
      if (status) {
        message.status = status;
      } else {
        delete message.status;
      }
    }

    conversation.updatedAt = new Date().toISOString();
    persistConversations();
    return { conversation, message };
  }

  function replaceMessageContent(userId, conversationId, messageId, content, reason = "regenerate", patch = {}) {
    const conversation = findConversation(userId, conversationId);
    if (!conversation) return null;

    const message = conversation.messages.find((item) => item.id === messageId);
    if (!message) return null;

    archiveMessageVersion(message, reason);
    message.content = String(content || "");
    if (Object.prototype.hasOwnProperty.call(patch, "judgment")) {
      const judgment = normalizeMessageJudgment(patch.judgment);
      if (judgment) {
        message.judgment = judgment;
      } else {
        delete message.judgment;
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, "trace")) {
      const trace = normalizeMessageTrace(patch.trace);
      if (trace.length) {
        message.trace = trace;
      } else {
        delete message.trace;
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, "status")) {
      const status = normalizeMessageStatus(patch.status);
      if (status) {
        message.status = status;
      } else {
        delete message.status;
      }
    }
    message.updatedAt = new Date().toISOString();
    conversation.updatedAt = message.updatedAt;
    persistConversations();
    return { conversation, message };
  }

  function truncateAfterMessage(userId, conversationId, messageId) {
    const conversation = findConversation(userId, conversationId);
    if (!conversation) return null;

    const index = conversation.messages.findIndex((message) => message.id === messageId);
    if (index === -1) return null;

    conversation.messages = conversation.messages.slice(0, index + 1);
    conversation.codexThreadId = null;
    conversation.updatedAt = new Date().toISOString();
    persistConversations();
    return conversation;
  }

  function deleteConversation(userId, id) {
    const before = state.conversations.length;
    state.conversations = state.conversations.filter(
      (conversation) => !(conversation.userId === userId && conversation.id === id)
    );
    if (state.conversations.length !== before) persistConversations();
    return state.conversations.length !== before;
  }

  function deleteUserData(userId, options = {}) {
    const user = findUserById(userId);
    if (!user) return null;

    const before = {
      conversations: state.conversations.length,
      sessions: state.sessions.length,
      feedback: state.feedback.length
    };

    state.conversations = state.conversations.filter((conversation) => conversation.userId !== userId);
    state.sessions = state.sessions.filter((session) => session.userId !== userId);
    state.feedback = state.feedback.filter((feedback) => feedback.userId !== userId);

    if (options.deactivate !== false) {
      user.active = false;
      user.name = `${user.email} (deleted)`;
      user.updatedAt = new Date().toISOString();
      persistUsers();
    }

    persistConversations();
    persistSessions();
    persistFeedback();
    recordEvent("user_data_deleted", userId, {
      conversations: before.conversations - state.conversations.length,
      sessions: before.sessions - state.sessions.length,
      feedback: before.feedback - state.feedback.length
    });

    return {
      user: publicUser(user),
      deleted: {
        conversations: before.conversations - state.conversations.length,
        sessions: before.sessions - state.sessions.length,
        feedback: before.feedback - state.feedback.length
      }
    };
  }

  function appendMessage(userId, conversationId, message) {
    const conversation = findConversation(userId, conversationId);
    if (!conversation) return null;

    const now = new Date().toISOString();
    const saved = {
      id: makeId("msg"),
      role: message.role,
      content: message.content,
      createdAt: now,
      attachments: normalizeAttachments(message.attachments)
    };
    const judgment = normalizeMessageJudgment(message.judgment);
    if (judgment) saved.judgment = judgment;
    const trace = normalizeMessageTrace(message.trace);
    if (trace.length) saved.trace = trace;
    const status = normalizeMessageStatus(message.status);
    if (status) saved.status = status;

    if (!saved.attachments.length) delete saved.attachments;

    conversation.messages.push(saved);
    conversation.updatedAt = now;
    if (message.role === "user" && conversation.messages.length === 1) {
      conversation.title = makeMessageTitle(saved);
    }

    persistConversations();
    return saved;
  }

  function exportUserData(userId) {
    const user = findUserById(userId);
    if (!user) return null;
    return {
      exportedAt: new Date().toISOString(),
      user: publicUser(user),
      conversations: state.conversations.filter((conversation) => conversation.userId === userId),
      feedback: state.feedback.filter((feedback) => feedback.userId === userId).map(publicFeedback),
      sessions: state.sessions
        .filter((session) => session.userId === userId)
        .map((session) => ({
          id: session.id,
          createdAt: session.createdAt,
          expiresAt: session.expiresAt
        }))
    };
  }

  function importConversation(userId, source = {}) {
    const rawConversation = source.conversation || source;
    const now = new Date().toISOString();
    const messages = normalizeImportedMessages(rawConversation.messages || []);
    const conversation = {
      id: makeId("cnv"),
      userId,
      title: sanitizeTitle(rawConversation.title || "가져온 대화"),
      codexThreadId: null,
      tags: normalizeTags(rawConversation.tags || []),
      pinned: Boolean(rawConversation.pinned),
      bookmarked: Boolean(rawConversation.bookmarked),
      preserved: Boolean(rawConversation.preserved),
      archived: false,
      importedFrom: String(rawConversation.id || "").slice(0, 100),
      createdAt: now,
      updatedAt: now,
      messages
    };

    state.conversations.push(conversation);
    persistConversations();
    recordEvent("conversation_imported", userId, {
      conversationId: conversation.id,
      messageCount: messages.length
    });
    return conversation;
  }

  function listCompanyDocuments() {
    return state.companyDocuments
      .slice()
      .sort((left, right) => Date.parse(right.updatedAt || right.createdAt || 0) - Date.parse(left.updatedAt || left.createdAt || 0))
      .map(summaryCompanyDocument);
  }

  function findCompanyDocument(id) {
    return state.companyDocuments.find((document) => document.id === id) || null;
  }

  function createCompanyDocument({ name, type = "text/plain", size = 0, content, uploadedBy = "" }) {
    const normalizedContent = normalizeCompanyDocumentContent(content);
    if (!normalizedContent) throw new Error("문서 내용이 비어 있습니다.");
    const cleanName = sanitizeCompanyDocumentName(name);
    const cleanType = String(type || "text/plain").slice(0, 120);
    const quality = assessCompanyDocumentQuality(normalizedContent, { name: cleanName, type: cleanType });
    if (quality.status === "garbled") {
      throw new Error(quality.warning || "문서 텍스트가 깨져서 저장하지 않았습니다.");
    }

    const now = new Date().toISOString();
    const document = {
      id: makeId("doc"),
      name: cleanName,
      type: cleanType,
      size: Number.isFinite(Number(size)) ? Number(size) : Buffer.byteLength(normalizedContent, "utf8"),
      content: normalizedContent,
      chunks: [],
      chunkVersion: COMPANY_DOCUMENT_CHUNK_VERSION,
      uploadedBy: String(uploadedBy || "").slice(0, 120),
      createdAt: now,
      updatedAt: now
    };
    document.chunks = buildCompanyDocumentChunks(document);

    state.companyDocuments.push(document);
    persistCompanyDocuments();
    return summaryCompanyDocument(document);
  }

  function deleteCompanyDocument(id) {
    const before = state.companyDocuments.length;
    state.companyDocuments = state.companyDocuments.filter((document) => document.id !== id);
    if (state.companyDocuments.length !== before) persistCompanyDocuments();
    return state.companyDocuments.length !== before;
  }

  function searchCompanyDocuments(query, options = {}) {
    const normalizedQuery = normalizeCompanyDocumentSearchQuery(query);
    const queryProfile = buildCompanyDocumentQueryProfile(normalizedQuery);
    if (!queryProfile.terms.length && !queryProfile.vector.size) return [];

    const limit = clampNumber(options.limit, 1, 60, 6);
    const chunkLimit = clampNumber(options.chunkLimit, 1, 40, 3);
    const maxChunkChars = clampNumber(options.maxChunkChars, 240, 1800, COMPANY_DOCUMENT_DEFAULT_CHUNK_CHARS);
    const snippetChars = clampNumber(options.snippetChars, 160, 1800, 900);
    const minScore = Number.isFinite(Number(options.minScore)) ? Number(options.minScore) : 1.5;
    const candidates = [];
    const corpus = buildCompanyDocumentSearchCorpus(maxChunkChars);
    const stats = buildCompanyDocumentCorpusStats(corpus, queryProfile.terms);

    for (const item of corpus) {
      const score = scoreCompanyDocumentChunk(item, queryProfile, stats);
      if (score.total < minScore) continue;
      candidates.push(formatCompanyDocumentSearchResult(item, score, queryProfile, snippetChars));
    }

    const results = [];
    const byDocument = new Map();
    for (const result of candidates.sort(sortCompanyDocumentSearchResults)) {
      const count = byDocument.get(result.id) || 0;
      if (count >= chunkLimit) continue;
      byDocument.set(result.id, count + 1);
      results.push(result);
      if (results.length >= limit) break;
    }

    return results;
  }

  function buildCompanyDocumentSearchCorpus(maxChunkChars) {
    const corpus = [];
    for (const document of state.companyDocuments) {
      if (assessCompanyDocumentQuality(document.content, document).status === "garbled") continue;
      const chunks = getCompanyDocumentChunks(document, maxChunkChars);
      chunks.forEach((chunk, index) => {
        corpus.push({
          document,
          summary: summaryCompanyDocument(document),
          chunk,
          chunkIndex: index,
          searchText: buildCompanyDocumentChunkSearchText(document, chunk),
          displayText: buildCompanyDocumentChunkDisplayText(chunk)
        });
      });
    }
    return corpus;
  }

  function getCompanyDocumentChunks(document, maxChunkChars) {
    if (Array.isArray(document.chunks) && document.chunkVersion === COMPANY_DOCUMENT_CHUNK_VERSION) {
      return document.chunks;
    }
    return buildCompanyDocumentChunks(document, { maxChars: maxChunkChars });
  }

  function setMessageFeedback(userId, conversationId, messageId, { rating, note = "" }) {
    const conversation = findConversation(userId, conversationId);
    if (!conversation) return null;

    const message = conversation.messages.find((item) => item.id === messageId);
    if (!message || message.role !== "assistant") return null;

    const normalizedRating = rating === "up" ? "up" : rating === "down" ? "down" : "";
    if (!normalizedRating) throw new Error("Feedback rating must be up or down.");

    const cleanNote = String(note || "").replace(/\s+/g, " ").trim().slice(0, 1000);
    if (normalizedRating === "down" && !cleanNote) {
      throw new Error("개선 필요 피드백에는 사유나 메모가 필요합니다.");
    }
    const now = new Date().toISOString();
    let feedback = state.feedback.find(
      (item) => item.userId === userId && item.conversationId === conversationId && item.messageId === messageId
    );

    if (!feedback) {
      feedback = {
        id: makeId("fbk"),
        userId,
        conversationId,
        messageId,
        rating: normalizedRating,
        note: cleanNote,
        createdAt: now,
        updatedAt: now
      };
      state.feedback.push(feedback);
    } else {
      feedback.rating = normalizedRating;
      feedback.note = cleanNote;
      feedback.updatedAt = now;
    }

    persistFeedback();
    return publicFeedback(feedback);
  }

  function listConversationFeedback(userId, conversationId) {
    return state.feedback
      .filter((item) => item.userId === userId && item.conversationId === conversationId)
      .map(publicFeedback);
  }

  function listFeedback(limit = 100) {
    return state.feedback
      .slice()
      .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
      .slice(0, limit)
      .map((feedback) => {
        const user = findUserById(feedback.userId);
        const conversation = state.conversations.find((item) => item.id === feedback.conversationId);
        const message = conversation?.messages.find((item) => item.id === feedback.messageId);
        return {
          ...publicFeedback(feedback),
          user: user ? publicUser(user) : null,
          conversation: conversation
            ? {
                id: conversation.id,
                title: conversation.title
              }
            : null,
          message: message
            ? {
                id: message.id,
                content: String(message.content || "").slice(0, 500)
              }
            : null
        };
      });
  }

  function recordEvent(type, userId = "", meta = {}) {
    const event = {
      id: makeId("evt"),
      type: String(type || "event").slice(0, 80),
      userId: String(userId || ""),
      meta: safeMeta(meta),
      createdAt: new Date().toISOString()
    };
    state.auditEvents.push(event);
    if (state.auditEvents.length > 5000) state.auditEvents = state.auditEvents.slice(-5000);
    persistAuditEvents();
    return event;
  }

  function getAdminStats() {
    const conversations = state.conversations;
    const messages = conversations.flatMap((conversation) => conversation.messages || []);
    const assistantMessages = messages.filter((message) => message.role === "assistant");
    const userMessages = messages.filter((message) => message.role === "user");
    const feedbackCount = state.feedback.length;
    const turnStarted = state.auditEvents.filter((event) => event.type === "turn_started").length;
    const turnCompleted = state.auditEvents.filter((event) => event.type === "turn_completed").length;
    const turnStopped = state.auditEvents.filter((event) => event.type === "turn_stopped").length;
    const turnFailed = state.auditEvents.filter((event) => event.type === "turn_failed").length;
    const activeUsers = new Set(conversations.map((conversation) => conversation.userId)).size;
    const preserved = conversations.filter((conversation) => conversation.preserved).length;
    const bookmarked = conversations.filter((conversation) => conversation.bookmarked).length;
    const pinned = conversations.filter((conversation) => conversation.pinned).length;
    const companyDocumentCharacters = state.companyDocuments.reduce(
      (sum, document) => sum + String(document.content || "").length,
      0
    );

    return {
      users: {
        total: state.users.length,
        active: state.users.filter((user) => user.active).length,
        conversationAuthors: activeUsers
      },
      conversations: {
        total: conversations.length,
        pinned,
        bookmarked,
        preserved,
        archived: conversations.filter((conversation) => conversation.archived).length
      },
      messages: {
        total: messages.length,
        user: userMessages.length,
        assistant: assistantMessages.length
      },
      feedback: {
        total: feedbackCount,
        up: state.feedback.filter((feedback) => feedback.rating === "up").length,
        down: state.feedback.filter((feedback) => feedback.rating === "down").length,
        rate: assistantMessages.length ? Number((feedbackCount / assistantMessages.length).toFixed(3)) : 0
      },
      turns: {
        started: turnStarted,
        completed: turnCompleted,
        stopped: turnStopped,
        failed: turnFailed,
        stopRate: turnStarted ? Number((turnStopped / turnStarted).toFixed(3)) : 0,
        failureRate: turnStarted ? Number((turnFailed / turnStarted).toFixed(3)) : 0
      },
      companyDocuments: {
        total: state.companyDocuments.length,
        characters: companyDocumentCharacters
      },
      updatedAt: new Date().toISOString()
    };
  }

  return {
    listUsers,
    userCount,
    findUserById,
    findUserByEmail,
    createUser,
    updateUser,
    createSession,
    findSession,
    deleteSession,
    deleteSessionsForUser,
    listConversations,
    searchConversations,
    findConversation,
    createConversation,
    updateConversation,
    updateMessage,
    replaceMessageContent,
    truncateAfterMessage,
    deleteConversation,
    deleteUserData,
    appendMessage,
    exportUserData,
    importConversation,
    listCompanyDocuments,
    findCompanyDocument,
    createCompanyDocument,
    deleteCompanyDocument,
    searchCompanyDocuments,
    setMessageFeedback,
    listConversationFeedback,
    listFeedback,
    recordEvent,
    getAdminStats
  };
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Failed to read ${filePath}: ${error.message}`);
  }
}

function writeJson(filePath, value) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
  ensurePrivateFile(filePath);
}

function ensurePrivateDirectory(dirPath) {
  try {
    fs.chmodSync(dirPath, 0o700);
  } catch {
    // Best-effort hardening for platforms/filesystems that support POSIX modes.
  }
}

function ensurePrivateFile(filePath) {
  try {
    if (fs.existsSync(filePath)) fs.chmodSync(filePath, 0o600);
  } catch {
    // Best-effort hardening for platforms/filesystems that support POSIX modes.
  }
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function publicFeedback(feedback) {
  return {
    id: feedback.id,
    conversationId: feedback.conversationId,
    messageId: feedback.messageId,
    rating: feedback.rating,
    note: feedback.note,
    createdAt: feedback.createdAt,
    updatedAt: feedback.updatedAt
  };
}

function summaryConversation(conversation) {
  const lastMessage = conversation.messages[conversation.messages.length - 1] || null;
  return {
    id: conversation.id,
    title: conversation.title,
    tags: normalizeTags(conversation.tags || []),
    pinned: Boolean(conversation.pinned),
    bookmarked: Boolean(conversation.bookmarked),
    preserved: Boolean(conversation.preserved),
    archived: Boolean(conversation.archived),
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    messageCount: Array.isArray(conversation.messages) ? conversation.messages.length : 0,
    lastMessage: messagePreview(lastMessage)
  };
}

function searchConversation(conversation, filters) {
  if (!conversationMatchesFilters(conversation, filters)) return null;

  const normalizedQuery = filters.query;
  if (!normalizedQuery) {
    return {
      ...summaryConversation(conversation),
      snippet: summarizeSearchMatch(conversation, "필터 일치")
    };
  }

  const explicitTags = normalizeTags(conversation.tags || []);
  const tagText = explicitTags.join(" ");
  const tagIndex = tagText.toLowerCase().indexOf(normalizedQuery);
  if (tagIndex !== -1) {
    return {
      ...summaryConversation(conversation),
      snippet: makeSnippet(tagText, tagIndex, normalizedQuery.length),
      matchedTag: true
    };
  }

  const titleIndex = String(conversation.title || "").toLowerCase().indexOf(normalizedQuery);
  if (titleIndex !== -1) {
    return {
      ...summaryConversation(conversation),
      snippet: makeSnippet(conversation.title, titleIndex, normalizedQuery.length)
    };
  }

  for (const message of conversation.messages) {
    const content = String(message.content || "");
    const index = content.toLowerCase().indexOf(normalizedQuery);
    if (index !== -1) {
      return {
        ...summaryConversation(conversation),
        snippet: makeSnippet(content, index, normalizedQuery.length),
        matchedRole: message.role
      };
    }

    for (const attachment of message.attachments || []) {
      const attachmentText = `${attachment.name}\n${attachment.content || ""}`;
      const attachmentIndex = attachmentText.toLowerCase().indexOf(normalizedQuery);
      if (attachmentIndex === -1) continue;

      return {
        ...summaryConversation(conversation),
        snippet: makeSnippet(attachmentText, attachmentIndex, normalizedQuery.length),
        matchedRole: message.role,
        matchedAttachment: attachment.name
      };
    }
  }

  return null;
}

function summarizeSearchMatch(conversation, fallback) {
  const lastMessage = conversation.messages?.[conversation.messages.length - 1] || null;
  return messagePreview(lastMessage) || fallback;
}

function normalizeSearchQuery(query) {
  return String(query || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);
}

function normalizeConversationFilters(filters = {}) {
  const query = normalizeSearchQuery(filters.query ?? filters.q ?? "");
  return {
    query,
    tags: normalizeTags(filters.tags),
    dateFrom: normalizeDateBoundary(filters.dateFrom || filters.from || ""),
    dateTo: normalizeDateBoundary(filters.dateTo || filters.to || "", true),
    pinned: normalizeOptionalBoolean(filters.pinned),
    bookmarked: normalizeOptionalBoolean(filters.bookmarked),
    preserved: normalizeOptionalBoolean(filters.preserved),
    archived: normalizeOptionalBoolean(filters.archived)
  };
}

function hasConversationFilter(filters) {
  return Boolean(
    filters.tags.length ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.pinned !== null ||
      filters.bookmarked !== null ||
      filters.preserved !== null ||
      filters.archived !== null
  );
}

function conversationMatchesFilters(conversation, filters = {}) {
  const createdAt = Date.parse(conversation.createdAt || "");
  const updatedAt = Date.parse(conversation.updatedAt || "");
  const matchDate = Number.isFinite(updatedAt) ? updatedAt : createdAt;

  if (filters.dateFrom && Number.isFinite(matchDate) && matchDate < Date.parse(filters.dateFrom)) return false;
  if (filters.dateTo && Number.isFinite(matchDate) && matchDate > Date.parse(filters.dateTo)) return false;
  if (filters.pinned !== null && Boolean(conversation.pinned) !== filters.pinned) return false;
  if (filters.bookmarked !== null && Boolean(conversation.bookmarked) !== filters.bookmarked) return false;
  if (filters.preserved !== null && Boolean(conversation.preserved) !== filters.preserved) return false;
  if (filters.archived !== null && Boolean(conversation.archived) !== filters.archived) return false;

  if (filters.tags.length) {
    const conversationTags = new Set(normalizeTags(conversation.tags || []));
    const hasTag = filters.tags.some((tag) => conversationTags.has(tag));
    if (!hasTag) return false;
  }

  return true;
}

function normalizeDateBoundary(value, endOfDay = false) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const suffix = endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? "T23:59:59.999Z" : "";
  const date = new Date(suffix ? `${raw}${suffix}` : raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

function normalizeOptionalBoolean(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "boolean") return value;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  if (["1", "true", "yes", "y", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "n", "off"].includes(normalized)) return false;
  return null;
}

function normalizeTags(tags) {
  const rawTags = Array.isArray(tags) ? tags : String(tags || "").split(",");
  return rawTags
    .map((tag) => String(tag || "").replace(/\s+/g, " ").trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 12)
    .filter((tag, index, list) => list.indexOf(tag) === index);
}

function archiveMessageVersion(message, reason) {
  const content = String(message.content || "");
  if (!content && !message.attachments?.length) return;
  const versions = Array.isArray(message.versions) ? message.versions : [];
  const archived = {
    id: makeId("ver"),
    content,
    attachments: normalizeAttachments(message.attachments || []),
    reason: String(reason || "edit").slice(0, 80),
    createdAt: new Date().toISOString()
  };
  const judgment = normalizeMessageJudgment(message.judgment);
  if (judgment) archived.judgment = judgment;
  const trace = normalizeMessageTrace(message.trace);
  if (trace.length) archived.trace = trace;
  const status = normalizeMessageStatus(message.status);
  if (status) archived.status = status;
  versions.push(archived);
  message.versions = versions.slice(-10);
}

function normalizeImportedMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.slice(0, 250).map((message) => {
    const role = message?.role === "assistant" ? "assistant" : "user";
    const content = String(message?.content || "").slice(0, 120000);
    const attachments = normalizeAttachments(message?.attachments || []);
    const versions = normalizeImportedVersions(message?.versions || []);
    const saved = {
      id: makeId("msg"),
      role,
      content,
      createdAt: normalizeIsoDate(message?.createdAt) || new Date().toISOString()
    };
    if (message?.updatedAt) saved.updatedAt = normalizeIsoDate(message.updatedAt) || saved.createdAt;
    if (attachments.length) saved.attachments = attachments;
    if (versions.length) saved.versions = versions;
    const judgment = normalizeMessageJudgment(message?.judgment);
    if (judgment) saved.judgment = judgment;
    const trace = normalizeMessageTrace(message?.trace);
    if (trace.length) saved.trace = trace;
    const status = normalizeMessageStatus(message?.status);
    if (status) saved.status = status;
    return saved;
  });
}

function normalizeImportedVersions(versions) {
  if (!Array.isArray(versions)) return [];
  return versions.slice(-10).map((version) => {
    const saved = {
      id: makeId("ver"),
      content: String(version?.content || "").slice(0, 120000),
      attachments: normalizeAttachments(version?.attachments || []),
      reason: String(version?.reason || "imported").slice(0, 80),
      createdAt: normalizeIsoDate(version?.createdAt) || new Date().toISOString()
    };
    const judgment = normalizeMessageJudgment(version?.judgment);
    if (judgment) saved.judgment = judgment;
    const trace = normalizeMessageTrace(version?.trace);
    if (trace.length) saved.trace = trace;
    const status = normalizeMessageStatus(version?.status);
    if (status) saved.status = status;
    return saved;
  });
}

function normalizeMessageStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  return ["running", "done", "error"].includes(status) ? status : "";
}

function normalizeMessageJudgment(value) {
  if (!value || typeof value !== "object") return null;
  const summary = String(value.summary || "").replace(/\s+/g, " ").trim().slice(0, 700);
  const items = Array.isArray(value.items)
    ? value.items
        .map((item) => String(item || "").replace(/\s+/g, " ").trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, 8)
    : [];
  if (!summary && !items.length) return null;
  const judgment = {};
  if (summary) judgment.summary = summary;
  if (items.length) judgment.items = items;
  judgment.createdAt = normalizeIsoDate(value.createdAt) || new Date().toISOString();
  return judgment;
}

function normalizeMessageTrace(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      const title = String(item?.title || "").replace(/\s+/g, " ").trim().slice(0, 120);
      if (!title) return null;
      const detail = String(item?.detail || "").replace(/\s+/g, " ").trim().slice(0, 360);
      const items = Array.isArray(item?.items)
        ? item.items
            .map((value) => String(value || "").replace(/\s+/g, " ").trim().slice(0, 240))
            .filter(Boolean)
            .slice(0, 8)
        : [];
      const status = ["running", "done", "error"].includes(item?.status) ? item.status : "done";
      return {
        id: String(item?.id || `trace_${index + 1}`).slice(0, 80),
        title,
        ...(detail ? { detail } : {}),
        ...(items.length ? { items } : {}),
        status,
        createdAt: normalizeIsoDate(item?.createdAt) || new Date().toISOString()
      };
    })
    .filter(Boolean)
    .slice(0, 30);
}

function normalizeIsoDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

function safeMeta(meta) {
  const output = {};
  for (const [key, value] of Object.entries(meta || {}).slice(0, 20)) {
    if (value === undefined) continue;
    if (typeof value === "string") output[key] = value.slice(0, 500);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) output[key] = value;
    else {
      try {
        output[key] = JSON.stringify(value).slice(0, 500);
      } catch {
        output[key] = String(value).slice(0, 500);
      }
    }
  }
  return output;
}

function sortConversations(left, right) {
  const pinnedDelta = Number(Boolean(right.pinned)) - Number(Boolean(left.pinned));
  if (pinnedDelta) return pinnedDelta;
  const preservedDelta = Number(Boolean(right.preserved)) - Number(Boolean(left.preserved));
  if (preservedDelta) return preservedDelta;
  return Date.parse(right.updatedAt || 0) - Date.parse(left.updatedAt || 0);
}

function makeSnippet(text, index, length) {
  const source = String(text || "").replace(/\s+/g, " ").trim();
  const start = Math.max(0, index - 45);
  const end = Math.min(source.length, index + length + 75);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < source.length ? "..." : "";
  return `${prefix}${source.slice(start, end)}${suffix}`;
}

function sanitizeTitle(title) {
  const clean = String(title || "").replace(/\s+/g, " ").trim();
  return clean.slice(0, 80) || "새 대화";
}

function makeTitle(content) {
  return sanitizeTitle(content).slice(0, 48);
}

function messagePreview(message) {
  if (!message) return "";
  const content = String(message.content || "").trim();
  if (content) return content.slice(0, 120);
  const attachments = Array.isArray(message.attachments) ? message.attachments : [];
  return attachments.length ? `첨부: ${attachments.map((attachment) => attachment.name).join(", ").slice(0, 110)}` : "";
}

function makeMessageTitle(message) {
  if (String(message.content || "").trim()) return makeTitle(message.content);
  const firstAttachment = Array.isArray(message.attachments) ? message.attachments[0] : null;
  return firstAttachment ? makeTitle(`첨부: ${firstAttachment.name}`) : "새 대화";
}

function normalizeAttachments(attachments) {
  if (!Array.isArray(attachments)) return [];
  return attachments
    .map((attachment) => ({
      name: String(attachment.name || "attachment").slice(0, 160),
      type: String(attachment.type || "text/plain").slice(0, 120),
      size: Number.isFinite(Number(attachment.size)) ? Number(attachment.size) : String(attachment.content || "").length,
      content: String(attachment.content || ""),
      previewUrl: String(attachment.previewUrl || "")
    }))
    .filter((attachment) => attachment.content);
}

function summaryCompanyDocument(document) {
  const content = String(document.content || "");
  const chunks = Array.isArray(document.chunks) ? document.chunks : [];
  const quality = assessCompanyDocumentQuality(content, document);
  return {
    id: document.id,
    name: document.name,
    type: document.type,
    size: Number(document.size) || Buffer.byteLength(content, "utf8"),
    contentLength: content.length,
    chunkCount: chunks.length,
    chunkTypes: [...new Set(chunks.map((chunk) => chunk.kind).filter(Boolean))],
    uploadedBy: document.uploadedBy || "",
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    extractionQuality: quality,
    preview: makeCompanyDocumentPreview(content)
  };
}

function sanitizeCompanyDocumentName(name) {
  return String(name || "company-document.txt")
    .replace(/[\r\n]/g, " ")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160) || "company-document.txt";
}

function normalizeCompanyDocumentContent(content) {
  return String(content || "")
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F]+/g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/ +/g, " ").replace(/\t+/g, "\t").trim())
    .join("\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function makeCompanyDocumentPreview(content) {
  return String(content || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function assessCompanyDocumentQuality(content, document = {}) {
  const text = String(content || "");
  const length = text.length || 1;
  const replacementCount = (text.match(/\uFFFD|�/g) || []).length;
  const visibleText = text.replace(/\s+/g, "");
  const readableCount = (visibleText.match(/[0-9A-Za-z가-힣]/g) || []).length;
  const replacementRatio = replacementCount / length;
  const readableRatio = readableCount / Math.max(1, visibleText.length);
  const isPdf = /\.pdf$/i.test(String(document.name || "")) || String(document.type || "").toLowerCase().includes("pdf");

  if (isPdf && replacementCount >= 8 && replacementRatio > 0.04) {
    return {
      status: "garbled",
      warning: "PDF 텍스트가 깨져 검색에서 제외됩니다. 텍스트 PDF/OCR PDF로 다시 업로드해 주세요."
    };
  }

  if (isPdf && visibleText.length >= 80 && readableRatio < 0.2) {
    return {
      status: "garbled",
      warning: "PDF에서 읽을 수 있는 텍스트가 거의 없습니다. 스캔본이면 OCR 후 다시 업로드해 주세요."
    };
  }

  return { status: "ok", warning: "" };
}

function normalizeCompanyDocumentSearchQuery(query) {
  return String(query || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 160);
}

function buildCompanyDocumentQueryProfile(query) {
  const normalized = normalizeCompanyDocumentSearchQuery(query);
  const terms = expandCompanyDocumentQueryTerms(tokenizeCompanyDocumentQuery(normalized));
  const phrase = normalizeSearchableText(normalized);
  return {
    raw: String(query || ""),
    normalized,
    phrase,
    compactPhrase: phrase.replace(/\s+/g, ""),
    terms,
    vector: buildCompanyDocumentVector(normalized)
  };
}

function tokenizeCompanyDocumentQuery(query) {
  const words = String(query || "").match(/[0-9a-zA-Z가-힣]+/g) || [];
  const tokens = new Set();

  for (const word of words) {
    const normalized = word.toLowerCase();
    if (!isUsefulCompanyDocumentToken(normalized)) continue;
    tokens.add(normalized);

    if (/[가-힣]/.test(normalized) && normalized.length >= 3) {
      const maxNgram = Math.min(4, normalized.length);
      for (let size = 2; size <= maxNgram; size += 1) {
        for (let index = 0; index <= normalized.length - size; index += 1) {
          const token = normalized.slice(index, index + size);
          if (isUsefulCompanyDocumentToken(token)) tokens.add(token);
        }
      }
    }
  }

  return [...tokens].slice(0, 80);
}

function expandCompanyDocumentQueryTerms(terms) {
  const expanded = new Set(terms);
  for (const term of terms) {
    for (const synonym of COMPANY_DOCUMENT_SYNONYMS[term] || []) {
      if (isUsefulCompanyDocumentToken(synonym)) expanded.add(synonym);
    }
  }
  return [...expanded].slice(0, 120);
}

function isUsefulCompanyDocumentToken(token) {
  if (!token) return false;
  if (/^\d+$/.test(token)) return token.length >= 1;
  if (token.length < 2) return false;
  return !COMPANY_DOCUMENT_STOP_WORDS.has(token);
}

const COMPANY_DOCUMENT_STOP_WORDS = new Set([
  "그",
  "및",
  "등",
  "좀",
  "내",
  "나",
  "저",
  "우리",
  "회사",
  "우리회사",
  "관련",
  "내용",
  "문서",
  "자료",
  "질문",
  "답변",
  "알려줘",
  "알려",
  "찾아줘",
  "찾아",
  "어떻게",
  "무엇",
  "뭐야",
  "뭔가요",
  "인가요",
  "있나요",
  "되나요",
  "가능",
  "가능한가요",
  "please",
  "about",
  "with",
  "from",
  "what",
  "when",
  "where",
  "how",
  "the",
  "and",
  "for"
]);

const COMPANY_DOCUMENT_SYNONYMS = Object.freeze({
  휴가: ["연차", "유급휴가", "휴무"],
  휴가일수: ["연차", "유급휴가", "일수"],
  일수: ["일", "기간"],
  책: ["도서", "서적"],
  도서: ["책", "서적"],
  대여: ["대출", "반납"],
  대출: ["대여", "반납"],
  추천: ["권장", "입문", "관련"],
  위치: ["소장", "장소"],
  available: ["가능", "대여", "대출"],
  book: ["도서", "책"]
});

const COMPANY_DOCUMENT_CHUNK_VERSION = 3;
const COMPANY_DOCUMENT_DEFAULT_CHUNK_CHARS = 700;
const COMPANY_DOCUMENT_MIN_CHUNK_CHARS = 180;
const COMPANY_DOCUMENT_VECTOR_DIMENSIONS = 128;

function buildCompanyDocumentChunks(document, options = {}) {
  const maxChars = clampNumber(options.maxChars, 240, 1800, COMPANY_DOCUMENT_DEFAULT_CHUNK_CHARS);
  const source = {
    name: sanitizeCompanyDocumentName(document?.name || "company-document.txt"),
    type: String(document?.type || "text/plain"),
    content: normalizeCompanyDocumentContent(document?.content || "")
  };

  const tableChunks = isCompanyDocumentTableLike(source) ? buildCompanyDocumentTableChunks(source) : [];
  const chunks = tableChunks.length ? tableChunks : buildCompanyDocumentTextChunks(source, maxChars);
  return chunks.map((chunk, index) => ({
    id: makeId("chk"),
    index,
    ...chunk,
    text: String(chunk.text || "").slice(0, 4000),
    path: Array.isArray(chunk.path) ? chunk.path.map((item) => String(item || "").slice(0, 120)).filter(Boolean) : [],
    title: String(chunk.title || "").slice(0, 160),
    fields: normalizeCompanyDocumentFields(chunk.fields || {})
  }));
}

function isCompanyDocumentTableLike(document) {
  const extension = path.extname(String(document.name || "").toLowerCase());
  const mimeType = String(document.type || "").toLowerCase();
  if ([".csv", ".xlsx"].includes(extension)) return true;
  if (mimeType.includes("spreadsheet") || mimeType.includes("csv")) return true;

  const lines = String(document.content || "").split(/\n/).slice(0, 20).filter((line) => line.trim());
  if (lines.length < 2) return false;
  const tableishLines = lines.filter((line) => parseCompanyDocumentTableRow(line).length >= 2).length;
  return tableishLines >= Math.min(4, lines.length);
}

function buildCompanyDocumentTableChunks(document) {
  const sheets = splitCompanyDocumentSheets(document.content);
  const chunks = [];

  for (const sheet of sheets) {
    const rows = sheet.rows
      .map((row) => ({ ...row, cells: row.cells.map((cell) => cell.trim()) }))
      .filter((row) => row.cells.some(Boolean));
    if (!rows.length) continue;

    const hasHeader = rows.length > 1 && looksLikeCompanyDocumentHeaderRow(rows[0].cells, rows[1].cells);
    const headers = hasHeader ? rows[0].cells : [];
    const dataRows = hasHeader ? rows.slice(1) : rows;

    dataRows.forEach((row, rowIndex) => {
      const fields = {};
      row.cells.forEach((cell, cellIndex) => {
        if (!cell) return;
        const key = sanitizeCompanyDocumentFieldName(headers[cellIndex] || `열 ${cellIndex + 1}`);
        if (key) fields[key] = cell;
      });

      const title = inferCompanyDocumentRowTitle(fields, row.cells) || `행 ${rowIndex + 1}`;
      const pathParts = [sheet.name].filter(Boolean);
      chunks.push({
        kind: "row",
        title,
        path: pathParts,
        rowNumber: rowIndex + 1,
        fields,
        text: formatCompanyDocumentRowText({ title, fields, rowNumber: rowIndex + 1, sheetName: sheet.name })
      });
    });
  }

  return chunks;
}

function splitCompanyDocumentSheets(content) {
  const sheets = [];
  let current = { name: "", rows: [] };

  for (const line of String(content || "").split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const sheetMatch = trimmed.match(/^시트\s*[:：]\s*(.+)$/i);
    if (sheetMatch) {
      if (current.rows.length) sheets.push(current);
      current = { name: sheetMatch[1].trim(), rows: [] };
      continue;
    }

    const cells = parseCompanyDocumentTableRow(trimmed);
    if (cells.length >= 2) current.rows.push({ line: trimmed, cells });
  }

  if (current.rows.length) sheets.push(current);
  return sheets.length ? sheets : [{ name: "", rows: [] }];
}

function parseCompanyDocumentTableRow(line) {
  const value = String(line || "").trim();
  if (!value) return [];
  if (value.includes("\t")) return value.split("\t").map((cell) => cell.trim());
  if (value.includes("|") && value.split("|").filter((cell) => cell.trim()).length >= 2) {
    return value.split("|").map((cell) => cell.trim()).filter(Boolean);
  }
  if (!value.includes(",")) return [];
  return parseCompanyDocumentCsvRow(value);
}

function parseCompanyDocumentCsvRow(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "\"" && line[index + 1] === "\"") {
      current += "\"";
      index += 1;
      continue;
    }
    if (char === "\"") {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }

  cells.push(current.trim());
  return cells;
}

function looksLikeCompanyDocumentHeaderRow(firstRow, secondRow) {
  if (!Array.isArray(firstRow) || firstRow.length < 2) return false;
  const joined = firstRow.join(" ").toLowerCase();
  if (/(도서|책|제목|저자|출판|분류|위치|상태|수량|코드|id|name|title|author|category|status|location)/i.test(joined)) return true;
  if (firstRow.some((cell) => !cell || cell.length > 40)) return false;
  if (new Set(firstRow.map((cell) => cell.toLowerCase())).size !== firstRow.length) return false;
  const numericFirst = firstRow.filter((cell) => /^-?\d+(?:\.\d+)?$/.test(cell)).length;
  const numericSecond = (secondRow || []).filter((cell) => /^-?\d+(?:\.\d+)?$/.test(cell)).length;
  return numericFirst === 0 && numericSecond > 0;
}

function sanitizeCompanyDocumentFieldName(value) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, 80);
}

function normalizeCompanyDocumentFields(fields) {
  const output = {};
  for (const [key, value] of Object.entries(fields || {}).slice(0, 80)) {
    const cleanKey = sanitizeCompanyDocumentFieldName(key);
    const cleanValue = String(value || "").replace(/\s+/g, " ").trim().slice(0, 500);
    if (cleanKey && cleanValue) output[cleanKey] = cleanValue;
  }
  return output;
}

function inferCompanyDocumentRowTitle(fields, cells) {
  const preferredKeys = ["도서명", "책제목", "제목", "이름", "명칭", "title", "name", "도서", "서명"];
  const entries = Object.entries(fields || {});
  for (const key of preferredKeys) {
    const target = normalizeSearchableText(key).replace(/\s+/g, "");
    const found = entries.find(([field]) => normalizeSearchableText(field).replace(/\s+/g, "").includes(target));
    if (found?.[1]) return found[1];
  }
  return (cells || []).find((cell) => String(cell || "").trim()) || "";
}

function formatCompanyDocumentRowText({ title, fields, rowNumber, sheetName }) {
  const lines = [];
  if (sheetName) lines.push(`시트: ${sheetName}`);
  lines.push(`행: ${rowNumber}`);
  if (title) lines.push(`항목: ${title}`);
  for (const [key, value] of Object.entries(fields || {})) lines.push(`${key}: ${value}`);
  return lines.join("\n");
}

function buildCompanyDocumentTextChunks(document, maxChars) {
  const sections = splitCompanyDocumentSections(document.content);
  const chunks = [];
  for (const section of sections) chunks.push(...splitCompanyDocumentSection(section, maxChars));
  if (chunks.length) return chunks;
  return splitCompanyDocumentSection({ title: document.name, path: [document.name], lines: [document.content].filter(Boolean) }, maxChars);
}

function splitCompanyDocumentSections(content) {
  const sections = [];
  let pathParts = [];
  let current = { title: "", path: [], lines: [] };

  function flush() {
    if (!current.lines.some((line) => line.trim())) return;
    sections.push({
      title: current.title || pathParts[pathParts.length - 1] || "",
      path: current.path.length ? current.path : pathParts.filter(Boolean),
      lines: [...current.lines]
    });
  }

  for (const rawLine of String(content || "").split(/\n/)) {
    const line = rawLine.trim();
    const heading = parseCompanyDocumentHeading(line);
    if (heading) {
      flush();
      pathParts = [...pathParts.slice(0, Math.max(0, heading.level - 1)), heading.title];
      current = { title: heading.title, path: pathParts.filter(Boolean), lines: [line] };
      continue;
    }
    current.lines.push(rawLine);
  }

  flush();
  return sections;
}

function parseCompanyDocumentHeading(line) {
  if (!line) return null;
  const markdown = line.match(/^(#{1,6})\s+(.+)$/);
  if (markdown) return { level: markdown[1].length, title: markdown[2].trim() };

  const regulation = line.match(/^(제\s*\d+\s*(?:장|절|관|조|항))(?:\s*[.)]?\s*|\s*)(.*)$/);
  if (regulation) {
    const marker = regulation[1].replace(/\s+/g, "");
    const suffix = regulation[2].trim();
    const level = marker.endsWith("장") ? 1 : marker.endsWith("절") || marker.endsWith("관") ? 2 : marker.endsWith("조") ? 3 : 4;
    return { level, title: `${marker}${suffix ? ` ${suffix}` : ""}` };
  }

  const numbered = line.match(/^(\d+(?:\.\d+){1,4})[.)]?\s+(.{2,120})$/);
  if (numbered) return { level: Math.min(6, numbered[1].split(".").length), title: `${numbered[1]} ${numbered[2].trim()}` };
  return null;
}

function splitCompanyDocumentSection(section, maxChars) {
  const content = section.lines.join("\n").trim();
  if (!content) return [];
  return splitCompanyDocumentLongText(content, maxChars).map((piece, index) => ({
    kind: "section",
    title: section.title || "",
    path: section.path || [],
    part: index + 1,
    text: piece
  }));
}

function splitCompanyDocumentLongText(content, maxChars) {
  const paragraphs = String(content || "")
    .split(/\n{2,}|\n(?=\s*(?:[-*]|\d+[.)]|제\s*\d+\s*(?:항|호)|[가-힣]\.))/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunks = [];
  let current = "";

  for (const paragraph of paragraphs.length ? paragraphs : [content]) {
    if (paragraph.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      chunks.push(...splitCompanyDocumentByLength(paragraph, maxChars));
      continue;
    }

    const next = current ? `${current}\n\n${paragraph}` : paragraph;
    if (next.length > maxChars && current.length >= COMPANY_DOCUMENT_MIN_CHUNK_CHARS) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = next;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function splitCompanyDocumentByLength(text, maxChars) {
  const chunks = [];
  const sentences = String(text || "").split(/(?<=[.!?。！？])\s+|\n+/).filter(Boolean);
  let current = "";

  for (const sentence of sentences.length ? sentences : [text]) {
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let index = 0; index < sentence.length; index += maxChars) chunks.push(sentence.slice(index, index + maxChars));
      continue;
    }
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length > maxChars && current) {
      chunks.push(current);
      current = sentence;
    } else {
      current = next;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function buildCompanyDocumentChunkSearchText(document, chunk) {
  const fieldText = Object.entries(chunk.fields || {}).map(([key, value]) => `${key} ${value}`).join(" ");
  return [document.name, chunk.kind, chunk.title, ...(chunk.path || []), chunk.text, fieldText].filter(Boolean).join("\n");
}

function buildCompanyDocumentChunkDisplayText(chunk) {
  if (chunk.kind === "row") return chunk.text;
  const pathText = (chunk.path || []).join(" > ");
  return [pathText && `위치: ${pathText}`, chunk.text].filter(Boolean).join("\n");
}

function buildCompanyDocumentCorpusStats(corpus, queryTerms) {
  const documentFrequency = new Map();
  let totalLength = 0;

  for (const item of corpus) {
    item.tokenCounts = countCompanyDocumentTerms(item.searchText);
    item.vector = buildCompanyDocumentVector(item.searchText);
    item.termLength = [...item.tokenCounts.values()].reduce((sum, count) => sum + count, 0) || 1;
    totalLength += item.termLength;

    for (const term of new Set(queryTerms)) {
      if (item.tokenCounts.has(term)) documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
    }
  }

  return {
    totalDocuments: Math.max(1, corpus.length),
    averageLength: corpus.length ? totalLength / corpus.length : 1,
    documentFrequency
  };
}

function scoreCompanyDocumentChunk(item, queryProfile, stats) {
  const exact = scoreCompanyDocumentExactMatches(item, queryProfile);
  const keyword = scoreCompanyDocumentBm25(item, queryProfile, stats);
  const vector = cosineCompanyDocumentVectors(queryProfile.vector, item.vector) * 18;
  const field = scoreCompanyDocumentFields(item.chunk, queryProfile);
  const structure = scoreCompanyDocumentStructure(item.chunk, queryProfile);
  const total = exact + keyword + vector + field + structure;
  const matchTypes = [];
  if (exact >= 4) matchTypes.push("exact");
  if (keyword >= 1) matchTypes.push("keyword");
  if (vector >= 3) matchTypes.push("vector");
  if (field >= 2) matchTypes.push("field");
  if (structure > 0) matchTypes.push(item.chunk.kind || "structured");

  return {
    total: Number(total.toFixed(3)),
    exact: Number(exact.toFixed(3)),
    keyword: Number(keyword.toFixed(3)),
    vector: Number(vector.toFixed(3)),
    field: Number(field.toFixed(3)),
    structure: Number(structure.toFixed(3)),
    matchTypes
  };
}

function scoreCompanyDocumentExactMatches(item, queryProfile) {
  const normalized = normalizeSearchableText(item.searchText);
  const compact = normalized.replace(/\s+/g, "");
  const titleText = normalizeSearchableText([item.document.name, item.chunk.title, ...(item.chunk.path || [])].join(" "));
  let score = 0;

  if (queryProfile.compactPhrase.length >= 3 && compact.includes(queryProfile.compactPhrase)) score += 16;
  for (const term of queryProfile.terms) {
    const titleMatches = countOccurrences(titleText, term);
    const bodyMatches = countOccurrences(normalized, term);
    const boost = term.length >= 4 ? 2.4 : term.length >= 3 ? 1.7 : 1;
    score += Math.min(3, titleMatches) * 4.5 * boost;
    score += Math.min(8, bodyMatches) * 1.2 * boost;
  }

  return score;
}

function scoreCompanyDocumentBm25(item, queryProfile, stats) {
  const k1 = 1.2;
  const b = 0.75;
  let score = 0;

  for (const term of queryProfile.terms) {
    const tf = item.tokenCounts.get(term) || 0;
    if (!tf) continue;
    const df = stats.documentFrequency.get(term) || 0;
    const idf = Math.log(1 + (stats.totalDocuments - df + 0.5) / (df + 0.5));
    const denominator = tf + k1 * (1 - b + b * (item.termLength / Math.max(1, stats.averageLength)));
    score += idf * ((tf * (k1 + 1)) / denominator);
  }

  return score * 3.4;
}

function scoreCompanyDocumentFields(chunk, queryProfile) {
  if (!chunk.fields || !Object.keys(chunk.fields).length) return 0;
  let score = 0;
  for (const [key, value] of Object.entries(chunk.fields)) {
    const keyText = normalizeSearchableText(key);
    const valueText = normalizeSearchableText(value);
    for (const term of queryProfile.terms) {
      if (keyText.includes(term)) score += 0.8;
      if (valueText.includes(term)) score += 2.8;
    }
  }
  return Math.min(18, score);
}

function scoreCompanyDocumentStructure(chunk, queryProfile) {
  let score = 0;
  const title = normalizeSearchableText([chunk.title, ...(chunk.path || [])].join(" "));
  for (const term of queryProfile.terms) {
    if (title.includes(term)) score += 2.2;
  }
  if (chunk.kind === "row" && queryProfile.terms.some((term) => ["도서", "책", "서적", "대여", "대출"].includes(term))) score += 1.5;
  if (chunk.kind === "section" && queryProfile.terms.some((term) => ["규정", "조항", "휴가", "연차", "급여", "수당"].includes(term))) score += 1.2;
  return score;
}

function formatCompanyDocumentSearchResult(item, score, queryProfile, snippetChars) {
  return {
    ...item.summary,
    chunkIndex: item.chunkIndex,
    chunkId: item.chunk.id || "",
    chunkType: item.chunk.kind || "section",
    chunkTitle: item.chunk.title || "",
    path: item.chunk.path || [],
    rowNumber: item.chunk.rowNumber || null,
    fields: item.chunk.kind === "row" ? item.chunk.fields || {} : undefined,
    score: score.total,
    scoreBreakdown: {
      exact: score.exact,
      keyword: score.keyword,
      vector: score.vector,
      field: score.field,
      structure: score.structure
    },
    matchTypes: score.matchTypes,
    snippet: makeCompanyDocumentSnippet(item.displayText, queryProfile.terms, snippetChars)
  };
}

function sortCompanyDocumentSearchResults(left, right) {
  return right.score - left.score || Date.parse(right.updatedAt || 0) - Date.parse(left.updatedAt || 0);
}

function normalizeSearchableText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countOccurrences(haystack, needle) {
  if (!haystack || !needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1 && count < 50) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

function countCompanyDocumentTerms(text) {
  const counts = new Map();
  for (const term of tokenizeCompanyDocumentIndex(text)) {
    counts.set(term, (counts.get(term) || 0) + 1);
  }
  return counts;
}

function tokenizeCompanyDocumentIndex(text) {
  const tokens = [...tokenizeCompanyDocumentQuery(text)];
  const words = String(text || "").toLowerCase().match(/[0-9a-zA-Z가-힣]+/g) || [];
  for (const word of words) {
    if (word.length >= 2 && !COMPANY_DOCUMENT_STOP_WORDS.has(word)) tokens.push(word);
    if (/[가-힣]/.test(word) && word.length >= 3) {
      for (let size = 2; size <= Math.min(4, word.length); size += 1) {
        for (let index = 0; index <= word.length - size; index += 1) tokens.push(word.slice(index, index + size));
      }
    }
  }
  return tokens;
}

function buildCompanyDocumentVector(text) {
  const vector = new Map();
  for (const feature of tokenizeCompanyDocumentVectorFeatures(text)) {
    const index = hashCompanyDocumentFeature(feature) % COMPANY_DOCUMENT_VECTOR_DIMENSIONS;
    vector.set(index, (vector.get(index) || 0) + 1);
  }

  let norm = 0;
  for (const value of vector.values()) norm += value * value;
  norm = Math.sqrt(norm) || 1;
  for (const [index, value] of vector.entries()) vector.set(index, value / norm);
  return vector;
}

function tokenizeCompanyDocumentVectorFeatures(text) {
  const normalized = normalizeSearchableText(text).replace(/\s+/g, " ");
  const words = normalized.match(/[0-9a-zA-Z가-힣]+/g) || [];
  const features = [];

  for (const word of words) {
    if (!COMPANY_DOCUMENT_STOP_WORDS.has(word) && word.length >= 2) features.push(`w:${word}`);
    const maxGram = /[가-힣]/.test(word) ? 4 : 5;
    for (let size = 2; size <= Math.min(maxGram, word.length); size += 1) {
      for (let index = 0; index <= word.length - size; index += 1) {
        features.push(`g:${word.slice(index, index + size)}`);
      }
    }
  }

  return features;
}

function hashCompanyDocumentFeature(value) {
  let hash = 2166136261;
  const text = String(value || "");
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function cosineCompanyDocumentVectors(left, right) {
  if (!left?.size || !right?.size) return 0;
  let dot = 0;
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  for (const [index, value] of small.entries()) dot += value * (large.get(index) || 0);
  return dot;
}

function makeCompanyDocumentSnippet(chunk, terms, maxChars) {
  const source = String(chunk || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (source.length <= maxChars) return source;

  const lower = source.toLowerCase();
  const firstIndex = terms
    .map((term) => lower.indexOf(term))
    .filter((index) => index !== -1)
    .sort((left, right) => left - right)[0];
  const center = firstIndex === undefined ? 0 : firstIndex;
  const start = Math.max(0, center - Math.floor(maxChars * 0.35));
  const end = Math.min(source.length, start + maxChars);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < source.length ? "..." : "";
  return `${prefix}${source.slice(start, end).trim()}${suffix}`;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(number)));
}

module.exports = { createStore };
