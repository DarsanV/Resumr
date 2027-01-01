const router = require("express").Router();
const { Profile } = require("../models/career");
const validate = require("../middleware/validation");
const { readSession, requireUser } = require("../middleware/auth");

router.use(readSession, requireUser);
router.use("/applications", require("./applications"));
router.use("/verifications", require("./verifications"));
router.use("/resumes", require("./resumes"));
router.use("/job-analyses", require("./jobAnalyses"));

router.get("/profile", async (req, res) => {
  const record = await Profile.findOne({ owner: req.user._id }).lean();
  res.json({ success: true, profile: record?.profile ?? null, updatedAt: record?.updatedAt });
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

module.exports = router;
