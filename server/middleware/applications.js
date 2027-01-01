const { z } = require("zod");
const { validate } = require("./validation");
const { stages, priorities, employment, arrangements, outcomes, categories, types, modes, states,
  instantFor } = require("../../client/src/data/tracker.js");

const id = z.string().regex(/^[a-f0-9]{24}$/);
const text = (max = 160) => z.string().trim().max(max).refine(s => !/[\p{Cc}]/u.test(s.replace(/[\t\r\n]/g, "")));
const required = text().pipe(z.string().min(1));
const choice = options => z.enum([...options, ""]);
const date = z.union([z.literal(""), z.iso.date()]);
const url = text(2048).refine(value => {
  if (!value) return true;
  const parsed = URL.parse(value);
  return /^https?:\/\//i.test(value) && parsed && !parsed.username && !parsed.password && !/[\s\\]/.test(value);
});
const revision = z.int().nonnegative();
const status = z.enum(stages);
const fields = {
  title: required, company: required, description: text(20000), location: text(), website: url, postingUrl: url,
  employment: choice(employment), arrangement: choice(arrangements), salary: text(), currency: z.string().trim().toUpperCase().regex(/^([A-Z]{3})?$/),
  appliedOn: date, deadline: date, recruiter: text(), contact: text(500), source: text(), notes: text(10000),
  priority: choice(priorities),
};
const zone = text(80).refine(value => {
  try { return !!value && !!new Intl.DateTimeFormat("en", { timeZone: value }); } catch { return false; }
});
const timed = { title: required, zone, local: z.iso.datetime({ local: true, precision: -1 }).length(16) };
const schedule = shape => z.strictObject({ ...timed, ...shape }).transform(({ local, ...data }, ctx) => {
  const at = instantFor(local, data.zone);
  if (!at) ctx.addIssue({ code: "custom", message: "Invalid local time" });
  return { ...data, at };
});
const interview = schedule({
  round: text().optional(), kind: z.enum(types), mode: z.enum(modes), state: z.enum(states),
  url: url.optional(), location: text(500).optional(), preparation: text(4000).optional(), outcome: text(1000).optional(),
});
const reminder = schedule({ kind: z.enum(categories), done: z.boolean().default(false) });
const body = (shape, message = "Check the required fields, dates and HTTP(S) links.") => validate(z.strictObject(shape), message);
const page = z.coerce.number().int().min(1).max(10000).default(1);
const list = z.strictObject({
  page, limit: z.coerce.number().int().min(1).max(50).default(24),
  q: text(), status, priority: z.enum(priorities), employment: z.enum(employment),
  outcome: z.enum(outcomes), from: z.iso.date(), to: z.iso.date(),
  sort: z.enum(["updatedAt", "company", "deadline", "appliedOn"]).default("updatedAt"),
  archived: z.enum(["true", "false"]).default("false"),
}).partial({ q: true, status: true, priority: true, employment: true, outcome: true, from: true, to: true })
  .refine(data => !data.from || !data.to || data.from <= data.to);

module.exports = {
  list, activity: z.strictObject({ page }), id,
  create: body({ ...z.strictObject(fields).partial().shape, title: required, company: required, reminder: reminder.optional(),
    requestId: z.uuid(), status: status.default("Saved"), analysisId: id.optional(), allowDuplicate: z.boolean().optional() }),
  edit: validate(z.strictObject(fields).partial().extend({ revision }), "Check the company, job title, dates and links."),
  status: body({ revision, status }), archive: body({ revision, archived: z.boolean() }),
  link: body({ revision, resource: z.enum(["resume", "analysis", "verification"]), id }),
  remove: body({ revision }),
  interviews: body({ revision, item: interview }, "Check the interview fields, time zone, local time and meeting URL."),
  reminders: body({ revision, item: reminder }, "Check the reminder title, time zone and local time."),
};
