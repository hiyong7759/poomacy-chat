const fs = require("node:fs");
const path = require("node:path");

const appPath = path.resolve(__dirname, "../public/app.js");
const source = fs.readFileSync(appPath, "utf8");
const forbidden = [
  /\b(?:const|let|var)\s+document\b/,
  /for\s*\(\s*(?:const|let|var)\s+document\b/,
  /function\s+\w+\s*\([^)]*\bdocument\b/
];

for (const pattern of forbidden) {
  const match = source.match(pattern);
  if (match) {
    throw new Error(`public/app.js shadows browser global "document": ${match[0]}`);
  }
}

console.log("client globals check ok");
