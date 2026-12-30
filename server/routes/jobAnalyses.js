const router = require("express").Router();
const { isObjectIdOrHexString } = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const JobAnalysis = require("../models/JobAnalysis");
const { Profile } = require("../models/career");
const validate = require("../middleware/validation");
const { importJob } = require("../services/jobImport");
const { extractRequirements } = require("../services/requirements");
const { matchProfile } = require("../services/match");
const ServiceError = require("../services/ServiceError");

// Mounted behind readSession and requireUser in the career router.
function limitPerAccount(limit) {
  return rateLimit({
    windowMs: 60000, limit, keyGenerator: req => req.user.id,
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { success: false, message: "Too many requests. Wait a minute, then try again." },
  });
}
const aiLimit = limitPerAccount(5);
const missing = () => new ServiceError(404, "Job analysis not found.");

router.post("/extract", limitPerAccount(10), validate.posting, async (req, res) => {
  const job = await importJob(req.body.url);
  res.json({ success: true, job });
});

function result({ id, job, requirements, omittedCount, match, createdAt, updatedAt }) {
  return { id, job, requirements, omittedCount, match, createdAt, updatedAt };
}

router.get("/", async (req, res) => {
  const records = await JobAnalysis.find({ owner: req.user._id })
    .select("job.title job.company job.location match.score updatedAt").sort({ updatedAt: -1 });
  const analyses = records.map(({ id, job, match, updatedAt }) => ({
    id, title: job.title, company: job.company, location: job.location, score: match?.score ?? null, updatedAt,
  }));
  res.json({ success: true, analyses });
});

router.param("id", (req, res, next, id) => {
  if (!isObjectIdOrHexString(id)) return next(missing());
  req.analysisFilter = { _id: id, owner: req.user._id };
  next();
});

router.get("/:id", async (req, res) => {
  const record = await JobAnalysis.findOne(req.analysisFilter);
  if (!record) throw missing();
  res.json({ success: true, analysis: result(record) });
});

async function analyze(req, res) {
  const owner = req.user._id;
  if (req.analysisFilter && !await JobAnalysis.exists(req.analysisFilter)) throw missing();
  const current = await Profile.findOne({ owner }).lean();
  const profileSnapshot = current?.profile ?? null;
  const job = req.body;
  const { requirements, omittedCount } = await extractRequirements(job.description);
  const match = matchProfile(requirements, profileSnapshot);
  const values = { job, requirements, omittedCount, match, profileSnapshot };
  // Replace only after validation and matching succeed. Never upsert an update.
  const record = req.analysisFilter
    ? await JobAnalysis.findOneAndUpdate(req.analysisFilter, { $set: values }, { returnDocument: "after", runValidators: true })
    : await JobAnalysis.create({ owner, ...values });
  if (!record) throw missing();
  res.status(req.analysisFilter ? 200 : 201).json({ success: true, analysis: result(record) });
}

router.post("/", aiLimit, validate.job, analyze);
router.put("/:id", aiLimit, validate.job, analyze);
router.delete("/:id", async (req, res) => {
  const { deletedCount } = await JobAnalysis.deleteOne(req.analysisFilter);
  if (!deletedCount) throw missing();
  res.json({ success: true });
});

module.exports = router;
