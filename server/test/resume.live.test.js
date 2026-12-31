const { test } = require("node:test");
const assert = require("node:assert/strict");
const { generateResume } = require("../services/resume");

test("live provider tailors a fictional resume without importing missing requirements", {
  skip: process.env.RESUMR_LIVE_AI !== "1",
}, async () => {
  require("dotenv").config({ quiet: true });
  const profile = {
    personal: { fullName: "Example Person", email: "test@example.com", headline: "Frontend developer",
      summary: "Frontend developer building accessible dashboards with React and JavaScript." },
    skills: ["JavaScript", "Communication", "React"],
    experience: [{ role: "Developer", company: "Example", dates: "2023",
      description: "I built accessible dashboards with React and reviewed JavaScript changes." }],
    projects: [{ name: "Travel planner", description: "I created a travel planner with React." }],
    education: [{ school: "Example University", degree: "Computer Science" }],
    certifications: [],
  };
  const { content, match } = await generateResume(profile, "Frontend developer", {
    requiredSkills: ["React", "TypeScript"], preferredSkills: [], softSkills: ["Communication"],
    education: [], certifications: [], experience: [], responsibilities: [], keywords: [],
  });
  assert.ok(content.personal.summary.length);
  assert.ok(content.experience[0].description && content.projects[0].description);
  assert.equal(content.experience[0].company, "Example");
  assert.equal(content.personal.email, profile.personal.email);
  assert.deepEqual(match.missingSkills, ["TypeScript"]);
  assert.doesNotMatch(JSON.stringify(content), /typescript/i);
});
