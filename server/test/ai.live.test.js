const { test } = require("node:test");
const assert = require("node:assert/strict");
const { categories, extractRequirements } = require("../services/requirements");
const { matchProfile } = require("../services/match");

// This test makes one real provider request. Use synthetic data and opt in explicitly.
test("live provider extracts grounded requirements from a fictional posting", {
  skip: process.env.RESUMR_LIVE_AI !== "1",
}, async () => {
  require("dotenv").config({ quiet: true });
  const description = [
    "Frontend developer at Example Studio.",
    "Required technical skills: React and TypeScript.",
    "Preferred technical skills: GraphQL.",
    "Soft skills: Communication and teamwork.",
    "Experience: 3 years of frontend development.",
    "Education: Bachelor's degree in Computer Science.",
    "Certification: AWS Certified Developer.",
    "Responsibilities: Build accessible dashboards and review pull requests.",
    "Keywords: accessibility, frontend development.",
  ].join("\n");
  const { requirements: result } = await extractRequirements(description);
  for (const category of categories) {
    assert.ok(result[category].length, "Expected content for " + category);
  }
  const has = (values, term) => values.some(value => value.toLowerCase() === term);
  assert.ok(has(result.requiredSkills, "react"));
  assert.ok(has(result.requiredSkills, "typescript"));
  assert.ok(has(result.preferredSkills, "graphql"));
  const match = matchProfile(result, {
    skills: ["React"], projects: [{ name: "React dashboard" }],
    experience: [], education: [], certifications: [],
  });
  assert.ok(has(match.matchingSkills, "react"));
  assert.ok(has(match.missingSkills, "typescript"));
  assert.ok(match.score > 0 && match.score < 100);
  assert.equal(match.relevantProjects.length, 1);
});
