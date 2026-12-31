const { Schema, model } = require("mongoose");

const { job, requirements, match } = require("./jobFields");

const section = fields => new Schema(fields, { _id: false, strict: "throw" });
const career = section({
  personal: section({
    fullName: String, headline: String, email: String, phone: String,
    location: String, website: String, summary: String,
  }),
  education: [section({ school: String, degree: String, dates: String, description: String })],
  skills: [String],
  achievements: { type: [String], default: undefined },
  experience: [section({ role: String, company: String, dates: String, description: String })],
  projects: [section({ name: String, link: String, description: String })],
  certifications: [section({ name: String, issuer: String, dates: String })],
});

const owner = { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true };
const profileSchema = new Schema({
  owner: { ...owner, unique: true },
  profile: { type: career, required: true },
}, { timestamps: true });

const content = career.clone();
for (const key of ["skills", "experience", "projects", "education", "certifications"]) {
  content.path(key).default(undefined);
}
const jobSnapshot = section({ job, requirements, updatedAt: Date, omittedCount: Number });

const resumeSchema = new Schema({
  owner,
  title: { type: String, required: true, trim: true, maxlength: 60 },
  template: { type: String, required: true, enum: ["modern", "classic", "studio", "minimal"] },
  snapshot: { type: career, immutable: true, default: null },
  targetRole: { type: String, maxlength: 160, immutable: true },
  analysisId: { type: Schema.Types.ObjectId, ref: "JobAnalysis", immutable: true },
  jobSnapshot: { type: jobSnapshot, immutable: true },
  content: { type: content, immutable: true },
  match: { type: match, immutable: true },
  status: { type: String, enum: ["draft", "review", "reviewed", "edited"], default: "draft" },
  seriesId: { type: Schema.Types.ObjectId, immutable: true },
  version: { type: Number, min: 1, immutable: true },
  requestId: { type: String, immutable: true },
  // The editor validates the entire discriminated layout before replacing it atomically.
  layout: Schema.Types.Mixed,
  revision: { type: Number, default: 0, min: 0 },
  workingSeriesId: { type: Schema.Types.ObjectId, immutable: true },
  parentId: { type: Schema.Types.ObjectId, immutable: true },
}, { timestamps: true, strict: "throw" });
resumeSchema.index({ owner: 1, createdAt: -1 });

resumeSchema.index({ owner: 1, requestId: 1 }, {
  unique: true, partialFilterExpression: { requestId: { $exists: true } },
});
resumeSchema.index({ owner: 1, seriesId: 1, version: 1 }, {
  unique: true, partialFilterExpression: { seriesId: { $exists: true } },
});

module.exports = {
  careerSchema: career,
  Profile: model("Profile", profileSchema),
  Resume: model("Resume", resumeSchema),
};
