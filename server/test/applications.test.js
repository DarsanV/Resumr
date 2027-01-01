const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { Application } = require("../models/Application");
const { transition, schedule } = require("../services/applications");
const validate = require("../middleware/applications");
const { instantFor, wallTime } = require("../../client/src/data/tracker.js");

function parse(middleware, body) {
  const request = { body };
  const response = { status: status => ({ json: () => status }) };
  let parsed = null;
  middleware(request, response, () => { parsed = request.body; });
  return parsed;
}

test("daylight saving gaps, folds and fractional-hour time zones", () => {
  assert.equal(instantFor("2026-03-08T02:30", "America/New_York"), null);
  assert.equal(instantFor("2026-11-01T01:30", "America/New_York").toISOString(), "2026-11-01T05:30:00.000Z");
  const local = "2028-02-29T00:00";
  const instant = instantFor(local, "Asia/Kathmandu");
  assert.equal(instant.toISOString(), "2028-02-28T18:15:00.000Z");
  assert.equal(wallTime(instant, "Asia/Kathmandu"), local);
  assert.equal(wallTime(instant, "UTC"), "2028-02-28T18:15");
});

test("only explicit hiring stages record submissions and each milestone is unique", () => {
  const app = new Application();
  const select = status => {
    const event = { events: [], at: new Date() };
    transition(app, status, event);
    return event.events;
  };
  select("Saved");
  select("Withdrawn");
  assert.equal(app.submittedAt, undefined);
  assert.ok(select("Interview").includes("Submission recorded"));
  assert.deepEqual(select("Interview"), []);
  select("Applied");
  select("Interview");
  assert.equal(app.reached.filter(value => value === "Interview").length, 1);
});

test("follow-up at creation, full optional fields and normalized currency", () => {
  const body = { requestId: randomUUID(), company: " Example ", title: "Engineer", employment: "Full-time",
    arrangement: "Hybrid", currency: "inr", salary: "10–15", deadline: "2028-02-29", source: "Referral",
    website: "https://example.org", postingUrl: "https://example.org/jobs", recruiter: "Example Recruiter",
    reminder: { title: "Call", kind: "Recruiter follow-up", zone: "Asia/Kolkata", local: "2028-02-29T12:00" } };
  const result = parse(validate.create, body);
  assert.equal(result.company, "Example");
  assert.equal(result.currency, "INR");
  assert.equal(result.status, "Saved");
  assert.equal(result.reminder.at.toISOString(), "2028-02-29T06:30:00.000Z");
  for (const delta of [{ revision: 100 }, { owner: "another" }, { notes: "x".repeat(10001) }, { deadline: "2027-02-29" },
    { postingUrl: "file:///private" }, { website: "https://name:pass@example.org" }, { status: "submitted" }]) {
    assert.equal(parse(validate.create, { ...body, ...delta }), null);
  }
});

test("invalid meeting links, invalid local times and overfull schedules are rejected", () => {
  const item = { title: "Screen", kind: "HR", mode: "Online", state: "Scheduled", zone: "America/New_York", local: "2026-03-08T02:30" };
  assert.equal(parse(validate.interviews, { item, revision: 0 }), null);
  item.local = "2026-03-08T04:30";
  for (const url of ["javascript:alert(1)", "//example.org", "https://bad.example/\nlink", "data:text/html,hello"]) {
    assert.equal(parse(validate.interviews, { item: { ...item, url }, revision: 0 }), null);
  }
  const app = new Application({ interviews: Array.from({ length: 100 }, () => ({ title: "Screen" })) });
  assert.throws(() => schedule("interviews", null, item)(app, { events: [] }), { status: 422 });
});
