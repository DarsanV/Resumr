const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { setTimeout: wait } = require("node:timers/promises");
const Verification = require("../models/CompanyVerification");

const { test } = require("node:test");
const JobAnalysis = require("../models/JobAnalysis");

test("Atlas verification lifecycle with search disabled", { skip: !process.env.RESUMR_LIVE_TEST }, async t => {
  const { accounts, request } = await require("./liveApp")(t);
  const { cookie, user } = await request("POST", "/auth/register", 201, "", accounts[0]);
  const { cookie: other } = await request("POST", "/auth/register", 201, "", accounts[1]);
  const analysis = await JobAnalysis.create({
    owner: user.id, job: { title: "Engineer", company: "Example", description: "Design tools." }, requirements: {},
  });
  const base = "/verifications";
  const options = { requestId: randomUUID(), analysisId: analysis.id, recruiter: "person@fixture.example" };
  const repeat = () => ({ requestId: randomUUID() });
  async function done(path) {
    for (let i = 0; i < 10; i++) {
      const { status } = await request("GET", path + "/status", 200, cookie);
      if (status !== "running") {
        assert.equal(status, "partial");
        return (await request("GET", path, 200, cookie)).verification;
      }
      await wait(100);
    }
    assert.fail("Verification remained pending");
  }
  await request("POST", base, 401, "", options);
  await request("POST", base, 403, cookie, options, { Origin: "https://other.invalid" });
  await request("POST", base, 400, cookie, { ...options, website: "file:///etc" });
  await request("POST", base, 400, cookie, { ...options, report: {} });
  await request("POST", base, 404, other, options);
  const { verification } = await request("POST", base, 202, cookie, options);
  const path = base + "/" + verification.id;
  const first = await done(path);
  assert.equal(first.analysisId, analysis.id);
  assert.equal(first.input.company, analysis.job.company);
  assert.equal(first.input.recruiter, "fixture.example");
  assert.equal(first.report.companyOutcome, "Unable to Verify");
  assert.equal(first.report.sources.length, 0);
  assert.doesNotMatch(JSON.stringify(first), /profileSnapshot|person@fixture/);
  assert.equal((await request("POST", base, 200, cookie, options)).verification.id, first.id);
  await request("GET", path, 404, other);
  await request("GET", path + "/status", 404, other);
  await request("DELETE", path, 404, other);
  await request("POST", path + "/reverify", 404, other, repeat());
  assert.deepEqual((await request("GET", base, 200, other)).verifications, []);
  const next = (await request("POST", path + "/reverify", 202, cookie, repeat())).verification;
  assert.equal(next.parentId, first.id);
  assert.equal(next.seriesId, first.seriesId);
  const second = await done(base + "/" + next.id);
  assert.deepEqual(first.input, second.input);
  assert.deepEqual(first, (await request("GET", path, 200, cookie)).verification);
  assert.equal((await request("GET", base, 200, cookie)).verifications.length, 2);
  const owner = (await Verification.findById(first.id)).owner;
  const pending = await Verification.create({ owner, seriesId: first.seriesId, ...repeat(), status: "running" });
  await request("POST", path + "/reverify", 409, cookie, repeat());
  await request("POST", path + "/reverify", 429, cookie, repeat());
  await Verification.deleteOne({ owner, _id: pending._id });
  await request("DELETE", path, 200, cookie);
  await request("GET", path, 404, cookie);
  assert.deepEqual(second, (await request("GET", base + "/" + next.id, 200, cookie)).verification);
});
