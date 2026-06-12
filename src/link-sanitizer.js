const HTTP_URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/gi;
const MARKDOWN_LINK_PATTERN = /(!?)\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/gi;

function collectAssistantLinkAllowlist({ content = "", attachments = [], autoTools = {}, conversation = null } = {}) {
  const urls = new Set();
  addUrls(urls, content);
  addAttachmentUrls(urls, attachments);

  for (const section of autoTools.sections || []) {
    addUrls(urls, section);
  }

  for (const message of conversation?.messages || []) {
    if (message.role !== "user") continue;
    addUrls(urls, message.content);
    addAttachmentUrls(urls, message.attachments || []);
  }

  return urls;
}

function sanitizeAssistantLinks(text, allowedUrls = new Set()) {
  const source = String(text || "");
  if (!source) return source;

  const allowed = normalizeAllowedUrls(allowedUrls);
  const lines = source.split("\n");
  let inFence = false;

  return lines
    .map((line) => {
      const isFence = /^\s*```/.test(line);
      if (isFence) {
        inFence = !inFence;
        return line;
      }
      return inFence ? line : sanitizeInlineLinks(line, allowed);
    })
    .join("\n");
}

function sanitizeInlineLinks(text, allowed) {
  return String(text || "")
    .replace(MARKDOWN_LINK_PATTERN, (match, imagePrefix, label, url) => {
      if (/^mailto:/i.test(url) || isAllowedUrl(url, allowed)) return match;
      return unlinkedLabel(label, imagePrefix);
    })
    .replace(HTTP_URL_PATTERN, (url) => (isAllowedUrl(url, allowed) ? url : ""));
}

function addAttachmentUrls(urls, attachments = []) {
  for (const attachment of attachments || []) {
    if (!attachment) continue;
    addUrls(urls, attachment.content);
    addUrls(urls, attachment.previewUrl);
  }
}

function addUrls(urls, value) {
  for (const url of extractHttpUrls(value)) {
    urls.add(url);
  }
}

function extractHttpUrls(value) {
  return Array.from(String(value || "").matchAll(HTTP_URL_PATTERN))
    .map((match) => trimUrlCandidate(match[0]))
    .filter((url, index, list) => Boolean(url) && list.indexOf(url) === index);
}

function normalizeAllowedUrls(allowedUrls) {
  const normalized = new Set();
  for (const url of allowedUrls || []) {
    const value = normalizeUrlForComparison(url);
    if (value) normalized.add(value);
  }
  return normalized;
}

function isAllowedUrl(url, allowed) {
  const normalized = normalizeUrlForComparison(url);
  return Boolean(normalized && allowed.has(normalized));
}

function normalizeUrlForComparison(value) {
  const candidate = trimUrlCandidate(value);
  if (!candidate || !/^https?:\/\//i.test(candidate)) return "";

  try {
    const url = new URL(candidate);
    url.hash = "";
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    if ((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80")) {
      url.port = "";
    }
    return url.href.replace(/\/$/, "");
  } catch {
    return candidate.replace(/#.*$/, "").replace(/\/$/, "");
  }
}

function trimUrlCandidate(value) {
  return String(value || "")
    .trim()
    .replace(/[.,;:!?，。；：]+$/g, "");
}

function unlinkedLabel(label) {
  const text = String(label || "").replace(/\s+/g, " ").trim();
  if (!text || /^https?:\/\//i.test(text) || /^mailto:/i.test(text)) return "";
  if (/^(여기|링크|출처|참고|source|link|here)$/i.test(text)) return "";
  return text;
}

module.exports = {
  collectAssistantLinkAllowlist,
  extractHttpUrls,
  normalizeUrlForComparison,
  sanitizeAssistantLinks
};
