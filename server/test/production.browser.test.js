const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createServer } = require("node:https");
const { once } = require("node:events");
const { chromium, firefox, webkit } = require("playwright");

test("built SPA and production sessions over loopback HTTPS with Atlas", {
  skip: !process.env.RESUMR_PRODUCTION_BROWSER,
}, async t => {
  const dir = mkdtempSync(join(tmpdir(), "resumr-local-tls-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const key = join(dir, "key.pem");
  const cert = join(dir, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=localhost", "-keyout", key, "-out", cert], { stdio: "ignore" });
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "https://127.0.0.1:" + server.address().port;
  Object.assign(process.env, { CLIENT_URL: origin, NODE_ENV: "production", VERIFY_AI: "off", AI_API_KEY: "" });
  const { accounts, request } = await require("./liveApp")(t);
  server.on("request", require("../app"));
  await request("GET", "/ready", 200);
  await request("OPTIONS", "/auth/login", 403, "", undefined, {
    Origin: "https://other.invalid", "Access-Control-Request-Method": "POST",
  });
  await request("GET", "/auth/me", 403, "", undefined, { Origin: "https://other.invalid" });
  const [account, other] = accounts;
  const second = await request("POST", "/auth/register", 201, "", other);
  const privateDraft = await request("POST", "/resumes", 201, second.cookie, { title: "Private", template: "classic" });
  let registered = false;
  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    await t.test(name, async () => {
      const browser = await engine.launch();
      try {
        // Only the loopback test server has a one-day, self-signed certificate.
        const page = await browser.newPage({ ignoreHTTPSErrors: true, reducedMotion: "reduce" });
        page.setDefaultTimeout(15000);
        const button = label => page.getByRole("button", { name: label, exact: true });
        const response = await page.goto(origin + "/dashboard/applications");
        assert.equal(response.status(), 200);
        assert.match(response.headers()["content-security-policy"], /frame-ancestors 'none'/);
        assert.match(response.headers()["strict-transport-security"], /max-age=/);
        const preflight = await page.request.fetch(origin + "/api/auth/login", {
          method: "OPTIONS",
          headers: { Origin: origin, "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-resumr-request" },
        });
        assert.equal(preflight.status(), 204);
        assert.equal(preflight.headers()["access-control-allow-origin"], origin);
        assert.match(preflight.headers()["access-control-allow-headers"], /x-resumr-request/i);
        await page.waitForURL(origin + "/login");
        if (!registered) {
          await page.getByRole("link", { name: "Create account" }).click();
          await page.getByLabel("Full name").fill(account.name);
        }
        await page.locator("input[name=email]").fill(account.email);
        await page.locator("#password").fill(account.password);
        await button(registered ? "Log in" : "Create account").click();
        await page.waitForURL(origin + "/dashboard/applications");
        registered = true;
        await button("New opportunity").waitFor();
        const cookie = (await page.context().cookies()).find(c => c.name === "__Host-resumr");
        assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === "Strict" && cookie.path === "/");
        assert.equal(await page.evaluate(() => globalThis.document.cookie.includes("resumr")), false);
        await page.reload();
        await button("New opportunity").waitFor();
        const csrf = await page.evaluate(() => globalThis.fetch("/api/auth/logout", { method: "POST" }).then(r => r.status));
        assert.equal(csrf, 403);
        const token = cookie.name + "=" + cookie.value;
        await request("GET", "/resumes/" + privateDraft.resume.id, 404, token);
        await request("GET", "/profile", 401, token, undefined, { "X-Resumr-Account": second.user.id });
        await button("Log out").click();
        await page.waitForURL(origin + "/login");
        assert.equal((await request("GET", "/auth/me", 200, token)).user, null);
        assert.ok(!(await page.context().cookies()).some(c => c.name === cookie.name));
      } finally {
        await browser.close();
      }
    });
  }
});
