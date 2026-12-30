const router = require("express").Router();
const { isObjectIdOrHexString } = require("mongoose");
const { Profile, Resume } = require("../models/career");
const validate = require("../middleware/validation");
const { readSession, requireUser } = require("../middleware/auth");

router.use(readSession, requireUser);
router.use("/job-analyses", require("./jobAnalyses"));

async function getProfile(owner) {
  const record = await Profile.findOne({ owner }).lean();
  return record?.profile ?? null;
}

router.get("/profile", async (req, res) => {
  res.json({ success: true, profile: await getProfile(req.user._id) });
});

router.put("/profile", validate.profile, async (req, res) => {
  const record = await Profile.findOneAndUpdate(
    { owner: req.user._id },
    { $set: { profile: req.body } },
    { upsert: true, returnDocument: "after", runValidators: true },
  );
  res.json({ success: true, profile: record.profile });
});

router.delete("/profile", async (req, res) => {
  await Profile.deleteOne({ owner: req.user._id });
  res.json({ success: true, profile: null });
});

function serializeResume({ id, title, template, snapshot, createdAt }) {
  return { id, title, template, snapshot, createdAt };
}

router.post("/resumes", validate.resume, async (req, res) => {
  const owner = req.user._id;
  const snapshot = await getProfile(owner);
  const resume = await Resume.create({ ...req.body, owner, snapshot });
  res.status(201).json({ success: true, resume: serializeResume(resume) });
});

router.get("/resumes", async (req, res) => {
  const resumes = await Resume.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, resumes: resumes.map(serializeResume) });
});

router.get("/resumes/:id", async (req, res) => {
  const { id } = req.params;
  const resume = isObjectIdOrHexString(id)
    ? await Resume.findOne({ _id: id, owner: req.user._id })
    : null;
  if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
  res.json({ success: true, resume: serializeResume(resume) });
});

module.exports = router;
