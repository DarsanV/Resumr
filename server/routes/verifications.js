const router = require("express").Router();
const { Types, isObjectIdOrHexString } = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const Verification = require("../models/CompanyVerification");
const JobAnalysis = require("../models/JobAnalysis");
const ServiceError = require("../services/ServiceError");
const limitPerAccount = require("../middleware/limitPerAccount");
const { snapshot, validateStart, validateRepeat } = require("../services/verification/input");
const { verify } = require("../services/verification");

const missing = () => new ServiceError(404, "Verification not found.");
const busy = () => new ServiceError(409, "A verification is already running. Open it in history.");
const minute = limitPerAccount(4);
const daily = rateLimit({
  windowMs: 86400000, limit: 12, keyGenerator: req => req.user.id,
  standardHeaders: "draft-8", legacyHeaders: false,
  message: { success: false, message: "Daily verification limit reached. Try again in 24 hours." },
});
let workers = 0;
const pending = new Set();

function summary(record) {
  const { id, analysisId, seriesId, parentId, status, createdAt, finishedAt, report, input } = record;
  return { id, analysisId, seriesId, parentId, status, createdAt, finishedAt,
    name: report?.company?.name || input.company || input.role || "Job verification",
    companyOutcome: report?.companyOutcome, jobOutcome: report?.jobOutcome };
}

async function finish(record) {
  const filter = { _id: record._id, owner: record.owner, status: "running" };
  try {
    const report = await verify(record.input.toObject(), { refresh: !!record.parentId });
    const status = report.limits.length ? "partial" : "complete";
    await Verification.updateOne(filter, { $set: { status, report, finishedAt: new Date() } }, { runValidators: true });
  } catch {
    await Verification.updateOne(filter, { $set: { status: "failed", finishedAt: new Date() } });
  } finally {
    workers--;
  }
}

// A process restart may interrupt a pending report. Retain its inputs for retry.
router.use(async (req, res, next) => {
  req.owned = { owner: req.user._id };
  if (req.method === "POST" || req.method === "GET") {
    await Verification.updateMany({ ...req.owned, status: "running", createdAt: { $lt: new Date(Date.now() - 90000) } },
      { $set: { status: "failed", finishedAt: new Date() } });
  }
  next();
});
router.param("id", (req, res, next, id) => {
  if (!isObjectIdOrHexString(id)) return next(missing());
  req.verificationFilter = { ...req.owned, _id: id };
  next();
});

async function start(req, res) {
  const { requestId, analysisId } = req.body;
  const prior = await Verification.findOne({ ...req.owned, requestId });
  if (prior) {
    if (prior.parentId?.toString() !== req.params.id) throw busy();
    return res.json({ success: true, verification: summary(prior) });
  }
  let parent, job;
  if (req.verificationFilter) {
    parent = await Verification.findOne(req.verificationFilter);
    if (!parent) throw missing();
  } else if (analysisId) {
    const analysis = await JobAnalysis.findOne({ ...req.owned, _id: analysisId }).select("job").lean();
    if (!analysis) throw new ServiceError(404, "Job analysis not found.");
    job = analysis.job;
  }
  if (workers >= 2) throw new ServiceError(503, "Verification is busy. Try again shortly.");
  workers++;
  let record;
  try {
    record = await Verification.create({
      ...req.owned, requestId, analysisId: parent?.analysisId || analysisId, parentId: parent?._id,
      seriesId: parent?.seriesId || new Types.ObjectId(),
      input: parent ? parent.input.toObject() : snapshot(req.body, job),
    });
  } catch (error) {
    workers--;
    if (error.code === 11000) throw busy();
    throw error;
  }
  // Storage outages are recovered by the stale-report check. Never log evidence.
  const work = finish(record).catch(() => console.error("Verification status could not be saved"));
  pending.add(work);
  work.finally(() => pending.delete(work));
  res.status(202).json({ success: true, verification: summary(record) });
}
router.post("/", validateStart, minute, daily, start);
router.post("/:id/reverify", validateRepeat, minute, daily, start);

router.get("/", async (req, res) => {
  const records = await Verification.find(req.owned).sort({ createdAt: -1 })
    .select("analysisId parentId seriesId status createdAt finishedAt input.company input.role report.company.name report.companyOutcome report.jobOutcome");
  res.json({ success: true, verifications: records.map(summary) });
});

router.get("/:id/status", async (req, res) => {
  const record = await Verification.findOne(req.verificationFilter).select("status finishedAt");
  if (!record) throw missing();
  res.json({ success: true, status: record.status, finishedAt: record.finishedAt });
});

router.get("/:id", async (req, res) => {
  const record = await Verification.findOne(req.verificationFilter);
  if (!record) throw missing();
  res.json({ success: true, verification: { ...summary(record), input: record.input, report: record.report } });
});

router.delete("/:id", async (req, res) => {
  const result = await Verification.deleteOne({ ...req.verificationFilter, status: { $ne: "running" } });
  if (!result.deletedCount) {
    if (await Verification.exists(req.verificationFilter)) throw busy();
    throw missing();
  }
  res.json({ success: true });
});

module.exports = router;
module.exports.drain = () => Promise.allSettled([...pending]);
