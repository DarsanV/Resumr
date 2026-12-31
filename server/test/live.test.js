const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const JobAnalysis = require("../models/JobAnalysis");
const User = require("../models/User");
const { Resume, Profile } = require("../models/career");

test("Express and MongoDB account lifecycle", { skip: !process.env.RESUMR_LIVE_TEST }, async t => {
  require("dotenv").config({ quiet: true });
  const origin = process.env.CLIENT_URL;
  assert.ok(origin && process.env.JWT_SECRET?.length >= 32);
  const app = require("../app");
  const accounts = ["A", "B"].map(name => ({
    name, email: `resumr-${randomUUID()}@example.com`, password: randomUUID(),
  }));
  await require("../config/db")();
  t.after(async () => {
    try {
      const ids = await User.find({ email: { $in: accounts.map(a => a.email) } }).distinct("_id");
      await JobAnalysis.deleteMany({ owner: { $in: ids } });
      assert.equal(await JobAnalysis.countDocuments({ owner: { $in: ids } }), 0);
      await Resume.deleteMany({ owner: { $in: ids } });
      await Profile.deleteMany({ owner: { $in: ids } });
      assert.equal(await Resume.countDocuments({ owner: { $in: ids } }), 0);
      assert.equal(await Profile.countDocuments({ owner: { $in: ids } }), 0);
      await User.deleteMany({ _id: { $in: ids } });
      assert.equal(await User.countDocuments({ _id: { $in: ids } }), 0);
    } finally {
      await mongoose.disconnect();
    }
  });
  assert.equal((await mongoose.connection.db.admin().ping()).ok, 1);
  await Promise.all([User.init(), Profile.init(), Resume.init(), JobAnalysis.init()]);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(method, path, status, cookie = "", body, extra = {}) {
    const response = await fetch(base + path, {
      method, headers: { Origin: origin, "X-Resumr-Request": "1", Cookie: cookie,
        "Content-Type": "application/json", ...extra },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, method + " " + path);
    assert.equal(data.success, response.ok);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    assert.equal(response.headers.get("access-control-allow-credentials"), "true");
    if (data.user) assert.deepEqual(Object.keys(data.user).sort(), ["email", "id", "name"]);
    const header = response.headers.get("set-cookie");
    if (header) {
      assert.match(header, /HttpOnly/);
      assert.match(header, /SameSite=Strict/);
      assert.equal(header.includes("Secure"), process.env.NODE_ENV === "production");
      assert.equal(header.startsWith("__Host-resumr="), process.env.NODE_ENV === "production");
      assert.match(header, /Path=\//);
      assert.ok(!header.includes("Domain="));
    }
    return { ...data, cookie: header?.split(";")[0] };
  }

  const [a, b] = accounts;
  const login = { email: a.email, password: a.password };
  // Exercise the real Express and database path while substituting only the provider transport.
  const send = globalThis.fetch;
  const endpoint = "https://fixture.invalid/chat";
  Object.assign(process.env, { AI_API_KEY: "fixture", AI_PROVIDER: "chat", AI_MODEL: "fixture", AI_ENDPOINT: endpoint });
  let resumeCalls = 0;
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  let providerCalls = 0;
  let rejectAnalysis = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url !== endpoint) return send(url, options);
    const input = JSON.parse(JSON.parse(options.body).messages[1].content);
    if (input.passage) {
      return Response.json({ choices: [{ message: { content: JSON.stringify({ suggestion: "Built React dashboards." }) } }] });
    }
    if (input.profile) {
      resumeCalls++;
      if (resumeCalls === 1) {
        started.resolve();
        await release.promise;
      }
      const result = { summary: input.profile.skills[0] + " skills.", skills: [0],
        experience: [], projects: [], education: [], certifications: [] };
      return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
    }
    providerCalls++;
    const content = {
      requiredSkills: ["JavaScript", "HTML"], preferredSkills: ["React", "Unsupported skill"], softSkills: [],
      experience: [], education: [], certifications: [], responsibilities: ["build sites"], keywords: [],
    };
    if (rejectAnalysis) return new Response("unavailable", { status: 500 });
    return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
  });
  await request("GET", "/health", 200);
  await request("GET", "/job-analyses", 401);
  await request("POST", "/job-analyses/extract", 401, "", { url: "https://example.com" });
  await request("GET", "/profile", 401);
  await request("GET", "/resumes", 401);
  await request("POST", "/auth/register", 403, "", a, { Origin: "https://other.invalid" });
  await request("POST", "/auth/login", 403, "", login, { "X-Resumr-Request": "" });
  await request("POST", "/auth/register", 400, "", { ...a, password: "short" });
  await request("POST", "/auth/register", 400, "", { ...a, password: "☃".repeat(25) });
  await request("POST", "/auth/register", 400, "", "{");
  const first = await request("POST", "/auth/register", 201, "", a);
  const stored = await User.findById(first.user.id).select("+passwordHash");
  assert.ok(await bcrypt.compare(a.password, stored.passwordHash));
  await request("POST", "/auth/register", 409, "", { ...a, email: a.email.toUpperCase() });
  await request("POST", "/auth/login", 401, "", { ...login, password: b.password });
  await request("POST", "/auth/login", 401, "", { ...login, email: b.email });
  assert.equal((await request("GET", "/auth/me", 200, first.cookie)).user.id, first.user.id);
  await request("POST", "/auth/logout", 200, first.cookie);
  assert.equal((await request("GET", "/auth/me", 200, first.cookie)).user, null);
  await request("GET", "/resumes", 401, first.cookie);
  const { cookie } = await request("POST", "/auth/login", 200, "", login);
  await request("GET", "/profile", 401, "resumr=invalid; __Host-resumr=invalid");
  assert.equal((await request("GET", "/profile", 200, cookie)).profile, null);
  const generate = "/resumes/generate";
  const setup = { title: "General", targetRole: "Developer", requestId: randomUUID() };
  await request("POST", generate, 401, "", setup);
  await request("POST", generate, 403, cookie, setup, { "X-Resumr-Request": "" });
  await request("POST", generate, 400, cookie, { ...setup, targetRole: " " });
  await request("POST", generate, 400, cookie, { ...setup, snapshot: {} });
  await request("POST", generate, 413, cookie, { ...setup, title: "x".repeat(270000) });
  const profile = {
    personal: { fullName: "Test A", email: a.email }, education: [{ school: "University" }],
    achievements: ["Team award"], skills: ["JavaScript"], experience: [{ role: "Engineer" }],
    projects: [{ name: "Atlas test" }], certifications: [{ name: "Test" }],
  };
  const draft = { title: "First", template: "modern" };
  const blank = await request("POST", "/resumes", 201, cookie, draft);
  assert.equal(blank.resume.snapshot, null);
  await request("PUT", "/profile", 400, cookie, { ...profile, owner: first.user.id });
  await request("POST", "/resumes", 400, cookie, { ...draft, snapshot: profile });
  await request("POST", "/resumes", 400, cookie, { ...draft, template: "bad" });
  await request("PUT", "/profile", 200, cookie, profile);
  assert.deepEqual((await request("GET", "/profile", 200, cookie)).profile, profile);
  const updated = {
    personal: { ...profile.personal, fullName: "Updated" }, skills: ["SQL"],
    experience: [{ role: "Tester" }], projects: [{ name: "Tools" }],
    education: [{ school: "College" }], certifications: [{ name: "Updated" }],
  };
  await request("PUT", "/profile", 200, cookie, updated);
  assert.deepEqual((await request("GET", "/profile", 200, cookie)).profile, updated);
  await request("PUT", "/profile", 200, cookie, { personal: profile.personal });
  const emptied = (await request("GET", "/profile", 200, cookie)).profile;
  for (const key of ["experience", "projects", "education", "certifications", "skills"]) assert.deepEqual(emptied[key], []);
  await request("PUT", "/profile", 200, cookie, profile);
  const { resume } = await request("POST", "/resumes", 201, cookie, draft);
  assert.deepEqual(resume.snapshot, profile);
  const posting = {
    title: "Developer", company: "Example", location: "Remote",
    description: "Use JavaScript and HTML to build sites. React is preferred. Work closely with the design team.",
  };
  const { analysis } = await request("POST", "/job-analyses", 201, cookie, posting);
  assert.equal(analysis.omittedCount, 1);
  assert.deepEqual(analysis.requirements.preferredSkills, ["React"]);
  assert.equal(analysis.match.score, 40);
  assert.ok(!("profileSnapshot" in analysis));
  const report = "/job-analyses/" + analysis.id;
  const pending = request("POST", generate, 201, cookie, setup);
  try {
    await Promise.race([started.promise, pending]);
    await request("POST", generate, 409, cookie, setup);
  } finally {
    release.resolve();
  }
  const general = (await pending).resume;
  assert.equal(general.content.personal.summary, "JavaScript skills.");
  assert.equal(general.jobSnapshot, undefined);
  assert.deepEqual(general.content.achievements, profile.achievements);
  const targeted = { ...setup, requestId: randomUUID(), analysisId: analysis.id, analysisUpdatedAt: analysis.updatedAt };
  const firstVersion = (await request("POST", generate, 201, cookie, targeted)).resume;
  const versionPath = "/resumes/" + firstVersion.id;
  assert.equal(firstVersion.version, 1);
  assert.equal(firstVersion.status, "review");
  assert.deepEqual(firstVersion.match.missingSkills, ["HTML", "React"]);
  assert.deepEqual(firstVersion.jobSnapshot.job, posting);
  assert.deepEqual((await request("POST", generate, 200, cookie, targeted)).resume, firstVersion);
  assert.equal(resumeCalls, 2);
  const changed = { ...profile, skills: ["React"] };
  await request("PUT", "/profile", 200, cookie, changed);
  const second = await request("POST", "/auth/register", 201, "", b);
  assert.equal((await request("GET", "/profile", 200, second.cookie)).profile, null);
  await request("POST", generate, 422, second.cookie, setup);
  await request("PUT", "/profile", 401, second.cookie, profile, { "X-Resumr-Account": first.user.id });
  await request("PUT", "/profile", 200, second.cookie, { personal: { fullName: b.name, email: b.email } });
  await request("POST", generate, 422, second.cookie, setup);
  await request("POST", generate, 404, second.cookie, targeted);
  await request("POST", versionPath + "/regenerate", 404, second.cookie, { requestId: randomUUID() });
  await request("PUT", versionPath, 404, second.cookie, { title: "Other" });
  await request("PUT", versionPath + "/confirm", 404, second.cookie, { confirmed: true });
  await request("GET", versionPath, 404, second.cookie);
  await request("DELETE", versionPath, 404, second.cookie);
  await request("DELETE", "/profile", 403, second.cookie, undefined, { Origin: "https://other.invalid" });
  const other = await request("GET", "/profile?owner=" + first.user.id, 200, second.cookie);
  assert.equal(other.profile.personal.email, b.email);
  await request("DELETE", "/profile", 200, second.cookie);
  assert.deepEqual((await request("GET", "/resumes", 200, second.cookie)).resumes, []);
  await request("GET", "/resumes/" + resume.id, 404, second.cookie);
  assert.deepEqual((await request("GET", "/job-analyses", 200, second.cookie)).analyses, []);
  await request("GET", report, 404, second.cookie);
  await request("PUT", report, 404, second.cookie, posting);
  await request("DELETE", report, 404, second.cookie);
  assert.equal(providerCalls, 1);
  await request("POST", "/job-analyses/extract", 422, cookie, { url: "http://127.0.0.1" });
  await request("POST", "/job-analyses", 403, cookie, posting, { Origin: "https://other.invalid" });
  await request("POST", "/job-analyses", 400, cookie, { ...posting, owner: second.user.id });
  const persisted = await JobAnalysis.findById(analysis.id).select("+profileSnapshot").lean();
  assert.deepEqual(persisted.profileSnapshot, profile);
  assert.deepEqual((await request("GET", report, 200, cookie)).analysis, analysis);
  assert.equal((await request("GET", "/job-analyses", 200, cookie)).analyses[0].score, 40);
  rejectAnalysis = true;
  await request("PUT", report, 502, cookie, posting);
  assert.deepEqual((await request("GET", report, 200, cookie)).analysis, analysis);
  rejectAnalysis = false;
  const revised = await request("PUT", report, 200, cookie, { ...posting, title: "Developer II" });
  assert.equal(revised.analysis.match.score, 20);
  assert.equal(revised.analysis.job.title, "Developer II");
  await request("POST", "/job-analyses", 400, cookie, { ...posting, description: "short" });
  await request("POST", "/job-analyses", 429, cookie, posting);
  assert.deepEqual((await request("GET", versionPath, 200, cookie)).resume, firstVersion);
  const regen = { requestId: randomUUID() };
  const newVersion = (await request("POST", versionPath + "/regenerate", 201, cookie, regen)).resume;
  assert.equal(newVersion.version, 2);
  assert.equal(newVersion.seriesId, firstVersion.seriesId);
  assert.notEqual(newVersion.id, firstVersion.id);
  assert.deepEqual(newVersion.snapshot, changed);
  assert.equal(newVersion.content.personal.summary, "React skills.");
  assert.deepEqual(newVersion.jobSnapshot, firstVersion.jobSnapshot);
  assert.deepEqual(newVersion.match.missingSkills, ["JavaScript", "HTML"]);
  await request("POST", generate, 409, second.cookie, { ...setup, profileUpdatedAt: analysis.updatedAt });
  assert.deepEqual((await request("GET", "/resumes?series=" + firstVersion.seriesId, 200, second.cookie)).resumes, []);
  const versions = (await request("GET", "/resumes?series=" + firstVersion.seriesId, 200, cookie)).resumes;
  assert.deepEqual(versions.map(item => item.version), [2, 1]);
  assert.ok(versions.every(item => !("snapshot" in item) && !("content" in item)));
  await request("POST", generate, 429, cookie, { ...setup, requestId: randomUUID() });
  assert.equal(resumeCalls, 3);
  await request("GET", "/resumes/bad", 404, cookie);
  assert.deepEqual((await request("GET", "/profile", 200, cookie)).profile, changed);
  await request("DELETE", "/profile", 200, cookie);
  assert.equal((await request("GET", "/profile", 200, cookie)).profile, null);
  assert.deepEqual((await request("GET", report, 200, cookie)).analysis, revised.analysis);
  await request("DELETE", report, 200, cookie);
  await request("GET", report, 404, cookie);
  assert.deepEqual((await request("GET", versionPath, 200, cookie)).resume, firstVersion);
  assert.equal((await request("GET", "/resumes", 200, cookie)).resumes.filter(r => r.seriesId === firstVersion.seriesId).length, 2);
  await require("./editor.lifecycle")(request, cookie, second.cookie, resume, firstVersion);
  await request("PUT", versionPath, 400, cookie, { title: "Changed", version: 9 });
  assert.equal((await request("PUT", versionPath, 200, cookie, { title: "Renamed" })).resume.title, "Renamed");
  await request("PUT", versionPath + "/confirm", 400, cookie, { confirmed: false });
  assert.equal((await request("PUT", versionPath + "/confirm", 200, cookie, { confirmed: true })).resume.status, "reviewed");
  await request("DELETE", versionPath, 200, cookie);
  await request("GET", versionPath, 404, cookie);
  assert.deepEqual((await request("GET", "/resumes/" + newVersion.id, 200, cookie)).resume, newVersion);
  await request("DELETE", "/resumes/" + newVersion.id, 200, cookie);
  await request("DELETE", "/resumes/" + general.id, 200, cookie);
  assert.deepEqual((await request("GET", "/resumes/" + resume.id, 200, cookie)).resume, resume);
  assert.equal((await request("GET", "/resumes", 200, cookie)).resumes.length, 2);
  await request("POST", "/auth/logout", 200, cookie);
  await request("POST", "/auth/logout", 200, second.cookie);
  for (let i = 0; i < 7; i++) await request("POST", "/auth/login", 400, "", {});
  await request("POST", "/auth/login", 429, "", {});
});
