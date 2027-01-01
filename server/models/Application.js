const { Schema, model } = require("mongoose");
const { stages, priorities } = require("../../client/src/data/tracker.js");
const id = Schema.Types.ObjectId;
const owner = { type: id, ref: "User", required: true, immutable: true };
const options = { strict: "throw", versionKey: false };
const link = new Schema({
  source: id, at: Date, title: String, score: Number, version: Number, snapshot: id,
  companyOutcome: String, jobOutcome: String,
}, { _id: false, ...options });

const schema = new Schema({
  owner, requestId: { type: String, required: true, immutable: true },
  company: { type: String, required: true }, title: { type: String, required: true },
  description: String, postingUrl: String, website: String, location: String,
  employment: String, arrangement: String, salary: String, currency: String,
  appliedOn: String, deadline: String, recruiter: String, contact: String, source: String, notes: String,
  priority: { type: String, enum: [...priorities, ""] },
  status: { type: String, enum: stages, default: "Saved" },
  reached: [{ type: String, enum: stages }], submittedAt: Date,
  resume: link, analysis: link, verification: link,
  interviews: [{ title: String, round: String, at: Date, zone: String, kind: String, mode: String,
    url: String, location: String, preparation: String, state: String, outcome: String }],
  reminders: [{ title: String, kind: String, at: Date, zone: String, done: Boolean }],
  archived: { type: Boolean, default: false }, revision: { type: Number, default: 0 },
}, { ...options, timestamps: true });
schema.index({ owner: 1, requestId: 1 }, { unique: true });
const scope = { owner: 1, archived: 1 };
for (const fields of [
  { updatedAt: -1, _id: -1 }, { status: 1, updatedAt: -1 }, { appliedOn: -1 },
  { deadline: 1 }, { company: 1, title: 1 }, { "interviews.at": 1 }, { "reminders.at": 1 },
]) schema.index({ ...scope, ...fields });

const application = { type: id, ref: "Application", required: true, immutable: true };
const activity = new Schema({
  owner, application, at: { type: Date, default: Date.now }, revision: Number,
  events: [String], status: String, resource: String, link,
}, options);
activity.index({ owner: 1, application: 1, revision: -1 }, { unique: true });
activity.index({ owner: 1, at: -1 });

// Keep printable material out of activity feeds and application list reads.
const snapshot = new Schema({
  owner, application, title: String, template: String, layout: Schema.Types.Mixed, version: Number,
}, options);
snapshot.index({ owner: 1, application: 1 });
module.exports = {
  Application: model("Application", schema),
  Activity: model("ApplicationActivity", activity),
  Snapshot: model("ApplicationResume", snapshot),
};
