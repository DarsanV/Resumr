const { test } = require("node:test");
const assert = require("node:assert/strict");
const { verify } = require("../services/verification");

test("public directories, registry RDAP and live provider produce cited evidence", {
  skip: !process.env.RESUMR_VERIFY_LIVE,
}, async () => {
  require("dotenv").config({ quiet: true });
  process.env.VERIFY_AI = "on";
  const result = await verify({ company: "Microsoft", website: "https://www.microsoft.com/en-us/" }, { search: true });
  assert.equal(result.domain.domain, "microsoft.com");
  assert.ok(result.domain.registration?.registered);
  assert.ok(result.company.registry?.lei);
  assert.ok(result.sources.some(s => s.category === "Public directory"));
  assert.ok(result.ai?.highlights.length);
  for (const id of result.ai.highlights) {
    const finding = result.findings.find(item => item.id === id);
    assert.ok(finding.sources.every(ref => result.sources.some(s => s.id === ref)));
  }
});
