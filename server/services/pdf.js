const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");
const ServiceError = require("./ServiceError");
const { edits } = require("../middleware/editor");
const { initialDocument, sheetData, pageLimit } = require("../../client/src/components/editor/document.js");
const { renderSheets } = require("../../client/src/components/editor/sheet.js");

const editor = join(__dirname, "../../client/src/components/editor");
const fonts = readFileSync(join(editor, "fonts.css"), "utf8").replace(
  /url\("\.\/fonts\/([\w-]+\.woff2)"\)/g,
  (_, file) => 'url("data:font/woff2;base64,' + readFileSync(join(editor, "fonts", file)).toString("base64") + '")',
);
// Only application-owned styles and fonts enter HTML. Resume data travels as
// structured arguments over Playwright's private pipe.
const html = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">
<style>${fonts}
${readFileSync(join(editor, "A4Preview.css"), "utf8")}
${readFileSync(join(__dirname, "print.css"), "utf8")}</style><div id="pages"></div>`;
// Pass only platform paths to the child process.
const platformKeys = ["HOME", "PATH", "TEMP", "TMP", "TMPDIR", "SystemRoot", "USERPROFILE", "LOCALAPPDATA", "LANG"];
const browserEnv = Object.fromEntries(platformKeys.filter(key => process.env[key]).map(key => [key, process.env[key]]));
const active = new Set();
const browsers = new Set();
let stopping = false;
async function closeBrowsers() {
  stopping = true;
  await Promise.allSettled([...browsers].map(browser => browser.close()));
}
const invalid = message => new ServiceError(422, message);

function prepare(record) {
  const result = edits.safeParse(initialDocument(record));
  if (!result.success) throw invalid("Check the saved contact details and layout in the editor before exporting.");
  const data = sheetData(result.data);
  if (!data.blocks.length) throw invalid("Show at least one entry before exporting.");
  const visible = JSON.stringify(data.blocks);
  if (visible.length > 80000) throw invalid("This resume exceeds the PDF content limit. Shorten it and try again.");
  // Chromium can omit color emoji from the platform font report.
  if (/\p{Emoji_Presentation}|\uFE0F/u.test(visible)) {
    throw invalid("The bundled fonts cannot render emoji. Replace them with text before exporting.");
  }
  return { ...data, limit: pageLimit };
}

// Check the glyphs Chromium actually used, including fallback scripts. A
// machine-specific fallback could produce missing characters or different wraps.
async function checkFonts(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");
  const { nodeIds } = await session.send("DOM.querySelectorAll", {
    nodeId: root.nodeId, selector: ".sheet-label, .sheet-row > *, .sheet-detail, .sheet-body, .sheet a",
  });
  for (let i = 0; i < nodeIds.length; i += 40) {
    const results = await Promise.all(nodeIds.slice(i, i + 40).map(nodeId =>
      session.send("CSS.getPlatformFontsForNode", { nodeId })));
    if (results.some(result => result.fonts.some(font => !font.isCustomFont))) {
      throw invalid("Some characters need fonts that are unavailable for export. Check special symbols and scripts.");
    }
  }
}

async function print(browser, data) {
  const context = await browser.newContext({ offline: true, serviceWorkers: "block", acceptDownloads: false });
  await context.route("**/*", route => route.abort());
  const page = await context.newPage();
  await page.emulateMedia({ media: "print" });
  await page.setContent(html);
  const result = await page.evaluate(renderSheets, data);
  if (result.error) throw invalid(result.error);
  if (result.overflow) throw invalid("An entry exceeds the page. Reduce the type size or shorten its heading or links.");
  await checkFonts(page);
  const buffer = await page.pdf({
    format: "A4", preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, tagged: true,
  });
  if (buffer.length > 8 * 1024 * 1024) throw invalid("PDF exceeds 8 MB. Shorten your resume and try again.");
  return buffer;
}

async function generatePdf(account, record, { engine = chromium, timeout = 20000 } = {}) {
  if (active.has(account)) throw new ServiceError(409, "An export is already running. Wait for it to finish.");
  if (stopping || active.size) throw new ServiceError(503, "PDF export is busy. Try again shortly.");
  const data = prepare(record);
  active.add(account);
  let browser, timer;
  try {
    browser = await engine.launch({ env: browserEnv, chromiumSandbox: true, headless: true, timeout: 8000 });
    browsers.add(browser);
    if (stopping) throw new ServiceError(503, "Server restarting. Please retry.");
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new ServiceError(504, "PDF generation timed out. Please retry.")), timeout);
    });
    return await Promise.race([print(browser, data), deadline]);
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw new ServiceError(503, "PDF generation is unavailable. Please try again shortly.");
  } finally {
    clearTimeout(timer);
    try {
      await browser?.close();
    } finally {
      browsers.delete(browser);
      active.delete(account);
    }
  }
}

module.exports = { generatePdf, closeBrowsers };
