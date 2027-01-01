const { parseHtml, textContent } = require("./html");
const { readPublic } = require("./publicWeb");
const ServiceError = require("./ServiceError");
const fallback = () => new ServiceError(422, "Could not read a public job posting. Paste the job description instead.");

function posting({ all }) {
  for (const el of all('script[type="application/ld+json"]')) {
    try {
      const tree = JSON.parse(textContent(el));
      const nodes = [tree].flat().flatMap(node => node?.["@graph"] ?? node);
      const job = nodes.find(node => [node?.["@type"]].flat().includes("JobPosting"));
      if (job) return job;
    } catch {
      // Ignore malformed metadata and try the visible posting.
    }
  }
  return {};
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
  const page = parseHtml(html);
  const { first, text } = page;
  const job = posting(page);
  const plain = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  const pageTitle = plain(text("head title") || text("title"));
  // Some job boards place the employer logo in navigation removed below.
  const board = first('meta[property="og:url"]')?.attribs.content;
  const application = /^Job Application for /i.test(pageTitle) || URL.parse(board)?.hostname === "job-boards.greenhouse.io";
  const logos = new Set(application ? page.all("img[alt]").map(image => plain(image.attribs.alt))
    .filter(alt => /^.+ logo$/i.test(alt) && !/^greenhouse logo$/i.test(alt)) : []);
  page.clean();
  const address = [job.jobLocation].flat()[0]?.address;
  const location = typeof address === "string" ? address :
    [address?.addressLocality, address?.addressRegion, address?.addressCountry?.name ?? address?.addressCountry]
      .filter(value => typeof value === "string").join(", ");
  const source = typeof job.description === "string" && job.description.trim() ? parseHtml(job.description) : null;
  source?.clean();
  const area = first("[itemprop=description], .job__description, .job-description, #job-description, #content");
  const body = source?.root || area || first("main,article,[role=main]");
  const description = body ? visibleText([body]) : "";
  if (description.length < 60 || /verify you are human|enable javascript to continue|access denied|captcha/i.test(description)) {
    throw fallback();
  }
  return {
    title: plain(job.title) || plain(text("h1")),
    company: plain(job.hiringOrganization?.name) || plain(pageTitle.match(/^Job Application for .+ at (.+)$/i)?.[1])
      || plain(text("[itemprop=hiringOrganization], .company-name"))
      || (logos.size === 1 ? [...logos][0].slice(0, -5) : ""),
    location: plain(location) || (job.jobLocationType === "TELECOMMUTE" ? "Remote" :
      plain(text("[itemprop=jobLocation], .job__location, .location"))),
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

module.exports = { importJob, parseJob, visibleText };
