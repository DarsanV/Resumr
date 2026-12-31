const { Schema } = require("mongoose");
const { categories } = require("../services/requirements");

const embedded = fields => new Schema(fields, { _id: false, strict: "throw" });
const evidence = embedded({ name: String, skills: [String] });
const match = embedded({
  score: { type: Number, min: 0, max: 100, default: null },
  earned: Number, possible: Number, matchingSkills: [String], missingSkills: [String],
  relevantProjects: [evidence], relevantExperience: [evidence], gaps: [String], recommendations: [String],
});
const requirements = embedded(Object.fromEntries(categories.map(key => [key, [String]])));

const job = embedded({ title: String, company: String, location: String, description: String });

module.exports = { job, requirements, match };
