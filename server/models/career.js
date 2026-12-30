const { Schema, model } = require("mongoose");

const section = fields => new Schema(fields, { _id: false, strict: "throw" });
const career = section({
  personal: section({
    fullName: String, headline: String, email: String, phone: String,
    location: String, website: String, summary: String,
  }),
  education: [section({ school: String, degree: String, dates: String, description: String })],
  skills: [String],
  experience: [section({ role: String, company: String, dates: String, description: String })],
  projects: [section({ name: String, link: String, description: String })],
  certifications: [section({ name: String, issuer: String, dates: String })],
});

const owner = { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true };
const profileSchema = new Schema({
  owner: { ...owner, unique: true },
  profile: { type: career, required: true },
}, { timestamps: true });

const resumeSchema = new Schema({
  owner,
  title: { type: String, required: true, trim: true, maxlength: 60 },
  template: { type: String, required: true, enum: ["modern", "classic", "studio"] },
  snapshot: { type: career, immutable: true, default: null },
}, { timestamps: true });
resumeSchema.index({ owner: 1, createdAt: -1 });

module.exports = {
  careerSchema: career,
  Profile: model("Profile", profileSchema),
  Resume: model("Resume", resumeSchema),
};
