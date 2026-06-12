const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../src/store");
const { hashPassword, verifyPassword } = require("../src/auth");
const { collectAssistantLinkAllowlist, sanitizeAssistantLinks } = require("../src/link-sanitizer");

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "poomacy-chat-smoke-"));

try {
  const store = createStore(dataDir);
  const passwordHash = hashPassword("password123");
  assert(verifyPassword("password123", passwordHash), "password verification should pass");
  assert(!verifyPassword("wrong-password", passwordHash), "wrong password should fail");

  const admin = store.createUser({
    email: "Admin@Example.com",
    name: "Admin",
    role: "admin",
    passwordHash
  });
  const otherUser = store.createUser({
    email: "other@example.com",
    name: "Other",
    role: "user",
    passwordHash
  });
  assert(admin.email === "admin@example.com", "email should be normalized");
  assert(store.userCount() === 2, "users should be persisted");

  const allowedLinks = collectAssistantLinkAllowlist({
    content: "공식 자료는 https://example.com/policy 를 봐 주세요.",
    autoTools: {
      sections: ["Fetched page summary:\nURL: https://docs.example.com/reference\nText: 공식 문서"]
    }
  });
  const sanitizedLinks = sanitizeAssistantLinks(
    "확인 링크: [근로기준법](https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EA%B7%BC%EB%A1%9C%EA%B8%B0%EC%A4%80%EB%B2%95), [정책](https://example.com/policy), https://made-up.example/path",
    allowedLinks
  );
  assert(!sanitizedLinks.includes("law.go.kr"), "unverified markdown links should be removed");
  assert(!sanitizedLinks.includes("made-up.example"), "unverified bare links should be removed");
  assert(sanitizedLinks.includes("[정책](https://example.com/policy)"), "allowed links should be preserved");
  assert(
    sanitizeAssistantLinks("```markdown\n[임시](https://made-up.example/path)\n```", allowedLinks).includes("made-up.example"),
    "links inside fenced artifacts should be preserved"
  );

  const session = store.createSession(admin.id, 1000 * 60);
  const staleSession = store.createSession(admin.id, 1000 * 60);
  assert(store.findSession(session.token)?.user.id === admin.id, "session should resolve active user");
  assert(store.findSession(staleSession.token)?.user.id === admin.id, "second session should resolve active user");
  store.deleteSessionsForUser(admin.id, session.token);
  assert(store.findSession(session.token)?.user.id === admin.id, "kept session should remain after user session cleanup");
  assert(store.findSession(staleSession.token) === null, "stale session should be removed after user session cleanup");

  const conversation = store.createConversation(admin.id, "Smoke");
  const firstUser = store.appendMessage(admin.id, conversation.id, {
    role: "user",
    content: "첫 질문입니다."
  });
  const firstAssistant = store.appendMessage(admin.id, conversation.id, {
    role: "assistant",
    content: "첫 답변입니다.",
    trace: [
      {
        title: "요청 수신",
        detail: "첫 질문을 저장했습니다."
      },
      {
        title: "답변 저장",
        detail: "첫 답변을 저장했습니다."
      }
    ]
  });
  const secondUser = store.appendMessage(admin.id, conversation.id, {
    role: "user",
    content: "두 번째 질문입니다.",
    attachments: [
      {
        name: "budget.md",
        type: "text/markdown",
        size: 34,
        content: "첨부 검색 키워드: 파일예산"
      }
    ]
  });
  store.appendMessage(admin.id, conversation.id, {
    role: "assistant",
    content: "두 번째 답변입니다."
  });

  assert(firstUser && firstAssistant && secondUser, "messages should be appended");
  assert(firstAssistant.trace?.length === 2, "assistant trace should be saved");
  assert(store.findConversation(admin.id, conversation.id).messages.length === 4, "conversation should have four messages");
  const tagged = store.updateConversation(admin.id, conversation.id, {
    tags: ["웹개발", "기획"],
    pinned: true,
    bookmarked: true,
    preserved: true
  });
  assert(tagged.tags.includes("웹개발".toLowerCase()), "conversation tags should be saved");
  assert(store.listConversations(admin.id, { tags: "웹개발", pinned: "1" }).length === 1, "conversation list should filter by tags and pin");

  const otherConversation = store.createConversation(otherUser.id, "Other private chat");
  store.appendMessage(otherUser.id, otherConversation.id, {
    role: "user",
    content: "비공개 검색어입니다."
  });

  const titleResults = store.searchConversations(admin.id, "첫 질문");
  assert(titleResults.length === 1 && titleResults[0].id === conversation.id, "search should match conversation title");

  const messageResults = store.searchConversations(admin.id, "두 번째 답변");
  assert(messageResults.length === 1 && messageResults[0].snippet.includes("두 번째 답변"), "search should match message content");

  const attachmentResults = store.searchConversations(admin.id, "파일예산");
  assert(attachmentResults.length === 1 && attachmentResults[0].matchedAttachment === "budget.md", "search should match attachment content");
  const tagResults = store.searchConversations(admin.id, { query: "웹개발", bookmarked: "true" });
  assert(tagResults.length === 1 && tagResults[0].matchedTag, "search should match topic tags and filters");

  const companyDocument = store.createCompanyDocument({
    name: "취업규칙.md",
    type: "text/markdown",
    size: 96,
    uploadedBy: admin.id,
    content: "제12조 휴가\n연차 유급휴가는 1년간 80퍼센트 이상 출근한 직원에게 15일을 부여합니다.\n휴가 일수는 인사 규정에 따릅니다."
  });
  assert(store.listCompanyDocuments().length === 1, "company documents should be listed");
  const documentResults = store.searchCompanyDocuments("우리회사 휴가일수 몇일이지?");
  assert(documentResults.length >= 1 && documentResults[0].snippet.includes("15일"), "company document search should find leave policy snippets");
  assert(documentResults[0].chunkType === "section", "policy documents should be indexed as section chunks");

  const bookDocument = store.createCompanyDocument({
    name: "도서목록.csv",
    type: "text/csv",
    size: 160,
    uploadedBy: admin.id,
    content: [
      "도서명,저자,분류,위치,대여상태",
      "해리포터와 마법사의 돌,J.K. 롤링,소설,A-1,대여가능",
      "자바스크립트 완벽 가이드,David Flanagan,개발,B-2,대여중",
      "함께 자라기,김창준,개발,B-3,대여가능"
    ].join("\n")
  });
  const bookResults = store.searchCompanyDocuments("해리포터 책 있어?");
  assert(bookResults.length >= 1 && bookResults[0].chunkType === "row", "book list should be searched as row chunks");
  assert(bookResults[0].snippet.includes("대여가능"), "book search should include row fields");

  let rejectedGarbledPdf = false;
  try {
    store.createCompanyDocument({
      name: "깨진문서.pdf",
      type: "application/pdf",
      size: 128,
      uploadedBy: admin.id,
      content: "��� ��� ��� ��� ��� ��� ��� ��� 취업규칙 ��� ��� ��� ��� ��� ��� ��� ���"
    });
  } catch (error) {
    rejectedGarbledPdf = /깨져|OCR|텍스트/.test(error.message);
  }
  assert(rejectedGarbledPdf, "garbled PDF extraction should be rejected");

  const feedback = store.setMessageFeedback(admin.id, conversation.id, firstAssistant.id, {
    rating: "down",
    note: "근거가 부족합니다."
  });
  assert(feedback.rating === "down", "feedback should be saved");
  let rejectedEmptyImprovementFeedback = false;
  try {
    store.setMessageFeedback(admin.id, conversation.id, firstAssistant.id, {
      rating: "down",
      note: ""
    });
  } catch (error) {
    rejectedEmptyImprovementFeedback = /사유|메모/.test(error.message);
  }
  assert(rejectedEmptyImprovementFeedback, "down feedback should require a reason or note");
  assert(store.listConversationFeedback(admin.id, conversation.id).length === 1, "conversation feedback should be listed");
  const adminFeedback = store.listFeedback();
  assert(adminFeedback.length === 1 && adminFeedback[0].user.email === admin.email, "admin feedback list should include user context");
  const stats = store.getAdminStats();
  assert(stats.conversations.pinned === 1 && stats.feedback.total === 1, "admin stats should include conversations and feedback");
  assert(stats.companyDocuments.total === 2, "admin stats should include company documents");

  const isolatedResults = store.searchConversations(admin.id, "비공개 검색어");
  assert(isolatedResults.length === 0, "search should not leak other users' conversations");

  const regenerated = store.replaceMessageContent(admin.id, conversation.id, firstAssistant.id, "새 답변입니다.", "regenerate", {
    trace: [
      {
        title: "재생성 요청",
        detail: "이전 답변을 새 답변으로 교체했습니다."
      }
    ]
  });
  assert(regenerated.message.versions.length === 1, "regenerated assistant message should keep previous version");
  assert(regenerated.message.versions[0].trace?.length === 2, "previous assistant trace should be archived");
  assert(regenerated.message.trace?.[0]?.title.includes("재생성"), "regenerated assistant trace should be updated");

  const edited = store.updateMessage(admin.id, conversation.id, firstUser.id, {
    content: "수정된 첫 질문입니다."
  });
  assert(edited.message.content === "수정된 첫 질문입니다.", "message should be editable");
  assert(edited.message.versions.length === 1, "edited user message should keep previous version");

  const truncated = store.truncateAfterMessage(admin.id, conversation.id, firstUser.id);
  assert(truncated.messages.length === 1, "truncate should remove later messages");
  assert(truncated.codexThreadId === null, "truncate should reset codex thread id");
  assert(truncated.title === "수정된 첫 질문입니다.", "editing the first user message should refresh title");

  const exported = store.exportUserData(admin.id);
  assert(exported.conversations.length >= 1 && !exported.sessions[0].token, "export should include user data without session tokens");
  const imported = store.importConversation(admin.id, exported.conversations[0]);
  assert(imported.id !== exported.conversations[0].id && imported.messages.length === 1, "import should create a new conversation copy");

  assert(store.deleteCompanyDocument(companyDocument.id), "company document should be deleted");
  assert(store.deleteCompanyDocument(bookDocument.id), "book document should be deleted");
  assert(store.searchCompanyDocuments("휴가일수").length === 0, "deleted company document should not be searchable");

  const deletedOther = store.deleteUserData(otherUser.id);
  assert(deletedOther.deleted.conversations === 1, "user data delete should remove conversations");

  store.deleteSession(session.token);
  assert(store.findSession(session.token) === null, "deleted session should not resolve");

  console.log("smoke test ok");
} finally {
  fs.rmSync(dataDir, { recursive: true, force: true });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
