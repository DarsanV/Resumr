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

## Day 5 — Resume generation and regression audit — 2026-12-31

### Days 1–4

Started at clean commit `62931cf`. Reviewed the source, configuration, package manifests, tests and both development logs before changes. Vite and Express started locally with the existing environments. Dependency trees resolved, the API health and CORS checks passed and Mongoose authenticated and pinged Atlas with TLS verification enabled.

Chromium and axe identified a visible-label mismatch on the public template buttons. Moved decorative thumbnail content out of the controls and kept the full card clickable with visible keyboard focus. Applied the same fix to resume cards. The public checks then passed at mobile and desktop widths. An early repeat of the browser suite reached the shared IP limit. The isolated rerun passed without changing limits.

### Implementation

- Added protected general and job-specific setup, report preselection, role suggestions, readiness and preflight review. Added optional achievements in the existing certifications section. Saved achievements keep their original wording.
- Extended Resume with immutable snapshots, generated content, job reference, current match, series and version metadata. Regeneration uses the latest profile and the original job copy, even when the saved report changes. Separate versions keep their own titles, status and timestamps.
- Added a read-only Modern A4-style preview, manual fact review, version navigation, rename, regeneration and confirmed deletion. Recommendations and missing requirements stay outside the paper. The dashboard retains its drafts, samples, template selection and search.
- Reused the existing AI adapters. The server limits provider input, omits dedicated contact and fixed identity fields, separates untrusted data from instructions and validates strict JSON. It accepts only existing entry indices, checks summary vocabulary against career evidence and limits each rewrite to its own description. A user must explicitly confirm accuracy to mark a version reviewed.
- Reused the authenticated career router, CSRF checks, account guard, request size limits and per-account throttling. Added source timestamp checks, a per-account in-flight guard, UUID replay handling and unique MongoDB indexes. One retry for 502 or 503 shares the original AI deadline. Failed responses leave saved versions intact.

### Verification

| Area | Observed result |
| --- | --- |
| Public UI and drafts | Chromium passed navigation, template selection, dialog focus and Escape, 404, offline health, session restore, protected redirects, login and logout, profile CRUD, draft persistence and snapshot independence, search, filters and simulated 503 recovery. Public layout checks spanned 320–1440 px. Authenticated flows ran at 320, 390, 768 and 1440 px. |
| Job analyzer | Public Canonical posting import, restricted URL fallback, manual entry, missing configuration, matching, scoring, history, replacement and deletion passed. Browser analysis used simulated AI and live Atlas. Five analyzer states had zero axe violations under WCAG 2.0 and 2.1 A/AA tags. |
| Local tests | All 10 groups passed, including importer SSRF defenses, injection handling, scoring, malformed or oversized responses, fabricated qualifications and numbers, incorrect source indices, privacy, missing data, provider overload, timeouts and bounded retries. |
| Atlas integration | Development and production cookie modes passed with simulated AI. Covered account validation, duplicates and revocation, CSRF, ownership, all six profile sections, draft and report CRUD, both resume modes, stale input, simultaneous requests, replay, limits, independent snapshots after changes and deletion, version history, rename, review and deletion. Temporary test accounts and owned records were removed. |
| Live Gemini | `gemini-3.1-flash-lite` extracted all eight categories from a fictional posting. A separate job-specific resume check kept TypeScript in missing skills and preserved supplied contact and employer data. The first live general attempt failed the wording check and saved no version. After clarifying sparse-profile instructions and allowing a limited set of verb inflections, a new browser run returned 201, saved to Atlas and reloaded successfully. |
| Generator UI | Chromium passed setup, profile readiness, preselection, keyboard use, loading, rejected claim and retry, generation, review, history, regeneration, rename, deletion and achievements. Checked overflow at 320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280 and 1440 px. Axe reported zero violations in 13 tested states. The final history assertion waits for the asynchronous list before counting versions. |
| Build and runtime | Client ESLint and Vite production build passed. ESLint recommended rules with Node globals and syntax checks passed on 25 server files. Production-mode Express connected to Atlas and returned 200 for health and 401 for unauthenticated resume and job requests on a temporary local listener. |
| Credentials | Both local environment files remain ignored. No current provider key, signing secret, database URI or database password matched the checked working files, staged diff, reachable Git patches or frontend build. The previously rotated credential remains in old history. |

### Files and limits

Client changes cover App, AuthGate, Sidebar, Dashboard, ResumeCard, TemplateGallery, ResumePaper, Profile, JobReport, JobAnalyzer styles, the API client and the new Generate, ResumeVersion and Generator styles. Server changes cover validation and shared throttling, career and job models, career, job and resume routes, the AI adapter, resume service, test scripts and integration tests. README documents setup, privacy and endpoints.

No new dependencies or environment variables. No commits or pushes. The browser harness used temporary local Playwright and axe tooling. Automated Chromium checks do not establish full accessibility or device coverage. Production checks used loopback with production cookie headers, without a hosted HTTPS deployment. Word checks can reject valid paraphrases or miss a change of meaning. Review remains essential. Free-text redaction is best effort. The in-flight guard and rate limits are process-local. Advanced editing, PDF export and Verify AI remain out of scope.

## Day 6 — Advanced resume editor — 2026-12-31

### Baseline and regression

Started with the uncommitted Day 5 work at HEAD `62931cf`. Reviewed the existing source, configuration, tests, README and development notes. Preserved that work. The baseline local tests, Atlas lifecycle, live Gemini extraction and targeted generation, Vite build and Chromium flows passed. No blocking Day 1–5 regression surfaced.

