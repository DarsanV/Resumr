const { Schema, model } = require("mongoose");

const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  requestId: { type: String, required: true, immutable: true },
  analysisId: { type: Schema.Types.ObjectId, ref: "JobAnalysis", immutable: true },
  parentId: { type: Schema.Types.ObjectId, ref: "CompanyVerification", immutable: true },
  seriesId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  input: {
    company: String, location: String, role: String, description: String, recruiter: String,
    website: String, postingUrl: String, references: [String],
  },
  status: { type: String, enum: ["running", "complete", "partial", "failed"], default: "running" },
  finishedAt: Date,
  // Server-generated snapshots. No endpoint accepts or updates a report body.
  report: {
    companyOutcome: String, jobOutcome: String, company: Schema.Types.Mixed,
    posting: Schema.Types.Mixed, domain: Schema.Types.Mixed,
    findings: [{ _id: false, id: String, kind: String, text: String, sources: [String] }],
    sources: [{ _id: false, id: String, category: String, title: String, url: String,
      retrievedAt: Date, summary: String, supplied: Boolean }],
    limits: [String], steps: [String], ai: Schema.Types.Mixed,
  },
}, { timestamps: true, strict: "throw" });
schema.index({ owner: 1, createdAt: -1 });
schema.index({ owner: 1, requestId: 1 }, { unique: true });
schema.index({ owner: 1 }, { unique: true, partialFilterExpression: { status: "running" } });
module.exports = model("CompanyVerification", schema);
