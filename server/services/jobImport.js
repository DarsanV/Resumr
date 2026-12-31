const { load } = require("cheerio/slim");
const { readPublic } = require("./publicWeb");
const ServiceError = require("./ServiceError");
const fallback = () => new ServiceError(422, "Could not read a public job posting. Paste the job description instead.");

function posting($) {
  for (const el of $('script[type="application/ld+json"]')) {
    try {
      const tree = JSON.parse($(el).text());
      const nodes = [tree].flat().flatMap(node => node?.["@graph"] ?? node);
      const job = nodes.find(node => [node?.["@type"]].flat().includes("JobPosting"));
      if (job) return job;
    } catch {
      // Ignore malformed metadata and try the visible posting.
    }
  }
  return {};
}

function clean($) {
  if ($("*").length > 15000) throw fallback();
  $("script,style,form,noscript,nav,footer,svg,iframe,template,[hidden],[aria-hidden=true]").remove();
}

// Walk once instead of inserting new siblings for every paragraph.
function visibleText(nodes) {
  const lines = [];
  const breaks = new Set(["br", "p", "li", "h1", "h2", "h3", "h4", "div", "section"]);
  function read(node, depth) {
    if (depth > 100) throw fallback();
    if (node.type === "text") lines.push(node.data);
    if (breaks.has(node.name)) lines.push("\n");
    for (const child of node.children ?? []) read(child, depth + 1);
    if (breaks.has(node.name)) lines.push("\n");
  }
  for (const node of nodes) read(node, 0);
  return lines.join("").split("\n").map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}

function parseJob(html) {
  if (html.split("<", 32001).length > 32000) throw fallback();
  const $ = load(html);
  const job = posting($);
  const plain = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  const pageTitle = plain($("head title").first().text() || $("title").first().text());
  // Some job boards place the employer logo in navigation removed below.
  const board = $('meta[property="og:url"]').attr("content");
  const application = /^Job Application for /i.test(pageTitle) || URL.parse(board)?.hostname === "job-boards.greenhouse.io";
  const logos = new Set(application ? $("img[alt]").toArray().map(image => plain($(image).attr("alt")))
    .filter(alt => /^.+ logo$/i.test(alt) && !/^greenhouse logo$/i.test(alt)) : []);
  clean($);
  const address = [job.jobLocation].flat()[0]?.address;
  const location = typeof address === "string" ? address :
    [address?.addressLocality, address?.addressRegion, address?.addressCountry?.name ?? address?.addressCountry]
      .filter(value => typeof value === "string").join(", ");
  const source = typeof job.description === "string" && job.description.trim() ? load(job.description) : null;
  if (source) clean(source);
  const area = $("[itemprop=description], .job__description, .job-description, #job-description, #content").first();
  const body = source ? source.root() : area.length ? area : $("main,article,[role=main]").first();
  const description = visibleText(body);
  if (description.length < 60 || /verify you are human|enable javascript to continue|access denied|captcha/i.test(description)) {
    throw fallback();
  }
  return {
    title: plain(job.title) || plain($("h1").first().text()),
    company: plain(job.hiringOrganization?.name) || plain(pageTitle.match(/^Job Application for .+ at (.+)$/i)?.[1])
      || plain($("[itemprop=hiringOrganization], .company-name").first().text())
      || (logos.size === 1 ? [...logos][0].slice(0, -5) : ""),
    location: plain(location) || (job.jobLocationType === "TELECOMMUTE" ? "Remote" :
      plain($("[itemprop=jobLocation], .job__location, .location").first().text())),
    description: description.slice(0, 20000),
    truncated: description.length > 20000,
  };
}

async function importJob(input, options) {
  try {
    return parseJob((await readPublic(input, options)).data);
  } catch {
    throw fallback();
  }
}

module.exports = { importJob, parseJob, clean, visibleText };
