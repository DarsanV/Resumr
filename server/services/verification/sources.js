const { load } = require("cheerio/slim");
const { readPublic } = require("../publicWeb");
const { clean, visibleText, parseJob } = require("../jobImport");
const { webAddress, domainOf, companyKey, redact } = require("./input");

const cache = new Map();
const short = (text, length = 180) => redact(String(text || "")).replace(/\s+/g, " ").trim().slice(0, length);
const wiki = params => "https://www.wikidata.org/w/api.php?" + new URLSearchParams({ ...params, format: "json" });
const hostOf = url => new URL(url).hostname;
const matches = (host, suffix) => host === suffix || host.endsWith("." + suffix);
const isPublic = url => webAddress(url.href);

function pageInfo({ data, url }) {
  if (data.split("<", 32001).length > 32000) throw new Error();
  const $ = load(data);
  // Keep navigation and footer URLs for discovery before cleaning article text.
  const anchors = $("a[href]").slice(0, 500);
  clean($);
  const text = visibleText($("body").length ? $("body") : $.root()).slice(0, 50000);
  const title = short($("title").first().text() || $("h1").first().text());
  if (!title || text.length < 40 || /captcha|request has been blocked|access denied|verify you are human|just a moment|sign in to continue|enable javascript to continue/i.test(title + text.slice(0, 500))) throw new Error();
  const links = [];
  for (const node of anchors) {
    const link = URL.parse($(node).attr("href"), url);
    if (link && isPublic(link)) links.push({ label: short($(node).text()), url: link.href });
  }
  return { title, text, links, name: short($('meta[property="og:site_name"]').first().attr("content")) };
}

function referenceCategory(url) {
  const host = hostOf(url);
  if (matches(host, "find-and-update.company-information.service.gov.uk")) return "Government registry";
  if (["ftc.gov", "consumerfinance.gov", "fca.org.uk", "sec.gov", "actionfraud.police.uk"].some(d => matches(host, d))) return "Regulator";
  if (["reuters.com", "bbc.com", "bbc.co.uk", "apnews.com", "theguardian.com"].some(d => matches(host, d))) return "News";
  if (matches(host, "linkedin.com") && new URL(url).pathname.startsWith("/company/")) return "Professional profile";
  return "";
}

