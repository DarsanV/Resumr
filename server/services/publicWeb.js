const { lookup } = require("node:dns/promises");
const http = require("node:http");
const https = require("node:https");
const { isIP } = require("node:net");
const ipaddr = require("ipaddr.js");
const ServiceError = require("./ServiceError");

const maxBytes = 1_500_000;
const fallback = () => new ServiceError(422, "Could not read the public resource.");

function publicAddress(address) {
  const ip = ipaddr.parse(address);
  return ip.range() === "unicast" && (ip.kind() === "ipv4" || (
    ip.match(ipaddr.parse("2000::"), 3) && !["2001::/23", "2002::/16", "3fff::/20"]
      .some(range => ip.match(ipaddr.parseCIDR(range)))
  ));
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

function download(url, address, signal, json) {
  const transport = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    // Pin the vetted IP, preserving the original host for SNI and certificate checks.
    const request = transport.get(url, {
      agent: false, signal, autoSelectFamily: false, family: address.family,
      lookup: (host, options, callback) => callback(null, address.address, address.family),
      headers: { Accept: json ? "application/json, application/rdap+json" : "text/html, application/xhtml+xml", "Accept-Encoding": "identity", "User-Agent": "Resumr/1.0" },
    }, response => {
      const { statusCode, headers } = response;
      response.on("error", reject);
      if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
        response.destroy();
        return resolve({ redirect: headers.location });
      }
      const mime = json ? /^application\/(?:[\w.-]+\+)?json(;|$)/i : /^(text\/html|application\/xhtml\+xml)(;|$)/i;
      if (statusCode !== 200 || !mime.test(headers["content-type"])
          || (headers["content-encoding"] && headers["content-encoding"] !== "identity")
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

// Pin every hop independently. A shared deadline and budget can bound a
// collection of requests even when upstream sites redirect or DNS stalls.
async function readPublic(input, {
  resolve = lookup, fetchPage = download, json = false, signal: outer,
  consume = () => {}, allowed = () => true, timeout = 9000,
} = {}) {
  const deadline = AbortSignal.timeout(timeout);
  const signal = outer ? AbortSignal.any([outer, deadline]) : deadline;
  const expired = new Promise((_, reject) => signal.addEventListener("abort", () => reject(fallback()), { once: true }));
  let url = new URL(input);
  const redirects = [];
  for (let hop = 0; hop <= 3; hop++) {
    signal.throwIfAborted();
    if (!allowed(url)) throw fallback();
    consume();
    const address = await Promise.race([destination(url, resolve), expired]);
    const response = await Promise.race([fetchPage(url, address, signal, json), expired]);
    if (!response.redirect) {
      return { url: url.href, redirects, data: json ? JSON.parse(response.html) : response.html,
        retrievedAt: new Date().toISOString() };
    }
    const next = new URL(response.redirect, url);
    if (url.protocol === "https:" && next.protocol !== "https:") throw fallback();
    redirects.push(url.origin);
    url = next;
  }
  throw fallback();
}

module.exports = { readPublic };
