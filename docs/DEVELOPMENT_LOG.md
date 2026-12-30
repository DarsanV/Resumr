# Resumr development log

## Day 1 — Application foundation

- Set up the React and Vite client and the Express server.
- Connected the server to MongoDB through Mongoose before starting the HTTP listener.
- Configured CORS, JSON requests and the frontend health check.

## Day 2 — UI foundation

- Added shared CSS variables, accessible controls, mobile navigation and public and dashboard layouts.
- Added landing, dashboard and fallback routes. Direct links to the template gallery and draft form are supported.
- Added Modern, Classic and Studio templates with reusable previews. The dashboard supports search, filters, empty states and temporary draft creation.
- Moved health requests to a shared Axios service. Preserved the Day 1 backend and database startup sequence.
- Added ignore rules and a client environment example. Removed local environment files, installed server dependencies and Finder metadata from the Git index while keeping working copies.

### Verification

- Frontend lint and production build passed. Both server files passed Node syntax checks.
- Chromium checks covered widths from 320 to 1440 pixels, both navigation menus, template selection, draft creation and reset on refresh, search, filters, Escape dismissal, the fallback route and offline status.
- The browser received the expected Express health response with only the MongoDB connection stubbed. Live MongoDB verification was blocked by TLS errors in the test environment.

### Scope

Authentication, persistent storage, editing and PDF export remain future work. The AI tip and ATS score are examples. The API health endpoint reports server availability. The separate MongoDB ping below verifies database connectivity.

## Day 2 stabilization — 2026-12-29

**Live verification passed.** The owner added the current public IP to the Atlas project access list and rotated the exposed database password. The stabilization checks used the real cluster and Express server with certificate and hostname verification enabled.

### Diagnosis and resolution

The most likely cause of the original TLS failure was the missing Atlas IP access entry. TCP connected, but all three nodes rejected the handshake before authentication. A separate client reproduced the error without credentials. After the IP update, all three handshakes succeeded. Credential rotation addressed a separate Git exposure.

| Final check | Result |
| --- | --- |
| Atlas TLS | All three nodes passed TLS 1.3 certificate and hostname verification. |
| MongoDB | Mongoose authenticated with the rotated credential and the live ping returned success. |
| Express | Normal startup succeeded. GET /api/health returned HTTP 200, the expected JSON and the correct CORS origin. |
| Browser | Chromium received HTTP 200 and displayed the online API status on both / and /dashboard. The temporary API process was stopped after testing. |
| Frontend | ESLint and the Vite production build passed again. Frontend source was unchanged. |

### Original failure

| Check | Observation |
| --- | --- |
| Environment | The client API origin, server port and CORS origin agree. The Atlas SRV URI has no TLS overrides. |
| DNS and transport | The sandbox blocked DNS. With network access, SRV returned three Atlas nodes, TXT resolved and TCP connected to each node. |
| TLS | All three nodes returned TLS alert 80 before authentication. Separate TLS 1.2 and 1.3 attempts on one node produced the same alert. A separate LibreSSL client reproduced the error without credentials. |
| MongoDB | Mongoose reported the same TLS error from all three nodes. The connection never reached the authenticated ping. |
| Express | Startup waits for MongoDB. The live server failed before listening, and GET /api/health returned connection refused. The earlier simulated result does not count as live verification. |
| Frontend | ESLint and the Vite production build passed. No frontend code was changed in this pass. |
| Backend | Both server source files passed Node syntax checks. |

### Git audit

- The Git index tracks zero local environment files and zero dependency files. Both example files contain no credentials. Local environment files and installed packages remain on disk and ignored.
- The local HEAD and origin/main reference still contain both environment files and 1,824 dependency paths. The cleanup is staged and uncommitted.
- The original database password matched the committed server configuration. After rotation, the local password differed from the committed value and authenticated against Atlas. The committed client configuration contained a public API origin only.
- The replacement password was absent from reachable Git history, the index, nonignored working files and the production client build. The updated server environment file remains ignored.
- A pattern scan of reachable history, the current index, nonignored working files and the frontend build found no other apparent application credentials. Historical dependency matches were examples or placeholders. Pattern scans cannot rule out every possible secret.

### Remaining work

No live connectivity blockers remain. The staged Git cleanup still requires approval to commit. Previous commits retain the old credential. No history was rewritten.

