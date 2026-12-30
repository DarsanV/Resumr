const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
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
      await Resume.deleteMany({ owner: { $in: ids } });
      await Profile.deleteMany({ owner: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
      assert.equal(await User.countDocuments({ _id: { $in: ids } }), 0);
    } finally {
      await mongoose.disconnect();
    }
  });
  assert.equal((await mongoose.connection.db.admin().ping()).ok, 1);
  await Promise.all([User.init(), Profile.init(), Resume.init()]);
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
  await request("GET", "/health", 200);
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
  const profile = {
    personal: { fullName: "Test A", email: a.email }, education: [{ school: "University" }],
    skills: ["JavaScript"], experience: [{ role: "Engineer" }],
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
  const { resume } = await request("POST", "/resumes", 201, cookie, draft);
  assert.deepEqual(resume.snapshot, profile);
  const changed = { ...profile, skills: ["React"] };
  await request("PUT", "/profile", 200, cookie, changed);
  const second = await request("POST", "/auth/register", 201, "", b);
  assert.equal((await request("GET", "/profile", 200, second.cookie)).profile, null);
  await request("PUT", "/profile", 401, second.cookie, profile, { "X-Resumr-Account": first.user.id });
  await request("PUT", "/profile", 200, second.cookie, { personal: { fullName: b.name, email: b.email } });
  await request("DELETE", "/profile", 403, second.cookie, undefined, { Origin: "https://other.invalid" });
  const other = await request("GET", "/profile?owner=" + first.user.id, 200, second.cookie);
  assert.equal(other.profile.personal.email, b.email);
  await request("DELETE", "/profile", 200, second.cookie);
  assert.deepEqual((await request("GET", "/resumes", 200, second.cookie)).resumes, []);
  await request("GET", "/resumes/" + resume.id, 404, second.cookie);
  await request("GET", "/resumes/bad", 404, cookie);
  assert.deepEqual((await request("GET", "/profile", 200, cookie)).profile, changed);
  await request("DELETE", "/profile", 200, cookie);
  assert.equal((await request("GET", "/profile", 200, cookie)).profile, null);
  assert.deepEqual((await request("GET", "/resumes/" + resume.id, 200, cookie)).resume, resume);
  assert.equal((await request("GET", "/resumes", 200, cookie)).resumes.length, 2);
  await request("POST", "/auth/logout", 200, cookie);
  await request("POST", "/auth/logout", 200, second.cookie);
  for (let i = 0; i < 7; i++) await request("POST", "/auth/login", 400, "", {});
  await request("POST", "/auth/login", 429, "", {});
});