Repeated the browser regressions after integrating the editor. Public navigation, templates, keyboard focus, 404, offline health, account lifecycle, protected routes, six profile sections, drafts, search and filters passed. Public URL extraction, restricted fallback, report matching and history, general and targeted resume generation, unsupported claims, retry, snapshot independence, review, rename, regeneration and deletion passed. The browser used simulated AI with live Atlas for these flows.

### Editor behavior

- Open an existing draft directly. Editing a generated or saved version creates a linked working draft. Duplicate starts a separate series. Each copy keeps the applicable profile, job, match and original generated content. Edits never update those sources.
- Added editable contact information, summary, technical and soft skills, experience, projects, education, certifications, achievements and custom sections. Sections and individual entries have keyboard-operable controls for visibility, movement and removal. Empty and hidden content stays off the page.
- Added a split workspace with mobile tabs, undo, redo, save status, template selection and full-screen preview. Classic, Modern, Minimal and the existing Studio option share a document structure. Typography, color, margins, spacing, visibility and ordering are saved per draft and version.
- The A4 component measures unscaled text with the chosen styles, keeps headings with entries, splits oversized paragraphs, shows page warnings and supports zoom. It renders plain selectable text.
- Writes debounce for 900 ms and run one at a time. A save acknowledges only the submitted edit state. An atomic revision check rejects stale requests. The browser keeps pending edits after failure, offers retry or a separate recovery copy and warns on unsaved navigation. Saving a version requires explicit fact review.
- The writing assistant supports professional wording, shortening, clarity, bullets and tailoring. It shows original and suggested text and only applies an accepted suggestion. The provider receives the selected passage and optional matched job terms. Server checks cover structure, source words, quantities, selected qualifiers and output format. Signed labels distinguish rewrites of manual, profile and generated text. All editor operations retain ownership, CSRF and session protections.
- Fixed an accessible-name mismatch on the Fit control, transient Retry contrast and the preview of a generated working copy before its first edit. Updated the test harness to use a shared browser context for two-tab testing and the actual generated wording for tailoring.

### Verification

| Area | Observed result |
| --- | --- |
| Automated tests | All 14 local test groups passed. Covered the previous importer, matching and generation cases plus five writing modes, private fields, unsupported claims, modified metrics, provenance tampering, strict layout and size checks. |
| Live Gemini | Existing `gemini-3.1-flash-lite` configuration passed fictional job extraction, job-specific resume generation and shortening of an experience entry. Other writing modes used simulated provider responses. |
| Atlas and API | Development and production cookie lifecycle checks passed. Verified authentication, ownership, CSRF, rate limiting, legacy draft editing, atomic revision conflicts, source and version independence, signed wording, immutable versions, duplication, idempotent version creation and cleanup. The final working-copy preview assertion also passed against Atlas. |
| Chromium | Tested editing all sections, custom text including inert script markup, hiding, reordering, deleting, restoring, changing templates and styles, reset, live pagination, full-screen preview, zoom, AI comparison, retry, acceptance, rejection, tailoring, keyboard commands, manual save and autosave. Verified reload, a simulated 503, unsaved navigation, typing during a delayed save, two-tab conflict recovery, separate copies, version history and unchanged source profile. |
| Layout and accessibility | Checked 320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280 and 1440 px. Axe returned zero violations in the final blank, assistant, mobile and desktop content and design, full-screen and tailored editor checks under WCAG 2.0 and 2.1 A/AA tags. The long Atlas-backed example produced four measured pages. A separate synthetic maximum-style fixture using intercepted local API responses produced 117 pages at both 320 and 1440 px without measured overflow. All 25 long-entry endings were present. |
| Quality and startup | Client ESLint and Vite production build passed. Server ESLint with recommended rules and Node globals and Node syntax checks passed on 31 JavaScript files. Production-mode Express started against Atlas. Loopback health returned 200 and anonymous resume and job lists returned 401. Temporary accounts and owned records were cleaned up. |
| Read-only credential audit | Current server secrets did not match the scanned nonignored files, staged changes, production client bundle or reachable Git patches. Both local environment files remain ignored. The historical server environment file contains the previously rotated MongoDB password. It differs from the active password. No Git history was rewritten. |

### Files

New frontend files under `client/src/` are `pages/Editor.jsx`, `pages/Editor.css` and `components/editor/` with `A4Preview.jsx`, `A4Preview.css`, `Design.jsx`, `Sections.jsx`, `WritingAssistant.jsx`, `document.js` and `useDraft.js`. Updated `main.jsx`, `App.jsx`, `auth/AuthGate.jsx`, `components/dashboard/ResumeCard.jsx`, `pages/Dashboard.jsx`, `pages/Dashboard.css`, `pages/ResumeVersion.jsx`, `pages/Generator.css` and `services/api.js`.

New server files are `middleware/editor.js`, `routes/editor.js`, `services/rewrite.js`, `test/editor.lifecycle.js`, `test/editor.test.js` and `test/rewrite.live.test.js`. Updated `middleware/validation.js`, `models/career.js`, `routes/resumes.js`, `services/resume.js`, `test/live.test.js` and `package.json`. Updated the README and this log.

### Limits

No new environment variables, dependencies, commits or pushes. Browser tests used temporary Chromium and axe tooling. They cover simulated viewport sizes and do not establish full accessibility, off-device or hosted HTTPS behavior. Unsaved edits and undo history live in memory. Keep the tab open until a save succeeds. Source checks cannot prove meaning. Exact browser pagination depends on installed fonts. No ATS guarantee, PDF generation, Verify AI or tracking features were added.

