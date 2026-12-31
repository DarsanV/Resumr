const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { rewrite } = require("../services/rewrite");

test("live provider shortens one fictional experience entry", { skip: process.env.RESUMR_LIVE_AI !== "1" }, async () => {
  require("dotenv").config({ quiet: true });
  const text = "I was responsible for the following work. I built React dashboards and reviewed JavaScript changes.";
  const { suggestion, proof } = await rewrite({ owner: randomUUID() }, {
    id: randomUUID(), kind: "experience", action: "shorten", text,
  });
  assert.ok(suggestion.length < text.length);
  assert.match(suggestion, /React/i);
  assert.match(proof, /^manual\.[a-f0-9]{64}$/);
});
