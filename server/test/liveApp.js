const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const mongoose = require("mongoose");
const Verification = require("../models/CompanyVerification");
const JobAnalysis = require("../models/JobAnalysis");
const { Application, Activity, Snapshot } = require("../models/Application");
const User = require("../models/User");
const { Resume, Profile } = require("../models/career");

module.exports = async function liveApp(t) {
  require("dotenv").config({ quiet: true });
  process.env.VERIFY_SEARCH = "off";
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
      for (const collection of [Application, Activity, Snapshot]) {
        await collection.deleteMany({ owner: { $in: ids } });
        assert.equal(await collection.countDocuments({ owner: { $in: ids } }), 0);
      }
      await Verification.deleteMany({ owner: { $in: ids } });
      assert.equal(await Verification.countDocuments({ owner: { $in: ids } }), 0);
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
  await Promise.all([Application.init(), Activity.init(), Snapshot.init(), User.init(), Profile.init(), Resume.init(), JobAnalysis.init(), Verification.init()]);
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
    if (response.headers.get("content-type") === "application/pdf") {
      assert.equal(response.status, status);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("content-disposition"), 'attachment; filename=Test_Resume.pdf');
      const pdf = Buffer.from(await response.arrayBuffer());
      assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
      return pdf;
    }
    const data = await response.json();
    assert.equal(response.status, status, method + " " + path);
    assert.equal(data.success, response.ok);
    if (extra.Origin && extra.Origin !== origin) {
      assert.equal(response.status, 403);
      assert.equal(response.headers.get("access-control-allow-origin"), null);
    } else {
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.equal(response.headers.get("access-control-allow-credentials"), "true");
    }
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

  return { accounts, request };
};
