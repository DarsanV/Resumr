const { connection } = require("mongoose");
const { Application, Activity, Snapshot } = require("../models/Application");
const Job = require("../models/JobAnalysis");
const Verification = require("../models/CompanyVerification");
const { Resume } = require("../models/career");
const { initialDocument } = require("../../client/src/components/editor/document.js");
const ServiceError = require("./ServiceError");

const missing = () => new ServiceError(404, "Application or linked record unavailable.");
const stale = () => new ServiceError(409, "This application changed in another tab. Reload the latest record before editing.");
const literal = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function transition(record, status, entry) {
  if (!entry.events.length && record.status === status) return;
  if (record.status !== status) entry.events.push(record.status + " → " + status);
  record.status = entry.status = status;
  // A stage selected by the user is the only source of submission and conversion data.
  record.reached.addToSet(status);
  if (!record.submittedAt && !["Saved", "Withdrawn"].includes(status)) {
    record.submittedAt = entry.at;
    entry.events.push("Submission recorded");
  }
}

async function attach(record, entry, resource, id, session) {
  const { owner, _id: application } = record;
  const owned = { owner, _id: id };
  const link = { source: id };
  if (resource === "resume") {
    const source = await Resume.findOne({ ...owned, seriesId: { $exists: true } }).session(session).lean();
    if (!source) throw missing();
    if (!["reviewed", "edited"].includes(source.status)) throw new ServiceError(422, "Review the facts before linking this version.");
    const snapshot = new Snapshot({ owner, application, ...initialDocument(source), version: source.version });
    await snapshot.save({ session });
    Object.assign(link, { title: source.title, version: source.version, at: source.createdAt, snapshot: snapshot.id });
    entry.events.push(record.resume ? "Resume changed" : "Resume linked");
  } else if (resource === "analysis") {
    const job = await Job.findOne(owned).select("job.title match.score updatedAt").session(session).lean();
    if (!job) throw missing();
    Object.assign(link, { title: job.job.title, at: job.updatedAt, score: job.match?.score });
    entry.events.push("Job analysis linked");
  } else {
    const check = await Verification.findOne({ ...owned, status: { $in: ["complete", "partial"] } })
      .select("report.companyOutcome report.jobOutcome report.posting.provided input.company finishedAt createdAt").session(session).lean();
    if (!check?.report?.companyOutcome) throw missing();
    Object.assign(link, { at: check.finishedAt || check.createdAt, title: check.input?.company,
      companyOutcome: check.report.companyOutcome, jobOutcome: check.report.posting?.provided ? check.report.jobOutcome : "Not requested" });
    entry.events.push("Verification linked");
  }
  entry.resource = resource;
  record[resource] = entry.link = link;
}

async function writeActivity(record, entry, session) {
  await record.save({ session });
  if (entry.events.length) {
    await new Activity({ ...entry, owner: record.owner, application: record._id, revision: record.revision }).save({ session });
  }
}

async function create(owner, body) {
  const { requestId, status, allowDuplicate, analysisId, reminder, ...fields } = body;
  const key = { owner, requestId };
  const prior = await Application.findOne(key);
  if (prior) return { record: prior, created: false };
  if (!allowDuplicate && await Application.exists({ owner, company: new RegExp("^" + literal(fields.company) + "$", "i"),
    title: new RegExp("^" + literal(fields.title) + "$", "i") })) {
    return { duplicate: true };
  }
  try {
    return await connection.transaction(async session => {
      const record = new Application({ ...key, ...fields });
      const entry = { at: new Date(), events: ["Application created"] };
      transition(record, status, entry);
      if (reminder) schedule("reminders", null, reminder)(record, entry);
      if (analysisId) await attach(record, entry, "analysis", analysisId, session);
      await writeActivity(record, entry, session);
      return { record, created: true };
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const record = await Application.findOne(key);
    if (!record) throw error;
    return { record, created: false };
  }
}

async function mutate(filter, revision, operation) {
  return connection.transaction(async session => {
    const record = await Application.findOne(filter).session(session);
    if (!record) throw missing();
    if (record.revision !== revision) throw stale();
    if (!operation) {
      const owned = { owner: record.owner, application: record._id };
      await Snapshot.deleteMany(owned, { session });
      await Activity.deleteMany(owned, { session });
      await Application.deleteOne({ ...filter, revision }, { session });
      return;
    }
    const entry = { at: new Date(), events: [] };
    await operation(record, entry, session);
    if (record.isModified()) {
      record.revision++;
      await writeActivity(record, entry, session);
    }
    return record;
  });
}

function schedule(collection, itemId, item) {
  return (record, entry) => {
    const items = record[collection];
    const current = itemId && items.id(itemId);
    const interview = collection === "interviews";
    const label = interview ? "Interview" : "Reminder";
    if (itemId && !current) throw missing();
    if (!item) {
      current.deleteOne();
      entry.events.push(label + " deleted");
      return;
    }
    if (!current && items.length >= 100) throw new ServiceError(422, "Limit of 100 " + collection + " per application reached.");
    if (!current) entry.events.push(label + " scheduled");
    else if (+current.at !== +item.at || current.zone !== item.zone) entry.events.push(label + " rescheduled");
    if (interview && item.state !== current?.state && item.state !== "Scheduled") entry.events.push(label + " " + item.state.toLowerCase());
    if (!interview && item.done && !current?.done) entry.events.push("Reminder completed");
    if (!entry.events.length) entry.events.push(label + " updated");
    if (current) items.splice(items.indexOf(current), 1, { ...item, _id: current._id });
    else items.push(item);
  };
}

async function list(owner, query) {
  const { page, limit, sort, q, from, to, outcome } = query;
  const filter = { owner, archived: query.archived === "true" };
  for (const key of ["priority", "status", "employment"]) if (query[key]) filter[key] = query[key];
  if (q) filter.$or = ["title", "company"].map(key => ({ [key]: new RegExp(literal(q), "i") }));
  if (from || to) filter.appliedOn = { $gte: from || "0000-01-01", ...(to && { $lte: to }) };
  if (outcome) filter.$and = [{ $or: [{ "verification.companyOutcome": outcome }, { "verification.jobOutcome": outcome }] }];
  const direction = ["company", "deadline"].includes(sort) ? 1 : -1;
  const order = sort === "deadline" ? { missingDate: 1, deadline: 1, _id: 1 } : { [sort]: direction, _id: direction };
  const [result] = await Application.aggregate([
    { $match: filter },
    ...(sort === "deadline" ? [{ $set: { missingDate: { $eq: [{ $ifNull: ["$deadline", ""] }, ""] } } }] : []),
    { $sort: order },
    { $facet: { count: [{ $count: "n" }], items: [
      { $skip: (page - 1) * limit }, { $limit: limit },
      { $project: { company: 1, title: 1, status: 1, priority: 1, appliedOn: 1, deadline: 1, revision: 1, archived: 1,
        "resume.version": 1, verification: 1, employment: 1,
        "interviews.state": 1, "interviews.at": 1, "interviews.zone": 1,
        "reminders.done": 1, "reminders.kind": 1, "reminders.zone": 1, "reminders.at": 1 } },
    ] } },
  ]).allowDiskUse(true);
  return { items: result.items, total: result.count[0]?.n || 0, page, limit };
}

module.exports = { create, mutate, transition, attach, schedule, list, missing };
