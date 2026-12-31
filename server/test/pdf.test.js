const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { generatePdf } = require("../services/pdf");
const { initialDocument, newSection, sheetData, templates, fonts, pdfName } = require("../../client/src/components/editor/document.js");

function fixture(template, length) {
  const personal = {
    fullName: "Renée Patel", headline: "Full Stack Developer", email: "renee+cv@example.org",
    phone: "+1 555 012 3456", location: "Montréal", website: "https://example.org/portfolio",
  };
  const model = initialDocument({ title: "Fixture", template, snapshot: { personal, achievements: ["Résumé • café – π Москва"] } });
  model.layout.sections = model.layout.sections.filter(section => section.entries.length);
  const { design, sections } = model.layout;
  Object.assign(sections[0].entries[0], { linkedin: "https://linkedin.com/in/renee", github: "https://github.com/renee" });
  const hidden = newSection("skills", ["SecretSkill"]);
  hidden.hidden = true;
  sections.push(hidden);
  if (length !== "short") {
    const custom = newSection("custom", [
      { name: "Mentoring", dates: "2024", description: "Presented a workshop on accessibility." },
      { name: "PrivateEntry" },
    ]);
    custom.entries[1].hidden = true;
    custom.label = "Community";
    sections.splice(1, 0, custom);
    sections.push(newSection("experience", [{
      role: "Engineer", company: "Studio", dates: "2025 – 2026",
      description: "Built reporting tools.\n• Shipped a dashboard.\n• Reviewed documentation.",
    }]));
    sections.push(newSection("projects", [{
      name: "Analytics", link: "https://example.org/" + "a".repeat(360), description: "Delivered the final release.",
    }]));
  }
  if (length === "long") {
    Object.assign(design, { heading: 18, line: 1.55, size: 12, spacing: 20, margin: 22, accent: "#8c3152" });
    sections.push(newSection("custom", [{ name: "Research",
      description: "Collected survey responses and validated each record. ".repeat(102) + "FinalMarker" }]));
  }
  design.font = Object.keys(fonts)[Object.keys(templates).indexOf(template)];
  return model;
}

for (const template of Object.keys(templates)) {
  for (const length of ["short", "normal", "long"]) {
    test(template + " " + length + " PDF preserves visible text, links, A4 and embedded fonts", async () => {
      const model = fixture(template, length);
      const before = structuredClone(model);
      const buffer = await generatePdf("test", model);
      assert.deepEqual(model, before);
      assert.equal(buffer.subarray(0, 5).toString(), "%PDF-");
      const check = execFileSync(process.env.PYTHON || "python3", [join(__dirname, "check_pdf.py")], {
        input: JSON.stringify({ pdf: buffer.toString("base64"), ...sheetData(model), length }),
      });
      console.log(template, length, check.toString().trim());
    });
  }
}

test("reject unsafe input, blank resumes, unsupported glyphs and oversized documents", async () => {
  const record = fixture("classic", "short");
  record.layout.design.font = "url(https://example.invalid)";
  await assert.rejects(generatePdf("a", record), { status: 422 });
  await assert.rejects(generatePdf("a", { title: "Empty", template: "modern" }), { status: 422 });
  record.layout.design.font = "Arial";
  record.layout.sections.push(newSection("custom", [{ name: "🛸" }]));
  await assert.rejects(generatePdf("a", record), /fonts/);
  record.layout.sections.pop();
  const entries = Array.from({ length: 12 }, () => ({ description: "Very long entry.\n".repeat(190) }));
  record.layout.sections.push(newSection("custom", entries));
  await assert.rejects(generatePdf("a", record), /20 pages/);
  record.layout.sections.push(newSection("custom", entries.concat(entries)));
  await assert.rejects(generatePdf("a", record), /content limit/);
  assert.equal(pdfName("../../RESUME\r\n: Test.pdf"), "RESUME_Test.pdf");
  assert.equal(pdfName("CON.pdf"), "_CON.pdf");
});

test("malicious text stays inert and Chromium closes after printing", async () => {
  const model = fixture("studio", "short");
  model.layout.sections.push(newSection("custom", [{
    name: "<script>throw 42</script>", description: '<img src="https://example.invalid/pixel"> javascript:alert(1) file:///tmp/test',
  }]));
  let browser, checked = false;
  const requests = [];
  const engine = { async launch(options) {
    assert.equal(options.chromiumSandbox, true);
    browser = await chromium.launch(options);
    browser.on("context", context => {
      context.on("request", request => requests.push(request.url()));
      context.on("page", page => {
        const pdf = page.pdf.bind(page);
        page.pdf = async settings => {
          assert.equal(await page.locator("script,img,a:not([href^='https:']):not([href^='mailto:'])").count(), 0);
          assert.match(await page.locator("body").innerText(), /<script>throw 42/);
          const blocked = await page.evaluate(async () => {
            try {
              await globalThis.fetch("https://example.invalid/probe");
              return false;
            } catch {
              return true;
            }
          });
          assert.equal(blocked, true);
          checked = true;
          return pdf(settings);
        };
      });
    });
    return browser;
  } };
  await generatePdf("a", model, { engine });
  assert.ok(checked);
  assert.deepEqual(requests, []);
  assert.equal(browser.isConnected(), false);
});

test("duplicate and worker guards release after timeout and renderer failure", async () => {
  const model = fixture("minimal", "short");
  let closed = 0;
  const stalled = { async launch() {
    return { newContext: () => new Promise(() => {}), close: async () => { closed++; } };
  } };
  const run = id => generatePdf(id, model, { engine: stalled, timeout: 80 });
  const pending = Promise.all(["a", "b"].map(id => assert.rejects(run(id), { status: 504 })));
  await assert.rejects(run("a"), { status: 409 });
  await assert.rejects(run("c"), { status: 503 });
  await pending;
  const broken = { async launch() {
    return { newContext: async () => { throw new Error(); }, close: async () => { closed++; } };
  } };
  await assert.rejects(generatePdf("a", model, { engine: broken }), { status: 503 });
  assert.equal(closed, 3);
  assert.ok((await generatePdf("a", model)).length > 0);
});

test("a real browser disconnects on renderer timeout and can be relaunched", async () => {
  const model = fixture("modern", "short");
  let browser;
  const engine = { async launch(options) {
    assert.ok(!("JWT_SECRET" in options.env || "AI_API_KEY" in options.env || "MONGODB_URI" in options.env));
    browser = await chromium.launch(options);
    return browser;
  } };
  await assert.rejects(generatePdf("timeout", model, { engine, timeout: 1 }), { status: 504 });
  assert.equal(browser.isConnected(), false);
  await generatePdf("timeout", model, { engine });
  assert.equal(browser.isConnected(), false);
});

test("an unbroken link spanning pages retains the complete destination", async () => {
  const model = fixture("modern", "short");
  const url = "https://example.org/" + "w".repeat(4400);
  model.layout.sections.push(newSection("custom", [{ description: url }]));
  const pdf = await generatePdf("link", model);
  execFileSync(process.env.PYTHON || "python3", ["-c", `
import io, sys
from pypdf import PdfReader
pages = PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages
links = [[a.get_object()["/A"]["/URI"] for a in p.get("/Annots", [])] for p in pages]
assert sum(sys.argv[1] in group for group in links) >= 2
`, url], { input: pdf });
});
