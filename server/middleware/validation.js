const { z } = require("zod");

const text = (max = 120) => z.string().trim().max(max);
const required = max => text(max).min(1);
const email = text(254).toLowerCase().pipe(z.email());
const website = text(500).pipe(z.union([z.literal(""), z.httpUrl()])).optional();
const description = text(2000).optional();
const dates = text(80).optional();
const entries = fields => z.array(z.strictObject(fields)).max(30).default([]);

const credentials = {
  email,
  password: z.string().min(1).max(72).refine(value => Buffer.byteLength(value) <= 72),
};

const register = z.strictObject({
  ...credentials,
  name: required(100),
  password: credentials.password.refine(value => [...value].length >= 12 && value.trim().length > 0),
});
const login = z.strictObject(credentials);

const profile = z.strictObject({
  personal: z.strictObject({
    fullName: required(100), headline: text().optional(), email,
    phone: text(40).optional(), location: text().optional(), website, summary: description,
  }),
  education: entries({ school: required(), degree: text().optional(), dates, description }),
  skills: z.array(required(60)).max(100).default([]),
  achievements: z.array(required(400)).max(30).optional(),
  experience: entries({ role: required(), company: text().optional(), dates, description }),
  projects: entries({ name: required(), link: website, description }),
  certifications: entries({ name: required(), issuer: text().optional(), dates }),
});
const resume = z.strictObject({
  title: required(60),
  template: z.enum(["modern", "classic", "studio"]),
});

function validate(schema, message) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ success: false, message });
    req.body = result.data;
    next();
  };
}

const job = z.strictObject({
  title: required(160),
  company: text(160).default(""),
  location: text(160).default(""),
  description: required(20000).min(60),
});

const generation = {
  requestId: z.uuid(),
  profileUpdatedAt: z.iso.datetime().optional(),
};
const title = required(60);
const generate = z.strictObject({
  ...generation, title, targetRole: required(160),
  analysisId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  analysisUpdatedAt: z.iso.datetime().optional(),
});

module.exports = {
  validate,
  generate: validate(generate, "Enter a title (60 characters), a target role (160 characters) and a valid generation request."),
  regenerate: validate(z.strictObject(generation), "Invalid regeneration request."),
  rename: validate(z.strictObject({ title }), "Enter a title of up to 60 characters."),
  confirm: validate(z.strictObject({ confirmed: z.literal(true) }), "Confirm the facts in this version first."),
  job: validate(job, "Enter a job title and a description between 60 and 20,000 characters. Keep other fields within 160 characters."),
  posting: validate(z.strictObject({ url: required(2048) }), "Enter a public job posting URL of up to 2,048 characters."),
  register: validate(register, "Enter a name, a valid email and a password of at least 12 characters (up to 72 bytes)."),
  login: validate(login, "Enter a valid email and password."),
  profile: validate(profile, "Check your name, email, links and section entries. Links must start with http:// or https://."),
  resume: validate(resume, "Enter a title of up to 60 characters and choose a valid template."),
};
