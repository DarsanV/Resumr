const router = require("express").Router();
const { Application, Activity, Snapshot } = require("../models/Application");
const { Resume } = require("../models/career");
const Job = require("../models/JobAnalysis");
const Verification = require("../models/CompanyVerification");
const validate = require("../middleware/applications");
const limit = require("../middleware/limitPerAccount");
const { list, create, mutate, schedule, transition, attach, missing } = require("../services/applications");
const dashboard = require("../services/dashboard");
const { pdfLimit, pdfOptions, sendPdf } = require("./pdf");

router.use(limit(120));
router.param("id", (req, res, next, id) => {
  if (!validate.id.safeParse(id).success) throw missing();
  req.application = { _id: id, owner: req.user._id };
  next();
});
router.param("itemId", (req, res, next, id) => {
  if (!validate.id.safeParse(id).success) throw missing();
  next();
});
router.get("/", async (req, res) => {
  const query = validate.list.safeParse(req.query);
  if (!query.success) return res.status(400).json({ success: false, message: "Check filters, date range and page number." });
  res.json({ success: true, applications: await list(req.user._id, query.data) });
});
router.get("/dashboard", async (req, res) => {
  res.json({ success: true, dashboard: await dashboard(req.user._id) });
});
router.post("/", validate.create, async (req, res) => {
  const { record, created, duplicate } = await create(req.user._id, req.body);
  if (duplicate) return res.status(409).json({ success: false, duplicate, message: "You already track this role at this company. Save another opportunity?" });
  res.status(created ? 201 : 200).json({ success: true, application: record });
});
router.get("/:id", async (req, res) => {
  const application = await Application.findOne(req.application).lean();
  if (!application) throw missing();
  const { owner, analysis, verification, resume } = application;
  const [job, check, version] = await Promise.all([
    analysis && Job.findOne({ owner, _id: analysis.source }).select("updatedAt").lean(),
    verification && Verification.exists({ owner, _id: verification.source }),
    resume && Resume.exists({ owner, _id: resume.source }),
  ]);
  if (analysis) {
    analysis.available = !!job;
    analysis.changed = !!job && +job.updatedAt !== +analysis.at;
  }
  if (verification) verification.available = !!check;
  if (resume) resume.available = !!version;
  res.json({ success: true, application });
});
router.get("/:id/activity", async (req, res) => {
  const query = validate.activity.safeParse(req.query);
  if (!query.success) return res.status(400).json({ success: false, message: "Invalid page." });
  if (!await Application.exists(req.application)) throw missing();
  const rows = await Activity.find({ owner: req.user._id, application: req.params.id }).select("-owner -application")
    .sort({ revision: -1 }).skip((query.data.page - 1) * 20).limit(21).lean();
  res.json({ success: true, activity: { items: rows.slice(0, 20), more: rows.length > 20 } });
});

const change = operation => async (req, res) => {
  const { revision, ...data } = req.body;
  const application = await mutate(req.application, revision, operation?.(data, req.params));
  res.json({ success: true, application });
};
router.put("/:id", validate.edit, change(data => record => record.set(data)));
router.put("/:id/status", validate.status, change(({ status }) => (record, entry) => transition(record, status, entry)));
router.put("/:id/archive", validate.archive, change(({ archived }) => (record, entry) => {
  record.archived = archived;
  entry.events.push(archived ? "Application archived" : "Application restored");
}));
router.put("/:id/links", validate.link, change(({ resource, id }) => (record, entry, session) =>
  attach(record, entry, resource, id, session)));
router.delete("/:id", validate.remove, change());
for (const collection of ["interviews", "reminders"]) {
  const path = "/:id/" + collection;
  const handler = change(({ item }, { itemId }) => schedule(collection, itemId, item));
  router.post(path, validate[collection], handler);
  router.put(path + "/:itemId", validate[collection], handler);
  router.delete(path + "/:itemId", validate.remove, handler);
}

const snapshotPath = "/:id/snapshots/:snapshot";
router.param("snapshot", async (req, res, next, id) => {
  if (!validate.id.safeParse(id).success) throw missing();
  const record = await Snapshot.findOne({ owner: req.user._id, application: req.params.id, _id: id }).lean();
  if (!record) throw missing();
  const { title, template, layout, version } = record;
  req.snapshot = { id, title, template, layout, version, revision: 0, status: "edited" };
  next();
});
router.get(snapshotPath, (req, res) => res.json({ success: true, resume: req.snapshot }));
router.post(snapshotPath + "/pdf", pdfLimit, pdfOptions, async (req, res) => {
  await sendPdf(req, res, req.snapshot, () => Snapshot.exists({ owner: req.user._id, _id: req.snapshot.id }));
});
router.post(snapshotPath + "/copy", limit(10), async (req, res) => {
  const { title, layout, template } = req.snapshot;
  const draft = await Resume.create({ owner: req.user._id, title: title.slice(0, 52) + " · Copy", layout, template });
  res.status(201).json({ success: true, resume: { id: draft.id } });
});
module.exports = router;