async function collect(input, { read = readPublic, refresh = false, search = process.env.VERIFY_SEARCH !== "off" } = {}) {
  const signal = AbortSignal.timeout(18000);
  let budget = 22;
  const consume = () => { if (--budget < 0) throw new Error(); };
  const sources = [], limits = [];
  function cite(category, page, title, summary, supplied = false) {
    const id = "S" + (sources.length + 1);
    sources.push({ id, category, title: short(title), url: page.url, retrievedAt: page.retrievedAt,
      summary: short(summary, 440), supplied });
    return id;
  }
  async function attempt(label, task) {
    try { return await task(); } catch {
      limits.push(label + " was unavailable, restricted or could not be read within the limits.");
    }
  }
  // Cache only parsed public directory fields. Never cache a user's posting or web page.
  async function lookup(url, project, ttl = 600000) {
    const cached = cache.get(url);
    if (read === readPublic && !refresh && cached?.expires > Date.now()) return cached.value;
    const response = await read(url, { signal, consume, json: true, timeout: 5000,
      allowed: next => next.origin === new URL(url).origin });
    const value = { ...response, data: project(response.data) };
    if (read === readPublic) {
      if (cache.size >= 200) cache.delete(cache.keys().next().value);
      cache.set(url, { value, expires: Date.now() + ttl });
    }
    return value;
  }
  const page = (url, allowed = isPublic) => read(url, { signal, consume, timeout: 5500, allowed });

  async function website(url, supplied) {
    const response = await page(url);
    const info = pageInfo(response);
    const host = hostOf(response.url);
    const id = cite("Website", response, info.title, "Page heading or title: " + info.title, supplied);
    return { ...info, id, host, url: response.url, redirects: response.redirects, https: response.url.startsWith("https:") };
  }

  async function posting() {
    const result = await page(input.postingUrl);
    const job = parseJob(result.data);
    const id = cite("Job posting", result, job.title || "Job posting", [job.company, job.title, job.location].filter(Boolean).join(" · ") ||
      job.description.slice(0, 200), true);
    if (job.truncated) limits.push("Only the first 20,000 characters of the posting were analyzed.");
    return { ...job, id, url: result.url };
  }

  async function directory(name) {
    const term = name.replace(/(?:,?\s+(?:Inc|Corporation|LLC|Ltd|Limited)\.?)+$/i, "");
    const results = await lookup(wiki({ action: "wbsearchentities", language: "en", limit: "6", search: term }),
      data => data.search.filter(row => companyKey(row.label) === companyKey(name) && /^Q\d+$/.test(row.id))
        .map(row => ({ id: row.id, label: short(row.label), description: short(row.description) })));
    const candidatesByName = results.data.filter(row => /company|corporation|business|firm|organization|foundation|enterprise|manufacturer|bank|subsidiary|employer|startup|nonprofit|agency/i.test(row.description));
    // Use a submitted location only to narrow existing exact-name candidates.
    const location = companyKey(input.location || "");
    const local = location.length >= 3 ? candidatesByName.filter(row =>
      (" " + companyKey(row.description) + " ").includes(" " + location + " ")) : [];
    const entries = local.length === 1 ? local : candidatesByName;
    if (!entries.length) return;
    if (entries.length > 1) {
      const id = cite("Directory search", results, "Wikidata company search", entries.map(e => e.description).join(" · "));
      return { ambiguous: true, id };
    }
    const item = entries[0];
    const record = await lookup(wiki({ action: "wbgetentities", ids: item.id, props: "claims" }), data => {
      const claims = data.entities[item.id].claims;
      function values(key) {
        return (claims[key] || []).filter(c => c.rank !== "deprecated" && !c.qualifiers?.P582)
          .map(c => c.mainsnak.datavalue?.value).filter(Boolean);
      }
      const urls = values("P856").filter(url => typeof url === "string" && webAddress(url));
      return { urls: urls.slice(0, 6), industry: values("P452")[0]?.id, city: values("P159")[0]?.id,
        lei: values("P1278")[0], uk: values("P1320").find(value => /^gb\/[a-z0-9]{8}$/i.test(value))?.slice(3).toUpperCase() };
    });
    const { urls, industry, city, lei, uk } = record.data;
    const domains = new Set(urls.map(url => domainOf(hostOf(url))));
    const submitted = input.website && domainOf(hostOf(input.website));
    const candidates = domains.size === 1 ? urls : urls.filter(url => domainOf(hostOf(url)) === submitted);
    const site = candidates.find(url => url.startsWith("https://")) || candidates[0];
    const id = cite("Public directory", record, item.label + " · Wikidata",
      [item.description, site && "Listed host " + hostOf(site)].filter(Boolean).join(" · "));
    if (!site && domains.size > 1) limits.push("Directory lists multiple website domains. Confirm the correct business unit.");
    const ids = [industry, city].filter(code => /^Q\d+$/.test(code));
    let labels;
    if (ids.length) labels = await attempt("Industry and location labels", () => lookup(wiki({
      action: "wbgetentities", ids: ids.join("|"), props: "labels", languages: "en",
    }), data => Object.fromEntries(ids.map(code => [code, short(data.entities[code]?.labels?.en?.value)]))));
    const details = { industry: labels?.data[industry], location: labels?.data[city] };
    if (labels) details.labelId = cite("Directory labels", labels, "Wikidata industry and location", Object.values(labels.data).join(" · "));
    return { ...details, id, site, lei, uk, name: item.label, ambiguous: !site && domains.size > 1 };
  }

  async function registration(name, directory) {
    const lei = /^[A-Z0-9]{20}$/.test(directory?.lei) ? directory.lei : "";
    const query = new URLSearchParams({ "filter[entity.legalName]": name, "page[size]": "5" });
    const result = await lookup("https://api.gleif.org/api/v1/lei-records" + (lei ? "/" + lei : "?" + query), data =>
      [data.data].flat().filter(Boolean).map(({ id, attributes: { entity } }) => ({
        lei: id, name: short(entity.legalName.name), status: short(entity.status),
        location: [entity.legalAddress.city, entity.legalAddress.country].map(v => short(v)).filter(Boolean).join(", "),
        number: String(entity.registeredAs || "").slice(0, 60),
      })));
    const exact = result.data.filter(row => companyKey(row.name) === companyKey(name));
    if (!exact.length) return;
    const id = cite("Legal entity register", result, "GLEIF · " + name, exact.map(row =>
      [row.name, row.location, row.status, "LEI " + row.lei, row.number].filter(Boolean).join(" · ")).join(" / "));
    return exact.length === 1 ? { ...exact[0], id } : { ambiguous: true, id };
  }

  async function rdap(domain) {
    const suffix = domain.split(".").at(-1);
    const bootstrap = await lookup("https://data.iana.org/rdap/dns.json", data => data.services, 86400000);
    const base = bootstrap.data.find(([list]) => list.includes(suffix))?.[1].find(url => url.startsWith("https://"));
    if (!base) throw new Error();
    const response = await lookup(new URL("domain/" + domain, base).href, data => {
      if (data.ldhName?.toLowerCase() !== domain) throw new Error();
      const date = data.events?.find(e => e.eventAction === "registration")?.eventDate;
      const registered = Date.parse(date) <= Date.now() ? new Date(date).toISOString() : undefined;
      return { registered, statuses: (data.status || []).slice(0, 6).map(v => short(v, 60)) };
    });
    const { registered, statuses } = response.data;
    const id = cite("Domain registration", response, "RDAP · " + domain, [registered || "Registration date unavailable", ...statuses].join(" · "));
    return { id, registered, statuses, ageDays: registered ? Math.floor((Date.now() - Date.parse(registered)) / 86400000) : undefined };
  }

  const [job, supplied] = await Promise.all([
    input.postingUrl && attempt("Job posting", posting),
    input.website && attempt("Submitted website", () => website(input.website, true)),
  ]);
  const name = input.company || short(job?.company) || supplied?.name || "";
  const searchable = name && !/[@:/]/.test(name) && !name.includes("[") && companyKey(name).length >= 2;
  if (!search) limits.push("Directory search is disabled. Only direct sources are available.");
  if (!searchable) limits.push("Enter the full legal or trading name to search independent records.");
  const directoryRecord = search && searchable && await attempt("Wikidata search", () => directory(name));
  const site = directoryRecord?.site;
  const [registry, independent] = await Promise.all([
    search && searchable && await attempt("Legal entity search", () => registration(name, directoryRecord)),
    site && (!input.website || hostOf(site) !== hostOf(input.website) || (supplied && site !== input.website)) && attempt("Directory website", () => website(site, false)),
  ]);
  const primary = independent || supplied;
  const canonical = independent || (supplied && input.website === site ? supplied : undefined);
  const target = supplied?.host || (input.website && hostOf(input.website)) || primary?.host || (site && hostOf(site));
  const careerLink = primary?.links.find(link => /\b(careers?|jobs|join us|open positions)\b/i.test(link.label)) ||
    primary?.links.find(link => /^\/(?:[a-z-]+\/)?(?:careers|jobs)\/?$/i.test(new URL(link.url).pathname));
  async function careers() {
    const result = await page(careerLink.url);
    const info = pageInfo(result);
    const role = input.role || job?.title;
    const roleFound = !!role && role.length >= 3 && (info.text.toLowerCase().includes(role.toLowerCase()) ||
      info.links.some(link => link.label.toLowerCase() === role.toLowerCase()));
    const id = cite("Careers", result, info.title, roleFound ? "Role text appears on the linked page: " + role : "Linked from " + primary.host);
    return { id, roleFound, url: result.url, linkedJob: !!job && info.links.some(link => link.url === job.url) };
  }
  const references = new Set(input.references || []);
  if (/^[A-Z0-9]{8}$/.test(directoryRecord?.uk)) references.add("https://find-and-update.company-information.service.gov.uk/company/" + directoryRecord.uk);
  for (const category of ["Professional profile", "News", "Regulator"]) {
    const link = primary?.links.find(item => referenceCategory(item.url) === category);
    if (link) references.add(link.url);
  }
  async function reference(url) {
    const category = referenceCategory(url);
    if (!category) { limits.push("An additional reference uses an unsupported publisher."); return; }
    const response = await page(url, next => isPublic(next) && referenceCategory(next.href) === category);
    const info = pageInfo(response);
    const index = name ? info.text.toLowerCase().indexOf(name.toLowerCase()) : -1;
    if (index < 0) { limits.push(category + " did not contain the supplied name."); return; }
    cite(category, response, info.title, info.text.slice(index, index + 240), input.references?.includes(url));
  }
  const [registrationData, career] = await Promise.all([
    target && attempt("RDAP", () => rdap(domainOf(target))),
    careerLink && attempt("Careers page", careers),
    ...[...references].slice(0, 7).map(url => attempt("Additional reference", () => reference(url))),
  ]);
  return { name, job, supplied, primary, canonical, target, registry, directory: directoryRecord, career, registrationData, sources, limits };
}

module.exports = { collect };
