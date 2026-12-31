const { Resume } = require("../models/career");
const editor = require("../middleware/editor");
const limitPerAccount = require("../middleware/limitPerAccount");
const { rewrite, verifyLabels } = require("../services/rewrite");
const ServiceError = require("../services/ServiceError");

const conflict = () => new ServiceError(409, "Another tab changed this resume. Reload it or keep your edits in a separate copy.");

function editable(filter, revision) {
  // Records created before the editor have no revision or explicit draft status.
  return { ...filter, seriesId: { $exists: false },
    revision: revision === 0 ? { $in: [0, null] } : revision };
}

function copiedFields(source) {
  const { owner, snapshot, jobSnapshot, match, content, targetRole, analysisId, title, layout, template } = source;
  return { owner, snapshot, jobSnapshot, match, content, targetRole, analysisId, title, layout, template, parentId: source._id };
}

module.exports = function editorRoutes(router, serialize, missing) {
  async function owned(req) {
    const record = await Resume.findOne(req.resumeFilter);
    if (!record) throw missing();
    return record;
  }

  // Content and design share one revision so a layout update cannot roll back typing.
  router.put("/:id/editor", editor.save, async (req, res) => {
    const { revision, ...edits } = req.body;
    verifyLabels(req.user.id, edits.layout);
    const record = await Resume.findOneAndUpdate(editable(req.resumeFilter, revision),
      { $set: edits, $inc: { revision: 1 } }, { returnDocument: "after", runValidators: true });
    if (!record) {
      await owned(req);
      throw conflict();
    }
    res.json({ success: true, revision: record.revision, updatedAt: record.updatedAt });
  });

  router.post("/:id/duplicate", editor.duplicate, async (req, res) => {
    const source = await owned(req);
    const { mode, revision, edits } = req.body;
    const working = mode === "working";
    if (working && !source.seriesId) throw new ServiceError(400, "This draft is already editable.");
    if (source.revision !== revision && !edits) throw conflict();
    if (edits) verifyLabels(req.user.id, edits.layout);
    const record = await Resume.create({
      ...copiedFields(source), ...edits, status: "draft",
      title: (edits?.title ?? source.title).slice(0, 48) + (working ? " · Draft" : " · Copy"),
      workingSeriesId: working ? source.seriesId : undefined,
    });
    res.status(201).json({ success: true, resume: serialize(record) });
  });

  router.post("/:id/versions", editor.version, async (req, res) => {
    const source = await owned(req);
    const { revision, requestId } = req.body;
    const prior = await Resume.findOne({ owner: req.user._id, requestId });
    if (prior) {
      if (prior.status !== "edited" || !prior.parentId?.equals(source._id)) throw conflict();
      return res.json({ success: true, resume: serialize(prior) });
    }
    if (source.seriesId || source.revision !== revision) throw conflict();
    if (!source.layout) throw new ServiceError(422, "Save your draft first.");
    const seriesId = source.workingSeriesId ?? source._id;
    const latest = await Resume.findOne({ owner: req.user._id, seriesId }).sort({ version: -1 }).select("version");
    try {
      const record = await Resume.create({
        ...copiedFields(source), seriesId, version: (latest?.version ?? 0) + 1, status: "edited", requestId,
      });
      res.status(201).json({ success: true, resume: serialize(record) });
    } catch (error) {
      if (error.code === 11000) throw conflict();
      throw error;
    }
  });

  router.post("/:id/rewrite", limitPerAccount(8), editor.rewrite, async (req, res) => {
    const source = await owned(req);
    if (source.seriesId) throw new ServiceError(409, "Open an editable copy first.");
    res.json({ success: true, ...await rewrite(source, req.body) });
  });
};
