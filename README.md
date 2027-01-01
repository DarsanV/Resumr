# Resumr

Track job applications, interviews and follow-ups from a personal career dashboard. Preview Modern, Classic and Studio templates, save resume drafts, compare job postings with your master career profile and generate general or job-specific resumes. Each draft keeps a copy of your details at creation time. A draft created before you save a profile has a blank layout. The landing page AI tip and ATS score are examples. Open a draft or a copy of a saved version to edit content and styling alongside a multi-page A4 preview. Download a reviewed, saved revision as a searchable PDF. Verify AI is an optional, separate check of public employer evidence and job posting details.

**Release blocked.** A MongoDB password was committed in the past. Revocation is unconfirmed. Keep the repository and app unpublished until the [release checklist](#release-checklist) is complete. The [Day 10 report](docs/DEVELOPMENT_LOG.md#day-10--production-preparation--2027-01-01) separates local tests from pending hosted checks.

## Local setup

Use Node.js 22.12+ compatible with the installed Vite release and a MongoDB deployment accessible from your development environment.

1. Run `npm ci` in both `server/` and `client/`. In `server/`, run `npx playwright install --only-shell chromium` for PDF export and the live integration suite.
2. For each missing local environment file, copy the corresponding `.env.example` to `.env` in that directory. Keep existing local values and never commit these files.
3. In `server/.env`, configure `MONGODB_URI`, `PORT=5001`, `CLIENT_URL=http://localhost:5173` and a private `JWT_SECRET`. Generate an independent key with at least 32 random bytes in a password manager. The server requires a key on startup. Keep Atlas certificate validation enabled.
4. In `client/.env`, set `VITE_API_URL=http://localhost:5001`. Client configuration is public. Use the same hostname on both sides and omit trailing slashes from origins.
5. Run `npm run dev` in each directory in separate terminals. Visit [localhost:5173](http://localhost:5173).

Express waits for MongoDB and indexes before listening. The public landing page can be browsed offline. The status indicator checks API availability at `GET /api/health`. Sessions, profiles and drafts require the live API.

## Job analyzer setup

Open **Dashboard → Job analyzer**. Paste a description or import a public posting, review the fields, and select **Analyze job**. The title and 60–20,000 characters of description are required. Company and location are optional. All three short fields accept up to 160 characters each. The URL importer works without an AI key. It reads static HTML and JobPosting JSON-LD, without executing scripts, signing in or bypassing access restrictions. Paste the text when a link cannot be read.

Set these variables only in `server/.env` or in your server secret manager, then restart Express. Never use a `VITE_` variable for a provider key.

| Setting | Value |
| --- | --- |
| `AI_PROVIDER` | `chat` (default) for a compatible Chat Completions service, or `gemini` for Google's generateContent API |
| `AI_MODEL` | A model ID from that provider that supports structured JSON output |
| `AI_API_KEY` | A private key issued for the chosen provider |
| `AI_ENDPOINT` | Optional full HTTPS endpoint for `chat`. Defaults to `https://api.openai.com/v1/chat/completions`. Use only a trusted service intended to receive that key and description. |

For the tested Gemini configuration, set `AI_PROVIDER=gemini` and `AI_MODEL=gemini-3.1-flash-lite`. Supply your key in `AI_API_KEY`. Leave `AI_ENDPOINT` empty for Gemini.

The chat adapter requests [strict JSON Schema output](https://platform.openai.com/docs/guides/structured-outputs?api-mode=chat). The Gemini adapter uses [generateContent](https://ai.google.dev/api/generate-content). The provider receives the reviewed description, including anything you paste there. During job analysis, profile data stays on the Resumr server. Resume generation uses a separate, limited set of career fields described below. Missing configuration, provider errors or unverifiable responses leave the input available for correction and retry. No sample response is substituted.

### Reading a report

Resumr checks extracted phrases against the submitted description. If some phrases cannot be verified, the report shows an omission count and excludes those phrases from scoring. Invalid response structures and responses without any supported requirements are rejected. Resumr compares verified skill names with the saved skills, project names and descriptions, and role titles and descriptions. Required technical skills earn 2 points each. Preferred technical skills and soft skills earn 1 each. Equivalent names count once, with required skills taking priority. The percentage is earned points divided by possible points, rounded to the nearest integer.

This is a skill coverage estimate. It cannot predict an employer's ATS decision or verify proficiency. Text matching handles case, punctuation and a small set of common spellings. It can miss synonyms, negation and context. Experience, education and certificates appear separately for review. No score appears when there are no scorable skills or no saved profile. You can still view the extracted requirements.

Each saved analysis contains the reviewed job fields, requirements, a profile snapshot if available, the comparison and timestamps. Editing or deleting the master profile leaves prior reports unchanged. **Reanalyze and replace** explicitly updates one report using the current profile. Use **New analysis** to keep both versions. Delete a report to remove its profile copy. Company checks and resume generation are separate from analysis.

## Verify AI

Open **Verify AI** in the dashboard or **Verify company** on a job analysis. Supply a name, company website, public job posting link, pasted description or saved analysis. Add an exact trading name, location, role, recruiter domain or public references if identification is uncertain. Only the domain of an entered recruiter email is retained. Labeled company and role lines can be read from pasted text. The form uses the saved job to fill blank fields. Verification is never a prerequisite for any resume action.

Check the company and job outcomes separately. Expand each numbered source to see the publisher category, retrieval time, URL and evidence excerpt. **Input** identifies submitted information. A submitted URL remains labeled even when Resumr can read its contents. **Add details** starts a revised check. **Re-verify** refreshes the saved input in a separate report and keeps the original intact. Deleting one check does not remove other reports or the original job analysis.

| Outcome | Interpretation |
| --- | --- |
| Verified | A unique exact-name directory candidate, an active GLEIF record linked by the same legal entity identifier and the organization named on the directory-linked HTTPS site agree. For a job, the corroborated careers page must also show the role and link to the exact HTTPS posting with the matching employer and no flagged conflicts. |
| Limited Evidence | Some relevant evidence exists but identity, legal linkage, the role or the exact posting is unresolved. Multiple matches require clarification. |
| Potential Risk | A submitted domain conflicts with a corroborated identity, or a job with supporting external evidence shows a specific discrepancy or warning pattern. Confirm any agency, subsidiary and regional domain with the employer. |
| Unable to Verify | The available evidence cannot support the assessment. Submitted wording alone may still trigger follow-up questions. A company-only check displays “Not requested” for the job. |

A real company can be impersonated. A missing listing, new or private registration, HTTPS or similar domain wording proves neither safety nor fraud. Review the sources yourself. The [FTC’s job scam guidance](https://consumer.ftc.gov/articles/job-scams) covers requests for money, fake checks and suspicious job duties.

### Evidence sources, privacy and cost

- Name lookup uses [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access) and the [GLEIF API](https://www.gleif.org/en/lei-data/gleif-api). Discovery is bounded and can miss legitimate businesses. The collector reads accessible websites, postings and linked careers pages. It follows a UK Companies House reference when available. It also checks supported public links for LinkedIn company pages, Reuters, AP, BBC, The Guardian, FTC, CFPB, SEC, FCA and Action Fraud. Enter up to three additional URLs. A publisher mentioning a name does not establish that it is the same entity.
- RDAP uses [IANA’s DNS bootstrap](https://www.iana.org/assignments/rdap-dns/rdap-dns.xhtml). The server uses `tldts` for registrable-domain comparisons, including private suffixes. Some registries omit dates or restrict requests. Domain age is measured in days at report time.
- No broad web search or additional paid provider is enabled. The configured [Gemini 3.1 Flash-Lite model](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) supports Google Search grounding. Its [availability and billing](https://ai.google.dev/gemini-api/docs/pricing) depend on the provider plan. This integration uses public directory search APIs and a separate structured AI request without grounding. No search key is required.
- Existing backend AI settings apply. Set `VERIFY_SEARCH=off` to skip directory and legal-entity queries or `VERIFY_AI=off` to skip AI summaries. Both default to on. Direct URL reads and RDAP remain available. Each eligible report uses one structured AI call with at most one retry for a temporary gateway failure. Normal provider token charges and limits apply. Missing keys or rejected output leave the rules and sources available.
- The company name is sent to directories and the domain to RDAP. The AI receives selected evidence statements, source IDs, limitations and possible next steps. Its summary is extractive. Only existing findings with their exact citations and valid gap and action indices are accepted. It cannot assign outcomes. No master profile, resume, full website, raw job description or recruiter mailbox goes into the summary request.
- Reports store sanitized inputs, selected public evidence, citations, decisions and timestamps. Redaction is best effort. Do not submit private links, personal details or confidential material. Treat external links as untrusted. Search and RDAP caches contain up to 200 parsed public responses per process (32 KiB serialized per entry), generally for ten minutes and up to 24 hours for IANA bootstrap data. Re-verification bypasses cached reads.

## Generate a resume

1. Save your **Career profile** with a summary, skill, role, project, degree, certificate or achievement. Add optional achievements under **Certifications and achievements**, one per line (up to 30 lines of 400 characters each).
2. Choose **Generate resume** in **My resumes** or on a job report. Choose **General** or pick a saved analysis. Enter a title (up to 60 characters) and choose or type a target role (up to 160).
3. Select **Review details** to check the source and the selected job. Review free text for private information. Confirm generation to save a new, read-only Modern preview.
4. Open **Review facts** and compare the wording with the saved profile before confirming accuracy. A new version always starts in **Needs review**. Delete inaccurate versions. Missing skills and possible qualification gaps appear separately under **Recommendations**.
5. Find saved versions under **My resumes → Generated**. Rename or delete an individual version. **Regenerate** copies the selected version’s target and original job snapshot and uses your current profile. To use a revised posting, generate from its updated report. Deleting a profile or analysis leaves copies in saved resumes until those versions are deleted.

Generation uses the same backend AI settings as job analysis. The provider receives the target role, headline, summary, skills, role and project names and descriptions, degrees, certificate names, achievements and matching job terms. Dedicated contact fields, employers, dates, schools, issuers, links, account identifiers and the full posting stay out of the generation request. Filtering repeated contact data in free text is best effort. The AI has no tools.

The server validates the structured response, restricts ordering to existing entries and checks prose against source vocabulary. It copies contact information, dates and other fixed facts locally. Job matching runs against the profile used for this version. Word checks can reject legitimate paraphrases and cannot prove meaning, attribution or truth. Review every claim. Failed generation saves no partial version. The saved preview uses the same A4 pages as the editor. Use **Edit a copy** to make changes.

## Edit a resume

- From **My resumes**, select **Edit draft**. From a generated or saved version, select **Edit a copy** to create a working draft linked to that version series. **Duplicate** starts an independent draft with its own series. Both carry their own copies of the original profile and any job evidence. The editor never updates your master profile.
- In **Content**, expand sections to edit personal details, summary, skills, work, projects, education, certifications and achievements. Use the arrows, eye and trash controls for both sections and entries. The section picker can restore a removed section as a blank one or create a custom section. Use Undo to recover deleted content. Hidden data remains stored in the resume and its copies.
- Use **Design** to adjust typography, accent, spacing and margins. The editor supports Classic, Modern and Minimal plus existing Studio drafts. Switching templates keeps the content. **Reset design** applies the selected template’s defaults. Single-column styling helps readability but cannot guarantee ATS compatibility.
- The preview uses selectable text and A4 proportions. Fit, zoom and full-screen controls are available. On screens up to 850 px wide, switch between **Edit** and **Preview**. Multi-page warnings call out long entries. The preview waits for bundled fonts before calculating page breaks. Browser engines can still differ slightly.
- Each draft autosaves after 900 ms without a change. **Save** or Ctrl/Cmd+S saves immediately. Undo and redo support up to 60 changes in memory, including accepted rewrites and layout changes. Reload clears this history. If a save fails, keep the tab open and retry. If another tab saved first, reload after confirming discard or keep your unsaved work as a separate copy. There is no offline storage of private resume text.
- With a saved draft and visible content, choose **Save version**. Check the facts before confirming. The new version is read-only, and the working draft remains available. **Edited** and **Generated** filters separate version types. Regeneration on a job-linked version uses the original job and the latest master profile, without incorporating manual draft changes.

### Writing assistant

Select **AI rewrite** on an individual summary, work description or project description. Choose professional wording, shortening, clarity, bullet points or tailoring to an associated job. The provider receives the one passage and, for tailoring, matching terms from the saved job. Remove private information from free text first. The server checks response structure, source vocabulary, quantities and selected qualifiers. Compare both texts before accepting, rejecting or retrying. No suggestion is applied automatically.

The editor marks profile data, generated wording, manual additions and accepted rewrites. A server signature ties an accepted rewrite to its owner, entry, source category and exact wording. Editing that wording clears the signature. These labels describe provenance. They cannot validate the real-world accuracy of claims. Review all entries before creating a version.

## Export a PDF

Select **PDF** from My resumes, the editor or a saved version. If edits are pending, choose **Save and export latest** or **Export last saved revision**. Autosave pauses while this choice and the export preview are open. Check the template, page count, spacing, links and filename. The suggested name uses visible saved contact details and the target role or headline. Filenames are sanitized and end in `.pdf`.

Complete **Review facts** on new generated versions. Saving an edited version already requires review. For a working draft, confirm the displayed revision each time. Choose **Download PDF**. If the saved revision changes, reopen the preview and check it again. A download leaves the stored resume unchanged. No AI call or permanent PDF copy is involved.

- Classic, Modern, Minimal and Studio share the same A4 renderer. It measures visible entries, keeps headings with content and splits long paragraphs. Email and standard-port HTTP(S) links without credentials are clickable. Add LinkedIn, GitHub and website URLs in personal details.
- The bundled SIL Open Font License files are in `client/public/font-licenses/`. Existing Arial, Georgia, Verdana and Times New Roman layout keys now select Noto Sans, Noto Serif, Open Sans and Source Serif 4 respectively. This change can reflow older drafts. Latin fonts include regular, bold and italic faces. Additional Noto Sans subsets cover extended Latin, Greek, Cyrillic and Devanagari characters. Coverage is finite. Export reports a warning for host-font fallback, overflow or an empty resume. Check special symbols if warned.
- Each process permits one active render, with eight export attempts per account per minute. Limits are 20 pages, 80,000 UTF-16 units of serialized visible blocks and 8 MiB of output. Chromium has 8 seconds to start and 20 seconds to render. Exceeding a limit returns an error. No pages are silently dropped. Searchable text and logical reading order help parsing. An employer's ATS can interpret the file differently.

### Run Chromium in production

Use Node.js 22.12+ with the locked server dependencies. Install the matching Playwright Chromium headless shell at image build time. On a supported Linux image with system package access use `npx playwright install --with-deps --only-shell chromium`. If the install and runtime users differ, configure the same readable `PLAYWRIGHT_BROWSERS_PATH` for both. No additional application secret or PDF-specific environment variable is required.

Keep `server/` beside `client/package.json` and `client/src/components/editor/` in the API image. Include `document.js`, `sheet.js`, `A4Preview.css`, `fonts.css`, the `fonts/` directory and the font licenses. Restart the API when these assets change. Deploy the Vite build and matching API together. Chromium uses bundled data fonts and a fixed local document. It does not need a running Vite server.

The root [Dockerfile](Dockerfile) packages the API, Vite build, fonts and licenses. It uses a digest-pinned Node 24 Bookworm base, `npm ci --omit=dev` for the server, and the lockfile's Playwright 1.66.1 installer with Linux dependencies. The final process runs as `node`. Keep temporary storage writable. Only platform paths reach Chromium. It renders offline with a restrictive document policy, blocked network routes and service workers, and sandboxing enabled. A failed sandbox launch blocks export. See [Linux checks](#linux-container-checks) before choosing a host.

## Applications and career overview

Open **Applications** in the sidebar. Save an opportunity with just a company and job title, or use **Save to Applications** on a saved job analysis. A matching company and title produces a warning with an option to continue. Add optional job details, URLs, dates, salary and currency, recruiter details, priority, personal notes and a follow-up. Use **Apply filters** to combine a literal company or title search with stage, employment type, priority, verification outcome, date range and archive selection. The board and list share the same page of results. The browser remembers the view per account.

Drag a card between stages or use its status menu, including on mobile and by keyboard. Manual stage changes can go in either direction. The first selection of Applied, Screening, Assessment, Interview, Offer Received, Accepted or Rejected records a submission. Saved or Withdrawn alone and the application date field do not. Generating, reviewing, linking and downloading resumes never change stages. Moving back corrects the current stage while preserving recorded milestones. If a write conflicts with another tab, reload before trying again.

Open a card for notes, job details, upcoming events, reminders, linked records and the timeline. Archiving hides the record from the current view and agendas. Restore it through the Archived filter. Permanent deletion removes its history and frozen resume copies while keeping the original resources.

- Start an analysis or a verification with the relevant job fields prefilled. Review before submitting. Only explicit actions start those services. Recruiter contact details and personal notes are excluded from this handoff. Tracking and dashboard analytics do not call Gemini.
- Link an existing analysis, finished verification or reviewed resume version from either side. An analysis can preselect the job for tailored generation. The timeline retains linked summaries and source dates, including separate company and job outcomes. Open the report to re-verify. A new check only replaces the current link if you select it.
- Every resume link saves a separate copy of its printable layout. Preview and export via **PDF** or open a new working draft with **Edit a copy**. The timeline keeps earlier layouts after replacement. A source deletion leaves the frozen layout and minimal report summaries available. A deleted full analysis or verification cannot be reconstructed from the summary.
- Schedule multiple rounds, enter outcomes and reschedule, complete or cancel through **Edit interview**. Add deadline, follow-up, interview, assessment, offer response or custom reminders. Complete, reopen, edit or delete them on the detail page. Calendar dates remain date-only. Timed items store UTC instants and display the selected time zone. A nonexistent local time is rejected. A repeated hour uses the earlier occurrence.
- **Reminders are in-app only.** There is no delivery guarantee while Resumr is closed. The tracker does not send messages, join meetings, submit applications or run assessments.

### Dashboard metrics

| Metric | Definition |
| --- | --- |
| Tracked and pipeline | All retained opportunities, including archives, grouped by current stage |
| Submitted | Unique applications with a recorded submission. Dates and generated files are never used to infer submission |
| Awaiting response and in interview | Unarchived records currently Applied or Interview, respectively |
| Response rate | Submitted records ever marked Screening, Assessment, Interview, Offer Received, Accepted or Rejected divided by submitted records |
| Interview conversion | Submitted records ever marked Interview divided by submitted records. Scheduling or repeating rounds does not increase the numerator |
| Offers and offer conversion | Unique records that reached Offer Received or Accepted. Divide by submitted records for conversion |
| Accepted and rejected | Unique records with each recorded milestone, even after a later stage change |
| Upcoming interviews | Scheduled future events on unarchived records, including assessments |
| Pending follow-ups | Incomplete recruiter follow-up reminders, including overdue ones, on unarchived records |
| Upcoming and overdue reminders | Incomplete reminders due at or after the current instant and those due earlier, excluding archived records |
| Activity | One timeline entry per recorded change, with related events grouped. Six UTC calendar weeks starting Monday and six UTC months include the current period |
| Created resumes, analyzed jobs and verification reports | Currently stored drafts and versions excluding frozen application copies, saved analyses, and completed or partial checks |

Conversions use the recorded history, include archived submissions and never count the same application twice within a metric. Missing milestones are not inferred. Rates use rounded percentages or a dash when there are no submissions. The dashboard lists up to six items per agenda and six recent changes. Chart values are rendered as text with CSS bars.

### Application API

The following routes are relative to `/api/applications`. They require the authenticated session and existing request protections. Write operations on an existing application require the current integer `revision` in JSON, including deletes. A conflict returns 409. Snapshot copy and export read immutable records and do not edit the application.

| Method and path | Behavior |
| --- | --- |
| POST `/` | Send `company`, `title`, a client-generated UUID `requestId` and optional fields including `status`, `analysisId` and a first `reminder`. Repeat the UUID for retries. Confirm a 409 duplicate warning with `allowDuplicate: true` |
| GET `/` | Query `q`, `status`, `priority`, `employment`, `outcome` (either check), inclusive `from` and `to` on `appliedOn`, `archived` (default false), `page` (1–10,000), `limit` (default 24, maximum 50) and `sort` (updatedAt, appliedOn, deadline or company) |
| GET `/dashboard` | Personal totals, conversion rates, current distribution, activity series, recent changes and agendas |
| GET, PUT, DELETE `/:id` | Fetch detail, update selected job fields or permanently delete |
| PUT `/:id/status`, `/:id/archive` | Set `status` or boolean `archived` |
| PUT `/:id/links` | Send `resource` (resume, analysis or verification) and its owned `id` |
| POST `/:id/interviews`, `/:id/reminders` | Add an `item` with `title`, `kind`, local minute `local` (YYYY-MM-DDTHH:mm) and IANA `zone`. Interviews also require `mode` and `state` |
| PUT, DELETE `/:id/interviews/:itemId`, `/:id/reminders/:itemId` | Replace an item or remove it |
| GET `/:id/activity?page=1` | Read-only timeline, newest first in pages of 20 |
| GET `/:id/snapshots/:snapshot` | Read a frozen printable version |
| POST `/:id/snapshots/:snapshot/copy`, `/:id/snapshots/:snapshot/pdf` | Create a separate editor draft or export using the existing PDF options with revision zero |

Use Atlas or a transaction-capable MongoDB replica set supporting `$dateTrunc` and `$firstN`. The application, activity entry and any frozen layout are written in one transaction. Each application allows 100 reminders and 100 interview events. The API limits tracker traffic to 120 requests per minute per account within the existing IP budget. Copy creation allows ten per minute. PDF limits are shared with resume exports. No new runtime dependency or environment variable is required. Keep `client/src/data/tracker.js` available to the server along with the shared editor files.

## Frontend

| Path | View |
| --- | --- |
| `/` | Landing page and sample template previews |
| `/login`, `/register` | Account access |
| `/dashboard` | Career overview, agendas, activity and resume library |
| `/dashboard?view=resumes` | Generated versions, saved drafts, samples, search and filters |
| `/dashboard/applications` | Application board, list and archive |
| `/dashboard/applications/:id` | Application details, links, timeline, interviews and reminders |
| `/dashboard?view=templates` | Dashboard template gallery |
| `/dashboard?template=classic` | New draft with a preselected layout |
| `/dashboard/profile` | Master career profile |
| `/dashboard/verify` | Optional public evidence checks. Use `?analysis=<id>` to select a job or `?report=<id>` to reopen a verification |
| `/dashboard/jobs` | Job input, comparison and saved analysis history. Use `?analysis=<id>` to reopen a report |
| `/dashboard/generate` | Set up generation. Use `?analysis=<id>` for a saved report or `?from=<id>` for regeneration |
| `/dashboard/resumes/:id` | Read-only preview, source comparison, version history and recommendations |
| `/dashboard/editor/:id` | Protected working draft, customization and paginated preview |
| Other paths | Page not found |

## API

All routes below are under `/api`. Use credentialed requests. POST, PUT and DELETE require the configured `Origin` and `X-Resumr-Request: 1`. Send JSON for requests with a body.

| Method and path | Behavior |
| --- | --- |
| GET `/health`, `/ready` | Liveness and database readiness respectively. Readiness returns 503 while draining or disconnected and caches the two-second ping for three seconds |
| POST `/auth/register` | Accepts name, email and password, starts a session |
| POST `/auth/login`, `/auth/logout` | Starts or revokes the current session |
| GET `/auth/me` | Public account fields or a null user for guests |
| GET, PUT, DELETE `/profile` | Read, create or replace, or delete the signed-in user's profile |
| GET, POST `/resumes` | List owned drafts and generated summaries or create a template draft. Filter by `?series=<seriesId>` for version history |
| GET `/resumes/:id` | Retrieve one owned draft or generated version with its snapshots |
| POST `/resumes/generate` | Send `requestId` (UUID), `title`, `targetRole` and optionally `analysisId` |
| POST `/resumes/:id/regenerate` | Send a fresh `requestId` to create a new version |
| PUT `/resumes/:id` | Rename one record with `title` |
| PUT `/resumes/:id/confirm` | Mark a generated version reviewed with `{"confirmed":true}` |
| DELETE `/resumes/:id` | Permanently remove one owned record |
| PUT `/resumes/:id/editor` | Save draft `title`, `template` and `layout` (design and ordered sections) together with the expected `revision`. Returns the new revision and `updatedAt` |
| POST `/resumes/:id/duplicate` | Send `revision` and `mode` (working or duplicate). Duplicate also accepts validated local `edits` for conflict recovery |
| POST `/resumes/:id/versions` | Freeze the saved revision with `revision`, a UUID `requestId` and `confirmed: true` |
| POST `/resumes/:id/pdf` | Send `revision`, `filename` (1–100 characters) and, for drafts, `confirmed: true`. Returns a private, no-store PDF attachment. Unreviewed generated versions are blocked. Stale or concurrent exports return 409 |
| POST `/resumes/:id/rewrite` | Request a suggestion for an entry UUID `id`, `kind`, `text` and `action` (improve, shorten, clarify, bullets or tailor) |
| POST `/verifications` | Start a report with a UUID `requestId` and one or more of `company`, `description`, `website`, `postingUrl`, `analysisId`. Optional `role`, `location`, `recruiter`, `references` |
| GET `/verifications` | List the signed-in user's report summaries |
| GET `/verifications/:id/status` | Poll for `running`, `complete`, `partial` or `failed` |
| GET, DELETE `/verifications/:id` | Retrieve an owned report or delete a finished report |
| POST `/verifications/:id/reverify` | Provide a fresh UUID `requestId` to run the saved inputs again |
| POST `/job-analyses/extract` | Import a public posting from a JSON `url` field for review |
| GET, POST `/job-analyses` | List owned summaries or analyze and save `title`, `company`, `location` and `description` |
| GET, PUT, DELETE `/job-analyses/:id` | Read, reanalyze and replace, or delete one owned report |

New checks return 202. Retrying the same request UUID returns its original record. A unique database index allows one running check per account. The server permits two concurrent checks and four start attempts per minute and twelve per 24-hour window per account per process. Starts and rechecks share these limits. Public retrieval has an 18-second budget, 22 requests including redirects, a 1.5 MB limit per response and up to three redirects per resource. AI has its separate 25-second deadline. A later read or start marks a check interrupted for more than 90 seconds as failed. Re-verify to retry.

Generation and regeneration accept an optional ISO `profileUpdatedAt` from GET `/profile`. For a new job-specific version send `analysisUpdatedAt` from the report listing as well. The UI supplies these values to catch stale source reviews. Reuse the same request UUID when retrying an uncertain result. An existing saved result returns 200, a new one returns 201 and a concurrent operation or stale review returns 409. JSON requests are capped at 256 KiB. The generation input sent for processing is capped at 64,000 bytes.

Editor saves use an atomic owner, draft and revision check. Existing drafts start at revision zero. A stale save returns 409. Drafts support up to 20 sections, up to 100 entries per skill section, one personal record and one summary, and up to 50 entries per other section. Descriptions are capped at 6,000 characters and the overall JSON size limit still applies. Templates, fonts and accent colors are allowlisted.

Each account can make 10 import attempts, 5 analysis attempts, 5 resume generation or regeneration attempts and 8 assistant requests per minute. Creation and replacement share the analysis limit. Import accepts HTTP(S) on standard ports and checks all resolved addresses at each hop. The request uses a vetted address with the original hostname for TLS. Import stops after 9 seconds, 3 redirects or 1.5 MB. Up to two provider operations can run per process. Each has a 25-second deadline including at most one retry for a 502 or 503 response. Overload (429) and timeouts require a manual retry.

Production uses one browser origin. The seven-day HS256 session uses a host-only `__Host-resumr` cookie with Secure, HttpOnly, SameSite=Strict and Path=/, plus a revocable session ID in MongoDB. Browser storage holds no session token. The API rejects foreign Origin values including preflights. Mutations require the exact allowed origin and custom request header. The account header guards against stale tabs. Queries also enforce ownership. MongoDB unique indexes enforce one stored version per owner and request ID and one version number per series.

Only production on Render trusts one immediate proxy hop. Validate that the ingress sets the rightmost forwarded client IP and strips untrusted values before relying on IP throttles. A second proxy may group clients behind an edge IP. Do not increase the hop count indiscriminately because the Render URL can still be reached directly. See [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html). Keep one instance until limits and in-flight work are coordinated across instances.

## Verification

Run `npm run test:tracker` in `server/` for the live Atlas tracker suite and `npm run test:browser` for the Chromium workflow with local Vite and Express. Install both projects first. These tests create temporary accounts and clean up their records. They use fictional fixtures and avoid live AI. To include automated WCAG 2.0 and 2.1 A/AA checks, set `AXE_PATH` to a local axe-core `axe.min.js` file. Without it the browser test reports axe as skipped. The normal `npm test` suite includes offline tracker validation and time-zone tests.

**Credential warning.** A historical MongoDB credential remains in Git history. Its revocation has not been independently confirmed. Treat it as exposed. Do not publish historical environment files.

Run `npm run lint` in both projects and `npm run build` in `client/`. The server lint command reuses the client ESLint installation. The Express backend runs directly in Node without a compilation step. In `server/`, `npm test` runs local importer, matching, generation, editor validation and writing assistant tests. `npm run test:live` runs an opt-in integration test with an ephemeral loopback Express listener and the configured MongoDB database. The database is live and AI transport is mocked. Each suite creates two random test accounts and removes those accounts and their associated data in teardown. The verification lifecycle runs separately with external search disabled so the combined checks do not exhaust the server’s IP quota. Use a dedicated test database for routine runs.

For PDF verification, install `pypdf` and `pdfplumber` in a Python 3 test environment, then run `npm run test:pdf` in `server/`. Set `PYTHON` to the interpreter path if it differs from `python3`. These packages are only needed for tests. The suite generates fictional resumes in memory, reads text, fonts, annotations and page geometry, and checks isolation, limits and recovery. The live Atlas suite also downloads draft, edited, general and targeted PDFs through Express.

Verification unit tests use fictional organizations and simulated services. For an opt-in external check, run `npm run test:verify` in `server/`. It queries real public sources for Microsoft and enables one live AI summary using the existing provider. It uses provider quota and may incur charges. Public services may return incomplete data or decline requests.

Run `npm run test:ai` in `server/` to send one fictional posting to the configured live provider. This opt-in test checks all eight categories and profile matching without accessing MongoDB. It consumes provider quota and may incur charges. Run `npm run test:resume` for an independent live resume check with a fictional profile and job requirements. Run `npm run test:rewrite` for one live shortening check on a fictional experience entry. All three live AI tests use provider quota. The normal tests make no billable AI requests.

See the [development log](docs/DEVELOPMENT_LOG.md) for results and scope.

## Release checklist

**Production preparation incomplete.** These steps describe a future authorized release. No hosting account has been configured by this work. Keep deploys and repository integrations off until the credential incident is resolved.

### 1. Secure Atlas and GitHub

1. Treat the old database password as compromised. The [Day 10 incident record](docs/DEVELOPMENT_LOG.md#exposed-credential) identifies the commits without disclosing the value. An Atlas project owner should check Database Access and the project activity history for a password change or user deletion **after exposure**. Review database access logs and unexpected changes. Record the event type, date and independent reviewer without sharing credentials. A different local password alone proves nothing about revocation.
2. If proof is missing, obtain explicit authorization before changing any account. Identify every consumer, use a distinct least-privilege application user scoped to the Resumr database, update dependent secret stores, revoke the exposed access and verify the replacement with authorized integration tests. Confirm revocation through Atlas administration. Never replay a leaked password. Inspect any reuse separately.
3. Before any Git changes, preserve local uncommitted work privately, freeze pushes and inventory branches, tags, forks, pull requests, releases and CI artifacts. Obtain separate approval for history cleanup. In a **fresh isolated mirror** of the affected repository, follow [GitHub's sensitive-data removal guide](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). The intended filter is `git filter-repo --sensitive-data-removal --invert-paths --path server/.env --path client/.env`. Include any additional historical paths found in the inventory. Keep any required recovery backup encrypted and access restricted.
4. Rescan every rewritten ref, file, index, bundle and image for the old value, current secrets and credential patterns using redacted output. Check `git check-ignore server/.env client/.env` and ensure `git ls-files server/.env client/.env` is empty. Review the diff for the preserved changes separately. Require both confirmed revocation and explicit approval for replacing remote history. Coordinate protected refs, GitHub Support cache and PR cleanup, fork owners and fresh collaborator clones. Verify a fresh clone again. Never merge the old history back.
5. Only after approval for commit and push, publish reviewed source to a restricted GitHub repository on `main`. Enable secret scanning and push protection where available. The optional [verification workflow](.github/workflows/verify.yml) runs manually from Actions → Verify Resumr → Run workflow. It uses read-only repository access, no deployment secrets, clean installs, lint, offline tests, audits, both builds and a Docker build. Check available Actions minutes before running. Live tests stay separate.

### 2. Select one browser origin

| Mode | Browser and API | Release decision |
| --- | --- | --- |
| Netlify + Render | Netlify serves Vite and rewrites relative `/api` requests to Render. The browser sees only Netlify. | Prepared for controlled testing. [Netlify's 26-second proxy timeout](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/) can interrupt a cold start, a 25-second AI request plus database work, or an 8-second launch plus 20-second PDF render. |
| Single Render web service | Express serves `client/dist`, SPA deep links and `/api` over the same HTTPS origin. | Preferred trial route for the full journey. Eliminates the extra proxy deadline. Requires proven Chromium sandbox support, memory headroom and acceptable wake times. |

Use one canonical URL and its exact origin in `CLIENT_URL`. Switching origins requires signing in again. Calling Render directly from a Netlify default domain would make the Strict cookie cross-site. Browser privacy controls can also block third-party cookies. Keep Strict sessions, exact CORS and CSRF enforcement. A separately approved same-site custom domain design would need DNS, TLS, client routing changes and new tests.

### 3. Configure Render and Atlas after approval

1. Obtain authorization for the service, network access and any public URL **before** creating it. Confirm that the runtime permits unprivileged Chromium sandboxing. In Render choose New → Blueprint, select the cleaned repository, branch `main` and root [render.yaml](render.yaml). Inspect the initial plan before applying. Applying can start a deploy even with subsequent automatic deployments off. For manual setup choose New → Web Service with the same values.
2. Select a region near Atlas. Use service name `resumr` if available, one **Free** instance, Docker runtime, repository root (leave Root Directory empty), context `.`, Dockerfile `./Dockerfile`, final stage `runtime`. Leave build and Docker command overrides empty. Docker builds the React client and installs the API. The image starts `node server.js` in `/app/server`, equivalent to `npm start` in `server/`. No persistent disk. Health check path `/api/ready`. Automatic deployment off. See the [Blueprint reference](https://render.com/docs/blueprint-spec).
3. Under Environment supply the four prompted values in the table below. Use actual assigned origins, no paths or trailing slash. If the assigned hostname is pending, keep the service out of use until the exact origin is set and redeployed. Keep secrets in [Render environment settings](https://render.com/docs/environment-variables). Never pass them as Docker build inputs.
4. In the Render service open Connect → Outbound. With approval, add **only** the listed regional outbound CIDRs needed for this service to Atlas → Security → Network Access → IP Access List. Label entries and verify after a move. These [outbound ranges](https://render.com/docs/outbound-ip-addresses) are shared, so maintain TLS and database authentication. Avoid unrestricted ingress. If the ranges are unavailable, stop and obtain a supported restricted egress option. The initial startup may fail until Atlas allows the service. Retry the reviewed revision after access is configured.
5. Confirm the database supports transactions and dashboard aggregations. Check `/api/health` and `/api/ready` for HTTP 200 JSON over HTTPS. Startup waits for the database and indexes. Readiness does not test PDF export or Gemini. Run the [hosted acceptance checks](#hosted-acceptance-and-recovery) before sharing the URL.

| Environment | Required settings |
| --- | --- |
| Render private | `MONGODB_URI` with TLS and the application database, a unique `JWT_SECRET` of at least 32 random bytes, `AI_API_KEY` for the existing Gemini service. JWT signing and session verification share the same secret. |
| Render browser origin | `CLIENT_URL` equals the canonical HTTPS Render origin in single-service mode or the exact HTTPS Netlify origin in split mode. No wildcard or preview origins. |
| Render Blueprint defaults | `NODE_ENV=production`, `AI_PROVIDER=gemini`, `AI_MODEL=gemini-3.1-flash-lite`, `VERIFY_SEARCH=on`, `VERIFY_AI=on`. Set either verification switch to `off` to disable that step. Leave `AI_ENDPOINT` unset for Gemini. Enable provider traffic only with billing approval. |
| Platform and image | Render supplies `PORT` and `RENDER=true`. Express binds `0.0.0.0`. Docker sets `PLAYWRIGHT_BROWSERS_PATH=/opt/resumr-browsers`. PDF limits are constants, with no environment overrides. |
| Netlify builds only | `NODE_VERSION=24` comes from [netlify.toml](netlify.toml). Set only the public `VITE_API_URL` to the actual HTTPS origin ending in `.onrender.com`. No client secrets. No Netlify configuration is needed for single-service mode. |

### 4. Optional Netlify proxy trial

1. After explicit release approval, use Add new project → Import an existing project → GitHub. Select the cleaned repository and `main`. Use a stable project name. Disable automatic publishing and unneeded preview builds. Confirm the Free plan and remaining credits before any trial.
2. Set base directory `client`, build command `npm ci && npm run build:netlify`, publish directory `dist` relative to the base, and no functions directory. The root TOML file records these settings. Supply the public build value above under Environment variables. Configure the API's `CLIENT_URL` to the resulting Netlify origin before testing.
3. [The build script](client/scripts/netlify.mjs) validates the target and writes `dist/_redirects` after Vite finishes. It forces `/api` and `/api/*` to the equivalent Render paths with status `200!` before the `/* /index.html 200` fallback. Browser requests remain relative. Rebuild on target changes. Check that API errors stay JSON, cookies round-trip and refreshed dashboard URLs open directly. A local proxy can exceed the hosted timeout. Keep full traffic off this path while the deadline conflicts remain.

### Linux container checks

Build from the repository root. Use a disposable Linux test host with user namespaces enabled and a reviewed [Playwright seccomp profile](https://github.com/microsoft/playwright/blob/v1.66.1/utils/docker/seccomp_profile.json) saved as `seccomp.json` outside the repository. On hosts where AppArmor restricts user namespaces, a host administrator must approve a confined profile. The test profile named `resumr-pdf-test` retained Docker's default restrictions, allowed `userns,` and denied IPv4 and IPv6 networking. It applies only to the offline PDF test. Omit the AppArmor option on hosts without AppArmor. See [Playwright Docker guidance](https://playwright.dev/docs/docker).

```sh
docker build --target runtime -t resumr .
docker build --target pdf-test -t resumr-pdf .
docker run --rm --network none --memory=512m --memory-swap=512m --cpus=0.1 \
  --security-opt seccomp=/absolute/path/to/seccomp.json \
  --security-opt apparmor=resumr-pdf-test resumr-pdf
```

The test stage contains Python PDF inspectors. Runtime excludes tests and uses the production dependencies. [Docker context rules](.dockerignore) exclude environment files, Git and local dependencies. A host policy denial requires a sandbox-capable managed Linux container host with reviewed user namespace, seccomp and process isolation support. Render's Blueprint does not provision these host policies. Keep the browser sandbox enabled and avoid privileged mode. Test a real export before accepting a host.

### Budget and availability

Estimate **$0/month incremental hosting** for a low-traffic trial within free allowances. No domain purchase is required. Existing Atlas and [Gemini usage](https://ai.google.dev/gemini-api/docs/pricing) are separate and may be billable. Check the account's actual plan before enabling traffic. [Netlify credit-based Free](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) includes 300 monthly credits. Production deploys use 15 credits each. Requests and transfers also consume credits. [Render Free](https://render.com/docs/free) shares 750 instance hours per workspace per month, sleeps after 15 idle minutes and can take about a minute to wake. It is intended for trials. The [free instance size](https://render.com/articles/from-side-project-to-production-scaling-your-first-app) leaves little CPU headroom. See the measured results in the development log. No synthetic keep-alives, paid upgrades or automatic spending.

### Hosted acceptance and recovery

- From a cold and warm start, verify HTTPS, correct headers, no cache on private APIs, deep links and missing assets. Confirm the proxy's client IP handling with controlled clients. Verify registration, login, refresh, cookies, logout and replay rejection in Chromium, Firefox and WebKit. Test bad Origin, missing CSRF header and a second user's record ID.
- With fresh permission for live AI, run a fictional profile → job URL and analysis → generation → edit, autosave, version and review → PDF → cited verification → application, interview, reminder and dashboard journey. Check each template, large binary integrity, searchability and links. Repeat at phone and desktop widths. Check simultaneous exports, memory, timeout behavior and SIGTERM. Clean up only fixture accounts. Record URLs, revision, timings and failures without tokens or personal data.
- If readiness fails, check Atlas access, DNS, TLS, role and origin settings. A startup page or a gateway timeout can leave an operation's outcome uncertain. Wait for readiness, check history and reuse the request ID before retrying. Session checks allow 75 seconds. For 403 inspect the exact origin and request header. For PDF 503 check concurrent work, Chromium installation, sandbox and available memory. Avoid logging bodies, query strings, cookies or keys.
- For rollback, stop traffic and automatic publishing, select the last **clean**, compatible Render revision and matching Netlify deploy, restore its approved origin and proxy target and repeat acceptance checks. Keep revoked credentials revoked. Never restore leaked history. If no safe revision exists, suspend the service and keep the site offline. Database restores and credential changes require separate review.

For local production session tests build `client/`, then run `npx playwright install chromium firefox webkit` and `npm run test:production` in `server/` with OpenSSL and a test Atlas connection. The test creates and removes temporary accounts and uses a one-day loopback certificate. It disables live AI.
