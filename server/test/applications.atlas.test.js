const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { Types } = require("mongoose");
const Job = require("../models/JobAnalysis");
const Verification = require("../models/CompanyVerification");
const { Resume } = require("../models/career");
const { Activity, Snapshot } = require("../models/Application");

test("Atlas application lifecycle and analytics", { skip: !process.env.RESUMR_LIVE_TEST }, async t => {
  const { accounts, request } = await require("./liveApp")(t);
  let { cookie, user } = await request("POST", "/auth/register", 201, "", accounts[0]);
  const { cookie: other } = await request("POST", "/auth/register", 201, "", accounts[1]);
  const owner = user.id;
  const api = (method, path, status = 200, body, session = cookie) => request(method, "/applications" + path, status, session, body);
  const dashboard = async () => (await api("GET", "/dashboard")).dashboard;
  const create = async data => (await api("POST", "", 201, { requestId: randomUUID(), ...data })).application;
  const base = { requestId: randomUUID(), company: "Example", title: "Engineer" };
  let app, path;
  const change = async (action, body, method = "PUT") => {
    app = (await api(method, path + action, 200, { revision: app.revision, ...body })).application;
    return app;
  };
  const stage = status => change("/status", { status });
  await t.test("zero state, auth, CSRF, strict inputs and literal search", async () => {
    const empty = await dashboard();
    assert.equal(empty.metrics.tracked, 0);
    assert.equal(empty.rates.responses, null);
    await api("GET", "", 401, undefined, "");
    await request("POST", "/applications", 403, cookie, base, { Origin: "https://other.invalid" });
    for (const fields of [{ title: "" }, { company: { $ne: "" } }, { website: "javascript:alert(1)" },
      { postingUrl: "https://user:password@example.org" }, { reached: ["Accepted"] }, { deadline: "2027-02-29" }]) {
      await api("POST", "", 400, { ...base, ...fields });
    }
    await api("GET", "?limit=51", 400);
    await api("GET", "?from=2027-01-03&to=2027-01-01", 400);
    app = await create(base);
    path = "/" + app._id;
    assert.equal(app.status, "Saved");
    assert.equal((await api("GET", "?q=.*")).applications.total, 0);
  });
  await t.test("idempotency, duplicate warning, ownership and real racing writers", async () => {
    assert.equal((await api("POST", "", 200, base)).application._id, app._id);
    const duplicate = { ...base, company: "example", requestId: randomUUID() };
    assert.equal((await api("POST", "", 409, duplicate)).duplicate, true);
    const second = await create({ ...duplicate, allowDuplicate: true });
    await api("DELETE", "/" + second._id, 200, { revision: 0 });
    await api("GET", path, 404, undefined, other);
    await api("GET", path + "/activity", 404, undefined, other);
    await api("DELETE", path, 404, { revision: 0 }, other);
    await api("PUT", path, 400, { revision: 0, activity: [] });
    const results = await Promise.allSettled(["Applied", "Screening"].map(status =>
      api("PUT", path + "/status", 200, { revision: 0, status })));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(results.find(r => r.status === "rejected").reason.actual, 409);
    app = (await api("GET", path)).application;
    assert.equal(app.revision, 1);
    await stage("Applied");
    await change("", { notes: "<script>private</script>", contact: "hidden", employment: "Contract", priority: "High",
      appliedOn: "2026-01-01", deadline: "2026-02-01" });
    const list = (await api("GET", "")).applications;
    assert.doesNotMatch(JSON.stringify(list), /hidden|private/);
  });
  let snapshotPath;
  await t.test("owned linked snapshots, independent versions, deletion, PDF and editable copy", async () => {
    const seriesId = new Types.ObjectId();
    const resume = await Resume.create({ owner, title: "First", template: "classic", seriesId, version: 1,
      status: "reviewed", content: { personal: { fullName: "Example Applicant", email: "test@example.org" } } });
    const job = await Job.create({ owner, job: { title: "Engineer", company: "Example" }, requirements: {}, match: { score: 62 } });
    const check = await Verification.create({ owner, seriesId, requestId: randomUUID(), status: "partial", finishedAt: new Date(),
      input: { company: "Example" }, report: { companyOutcome: "Limited Evidence", jobOutcome: "Potential Risk", posting: { provided: true } } });
    const foreign = await create({ company: "Test", title: "Second" });
    for (const [resource, record] of Object.entries({ resume, analysis: job, verification: check })) {
      const data = { resource, id: record.id };
      const b = (await api("POST", "", 201, { company: "Other", title: resource, requestId: randomUUID() }, other)).application;
      await api("PUT", "/" + b._id + "/links", 404, { revision: 0, ...data }, other);
      await change("/links", data);
    }
    assert.equal(app.analysis.score, 62);
    assert.equal(app.verification.jobOutcome, "Potential Risk");
    assert.equal(app.verification.at, check.finishedAt.toISOString());
    snapshotPath = path + "/snapshots/" + app.resume.snapshot;
    await api("GET", snapshotPath, 404, undefined, other);
    await api("GET", "/" + foreign._id + "/snapshots/" + app.resume.snapshot, 404);
    const replacement = await Resume.create({ owner, seriesId, version: 2, title: "Second", template: "modern", status: "edited" });
    for (const item of [job, check, resume]) await item.deleteOne();
    const record = (await api("GET", path)).application;
    for (const key of ["resume", "analysis", "verification"]) assert.equal(record[key].available, false);
    assert.equal((await api("GET", snapshotPath)).resume.title, "First");
    await api("POST", snapshotPath + "/pdf", 200, { filename: "Test Resume", revision: 0 });
    const copy = (await api("POST", snapshotPath + "/copy", 201, {})).resume;
    assert.equal((await Resume.findById(copy.id)).status, "draft");
    await change("/links", { resource: "resume", id: replacement.id });
    assert.equal(app.resume.version, 2);
    assert.equal((await api("GET", snapshotPath)).resume.title, "First");
    const renewed = await Verification.create({ owner, seriesId, requestId: randomUUID(), status: "complete",
      finishedAt: new Date(), report: { companyOutcome: "Verified", jobOutcome: "Potential Risk", posting: { provided: true } } });
    await change("/links", { resource: "verification", id: renewed.id });
    assert.equal(app.verification.companyOutcome, "Verified");
    const earlier = (await api("GET", path + "/activity")).activity.items.find(row => row.link?.source === check.id);
    assert.equal(earlier.link.at, check.finishedAt.toISOString());
    assert.equal(earlier.link.companyOutcome, "Limited Evidence");
    const fromJob = await Job.create({ owner, job: { title: "Designer" }, requirements: {} });
    const saved = await create({ company: "Alpha", title: "Designer", analysisId: fromJob.id,
      reminder: { title: "Task", kind: "Custom task", local: "2020-01-01T09:00", zone: "UTC", done: true } });
    assert.equal(saved.reminders.length, 1);
    assert.equal(saved.analysis.source, fromJob.id);
    assert.equal(saved.status, "Saved");
  });
  await t.test("compound filters, pagination and sorting", async () => {
    const query = "?q=engine&status=Applied&priority=High&employment=Contract&from=2026-01-01&to=2026-01-01&outcome=Potential%20Risk";
    assert.equal((await api("GET", query)).applications.total, 1);
    assert.equal((await api("GET", "?sort=company&limit=1")).applications.items[0].company, "Alpha");
    assert.equal((await api("GET", "?sort=company&limit=1&page=2")).applications.items[0]._id, app._id);
    for (const sort of ["deadline", "appliedOn", "updatedAt"]) assert.equal((await api("GET", "?sort=" + sort)).applications.total, 3);
  });
  await t.test("interview time zones, cancellation, reminder persistence, completion and archival", async () => {
    const item = { local: "2090-01-01T12:30", zone: "Asia/Kolkata", kind: "Technical", mode: "Online", state: "Scheduled", title: "Coding" };
    await api("POST", path + "/interviews", 400, { item: { ...item, zone: "Bogus" }, revision: app.revision });
    await change("/interviews", { item }, "POST");
    assert.equal(app.interviews[0].at, "2090-01-01T07:00:00.000Z");
    const event = "/interviews/" + app.interviews[0]._id;
    await change(event, { item: { ...item, local: "2090-01-02T12:30" } });
    await change("/interviews", { item }, "POST");
    assert.equal((await dashboard()).metrics.upcoming, 2);
    await change(event, { item: { ...item, state: "Cancelled" } });
    const task = { title: "Follow up", kind: "Recruiter follow-up", local: "2020-01-01T09:00", zone: "UTC" };
    await change("/reminders", { item: task }, "POST");
    await request("POST", "/auth/logout", 200, cookie);
    cookie = (await request("POST", "/auth/login", 200, "", { email: accounts[0].email, password: accounts[0].password })).cookie;
    assert.equal((await dashboard()).metrics.overdue, 1);
    assert.equal((await dashboard()).metrics.followUps, 1);
    await change("/archive", { archived: true });
    assert.equal((await dashboard()).metrics.followUps, 0);
    assert.equal((await api("GET", "?archived=true")).applications.total, 1);
    await change("/archive", { archived: false });
    const reminder = "/reminders/" + app.reminders[0]._id;
    task.local = "2090-01-01T09:00";
    await change(reminder, { item: task });
    assert.equal((await dashboard()).metrics.pending, 1);
    await change(reminder, { item: { ...task, done: true } });
    assert.equal((await dashboard()).metrics.pending, 0);
    await change(reminder, {}, "DELETE");
    await change(event, {}, "DELETE");
  });
  await t.test("historical conversions count unique submissions and immutable chronological activity", async () => {
    for (const status of ["Screening", "Assessment", "Interview", "Assessment", "Interview", "Offer Received", "Accepted"]) await stage(status);
    await create({ title: "Three", company: "Third", status: "Rejected" });
    await create({ title: "Four", company: "Fourth", status: "Applied" });
    await create({ title: "Five", company: "Fifth", status: "Withdrawn" });
    const data = await dashboard();
    assert.equal(data.metrics.tracked, 6);
    assert.equal(data.metrics.submitted, 3);
    assert.equal(data.metrics.awaiting, 1);
    assert.equal(data.metrics.accepted, 1);
    assert.equal(data.metrics.rejected, 1);
    assert.equal(data.metrics.upcoming, 1);
    assert.deepEqual(data.rates, { responses: 67, interviews: 33, offers: 33 });
    assert.equal(data.distribution.reduce((n, r) => n + r.count, 0), 6);
    assert.equal(data.weekly.at(-1).count, data.monthly.at(-1).count);
    assert.ok(data.weekly.at(-1).count > 10);
    const history = (await api("GET", path + "/activity")).activity;
    assert.equal(history.more, true);
    const rows = history.items.concat((await api("GET", path + "/activity?page=2")).activity.items);
    assert.ok(rows.every((row, i) => !i || row.revision < rows[i - 1].revision && row.at <= rows[i - 1].at));
    assert.equal(rows.filter(row => row.events.includes("Submission recorded")).length, 1);
    assert.match(JSON.stringify(rows), /Reminder completed/);
    assert.doesNotMatch(JSON.stringify(rows), /hidden|private|Applicant/);
    assert.equal((await api("GET", "/dashboard", 200, undefined, other)).dashboard.metrics.submitted, 0);
    await api("DELETE", path, 409, { revision: 0 });
    await change("", {}, "DELETE");
    await api("GET", path, 404);
    await api("GET", snapshotPath, 404);
    for (const model of [Activity, Snapshot]) assert.equal(await model.countDocuments({ owner, application: path.slice(1) }), 0);
  });
});
