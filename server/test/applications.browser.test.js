const { test } = require("node:test");
const { createRequire } = require("node:module");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { Types } = require("mongoose");
const { randomUUID } = require("node:crypto");
const { Resume } = require("../models/career");
const Verification = require("../models/CompanyVerification");
const Job = require("../models/JobAnalysis");

test("tracker keyboard, drag, recovery, integrations and responsive layouts", {
  skip: !process.env.RESUMR_BROWSER_TEST,
}, async t => {
  const { createServer } = createRequire(require.resolve("../../client/package.json"))("vite");
  const vite = await createServer({
    root: require("node:path").resolve(__dirname, "../../client"),
    cacheDir: "node_modules/.vite-tracker",
    server: { host: "127.0.0.1", port: 0, hmr: false },
    define: { "import.meta.env.VITE_API_URL": JSON.stringify("") },
    plugins: [{ name: "test-api", configureServer(server) {
      server.middlewares.use((req, res, next) => req.url.startsWith("/api/") ? require("../app")(req, res) : next());
    } }],
  });
  await vite.listen();
  t.after(() => vite.close());
  const origin = "http://127.0.0.1:" + vite.httpServer.address().port;
  process.env.CLIENT_URL = origin;
  process.env.VERIFY_AI = "off";
  const { accounts, request } = await require("./liveApp")(t);
  const { cookie, user } = await request("POST", "/auth/register", 201, "", accounts[0]);
  const owner = user.id;
  const seriesId = new Types.ObjectId();
  const resume = await Resume.create({ owner, seriesId, version: 1, title: "Tracker resume", template: "modern",
    status: "reviewed", content: { personal: { fullName: "Example Applicant" } } });
  const job = await Job.create({ owner, job: { title: "Designer", company: "Example", location: "Remote",
    description: "Design and test accessible tools for managing projects and tasks." }, requirements: {} });
  await Verification.create({ owner, seriesId, requestId: randomUUID(), status: "partial", finishedAt: new Date(),
    input: { company: "Example" }, report: { companyOutcome: "Verified", jobOutcome: "Limited Evidence", posting: { provided: true } } });
  const browser = await chromium.launch();
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  const btn = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  const field = key => page.locator('dialog [name="' + key + '"]');
  const visible = text => page.getByText(text, { exact: true }).first().waitFor();
  const dashboard = origin + "/dashboard";
  await page.context().addCookies([{ name: cookie.split("=")[0], value: cookie.split("=")[1], url: origin, httpOnly: true }]);
  async function check(name) {
    for (const width of [320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280, 1440]) {
      await page.setViewportSize({ width, height: 870 });
      const overflow = await page.evaluate(() => [globalThis.document.documentElement, ...globalThis.document.querySelectorAll("dialog[open]")]
        .map(el => el.scrollWidth - el.clientWidth));
      assert.ok(overflow.every(n => n <= 1), name + " " + width + " overflow " + overflow);
      if (width !== 320 && width !== 1440) continue;
      if (process.env.RESUMR_SHOTS) await page.screenshot({ path: process.env.RESUMR_SHOTS + "/" + name + width + ".png" });
      if (!process.env.AXE_PATH) continue;
      await page.addScriptTag({ path: process.env.AXE_PATH });
      const violations = await page.evaluate(async () => (await globalThis.axe.run(globalThis.document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      })).violations.map(v => [v.id, v.nodes.map(n => n.target)]));
      assert.deepEqual(violations, [], name + " at " + width);
    }
    console.log(name, "11 widths", process.env.AXE_PATH ? "axe 320 and 1440 passed" : "axe skipped");
  }
  try {
    await page.goto(dashboard);
    await visible("Save your first opportunity");
    await check("empty-dashboard");
    await link("Applications").press("Enter");
    await visible("Your pipeline is empty");
    await btn("New opportunity").press("Enter");
    await check("create");
    await field("company").fill("First Co");
    await field("title").fill("Engineer");
    await field("notes").fill("<img src=x onerror=alert(1)>");
    await btn("Save opportunity").click();
    await visible("Activity timeline");
    await visible("<img src=x onerror=alert(1)>");
    const path = page.url();
    await btn("Add interview").click();
    await check("interview");
    await field("title").fill("Panel");
    await field("local").fill("2090-01-01T10:00");
    await field("zone").fill("Asia/Kolkata");
    await btn("Save").click();
    await visible("Panel");
    await btn("Add reminder").click();
    await check("reminder");
    await field("title").fill("Call");
    await field("local").fill("2020-01-01T10:00");
    await field("kind").selectOption("Recruiter follow-up");
    await btn("Save").click();
    await visible("Call");
    await check("detail");
    await page.goto(dashboard + "/applications");
    await visible("Engineer");
    const picker = page.locator(".stage-picker");
    await picker.focus();
    await page.keyboard.press("a");
    await visible("Engineer moved to Applied.");
    await page.locator(".stage-picker:enabled").waitFor();
    const card = page.locator(".opportunity");
    const column = stage => page.locator(".track-board section").filter({ has: page.getByRole("heading", { name: new RegExp("^" + stage) }) });
    await page.route("**/status", route => route.fulfill({ status: 503, json: { message: "Test failure" } }), { times: 1 });
    await card.dragTo(column("Screening"), { sourcePosition: { x: 8, y: 8 } });
    await page.getByRole("alert").waitFor();
    assert.equal(await column("Applied").locator(".opportunity").count(), 1);
    await card.dragTo(column("Screening"), { sourcePosition: { x: 8, y: 8 } });
    await visible("Engineer moved to Screening.");
    await page.locator(".stage-picker:enabled").waitFor();
    await page.reload();
    await column("Screening").locator(".opportunity").waitFor();
    await check("board");
    await btn("List").click();
    await page.reload();
    await page.locator(".track-list").waitFor();
    await check("list");
    await page.getByLabel("Company or job title").fill("missing");
    await btn("Apply filters").click();
    await visible("No matching opportunities");
    await btn("Reset").click();
    await visible("Engineer");
    await page.goto(dashboard + "/jobs?analysis=" + job.id);
    await btn("Save to Applications").click();
    assert.equal(await field("company").inputValue(), "Example");
    await btn("Save opportunity").click();
    await visible("Open analysis");
    await link("Generate tailored resume").click();
    await page.waitForURL("**/generate?analysis=" + job.id);
    await page.goBack();
    await visible("Open analysis");
    await link("Analyze job").click();
    assert.equal(await page.getByLabel("Job title").inputValue(), "Designer");
    await page.goto(dashboard + "/resumes/" + resume.id);
    await btn("Link to application").click();
    await field("application").selectOption(path.split("/").at(-1));
    await btn("Link record").click();
    await visible("Open version");
    await btn("Export PDF").first().click();
    const download = page.waitForEvent("download");
    await btn("Download PDF").click();
    assert.match((await download).suggestedFilename(), /\.pdf$/);
    await page.getByText(/PDF ready/).waitFor();
    await page.keyboard.press("Escape");
    await btn("Link verification").click();
    await field("id").selectOption({ index: 1 });
    await btn("Link to application").click();
    await visible("Company · Verified");
    await visible("Job · Limited Evidence");
    await link("Verify company").click();
    assert.equal(await page.locator("input[name=company]").inputValue(), "First Co");
    assert.equal(await page.locator("input[name=recruiter]").inputValue(), "");
    await btn("Check evidence").click();
    await btn("Re-verify").waitFor();
    const report = page.url();
    await btn("Link to application").click();
    await field("application").selectOption(path.split("/").at(-1));
    await btn("Link record").click();
    await visible("Job · Unable to Verify");
    await link("Open report or re-verify").click();
    assert.equal(page.url(), report);
    await btn("Re-verify").click();
    await page.getByText(/Re-verified using/).waitFor();
    assert.notEqual(page.url(), report);
    await page.goto(path);
    assert.ok(report.endsWith((await link("Open report or re-verify").getAttribute("href"))));
    await page.goto(dashboard);
    await btn("Monthly").click();
    await check("analytics");
    await page.goto(path);
    await btn("Complete").click();
    await btn("Reopen").waitFor();
    await btn("Edit application").click();
    await field("priority").selectOption("High");
    await btn("Save changes").click();
    await visible("High");
    await btn("Archive").click();
    await btn("Restore").click();
    await btn("Archive").waitFor();
    await btn("Delete application").click();
    await check("confirmation");
    await page.keyboard.press("Escape");
    await btn("Edit a copy").click();
    await page.waitForURL("**/dashboard/editor/*");
    await page.getByLabel("Resume title").waitFor();
    await page.goto(path);
    await btn("Delete application").click();
    await btn("Delete").click();
    await visible("Application deleted.");
    assert.deepEqual(errors, []);
  } catch (error) {
    console.log("Browser errors", errors, await page.locator(".stage-picker").evaluateAll(items => items.map(item => item.value)), await page.getByRole("alert").allTextContents());
    throw error;
  } finally {
    await browser.close();
  }
});
