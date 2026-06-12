const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const fixturePath = path.resolve(__dirname, "../docs/(주)더나은_취업규칙_개정(안)_20250430.pdf");

if (!fs.existsSync(fixturePath)) {
  console.log("pdf extraction smoke skipped");
  process.exit(0);
}

(async () => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfJsRoot = path.dirname(require.resolve("pdfjs-dist/package.json"));
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(fs.readFileSync(fixturePath)),
    disableWorker: true,
    useSystemFonts: true,
    cMapUrl: `${pathToFileURL(path.join(pdfJsRoot, "cmaps")).href}/`,
    cMapPacked: true,
    standardFontDataUrl: `${pathToFileURL(path.join(pdfJsRoot, "standard_fonts")).href}/`,
    isEvalSupported: false
  });
  const document = await loadingTask.promise;

  const pages = [];
  for (let pageNumber = 1; pageNumber <= Math.min(5, document.numPages); pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const textContent = await page.getTextContent({ disableNormalization: false });
    pages.push(textContent.items.map((item) => item.str || "").join(" "));
    page.cleanup?.();
  }

  const text = pages.join("\n");
  assert(text.includes("취업규칙"), "PDF text should include title");
  assert(text.includes("제") && text.includes("목적"), "PDF text should include article text");
  assert(!/�{3,}/.test(text), "PDF text should not be garbled");
  if (typeof document.destroy === "function") {
    await document.destroy();
  } else {
    loadingTask.destroy?.();
  }
  console.log("pdf extraction smoke ok");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
