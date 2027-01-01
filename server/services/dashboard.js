const { Application, Activity } = require("../models/Application");
const { Resume } = require("../models/career");
const Job = require("../models/JobAnalysis");
const Verification = require("../models/CompanyVerification");
const { stages } = require("../../client/src/data/tracker.js");

const count = condition => ({ $sum: { $cond: [condition, 1, 0] } });
const submitted = { $ne: [{ $ifNull: ["$submittedAt", null] }, null] };
const reached = values => count({ $and: [submitted, { $gt: [{ $size: {
  $setIntersection: [{ $ifNull: ["$reached", []] }, values],
} }, 0] }] });
const offers = ["Offer Received", "Accepted"];
const totals = {
  _id: null, tracked: { $sum: 1 }, submitted: count(submitted),
  responses: reached(["Screening", "Assessment", "Interview", ...offers, "Rejected"]),
  interviews: reached(["Interview"]), offers: reached(offers), accepted: reached(["Accepted"]), rejected: reached(["Rejected"]),
  awaiting: count({ $and: [{ $eq: ["$status", "Applied"] }, { $eq: ["$archived", false] }] }),
  active: count({ $and: [{ $eq: ["$status", "Interview"] }, { $eq: ["$archived", false] }] }),
};
function agenda(field, match, extra = {}) {
  return [
    { $match: { archived: false } }, { $unwind: "$" + field }, { $match: match },
    { $project: { company: 1, title: 1, name: "$" + field + ".title", at: "$" + field + ".at",
      zone: "$" + field + ".zone", kind: "$" + field + ".kind", itemId: "$" + field + "._id" } },
    { $sort: { at: 1, _id: 1 } },
    { $group: { _id: null, total: { $sum: 1 }, first: { $firstN: { input: "$$ROOT", n: 6 } }, ...extra } },
  ];
}

function periods(now, unit) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (unit === "month") start.setUTCDate(1);
  else start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  return Array.from({ length: 6 }, (_, i) => {
    const day = new Date(start);
    if (unit === "month") day.setUTCMonth(day.getUTCMonth() + i - 5);
    else day.setUTCDate(day.getUTCDate() + 7 * (i - 5));
    return day;
  });
}

module.exports = async function dashboard(owner, now = new Date()) {
  const weeks = periods(now, "week");
  const months = periods(now, "month");
  const buckets = (unit, dates) => [
    { $match: { at: { $gte: dates[0] } } },
    { $group: { _id: { $dateTrunc: { date: "$at", unit, startOfWeek: "monday" } }, n: { $sum: 1 } } },
  ];
  const [[stats], [activity], resumes, jobs, reports] = await Promise.all([
    Application.aggregate([
      { $match: { owner } }, { $project: { status: 1, submittedAt: 1, reached: 1, archived: 1, company: 1, title: 1,
        "interviews.title": 1, "interviews._id": 1, "interviews.state": 1, "interviews.at": 1, "interviews.zone": 1,
        "interviews.kind": 1, reminders: 1 } },
      { $facet: {
        totals: [{ $group: totals }],
        distribution: [{ $group: { _id: "$status", n: { $sum: 1 } } }],
        upcoming: agenda("interviews", { "interviews.state": "Scheduled", "interviews.at": { $gte: now } }),
        pending: agenda("reminders", { "reminders.done": false, "reminders.at": { $gte: now } },
          { follow: count({ $eq: ["$kind", "Recruiter follow-up"] }) }),
        overdue: agenda("reminders", { "reminders.done": false, "reminders.at": { $lt: now } },
          { follow: count({ $eq: ["$kind", "Recruiter follow-up"] }) }),
      } },
    ]),
    Activity.aggregate([
      { $match: { owner } }, { $sort: { at: -1 } },
      { $facet: {
        recent: [{ $limit: 6 }, { $lookup: { from: Application.collection.name, localField: "application",
          foreignField: "_id", pipeline: [{ $match: { owner } }, { $project: { company: 1, title: 1 } }], as: "job" } },
        { $unwind: "$job" }, { $project: { job: 1, at: 1, events: 1 } }],
        weekly: buckets("week", weeks), monthly: buckets("month", months),
      } },
    ]),
    Resume.countDocuments({ owner }), Job.countDocuments({ owner }),
    Verification.countDocuments({ owner, status: { $in: ["complete", "partial"] } }),
  ]);
  const metrics = Object.fromEntries(Object.keys(totals).filter(k => k !== "_id").map(k => [k, stats.totals[0]?.[k] || 0]));
  const series = (dates, rows) => dates.map(date => ({ date, count: rows.find(r => +r._id === +date)?.n || 0 }));
  const rates = Object.fromEntries(["responses", "interviews", "offers"].map(k =>
    [k, metrics.submitted ? Math.round(metrics[k] * 100 / metrics.submitted) : null]));
  const [upcoming, pending, overdue] = ["upcoming", "pending", "overdue"].map(key => stats[key][0]);
  return {
    metrics: { ...metrics, resumes, jobs, reports, upcoming: upcoming?.total || 0,
      followUps: (pending?.follow || 0) + (overdue?.follow || 0), pending: pending?.total || 0, overdue: overdue?.total || 0 },
    rates, distribution: stages.map(status => ({ status, count: stats.distribution.find(s => s._id === status)?.n || 0 })),
    weekly: series(weeks, activity.weekly), monthly: series(months, activity.monthly), recent: activity.recent,
    upcoming: upcoming?.first || [], pending: pending?.first || [], overdue: overdue?.first || [],
  };
};
