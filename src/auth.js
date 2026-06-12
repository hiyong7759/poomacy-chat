const crypto = require("node:crypto");

const HASH_ITERATIONS = 310000;
const HASH_BYTES = 32;
const HASH_DIGEST = "sha256";

function hashPassword(password) {
  if (!password || password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, HASH_ITERATIONS, HASH_BYTES, HASH_DIGEST)
    .toString("hex");

  return `pbkdf2$${HASH_DIGEST}$${HASH_ITERATIONS}$${salt}$${hash}`;
}

function verifyPassword(password, encodedHash) {
  if (!password || !encodedHash) return false;

  const [kind, digest, iterationsText, salt, expected] = encodedHash.split("$");
  if (kind !== "pbkdf2" || !digest || !iterationsText || !salt || !expected) {
    return false;
  }

  const actual = crypto
    .pbkdf2Sync(password, salt, Number(iterationsText), Buffer.from(expected, "hex").length, digest)
    .toString("hex");

  return timingSafeEqualHex(actual, expected);
}

function timingSafeEqualHex(left, right) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function makeToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function makeId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

module.exports = {
  hashPassword,
  verifyPassword,
  makeToken,
  makeId
};
