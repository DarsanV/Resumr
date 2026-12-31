const { Schema, model } = require("mongoose");
const { careerSchema } = require("./career");
const { job, requirements, match } = require("./jobFields");

const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: "User", immutable: true, required: true },
  job: { type: job, required: true },
  requirements: { type: requirements, required: true },
  omittedCount: { type: Number, default: 0, min: 0, max: 240 },
  profileSnapshot: { type: careerSchema, default: null, select: false },
  match: { type: match, default: null },
}, { timestamps: true, strict: "throw" });

schema.index({ owner: 1, updatedAt: -1 });
module.exports = model("JobAnalysis", schema);
