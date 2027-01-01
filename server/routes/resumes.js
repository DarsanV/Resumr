const router = require("express").Router();
const { isObjectIdOrHexString, Types } = require("mongoose");
const { Profile, Resume } = require("../models/career");
const JobAnalysis = require("../models/JobAnalysis");
const validate = require("../middleware/validation");
const limitPerAccount = require("../middleware/limitPerAccount");
const ServiceError = require("../services/ServiceError");
const { generateResume } = require("../services/resume");

// The parent career router authenticates all requests before reaching here.
const missing = () => new ServiceError(404, "Resume not found.");
const conflict = () => new ServiceError(409, "Generation already in progress. Check your saved versions before retrying.");
const aiLimit = limitPerAccount(5);
const active = new Set();

function serialize(record) {
  if (!record) throw missing();
  const { id, title, template, status, targetRole, version, seriesId, analysisId,
    createdAt, updatedAt, snapshot, content, jobSnapshot, match } = record;
  const { layout, revision, workingSeriesId, parentId } = record;
  return { layout, revision, workingSeriesId, parentId, id, title, template, status, targetRole, version, seriesId, analysisId,
    createdAt, updatedAt, snapshot, content, jobSnapshot, match };
}

router.post("/", validate.resume, async (req, res) => {
  const owner = req.user._id;
  const profile = await Profile.findOne({ owner }).lean();
  const resume = await Resume.create({ ...req.body, owner, snapshot: profile?.profile ?? null });
  res.status(201).json({ success: true, resume: serialize(resume) });
});

router.get("/", async (req, res) => {
  // An unedited working copy previews the original generated wording.
  const filter = { owner: req.user._id };
  if (req.query.series !== undefined) {
    if (!isObjectIdOrHexString(req.query.series)) throw missing();
    filter.seriesId = new Types.ObjectId(req.query.series);
  }
  // Project only the visible draft preview in MongoDB. Avoid transferring or
  // hydrating all the historical snapshots for a version list.
  const resumes = await Resume.aggregate([
    { $match: filter },
    { $sort: { createdAt: -1 } },
    { $project: {
      _id: 0, id: "$_id", title: 1, template: 1, status: 1, targetRole: 1, version: 1,
      seriesId: 1, analysisId: 1, createdAt: 1, updatedAt: 1, workingSeriesId: 1, parentId: 1,
      revision: { $ifNull: ["$revision", 0] },
      layout: { $cond: ["$seriesId", "$$REMOVE", "$layout"] },
      content: { $cond: [{ $or: ["$seriesId", "$layout"] }, "$$REMOVE", "$content"] },
      snapshot: { $cond: [{ $or: ["$seriesId", "$layout", "$content"] }, "$$REMOVE", "$snapshot"] },
    } },
  ]);
  res.json({ success: true, resumes });
});

router.param("id", (req, res, next, id) => {
  if (!isObjectIdOrHexString(id)) return next(missing());
  req.resumeFilter = { _id: id, owner: req.user._id };
  next();
});

router.get("/:id", async (req, res) => {
  const record = await Resume.findOne(req.resumeFilter);
  res.json({ success: true, resume: serialize(record) });
});

require("./editor")(router, serialize, missing);
require("./pdf")(router, missing);

function checkRevision(record, expected) {
  if (expected && record?.updatedAt.toISOString() !== expected) {
    throw new ServiceError(409, "Your source changed. Reload and check the latest information before generating.");
  }
}

async function generate(req, res) {
  const owner = req.user._id;
  const { requestId, profileUpdatedAt, analysisUpdatedAt } = req.body;
  if (active.has(req.user.id)) throw conflict();
  active.add(req.user.id);
  try {
    const previous = await Resume.findOne({ owner, requestId });
    if (previous) {
      if (previous.parentId?.toString() !== req.params.id ||
          (!req.params.id && (previous.title !== req.body.title || previous.targetRole !== req.body.targetRole ||
            previous.analysisId?.toString() !== req.body.analysisId))) throw conflict();
      return res.json({ success: true, resume: serialize(previous) });
    }
    const parent = req.resumeFilter
      ? await Resume.findOne({ ...req.resumeFilter, seriesId: { $exists: true } }).lean() : null;
    if (req.resumeFilter && !parent?.targetRole) throw missing();
    const { title, targetRole, analysisId } = parent ?? req.body;
    // Regeneration intentionally keeps the original job, even after edits or deletion.
    let jobSnapshot = parent?.jobSnapshot;
    if (!parent && analysisId) {
      const analysis = await JobAnalysis.findOne({ _id: analysisId, owner })
        .select("job requirements omittedCount updatedAt -_id").lean();
      if (!analysis) throw new ServiceError(404, "Job analysis not found.");
      checkRevision(analysis, analysisUpdatedAt);
      jobSnapshot = analysis;
    }
    const profile = await Profile.findOne({ owner }).lean();
    checkRevision(profile, profileUpdatedAt);
    const snapshot = profile?.profile;
    const { content, match } = await generateResume(snapshot, targetRole, jobSnapshot?.requirements);
    const seriesId = parent?.seriesId ?? new Types.ObjectId();
    const latest = parent && await Resume.findOne({ owner, seriesId }).sort({ version: -1 }).select("version");
    const resume = await Resume.create({
      owner, title, targetRole, template: "modern", requestId, status: "review",
      analysisId, jobSnapshot, snapshot, content, match, seriesId,
      parentId: parent?._id, version: (latest?.version ?? parent?.version ?? 0) + 1,
    });
    res.status(201).json({ success: true, resume: serialize(resume) });
  } catch (error) {
    if (error.code === 11000) throw conflict();
    throw error;
  } finally {
    active.delete(req.user.id);
  }
}

router.post("/generate", validate.generate, aiLimit, generate);
router.post("/:id/regenerate", validate.regenerate, aiLimit, generate);

router.put("/:id", validate.rename, async (req, res) => {
  const record = await Resume.findOneAndUpdate(req.resumeFilter, { $set: { title: req.body.title }, $inc: { revision: 1 } },
    { returnDocument: "after", runValidators: true });
  res.json({ success: true, resume: serialize(record) });
});

router.put("/:id/confirm", validate.confirm, async (req, res) => {
  const record = await Resume.findOneAndUpdate({ ...req.resumeFilter, status: { $in: ["review", "reviewed"] } },
    { $set: { status: "reviewed" }, $inc: { revision: 1 } }, { returnDocument: "after", runValidators: true });
  res.json({ success: true, resume: serialize(record) });
});

router.delete("/:id", async (req, res) => {
  const { deletedCount } = await Resume.deleteOne(req.resumeFilter);
  if (!deletedCount) throw missing();
  res.json({ success: true });
});

module.exports = router;
