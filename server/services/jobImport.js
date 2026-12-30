const { lookup } = require("node:dns/promises");
const http = require("node:http");
const https = require("node:https");
const { isIP } = require("node:net");
const ipaddr = require("ipaddr.js");
const { load } = require("cheerio/slim");
const ServiceError = require("./ServiceError");

const maxBytes = 1_500_000;
const fallback = () => new ServiceError(422, "Could not read a public job posting. Paste the job description instead.");

function publicAddress(address) {
  const ip = ipaddr.parse(address);
  return ip.range() === "unicast" && (ip.kind() === "ipv4" || ip.match(ipaddr.parse("2000::"), 3));
}

async function destination(url, resolve) {
  if (!["http:", "https:"].includes(url.protocol) || url.port || url.username || url.password
      || url.href.length > 2048) throw fallback();
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(host);
  if (!family && (!host.includes(".") || /\.(localhost|local|internal|home|lan)\.?$/i.test(host))) throw fallback();
  const results = family ? [{ address: host, family }] : await resolve(host, { all: true });
  if (!results.length || !results.every(({ address }) => publicAddress(address))) throw fallback();
  return results.find(item => item.family === 4) ?? results[0];
}

function download(url, address, signal) {
  const transport = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    // Pin the vetted IP, preserving the original host for SNI and certificate checks.
    const request = transport.get(url, {
      agent: false, signal, autoSelectFamily: false, family: address.family,
      lookup: (host, options, callback) => callback(null, address.address, address.family),
      headers: { Accept: "text/html, application/xhtml+xml", "Accept-Encoding": "identity", "User-Agent": "Resumr/1.0" },
    }, response => {
      const { statusCode, headers } = response;
      response.on("error", reject);
      if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
        response.destroy();
        return resolve({ redirect: headers.location });
      }
      if (statusCode !== 200 || !/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(headers["content-type"])
          || Number(headers["content-length"]) > maxBytes) {
        response.destroy();
        return reject(fallback());
      }
      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > maxBytes) response.destroy(fallback());
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({ html: Buffer.concat(chunks).toString("utf8") }));
    });
    request.on("error", reject);
  });
}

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
  clean($);
  const plain = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  const pageTitle = plain($("head title").first().text() || $("title").first().text());
  const logo = $("img[alt]").toArray().map(image => plain($(image).attr("alt")))
    .find(alt => /^.+ logo$/i.test(alt));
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
      || (pageTitle.startsWith("Job Application for ") ? plain(logo?.slice(0, -5)) : ""),
    location: plain(location) || (job.jobLocationType === "TELECOMMUTE" ? "Remote" :
      plain($("[itemprop=jobLocation], .job__location, .location").first().text())),
    description: description.slice(0, 20000),
    truncated: description.length > 20000,
  };
}

async function importJob(input, { resolve = lookup, fetchPage = download } = {}) {
  const signal = AbortSignal.timeout(9000);
  const timeout = new Promise((_, reject) => signal.addEventListener("abort", () => reject(fallback()), { once: true }));
  try {
    let url = new URL(input);
    for (let hop = 0; hop <= 3; hop++) {
      const address = await Promise.race([destination(url, resolve), timeout]);
      const page = await fetchPage(url, address, signal);
      if (!page.redirect) return parseJob(page.html);
      const next = new URL(page.redirect, url);
      if (url.protocol === "https:" && next.protocol !== "https:") throw fallback();
      url = next;
    }
  } catch {
    // Never return upstream bodies, URLs, DNS details or internal errors.
    throw fallback();
  }
  throw fallback();
}

module.exports = { importJob, parseJob };