## Day 7 — Saved resume PDF export — 2026-12-31

### Day 1–6 re-audit

Inspected the code, manifests, README and log. Repeated the baseline checks from a separate export of Day 6 commit `e3a20cd` using the installed dependencies. All 14 local test groups, client and server ESLint, Vite production build and the live Express and Atlas lifecycle passed. Kept useful Day 7 work and reran the browser flows against the working tree.

- Verified health and database connectivity, navigation, offline handling, keyboard interaction, registration, sessions, profile CRUD, drafts, search, URL extraction, analysis, matching and history. A repeat run twice lost keyboard focus after rejecting a restricted URL. The animation frame could run before React mounted the title input. Moved focus to a layout effect after the field is enabled. Restricted fallback, keyboard focus and live public job import then passed.
- Checked general and targeted generation, unsupported facts, review, retries, immutable source snapshots, regeneration, rename and deletion. Editor checks covered all sections, visibility and order, design, zoom, autosave, undo and redo, manual save, AI rewrite and tailoring, save recovery, two-tab conflicts and version independence.
- Ran the three opt-in Gemini checks with fictional inputs for job extraction, targeted resume generation and rewriting. All passed. Browser and Atlas lifecycle tests substituted AI responses. PDF generation has no AI dependency.

### Implementation and decisions

Neither app previously depended on a browser package. Added server dependency `playwright@1.66.1` for Chromium's native text PDF output, isolated contexts and compatibility with the existing browser test tooling. The editor, saved version and export previews and the offline print page share the document mapper, DOM construction, typography and measured pagination. Separate print CSS removes preview framing and allows for physical page rounding. Long entries split across pages. A link crossing a page boundary keeps its full destination on both pieces.

Bundled static WOFF2 files from Fontsource Noto Sans, Noto Serif and Open Sans 6.0.2 and Source Serif 4 6.0.3 with SIL Open Font Licenses. Preserved saved font keys and updated their displayed names. Static faces replaced an initial variable-font trial that produced Type 3 glyphs in Chromium. Rendering waits for the fonts and rejects platform substitution. Older drafts may reflow.

The shared dialog reads the saved revision, shows a final preview and review state, suggests an editable filename and provides generating, downloading, success and error feedback. Autosave pauses while the user chooses between saving changes and using the previous revision. Drafts require explicit confirmation. Generated versions require the existing factual review. Edited versions carry the review completed when saving them.

The authenticated POST route accepts a strict revision, filename and optional confirmation. It scopes both reads to the owner, checks revision before and after rendering, validates saved layout and returns a no-store attachment. It never saves the PDF. Each job uses a new sandboxed Chromium process over a private pipe with a minimal environment. The print document accepts only trusted CSS and bundled data fonts. Plain DOM text, protocol filtering, CSP, offline mode, blocked service workers and request interception restrict active content and network access. Cleanup runs after success, failure and timeout.

### Verification

| Area | Result |
| --- | --- |
| Automated checks | 14 local regression groups and 17 PDF tests passed. Twelve fixtures covered short, normal and long resumes for all four templates. The matrix produced 20 pages in total, one, one and three per template. |
| Extraction and typography | Strict pypdf parsing and pdfplumber geometry checks passed. Verified A4 dimensions, margins, nonblank pages, embedded fonts with Unicode mappings, all visible text in logical order after whitespace and case normalization, independent section markers, heading placement, hidden sections and entries, contact text, bullets, accents, Greek and Cyrillic, long descriptions and URI annotations. A separate 4,400-character path retained its destination across pages. |
| Visual review | Compared real editor captures with Poppler rasterizations of the four downloaded PDFs at 96 dpi. All were 794 × 1123 pixels. The outer dark-text bounds differed by at most two pixels. Inspected the rendered pages for spacing, wrapping, color, missing content and editor chrome. |
| Live API | Atlas development and production-cookie lifecycles passed. Downloaded draft, edited, general and job-specific versions. Checked CSRF, missing sessions, cross-account access, rejected render parameters, stale revisions, fact review, safe filenames, MIME and attachment headers, rate limiting and unchanged saved records. |
| Browser and accessibility | Checked the two unsaved-revision choices, different extracted names in the two downloads, simulated 503 retry, review gating, custom filenames, dashboard and version actions, keyboard activation and Escape. Checked widths of 320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280 and 1440 px. Axe reported zero WCAG 2.0/2.1 A and AA violations in the tested dialog states at 320 and 1440. The 117-page synthetic preview retained all 25 entry endings without measured overflow at 320 and 1440. Export rejects documents above 20 pages. |
| Isolation and recovery | Verified inert markup, blocked external requests, invalid protocols, unsupported glyphs, empty and oversized input, duplicate and global concurrency guards, simulated errors and deadlines, real browser disconnection on timeout and successful relaunch. |
| Build and startup | Client ESLint, Vite production build, server ESLint with Node globals and recommended rules, and syntax checks passed. Production-mode Express started against Atlas. Loopback health returned 200 and anonymous protected requests returned 401. Disposable accounts and their owned test data were removed. |

### Read-only credential audit

No active configured credential matched the nonignored files, staged diff, built frontend or reachable Git patches scanned. Both local environment files are ignored. **Historical MongoDB issue** — one historical server environment file still contains an old password. It differs from the active value. The audit did not attempt to use that password or verify revocation. No history changes, commits or pushes.

### Files