References include [Atlas connection troubleshooting](https://www.mongodb.com/docs/atlas/troubleshoot-connection/), [TLS alert definitions](https://www.rfc-editor.org/rfc/rfc8446.html#section-6.2) and [GitHub's credential remediation guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Day 2 regression and Day 3 — 2026-12-30

### Baseline and regression

Reviewed all four Git commits, the existing working tree, both development logs and the client and server source before editing. The Day 2 frontend already had uncommitted changes. The cleanup recorded as pending above is now in commit `e29d7ae`. Both local environment files remain ignored.

No development servers were listening on the configured ports. Started Vite and Express, verified an authenticated Atlas ping and confirmed Chromium received the live API health response. Atlas used the configured TLS settings without overrides.

Chromium checks covered 320, 375, 390, 768, 821, 900, 1024, 1280 and 1440 px. Tested navigation, all three template previews, template selection, draft validation and creation, temporary draft reset on reload, search, filters, mobile menus, Escape, fallback navigation and the offline indicator. A deliberately aborted health request produced the expected network error. Fixed keyboard focus restoration after closing dialogs and focus on linked sections. Labeled the illustrative AI tip and ATS score directly on the hero. Repeated the regression checks, ESLint and Vite build before beginning Day 3.

### Day 3 implementation

- Added registration, login, logout and current-user endpoints. React restores the session on reload, guards dashboard routes, and preserves the intended destination and template through authentication.
- Added a master profile with personal information, education, skills, experience, projects and certifications. Users can save, retrieve, replace and delete their own profile. Deletion requires confirmation in the UI.
- Replaced temporary drafts with MongoDB records. The server copies the current profile into each new resume. Later edits and profile deletion leave the saved resume unchanged. Without a profile, the draft stays blank.
- Kept fictional samples distinct from drafts. Added loading, success, empty, validation, failure and retry states. Updated setup and API documentation.

### Security decisions

- The account model restricts serialized fields to ID, name and email. A unique normalized email index prevents duplicate accounts. Bcrypt uses cost 12 with a 12-character minimum and a 72-byte maximum. See [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- Signed JWTs expire after seven days. Each request checks a server-side session ID. Logout revokes that ID and clears the cookie. Each account retains at most ten session IDs. The host-only HttpOnly cookie uses SameSite Strict and gains Secure and the __Host- prefix in production. See [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
- State changes including login and logout require the configured frontend origin and a custom header. CORS allows credentials for that origin. See [OWASP guidance for API requests](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Validated request shapes, limited request sizes and rate-limited API traffic and failed authentication attempts. Profile and resume queries use the authenticated owner. The client includes an account ID guard to prevent a stale tab from writing to a different session.
- Generated the local signing key in the ignored server environment file. No credentials were added to examples or client code.

### Final verification

| Check | Result |
| --- | --- |
| Client | ESLint and Vite production build passed. |
| Server | Node syntax checks and ESLint recommended rules with Node globals passed for all 10 JavaScript files. |
| Live API | The opt-in test in `server/test/live.test.js` passed against Atlas with local and production cookie settings. Checked ping, health, CORS, CSRF, malformed input, password limits and hashing, duplicate accounts, invalid credentials, login, logout, revoked and invalid sessions, profile CRUD, blank and populated drafts, snapshot independence, ownership isolation and throttling. |
| Browser | Live Chromium flows passed at 1440, 768, 390 and 320 px. Verified navigation, authentication, protected redirects, template preservation, session reload, profile CRUD, draft persistence across logout and login, snapshot previews, search and filtering. Checked visible layout and horizontal overflow. A simulated 503 verified the retry path. No unexpected console or page errors remained. |
| Test data | The API and browser checks removed their generated accounts, profiles and resumes. |

### Limits and scope

No blocking Day 2 or Day 3 issues remain. The production cookie check inspected response headers on a loopback test server. A hosted HTTPS deployment, physical devices and non-Chromium browsers were outside this run. Rate-limit counters are per process. See the README for deployment assumptions. Resume editing, export, AI generation and scoring remain outside Day 3. No commits or pushes were made in this session.

## Day 4 — Job description analyzer — 2026-12-30

### Baseline

Started from clean commit `edffd72`. Reviewed the existing routes, shared Axios and authentication code, profile and draft storage, session and CSRF checks, development notes and tests. Before implementation, the Atlas lifecycle test, frontend ESLint, Vite build and Chromium Day 1–3 regression checks passed. There were no blocking regressions.

### What changed

- Added the protected `/dashboard/jobs` route and navigation, including the return path after sign-in. Users can paste text, import a public URL, review editable fields, and open, replace or delete saved reports. The page uses separate CSS and the existing dashboard shell, forms, dialogs and status controls.
- Added owner-scoped `/api/job-analyses` endpoints and the JobAnalysis model. Reports record the job details, extracted requirements, profile snapshot, match result and timestamps. A failed replacement preserves the last saved report. Updating the master profile alone leaves older reports intact.
- Added reusable Chat Completions and Gemini adapters. Only the reviewed description is sent as user data. The AI has no tools or access to the profile. Strict server validation checks all eight arrays, field sizes and source phrases. Scoring, relevant profile evidence, review items and suggestions are calculated locally.
- Required technical skills have weight 2, preferred and soft skills weight 1. The percentage rounds the ratio of earned to available skill points. It is an estimate based on textual mentions. Education, experience and certification gaps need human review. No score is generated without skills to score or a profile to match.
- Added Cheerio for HTML parsing and ipaddr.js for address classification. Public imports use standard HTTP(S) ports, DNS checks and address pinning on each hop, TLS checks, bounded redirects and content limits. Scripts are never executed. Unsupported pages return the user to manual entry.
- Preserved session, exact-origin and custom-header controls. Limited imports to 10 attempts per account per minute and analysis creates and replacements together to 5. Provider errors are sanitized. See the [OWASP SSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) and [prompt injection guidance](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).

### Verification

| Check | Observed result |
| --- | --- |
| Regressions | Chromium passed before and after implementation at 320, 390, 768 and 1440 px, covering public navigation, templates, auth, protected routes, profile CRUD, draft persistence, search, filtering and retry. |
| URL import | Live HTTPS extraction succeeded on public Greenhouse job pages for Canonical and Tailscale. Chromium verified editable Canonical fields and manual fallback for a blocked private URL. A non-posting URL returned the fallback response. Local tests covered JSON-LD, DOM text, script removal, unsafe destinations, mixed DNS, redirects and challenge pages. |
| AI and matching | Five local test groups passed. Provider responses were simulated for both adapters. Checked strict JSON, missing configuration, unsupported phrases, prompt separation, timeouts, overload, skill boundaries, weighted scores and absent profile or skills. |
| Live data | Atlas ping and the expanded Express integration test passed with mocked AI transport. Verified authenticated CRUD, field validation, CSRF, throttling, cross-account restrictions, stored snapshots, failed replacement, profile change and deletion. Test records were removed. |
| Day 4 UI | Chromium exercised manual input, real URL import, missing-key handling, history after reload, edit, replacement and deletion. The report flow used a simulated provider and live Atlas. Checked horizontal overflow at 320, 390, 768, 851, 1024, 1101 and 1440 px. Keyboard checks covered input switching, focus on fallback and Escape. Axe reported zero violations in five tested states using WCAG 2 A/AA and 2.1 A/AA tags. |
| Build and lint | Client ESLint and Vite build passed. ESLint recommended rules with Node globals and Node syntax checks passed on 18 server files. Express has no compilation step. A clean temporary production-only dependency install started with `NODE_ENV=production`, connected to Atlas and returned health 200 and anonymous job history 401. |

### Configuration and limits

The initial run used simulated provider responses because no key was configured. The live follow-up below completes Gemini verification. Configure `AI_PROVIDER`, `AI_MODEL` and `AI_API_KEY` on the server as described in the README. `AI_ENDPOINT` is optional for compatible chat providers. Restricted and JavaScript-only pages can require manual input. Automated browser checks used Chromium viewports. They do not establish full accessibility conformance. Company verification, Verify AI and resume generation were excluded. No commits or pushes were made.

### Day 4 live Gemini verification — 2026-12-30

- Verified provider access using Google's model list. Replaced the model placeholder in the ignored local server configuration with [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite). The key stays on the server.
- Added an opt-in `npm run test:ai` check. The final run used the real provider and a fictional posting. All eight categories had source-backed results, and the test profile matched React and lacked TypeScript.
- A public posting initially failed response validation, then passed when repeated. The analyzer now drops individual unsupported phrases before scoring, stores the omission count and displays a warning. Invalid structures, unsafe strings and results without any verified requirements still fail. Improved the company field fallback for job pages with variant title metadata.
- A live Chromium run imported a public Greenhouse job, created an authenticated report through Gemini and Atlas (HTTP 201), then replaced it with a manual description using Gemini (HTTP 200). Reload, history, score, profile snapshot after a profile edit, deletion, keyboard navigation and manual fallback passed. The test account, profile and reports were removed and cleanup was verified.
- The live browser run checked seven widths from 320 to 1440 px. Axe reported zero violations in five tested states. Both ESLint checks, Node syntax checks for 19 server files and the Vite production build passed. Express runs directly from JavaScript.
- Five local test groups and the Atlas integration suite passed with simulated AI for deterministic checks, including excluded phrases, scoring, provider failures, throttling and ownership. Only Gemini was tested with a live provider. Results can vary by posting, so users should review the extracted text. No commits or pushes were made.
