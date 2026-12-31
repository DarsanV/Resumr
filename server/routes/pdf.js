const { z } = require("zod");
const { Resume } = require("../models/career");
const { validate } = require("../middleware/validation");
const limitPerAccount = require("../middleware/limitPerAccount");
const { generatePdf } = require("../services/pdf");
const { pdfName } = require("../../client/src/components/editor/document.js");
const ServiceError = require("../services/ServiceError");

const options = z.strictObject({
  revision: z.int().min(0), filename: z.string().trim().min(1).max(100), confirmed: z.boolean().optional(),
});
const stale = () => new ServiceError(409, "The saved resume changed. Reopen the export preview and review it again.");

module.exports = function pdfRoute(router, missing) {
  router.post("/:id/pdf", limitPerAccount(8), validate(options, "Check the filename and saved revision."), async (req, res) => {
    const record = await Resume.findOne(req.resumeFilter);
    if (!record) throw missing();
    const { revision, filename, confirmed } = req.body;
    if (record.revision !== revision) throw stale();
    if (record.status === "review" || (record.status === "draft" && !confirmed)) {
      throw new ServiceError(422, "Review and confirm the facts before exporting.");
    }
    const buffer = await generatePdf(req.user.id, record.toObject());
    if (!await Resume.exists({ ...req.resumeFilter, revision: revision || { $in: [0, null] } })) throw stale();
    res.set("X-Content-Type-Options", "nosniff").attachment(pdfName(filename)).type("application/pdf").send(buffer);
  });
};