- Added `client/src/components/editor/{ExportPdf.jsx,ExportPdf.css,sheet.js,fonts.css,fonts/}` and `client/public/font-licenses/`. Updated editor components `A4Preview.jsx`, `A4Preview.css`, `Design.jsx`, `Sections.jsx`, `document.js` and `useDraft.js`.
- Updated `client/src/components/dashboard/ResumeCard.jsx`, `components/jobs/JobForm.jsx`, `pages/{Dashboard.jsx,Dashboard.css,Editor.jsx,Editor.css,Generator.css,ResumeVersion.jsx}` and `services/api.js` under `client/src/`.
- Added `server/routes/pdf.js`, `server/services/{pdf.js,print.css}` and `server/test/{pdf.test.js,check_pdf.py}`. Updated `server/middleware/editor.js`, `server/routes/resumes.js`, `server/test/{editor.lifecycle.js,live.test.js}`, the server manifest and lockfile, README and this log.

### Deployment and limits

See the README for installation, font mapping, API and container packaging. Install the pinned Chromium shell, preserve the shared client source paths in the API image and run with sandbox support. No new application configuration is required. Limits apply per process. Shared concurrency and rate controls are needed for multiple replicas. Tests used local Chromium and loopback production settings. Hosted HTTPS, AWS, other browser engines, physical devices and employer ATS products were outside verification. Supported scripts are limited to bundled glyphs. No ATS compatibility guarantee, Verify AI or application tracking.

## Day 8 — Verify AI — 2026-12-31

### Regression audit

The starting workspace contained uncommitted Day 7 work on top of `e3a20cd`. Preserved that work. Reviewed the client, API, auth, data models, existing AI adapters, URL importer, PDF path, dependency manifests, README and prior development log.

The first PDF pass exposed an inconsistent color-emoji fallback check. Chromium accepted a character outside the bundled coverage. Added an explicit visible-text guard for emoji presentation before printing. All 17 PDF tests then passed, including the four-template, 12-document A4 matrix, embedded fonts, extractable text, hyperlinks, long entries, blocked external requests, browser cleanup and timeout recovery.

A later live posting import returned an empty employer once. The same page subsequently returned a full title and employer logo. Added a conservative fallback that captures a unique application-board logo before stripping page navigation. Added tests for a navigation logo and conflicting logos. The live employer, description, restricted URL and keyboard fallback checks passed on rerun.

### Day 8 implementation

