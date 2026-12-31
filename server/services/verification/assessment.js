const { domainOf, companyKey, redact } = require("./input");

const unknown = "Unable to Verify";
const limited = "Limited Evidence";
const risk = "Potential Risk";
const verified = "Verified";
const host = url => new URL(url).hostname;
const key = text => companyKey(text || "");
const named = (text, name) => key(name) && (" " + key(text) + " ").includes(" " + key(name) + " ");

const checks = [
  [/\b(?:pay|send|transfer|remit|submit|required|mandatory)\b.{0,45}\b(?:fees?|deposits?|advance payments?|upfront payments?|training costs?)\b|\b(?:(?:training|placement|registration|recruitment|processing) fees?|(?:security |refundable )?deposits?|advance payments?) (?:is |are )?(?:required|mandatory|payable)/i,
    "The wording suggests an advance payment or recruitment fee. Check who is asking for money."],
  [/\b(?:send|share|provide|submit|upload|enter)\b.{0,55}\b(?:bank (?:details|account)|password|otp|one.time (?:code|password)|social security|ssn|passport|aadhaar|credit card)\b/i,
    "The text requests sensitive information. Check the recipient and hiring stage before sharing anything."],
  [/\b(?:guaranteed (?:earnings|income|salary)|earn .{0,18}(?:per day|daily).{0,30}(?:no experience|no work)|unlimited income|money for doing nothing)\b/i,
    "The compensation language promises unusually easy or guaranteed earnings."],
  [/\b(?:accept (?:the |this )?(?:offer )?(?:immediately|now|today|within \d+ (?:minutes|hours))|act now|offer expires (?:today|in \d+ hours))\b/i,
    "The text pressures applicants to decide quickly."],
  [/\b(?:telegram|whatsapp|signal) only\b|\bonly (?:on|via|through) (?:telegram|whatsapp|signal)\b/i,
    "The posting restricts contact to a messaging app. Confirm the contact independently."],
  [/\b(?:reship packages|forward money|receive and transfer funds|deposit (?:a |our )?(?:cheque|check))\b/i,
    "The duties mention moving money or packages. Confirm these responsibilities with the employer."],
];

