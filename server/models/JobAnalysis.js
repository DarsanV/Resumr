const { Schema, model } = require("mongoose");
const { careerSchema } = require("./career");
const { categories } = require("../services/requirements");

const embedded = fields => new Schema(fields, { _id: false, strict: "throw" });
const evidence = embedded({ name: String, skills: [String] });
const match = embedded({
  score: { type: Number, min: 0, max: 100, default: null },
  earned: Number, possible: Number, matchingSkills: [String], missingSkills: [String],
  relevantProjects: [evidence], relevantExperience: [evidence], gaps: [String], recommendations: [String],
});
const requirements = embedded(Object.fromEntries(categories.map(key => [key, [String]])));

const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: "User", immutable: true, required: true },
  job: { type: embedded({ title: String, company: String, location: String, description: String }), required: true },
  requirements: { type: requirements, required: true },
  omittedCount: { type: Number, default: 0, min: 0, max: 240 },
  profileSnapshot: { type: careerSchema, default: null, select: false },
  match: { type: match, default: null },
}, { timestamps: true, strict: "throw" });

schema.index({ owner: 1, updatedAt: -1 });
module.exports = model("JobAnalysis", schema);