- Added **Verify AI** in the dashboard sidebar and an optional **Verify company** link on saved job reports. The workflow accepts a name, website, job URL, manual job description or owned analysis. Additional legal name, location, role, recruiter domain and public URLs help refine a check. There is no verification dependency in generation, editing or PDF export.
- Reports separate company identity and posting credibility. They display dated sources, supplied versus retrieved evidence, warning signs, unanswered questions, domain observations and next steps. The UI supports progress, retry, partial results, keyboard access, expandable evidence, saved history, revised inputs, independent re-verification and confirmed deletion.
- Added an owner-scoped CompanyVerification model and authenticated start, status, history, detail, re-verification and delete endpoints. New reports preserve their original inputs and source snapshots. Request IDs support safe retries. Unique indexes prevent simultaneous jobs per account. Stale running records become failed after 90 seconds on a subsequent read or start. Workers are in-process, so a restart can interrupt pending work.
- Extracted the Day 4 pinned HTTP(S) transport for both features. Each hop validates scheme, port, credentials and all DNS answers, pins the selected public IP and preserves hostname and TLS checks. Added IPv6 exclusions, response type checks, rejection of unexpected compression, per-source and collection deadlines and a shared request budget. External HTML is parsed as data. React displays plain text and safe, identified external links.
- Searches use Wikidata and GLEIF. The collector reads submitted and directory-listed sites, career links, public postings, selected public references including UK Companies House, news, regulator and professional links, and IANA-discovered RDAP services. Only concise selected fields and evidence are retained. Successful parsed directory and RDAP results expire after ten minutes, the IANA bootstrap after 24 hours. The process cache holds at most 200 entries and re-verification bypasses reads. Website bodies and user postings are excluded from the cache.
- Added `tldts@7.6.10` for domain boundaries including shared hosting and multi-part suffixes. Existing Gemini and compatible chat settings are reused. Google documents [Search grounding support for the configured model](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) with [tier-dependent billing](https://ai.google.dev/gemini-api/docs/pricing). No paid search integration or new credentials were enabled. Optional backend flags `VERIFY_SEARCH=off` and `VERIFY_AI=off` disable public directory searches and AI summaries independently.
- The provider receives structured findings, source IDs, limitations and suggested actions. It selects a concise summary, gaps and recommended steps. The server requires known findings and their exact source sets, rejects added claims and invalid indices, and keeps the deterministic report when the response fails. No master profile, resume or full external page is sent to the provider. Each eligible check uses one call with at most one gateway retry. Provider quota and normal billing apply.
- Starts and repeats share per-account limits of four attempts per minute and twelve per 24-hour window. Six workers per API process, up to 22 external requests per report including redirects, 18 seconds for retrieval and the existing 25-second AI deadline bound work. Shared counters would be necessary across replicas.

### Outcome rules and scope

Verified identity requires a unique directory match, active legal record linked through the same LEI, matching organization wording and a directory-linked HTTPS page. An exact verified posting additionally requires matching employer and role, a direct careers link to that posting and no flagged conflict. Limited Evidence covers partial corroboration or ambiguity. Potential Risk requires a concrete conflict or warning with external evidence. Unable to Verify covers insufficient evidence. Submitted text can trigger warnings even when the result remains inconclusive. Age, privacy, HTTPS and absence of a role cannot independently trigger a risk result. An employer’s existence cannot authenticate a specific offer.

Coverage is limited by available public data, name variants, source restrictions, the bounded search and supported providers. Broad web search, paywall access and interactive login are excluded. Wording checks use English patterns and may miss context or raise false positives. Public text and citations still require human review. No probability score, definitive fraud allegation or safety guarantee is produced.

### Verification

| Check | Result |
| --- | --- |
| Automated | 22 local groups and 17 PDF tests passed. Fictional fixtures exercised exact and ambiguous organizations, independent sites, blocked and unrelated pages, new and established domains, unavailable dates, careers matching, impersonation, fees, pressure, sensitive requests, manual fallback, public reference categories, injected instructions, invented claims, invalid citations, DNS rebinding and deadlines. |
| Live public sources | Retrieved actual directory, company, job posting, legal entity, government registry, careers, professional-profile and domain data across separate checks. A site returned a block page. Updated detection to reject it and preserved other evidence. News and regulatory page handling used fixtures. |
| Live Gemini | Fictional job extraction, targeted resume generation and rewriting passed. The opt-in Microsoft directory and RDAP check returned a validated Gemini summary. A separate browser run saved eight retrieved sources and a validated AI summary for a Mozilla lookup using a test job input. The resulting limited and inconclusive outcomes were retained. No real organization was used for suspicious-job fixtures. |
| Live Atlas and API | Both account lifecycle suites passed in development and production-cookie modes. Tested ownership, CSRF, saved-analysis access, history independence, zero-evidence fallback, duplicate and rate limits, status, deletion and cleanup. The combined test initially hit the IP quota. Split the integration tests into independent server processes and retained the real limits. The lifecycle tests disable verification search and mock other AI traffic. |
| Browser | Tested landing and dashboard navigation, authentication, profile and draft persistence, analyzer, generation, review, editor and tailoring. Verify AI checks covered 320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280 and 1440 px, keyboard submission, errors, progress, manual warnings, inert HTML, partial results, saved analysis selection, re-verification, history reload, deletion, safe links and refinement. Axe reported zero violations for the tested form and result states at 320 and 1440 and for the delete dialog. This is simulated Chromium coverage. |
| Build and startup | Client ESLint and production build, backend recommended ESLint and syntax checks passed. Production Express started against Atlas. Loopback health returned 200 and anonymous protected lists returned 401. No hosted deployment was performed. |

### Files

New client files under `client/src/` are `pages/Verify.jsx`, `pages/Verify.css`, `components/verify/VerificationForm.jsx` and `components/verify/VerificationReport.jsx`. Updated `App.jsx`, `components/layout/Sidebar.jsx`, `components/jobs/JobReport.jsx`, `services/api.js`, `services/useResource.js` and `styles/global.css`.

New server files under `server/` are `models/CompanyVerification.js`, `routes/verifications.js`, `services/publicWeb.js`, `services/verification/{input,sources,assessment,index}.js`, `test/liveApp.js`, `test/verification.test.js`, `test/verification.atlas.test.js` and `test/verification.live.test.js`. Updated `server.js`, `routes/career.js`, `services/jobImport.js`, `services/pdf.js`, `test/jobs.test.js`, `test/live.test.js`, `.env.example`, manifest and lockfile. Updated README and this log.

### Read-only credential audit

No configured current secret matched the scanned nonignored files, frontend production bundle, staged changes or reachable Git patches. Local environment files remain ignored. The historical MongoDB credential in a previous server environment file differs from the active value. Its revocation was not tested. No credentials or Git history were changed. No commits, pushes, application tracking or deployment work.

## Day 9 — Application tracking and career dashboard — 2027-01-01

### Regression audit

Started from a clean working tree. Reviewed the README, development log, React routes, account and CSRF handling, models, existing workflow services and tests. Ran the baseline before implementation and repeated the checks after integration.

| Area | Observed result |
| --- | --- |
| Days 1–3 | Atlas ping, API health, public navigation, offline fallback, mobile menus, keyboard focus, sign-up, login, logout, profile and persistent draft lifecycle passed. The live browser account flow ran at 320, 390, 768 and 1440 px. |
| Day 4 | Live public Canonical import and restricted-address fallback passed. Simulated AI covered grounded requirements, errors, matching, saved history, replacement and deletion. |
| Days 5–6 | Mocked generation and rewrite tests passed, including unsupported claims, regeneration, profile independence, attribution, review, version creation, autosave, recovery, simultaneous edits, layout controls and measured four-page preview. |
| Day 7 | All 17 PDF checks passed with real Chromium and Python inspection. The 12 template and length combinations covered Modern, Classic, Minimal and Studio, embedded fonts, A4 geometry, extractable text and links. Unsafe content, size limits, worker cleanup, timeout recovery and authenticated Atlas downloads also passed. |
| Day 8 | Offline fixtures passed classification, source isolation, citation rejection and retrieval safeguards. The public Microsoft lookup returned directory, legal entity and registration evidence with RDAP and LEI data. Search and AI were disabled for the Verify AI browser lifecycle with temporary accounts. Partial reports, independent re-checks, reopening and deletion passed. |
| AI scope | Gemini remained mocked or disabled as requested. The four potentially billable provider tests were omitted. No claim of live Gemini verification for this run. |

The post-integration browser repeat reached the existing IP quota during the fourth account viewport. Spacing the groups resolved it without a limit change. The earlier sign-in redirect allowlist omitted Verify AI. Added it and both application routes. The initial Vite build warned about entry size. Deferred the tracker pages, Verify AI and editor, bringing the production entry to 480.11 kB. Initial browser test assumptions about macOS select keys, off-screen drag targets and the outcome for a prefilled job title were corrected. A supplied title requests job evaluation. With no evidence the result was Unable to Verify.

### Implementation and data decisions

- Added Applications, board and list views, server filtering, search, sorting, pagination, per-account view preference, creation and editing dialogs, archiving, restore and confirmed permanent deletion. Stage controls work by drag or native select. The board retains the last confirmed position on failure.
- The dedicated detail page combines job, salary, recruiter and private fields, links, multiple interviews, assessments, follow-up dates, task reminders and the activity timeline. Timed entries retain the chosen zone and UTC instant. In-app reminders persist across sessions. No external notifications, automated submissions or recruiter contact.
- A saved analysis can create a prefilled opportunity. The analyzer and Verify AI accept selected job fields from the tracker. Linking remains explicit. Generation, review, the editor and export remain independent of status. Earlier links retain minimal dated summaries and separate company and job outcomes. Each reviewed resume link freezes the printable content and styling. Source deletion leaves the snapshot available for PDF export and copy editing.
- Application stores owner, request UUID, job fields, current stage, distinct recorded stages, first submission timestamp, revision, timestamps, links and archive flag. Each embedded collection is capped at 100 to keep application reads bounded. ApplicationActivity stores one append-only row per recorded change. ApplicationResume holds each frozen printable layout outside the timeline. Deleting an opportunity removes its dependent rows in the same transaction.
- Compound indexes include unique owner and request ID, owner and archive with update time, status, application date, deadline, company and title, interview times or reminder times. Activity indexes cover unique owner, application and revision plus owner and event time. Frozen copies are indexed by owner and application.
- Authenticated routes under `/api/applications` cover CRUD, `/:id/status`, `/:id/archive`, `/:id/links`, interviews, reminders, paginated activity, snapshot reads, copies and PDF exports, plus `/dashboard`. The [README](../README.md#application-api) specifies methods, query fields, limits and payloads. Strict validation, literal search, owner checks on both sides of links, transactions, expected revisions, existing session and origin checks, no-store responses, HTTP(S) link restrictions and shared PDF limits protect the workflows. List and activity projections exclude recruiter contact details and personal notes.
- The [metric definitions](../README.md#dashboard-metrics) are also available in the dashboard. Stored status events update a bounded set of milestones in the same transaction. Rates count unique recorded submissions with response, interview or offer milestones. A recorded rejection counts as a response. Accepted counts as an offer. Going back keeps prior milestones. No submission means no rate. Archives retain historical counts and leave active agendas. Weekly and monthly charts count timeline entries in UTC. HTML text and CSS bars avoid adding a chart dependency.

### Verification results

| Command or check | Final result |
| --- | --- |
| Server `npm test` | 26 passed, including 22 prior groups and four tracker groups for daylight saving, fractional offsets, milestone uniqueness, optional fields, invalid URLs, times and collection limits |
| Server `npm run test:pdf` | 17 passed |
| Server `npm run test:live` | Two Atlas lifecycle tests passed in development and both passed again with production cookies |
| Server `npm run test:tracker` | Seven reported passes including the parent and six subtests. Live Atlas covered zero state, CRUD, retries and duplicates, CSRF, ownership and foreign link rejection, concurrent writers, projections, deleted sources, relinking, PDF and editable copies, filters, pagination, schedules, reminders across logout, archive, history and fixture analytics. Three submitted among six tracked produced 67% response, 33% interview and 33% offer conversion. |
| Server `npm run test:browser` | One Chromium workflow passed with local Vite, Express and Atlas. Tested keyboard stage selection, injected HTTP 503 and retained card position, successful drag and persistence, list preference, search, inert markup, analyzer prefill, generation navigation, Verify AI attachment and independent re-check, snapshot PDF download, editor copy, reminders, archive, restore and deletion. |
| Layout and accessibility | Nine tracker states at 320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280 and 1440 px passed document and dialog overflow checks. All 18 tracker axe scans at 320 and 1440 had zero WCAG 2.0 and 2.1 A/AA violations. The earlier public, analyzer, generator, editor and Verify AI browser checks also reported zero violations in their tested states. |
| Build and server | Both ESLint runs passed. All 54 backend JavaScript files passed syntax checks. Vite production build passed. Production Express started against Atlas locally. Health returned 200. Anonymous resume, analysis, verification, application and analytics requests returned 401. |

Temporary accounts used random emails and teardown targeted their owned data. API tests also checked collection cleanup. No new runtime package, paid service or environment secret. The backend needs a transaction-capable database with the dashboard aggregation operators, plus the shared tracker module. Server lint reuses client ESLint. Browser checks used local axe-core via `AXE_PATH`. PDF tests used temporary Python tooling. The sidebar retains a direct resume-only view.

### Files

- Added under `client/src/` are `components/applications/{Forms.jsx,Links.jsx,Shared.jsx,useNow.js}`, `components/dashboard/Overview.jsx`, `data/tracker.js` and `pages/{Applications.jsx,Applications.css,ApplicationDetail.jsx}`.
- Updated under `client/src/` are `App.jsx`, `auth/AuthGate.jsx`, `components/editor/ExportPdf.jsx`, `components/jobs/{JobForm.jsx,JobReport.jsx}`, `components/layout/Sidebar.jsx`, `pages/{Dashboard.jsx,JobAnalyzer.jsx,ResumeVersion.jsx,Verify.jsx}` and `services/api.js`.
- Added under `server/` are `eslint.config.js`, `models/Application.js`, `middleware/applications.js`, `routes/applications.js`, `services/{applications.js,dashboard.js}` and `test/{applications.test.js,applications.atlas.test.js,applications.browser.test.js}`.
- Updated `server/{package.json,server.js,routes/career.js,routes/pdf.js,test/liveApp.js}`, `README.md` and this log.

### Limits and read-only credential audit

Automated checks used simulated Chromium viewports and selected states. Physical devices, other engines, manual assistive-technology testing, hosted HTTPS and deployment were outside this run. Board counts reflect the displayed page. The dashboard shows six rows per agenda. A deleted source report leaves its linked summary. PDFs are rendered from frozen layout data on demand. Reminder delivery while closed is not guaranteed.

No configured current secret matched the scanned nonignored files, staged changes, production frontend or reachable Git patches. Both local environment files are ignored. **The historical MongoDB credential remains in Git history. Revocation has not been independently confirmed.** Its password differs from the current one. The audit did not attempt to use it. No history rewrite, credential rotation, commit, push or Day 10 deployment.

## Day 10 — Production preparation — 2027-01-01

**Production preparation incomplete.** Local checks passed after repairs. The old Atlas credential is still in reachable Git history. Its revocation remains unconfirmed. No commits, remote changes, credential changes, network access changes, cloud services or public deployments were made. Existing Day 9 changes remain in the working tree.

### Exposed credential

| Reachable commit | Finding |
| --- | --- |
| `5acdca3b719164c2da6f29f10704ebab47590661` | Introduced the environment files including the MongoDB password in `server/.env` |
| `714a6659a055a95738b59f01f544bf2d9468b819` | Retained the file |
| `306beb1bcf2ba668a5544de1dfaa8e2f9b69a39f` | Retained the file |
| `e29d7ae9103b6213e0029c5c89dc920748e13c71` | Removed the files. The deletion diff still contains the value. |

A redacted local scan covered 177 tracked and nonignored files, 56 built frontend files, staged changes, all nine reachable commits and 1,999 unique file objects. No matches for configured secrets in those locations. The old password matched one historical blob and no current files or bundle. Three other historical pattern hits were upstream dotenv documentation and Mongoose comments matching installed dependency examples. Both local environment files are ignored and absent from the index. This scan cannot cover external clones or caches.

The current password differs. No old login was attempted. Get independent proof of revocation from the Atlas project owner or authorize remediation. Follow the [release checklist](../README.md#release-checklist) for least-privilege access, separate history approval, isolated cleanup, rescanning, GitHub coordination and explicit release approval. Do not publish before resolution.

### Deployment decisions and fixes

- Netlify uses `client`, `npm ci && npm run build:netlify` and relative publish directory `dist`. The generated API rules precede the SPA fallback. Production code always calls its own origin. Session and health requests allow 75 seconds, reject HTML startup pages and show retry guidance. Lazy routes reduced entry JavaScript from 480.11 to 409.41 kB (132.87 kB gzip). The plain production build contains no test proxy.
- Netlify Dev ran offline on loopback HTTPS with a synthetic local upstream. Deep links, refresh, Strict Secure HttpOnly cookies, Origin, CSRF and account headers, a missing-header 403 and an 8 MiB synthetic binary with PDF headers and verified bytes passed. Simulated AI latency of 25 and 27.5 seconds passed locally. [Netlify's hosted 26-second deadline](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/) excludes reliable cold starts and long synchronous operations. These were transport fixtures, separate from actual PDF and Gemini tests.
- The preferred full-journey trial is one same-origin Render Docker service serving the matching Vite bundle and Express API. Use repository root, `./Dockerfile`, `node server.js`, and health path `/api/ready`. The [dashboard settings and environment matrix](../README.md#3-configure-render-and-atlas-after-approval) cover both modes. The [free service](https://render.com/docs/free) can sleep. Estimated incremental hosting is $0 within free quotas. Existing Atlas and Gemini billing depend on the account.
- Express binds the platform port on all interfaces, validates the production origin, trusts one immediate Render hop, sets security headers and refuses foreign origins. One MongoDB readiness probe is shared for three seconds. Shutdown stops intake, waits up to 23 seconds for HTTP and pending verification work, closes browsers and disconnects MongoDB with a 29-second hard stop. Client errors and logs omit internal failures.
- MongoDB uses a ten-connection pool with a five-second queue budget. Resume lists project only the necessary preview data in MongoDB using existing owner and date indexes. Tracker indexes and pagination remain intact. Per process, two AI calls, two verification jobs and one PDF can run concurrently. Public directory cache entries are capped at 32 KiB each and 200 total. Existing evidence, redirect, AI and export deadlines remain.
- Security review covered revocable cookies, CSRF, CORS, literal and typed query inputs, owner-scoped resources, stale tabs, text-only rendering, safe links, public DNS and redirect validation, structured AI output, source evidence, throttling and private response caching. Script CSP is same-origin. Inline styles remain necessary for the editor. The browser renderer receives no application credentials. IP attribution and process-local throttles still require host checks.
- The backend audit initially reported 8 high and 3 moderate package findings. Replaced the two Cheerio consumers with bounded HTML parsing via `htmlparser2`, `css-select` and `domutils`, and updated nodemon. Added depth and element guards before selection, including embedded job descriptions. Verified imports and evidence sources after migration. No forced audit downgrade. Both final npm audits reported zero known vulnerabilities. This does not certify operating system packages or rule out undisclosed issues.

### Local and live verification

| Scope | Result |
| --- | --- |
| Toolchain | Both clean installs, both ESLint runs, plain and Netlify production builds, offline tests (27/27) and Docker builds passed. Render YAML validated against the official JSON schema. Netlify TOML and manual workflow YAML parsed. The workflow was not run on GitHub. |
| Auth, profile, resume and verification | `test:live` passed 2/2 with development cookies and 2/2 again with production cookies. Real Atlas used temporary accounts, provider mocks and targeted teardown. Tested CSRF, isolation, profile persistence, jobs, immutable versions, conflicts, PDF downloads and verification history. |
| Applications and analytics | `test:tracker` reported 7 passes including six Atlas subtests and their parent. Covered idempotency, competing writes, linked snapshots, pagination, schedules, time zones, reminders, archive, history and conversion counts. |
| Provider and public data | Exactly two approved single Gemini requests passed, one fictional job extraction with profile matching and one Microsoft Verify AI summary with source validation. Public posting import, directory, RDAP and legal entity checks also succeeded. Live resume and rewrite commands were excluded under the two-call limit. Generation, regeneration and writing assistance used mocks. |
| Local browser journeys | Chromium passed landing, offline, keyboard, registration, login, profile, draft, URL import and manual fallback, analysis, general and tailored generation, review, editor, templates, pagination, autosave, failed save recovery, tab conflicts, duplicates, independent versions, verification and tracker flows. |
| Responsive and accessibility | The tracker workflow passed nine states at 320, 375, 390, 540, 768, 850, 851, 1024, 1101, 1280 and 1440 px. All 18 tracker axe checks at 320 and 1440 returned zero WCAG 2.0/2.1 A/AA violations. Other sampled public, analyzer, generation, editor and verification screens also returned no violations. These are automated checks at simulated widths. |
| Production authentication | `test:production` passed 4/4 including the parent. Chromium registered, Firefox and WebKit logged in. All three tested the compiled app over loopback HTTPS, protected deep links, preflight, cookie flags, refresh, missing CSRF header, cross-account refusal, stale account, logout and revoked token replay. The local certificate was self-signed. |
| Production process | Local production startup against Atlas with simulated Render settings returned 200 on both probes, 401 for anonymous protected lists and dashboard, SPA fallback for client routes and correct API and missing asset exclusions. SIGTERM exited cleanly with status zero. |

### Container measurements

Both macOS and Linux passed all 17 PDF tests. Modern, Classic, Minimal and Studio short, normal and long fixtures retained selectable text, embedded fonts, hyperlinks, A4 geometry, margins and pagination. Linux initially measured a hanging space outside the Classic margin tolerance. Fractional glyph positioning in the shared stylesheet fixed this without changing expected page counts or test tolerances. Worker guards, malicious text, blocked network access, renderer timeout, cleanup and oversize rejection passed.

The temporary ARM64 Linux VM used Docker, Node 24, locked Playwright 1.66.1, Chromium headless shell revision 1260, UID 1000, no network or swap, 512 MiB memory and 0.1 CPU. The default Docker policies and Playwright seccomp alone denied sandbox startup. An isolated AppArmor profile allowing user namespace creation while maintaining Docker restrictions and denying IP networking, together with [Playwright seccomp](https://github.com/microsoft/playwright/blob/v1.66.1/utils/docker/seccomp_profile.json), allowed sandboxed rendering. No privilege elevation inside the container. The test VM was removed after checks.

| Final Linux run | Elapsed | Cgroup CPU | Peak memory | OOM kills |
| --- | ---: | ---: | ---: | ---: |
| 17 tests including Python inspection | 97.29 s | 9.64 s | 177.1 MiB | 0 |
| Runtime image, short fixture | 2.02 s | 1.19 s | 166.7 MiB | 0 |
| Runtime image, 20 pages | 5.10 s | 1.40 s | 190.3 MiB | 0 |

Runtime elapsed times measure the export call. CPU and memory cover the container including Express module startup, without Atlas traffic. The full suite was throttled in 975 of 976 CPU periods. Serial exports fit the test cap. Mixed traffic, different host policies and cold starts remain unmeasured. Keep the 20-page and 8 MiB limits. A free Render instance cannot be certified for reliable use from these measurements. If sandbox startup fails there, select an approved managed Linux container host supporting confined user namespaces and seccomp. Keep sandboxing enabled.

### Files and outstanding work

- Added `.dockerignore`, `Dockerfile`, `render.yaml`, `netlify.toml`, `.github/workflows/verify.yml`, `client/scripts/netlify.mjs`, `server/services/html.js` and `server/test/production.browser.test.js`.
- Updated `.gitignore` to exclude local Netlify state, `client/{.env.example,package.json}` and `client/src/{App.jsx,auth/AuthGate.jsx,auth/AuthProvider.jsx,components/editor/A4Preview.css,pages/Dashboard.jsx,services/api.js}`.
- Updated `server/{.env.example,app.js,server.js,config/db.js,package.json,package-lock.json}`, `server/routes/{resumes.js,verifications.js}`, `server/services/{ai.js,jobImport.js,pdf.js,verification/sources.js}`, `server/test/{jobs.test.js,live.test.js,liveApp.js,pdf.test.js}`, README and this log. Day 9 files are listed separately above.
- No hosted URL was tested. After incident resolution and separate approvals, configure restricted Atlas access, verify the sandbox, then repeat the [hosted acceptance and rollback checklist](../README.md#hosted-acceptance-and-recovery) with new authorization for provider usage. Physical devices, shipping Safari, manual assistive technology and sustained hosted load remain unverified.
