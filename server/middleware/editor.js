const { z } = require("zod");
const { validate } = require("./validation");

const text = max => z.string().max(max).refine(value => !/[\p{Cc}]/u.test(value.replace(/[\n\r\t]/g, "")));
const short = text(160);
const description = text(6000);
const link = text(500).refine(value => !value || /^https?:\/\//i.test(value) && z.httpUrl().safeParse(value).success);
const proof = z.string().regex(/^(profile|generated|manual)\.[a-f0-9]{64}$/).optional();
const dates = text(80);
const fields = {
  personal: {
    fullName: short, headline: short, email: z.union([z.literal(""), z.email().max(254)]),
    phone: text(40), location: short, website: link, linkedin: link.optional(), github: link.optional(),
  },
  summary: { description, proof },
  skills: { name: text(100) },
  softSkills: { name: text(100) },
  experience: { role: short, company: short, dates, description, proof },
  projects: { name: short, link, description, proof },
  education: { school: short, degree: short, dates, description },
  certifications: { name: short, issuer: short, dates },
  achievements: { name: text(600) },
  custom: { name: short, dates, description },
};
const common = { id: z.uuid(), hidden: z.boolean() };
const section = z.discriminatedUnion("kind", Object.entries(fields).map(([kind, shape]) => {
  const limit = ["personal", "summary"].includes(kind) ? 1 : ["skills", "softSkills"].includes(kind) ? 100 : 50;
  return z.strictObject({
    ...common, kind: z.literal(kind), label: text(60),
    entries: z.array(z.strictObject({ ...common, ...shape })).max(limit),
  });
}));
const design = z.strictObject({
  font: z.enum(["Arial", "Georgia", "Verdana", "Times New Roman"]),
  size: z.int().min(9).max(14), heading: z.int().min(12).max(22),
  accent: z.enum(["#5135ba", "#20304a", "#066355", "#8c3152", "#21558d", "#292929"]),
  line: z.number().min(1.15).max(1.8), spacing: z.int().min(4).max(28), margin: z.int().min(10).max(28),
});
const layout = z.strictObject({
  design,
  sections: z.array(section).max(20).refine(sections => {
    const kinds = sections.map(item => item.kind).filter(kind => kind !== "custom");
    const ids = sections.flatMap(item => [item.id, ...item.entries.map(entry => entry.id)]);
    return new Set(kinds).size === kinds.length && new Set(ids).size === ids.length;
  }),
});
const edits = z.strictObject({
  title: text(60).trim().min(1),
  template: z.enum(["modern", "classic", "minimal", "studio"]),
  layout,
});
const revision = z.int().min(0);
const save = edits.extend({ revision });
const duplicate = z.strictObject({
  revision, mode: z.enum(["working", "duplicate"]), edits: edits.optional(),
}).refine(value => value.mode !== "working" || !value.edits);
const version = z.strictObject({ revision, confirmed: z.literal(true), requestId: z.uuid() });
const rewrite = z.strictObject({
  kind: z.enum(["summary", "experience", "projects"]), id: z.uuid(),
  text: description.refine(value => value.trim().length > 0),
  action: z.enum(["improve", "shorten", "clarify", "bullets", "tailor"]),
});
const invalid = "Check the title, email, web links, field lengths and layout settings. Links need http:// or https://.";

module.exports = {
  edits,
  save: validate(save, invalid), duplicate: validate(duplicate, invalid),
  version: validate(version, "Confirm you reviewed the facts before saving a version."),
  rewrite: validate(rewrite, "Select a summary or description of up to 6,000 characters and a writing action."),
};
