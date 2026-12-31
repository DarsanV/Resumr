const { z } = require("zod");
const { getDomain } = require("tldts");
const { validate } = require("../../middleware/validation");

function domainOf(host) {
  return getDomain(host, { allowPrivateDomains: true }) || "";
}

function webAddress(value) {
  if (!/^https?:\/\//i.test(value) || value.length > 2048 || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !!domainOf(url.hostname) && !/\.(localhost|local|internal|home|lan|onion)\.?$/i.test(url.hostname) && !url.port && !url.username && !url.password &&
    ![...url.searchParams].some(([name, item]) =>
      /token|password|signature|secret|api[_-]?key|auth|session|^code$|^email$/i.test(name) || item.includes("@"));
}

function redact(text) {
  return text.replace(/\S+/g, token => token.includes("@") ? "[email]" : token)
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/(?:\+?\d[ ().-]*){9,}/g, "[number]")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "");
}

function companyKey(value) {
  return value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim().replace(/(?: (?:incorporated|corporation|corp|inc|limited|ltd|llc|plc|gmbh|pvt|private))+$/, "");
}

const text = max => z.string().trim().max(max).default("");
const address = z.string().trim().refine(webAddress).transform(value => {
  const url = new URL(value);
  url.hash = "";
  return url.href;
});
const request = z.strictObject({ requestId: z.uuid() });
const start = request.extend({
  analysisId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  company: text(160), role: text(160), location: text(160), description: text(20000),
  website: address.optional(), postingUrl: address.optional(),
  references: z.array(address).max(3).default([]),
  recruiter: text(254).transform(value => value.toLowerCase().split("@").at(-1))
    .refine(value => !value || (/^[a-z\d.-]+$/.test(value) && !!domainOf(value))),
}).refine(data => data.company || data.analysisId || data.website || data.postingUrl || data.description);

function snapshot(fields, job) {
  const description = fields.description || job?.description || "";
  // Keep the domain for comparison, never the recruiter's mailbox.
  const contact = description.match(/@([a-z\d.-]{1,250}\.[a-z]{2,})/i)?.[1];
  const company = description.match(/^(?:company|employer|organization):[ \t]*(.{1,160})$/im)?.[1]?.trim();
  const role = description.match(/^(?:job title|role|position):[ \t]*(.{1,160})$/im)?.[1]?.trim();
  return {
    company: redact(fields.company || job?.company || company || ""), location: redact(fields.location || job?.location || ""),
    role: redact(fields.role || job?.title || role || ""), description: redact(description),
    recruiter: fields.recruiter || contact?.toLowerCase() || "",
    website: fields.website, postingUrl: fields.postingUrl, references: fields.references,
  };
}

module.exports = {
  domainOf, companyKey, webAddress, redact, snapshot,
  validateStart: validate(start, "Enter a company, posting or saved analysis. Use public HTTP(S) URLs and a valid recruiter domain."),
  validateRepeat: validate(request, "A verification request ID is required."),
};