function postingWarnings(text) {
  const sentences = text.split(/[.!?;\n]+/).filter(value => !/\b(?:never|do not|don't|will not|no fees?|not required|avoid)\b/i.test(value));
  const messages = checks.filter(([pattern]) => sentences.some(value => pattern.test(value))).map(([, message]) => message);
  if (/no experience (?:required|needed)/i.test(text) && /\b[2-9]\d*\+? years? (?:of )?experience (?:required|mandatory)/i.test(text)) {
    messages.push("The experience requirements appear to contradict each other.");
  }
  return messages;
}

function assess(input, evidence) {
  const { directory, registry, name, primary, supplied, target, career, job, registrationData, sources } = evidence;
  const limits = [...evidence.limits];
  const findings = [];
  function add(kind, text, ...ids) {
    findings.push({ id: "F" + (findings.length + 1), kind, text, sources: [...new Set(ids.filter(Boolean))] });
  }
  const ambiguous = !!(directory?.ambiguous || registry?.ambiguous);
  const listed = directory?.site && domainOf(host(directory.site));
  const matchingPage = !!(listed && evidence.canonical && primary.https && domainOf(primary.host) === listed &&
    named(primary.name + " " + primary.title + " " + primary.text.slice(0, 2500), name));
  const legal = !!(registry?.lei && registry.status === "ACTIVE" && directory?.lei === registry.lei);
  if (directory?.name) add("support", "A public directory lists " + directory.name + ".", directory.id);
  if (registry?.lei) add("support", "A legal entity record matches the name " + registry.name + " (" + registry.status + ").", registry.id);
  for (const source of sources) {
    if (["Professional profile", "News", "Regulator", "Government registry"].includes(source.category)) {
      add("context", "A " + source.category.toLowerCase() + " page mentions this name. Check that it refers to the same organization.", source.id);
    }
  }
  if (matchingPage) add("support", "The directory domain and the organization named on the website agree.", directory.id, primary.id);
  else if (supplied) add("context", "The submitted site responded. Its ownership is unconfirmed.", supplied.id);
  if (ambiguous) limits.push("Multiple identities or domains are possible. Provide the exact legal name, country and employer URL.");
  if (!legal) limits.push("No active legal record was linked to a unique directory identifier.");
  if (!matchingPage) limits.push("An official website could not be corroborated. Check the legal name and website.");
  if (!registrationData?.registered && target) limits.push("No public registration date was available for the domain.");
  if (!career) limits.push("No careers page was confirmed. A missing listing does not imply wrongdoing.");
  const corroborated = matchingPage && legal && !ambiguous;
  const differentSite = !!(corroborated && input.website && domainOf(host(input.website)) !== listed &&
    (!supplied || domainOf(supplied.host) !== listed));
  if (differentSite) add("warning", "The submitted domain differs from the independently linked company domain. Confirm any subsidiary or regional site.",
    "Input", directory.id, primary.id, registry.id);
  const companyOutcome = differentSite ? risk : corroborated ? verified :
    directory?.name || registry?.lei || supplied || ambiguous ? limited : unknown;
  if (job) add("context", "A public posting was retrieved. Its stated employer and title are claims from the listing.", job.id);
  if (registrationData?.registered) add("context", "RDAP reports a registration date of " +
    registrationData.registered.slice(0, 10) + " for the checked domain.", registrationData.id);
  const role = input.role || redact(job?.title || "");
  const jobProvided = !!(role || input.description || input.postingUrl || input.recruiter);
  const jobRisks = [];
  function warn(message, ...ids) {
    jobRisks.push(message);
    add("warning", message, ...ids);
  }
  for (const [text, source] of [[input.description, "Input"], [job?.description, job?.id]]) {
    if (text) for (const message of postingWarnings(text)) warn(message, source);
  }
  if (job?.company && input.company && key(job.company) !== key(input.company)) {
    warn("The posting names a different employer. Check the legal entity or recruiting agency.", job.id, "Input");
  }
  if (job?.title && input.role && key(job.title) !== key(input.role)) {
    warn("The submitted role and published job title differ. Check the exact requisition.", job.id, "Input");
  }
  const extracted = job?.description.match(/@([a-z\d.-]{1,250}\.[a-z]{2,})/i)?.[1];
  const recruiter = input.recruiter || extracted?.toLowerCase();
  let recruiterMatch = "Not checked";
  if (recruiter && corroborated) {
    const same = domainOf(recruiter) === listed;
    recruiterMatch = same ? "Same registrable domain" : "Different domain";
    const ids = [input.recruiter ? "Input" : job.id, directory.id, primary.id];
    if (!same) warn("The recruiter domain differs from the corroborated website. Verify the agency or sender with HR.", ...ids);
    else add("context", "Recruiter and website domains match. Sender identity remains unconfirmed.", ...ids);
  } else if (recruiter) limits.push("A recruiter domain was supplied, but the company domain is unconfirmed.");
  const roleListed = !!(corroborated && career?.roleFound && career.url.startsWith("https://"));
  const exactPosting = !!(roleListed && job?.url.startsWith("https://") && career.linkedJob && job.title && job.company && key(job.company) === key(name));
  if (roleListed) add("support", "The role text appears on the linked careers page.", career.id, primary.id);
  if (exactPosting) add("support", "The careers page links to this posting and the named employer matches.", career.id, job.id);
  if (jobProvided && !exactPosting) limits.push("The exact job and recruiter could not be independently confirmed.");
  const jobEvidence = !!(job || roleListed || (corroborated && (recruiter || input.description)));
  const jobOutcome = !jobEvidence ? unknown : jobRisks.length ? risk : exactPosting && !differentSite ? verified : limited;
  if (!sources.length) limits.push("No external evidence was retrieved. Submitted text alone cannot establish an identity.");
  if (jobProvided && !jobEvidence) limits.push("Only submitted job details are available. Review any text warnings independently.");
  const domain = target && domainOf(target);
  const page = supplied || (primary?.host === target ? primary : undefined);
  const steps = [
    "Contact HR using independently located contact details. Confirm the recruiter and job reference.",
    "Open the employer’s careers page directly and compare the title, location, pay and responsibilities.",
    "Avoid advance payments. Keep banking details, identification documents and one-time codes private.",
  ];
  if (!corroborated) steps.unshift("Check the full legal name, registration number and business location with the relevant government registry.");
  return {
    companyOutcome, jobOutcome, findings, limits, sources, steps,
    company: {
      name: name || "", ambiguous, industry: directory?.industry, headquarters: directory?.location,
      registry: registry?.lei ? registry : undefined, directoryId: directory?.id, labelId: directory?.labelId,
      website: corroborated ? primary.url : undefined, websiteId: corroborated ? primary.id : undefined,
      careers: corroborated && career?.url.startsWith("https://") ? career.url : undefined, careerId: career?.id,
    },
    posting: { provided: jobProvided, role, employer: redact(job?.company || ""), location: redact(job?.location || ""),
      source: job?.id, roleListed, exactPosting },
    domain: {
      host: target || "", domain, https: page?.https, redirects: page?.redirects, source: page?.id,
      similarity: domain && key(name) ? (key(domain.split(".")[0]).replaceAll(" ", "") === key(name).replaceAll(" ", "")
        ? "Name matches domain label" : "Different wording") : "Unknown",
      recruiter, recruiterMatch, registration: registrationData,
    },
  };
}

module.exports = { assess, postingWarnings };
