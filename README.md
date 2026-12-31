# Resumr

Preview Modern, Classic and Studio templates, save resume drafts, compare job postings with your master career profile and generate general or job-specific resumes. Each draft keeps a copy of your details at creation time. A draft created before you save a profile has a blank layout. The landing page AI tip and ATS score are examples. Open a draft or a copy of a saved version to edit content and styling alongside a multi-page A4 preview.

## Local setup

Use Node.js 22.12+ compatible with the installed Vite release and a MongoDB deployment accessible from your development environment.

1. Run `npm ci` in both `server/` and `client/`.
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

## Generate a resume

1. Save your **Career profile** with a summary, skill, role, project, degree, certificate or achievement. Add optional achievements under **Certifications and achievements**, one per line (up to 30 lines of 400 characters each).
2. Choose **Generate resume** in **My resumes** or on a job report. Choose **General** or pick a saved analysis. Enter a title (up to 60 characters) and choose or type a target role (up to 160).
3. Select **Review details** to check the source and the selected job. Review free text for private information. Confirm generation to save a new, read-only Modern preview.
4. Open **Review facts** and compare the wording with the saved profile before confirming accuracy. A new version always starts in **Needs review**. Delete inaccurate versions. Missing skills and possible qualification gaps appear separately under **Recommendations**.
5. Find saved versions under **My resumes → Generated**. Rename or delete an individual version. **Regenerate** copies the selected version’s target and original job snapshot and uses your current profile. To use a revised posting, generate from its updated report. Deleting a profile or analysis leaves copies in saved resumes until those versions are deleted.

Generation uses the same backend AI settings as job analysis. The provider receives the target role, headline, summary, skills, role and project names and descriptions, degrees, certificate names, achievements and matching job terms. Dedicated contact fields, employers, dates, schools, issuers, links, account identifiers and the full posting stay out of the generation request. Filtering repeated contact data in free text is best effort. The AI has no tools.

The server validates the structured response, restricts ordering to existing entries and checks prose against source vocabulary. It copies contact information, dates and other fixed facts locally. Job matching runs against the profile used for this version. Word checks can reject legitimate paraphrases and cannot prove meaning, attribution or truth. Review every claim. Failed generation saves no partial version. The A4-style preview grows for long resumes and reflows on narrow screens. Use **Edit a copy** for the paginated editor. PDF export, Verify AI and application tracking remain outside this milestone.

## Edit a resume

- From **My resumes**, select **Edit draft**. From a generated or saved version, select **Edit a copy** to create a working draft linked to that version series. **Duplicate** starts an independent draft with its own series. Both carry their own copies of the original profile and any job evidence. The editor never updates your master profile.
- In **Content**, expand sections to edit personal details, summary, skills, work, projects, education, certifications and achievements. Use the arrows, eye and trash controls for both sections and entries. The section picker can restore a removed section as a blank one or create a custom section. Use Undo to recover deleted content. Hidden data remains stored in the resume and its copies.
- Use **Design** to adjust typography, accent, spacing and margins. The editor supports Classic, Modern and Minimal plus existing Studio drafts. Switching templates keeps the content. **Reset design** applies the selected template’s defaults. Single-column styling helps readability but cannot guarantee ATS compatibility.
- The preview uses selectable text and A4 proportions. Fit, zoom and full-screen controls are available. On screens up to 850 px wide, switch between **Edit** and **Preview**. Multi-page warnings call out long entries. Exact line breaks can vary with browser and installed fonts.
- Each draft autosaves after 900 ms without a change. **Save** or Ctrl/Cmd+S saves immediately. Undo and redo support up to 60 changes in memory, including accepted rewrites and layout changes. Reload clears this history. If a save fails, keep the tab open and retry. If another tab saved first, reload after confirming discard or keep your unsaved work as a separate copy. There is no offline storage of private resume text.
- With a saved draft and visible content, choose **Save version**. Check the facts before confirming. The new version is read-only, and the working draft remains available. **Edited** and **Generated** filters separate version types. Regeneration on a job-linked version uses the original job and the latest master profile, without incorporating manual draft changes.

### Writing assistant

Select **AI rewrite** on an individual summary, work description or project description. Choose professional wording, shortening, clarity, bullet points or tailoring to an associated job. The provider receives the one passage and, for tailoring, matching terms from the saved job. Remove private information from free text first. The server checks response structure, source vocabulary, quantities and selected qualifiers. Compare both texts before accepting, rejecting or retrying. No suggestion is applied automatically.

The editor marks profile data, generated wording, manual additions and accepted rewrites. A server signature ties an accepted rewrite to its owner, entry, source category and exact wording. Editing that wording clears the signature. These labels describe provenance. They cannot validate the real-world accuracy of claims. Review all entries before creating a version.

## Frontend

| Path | View |
| --- | --- |
| `/` | Landing page and sample template previews |
| `/login`, `/register` | Account access |
| `/dashboard` | Generated versions, saved drafts, samples, search and filters |
| `/dashboard?view=templates` | Dashboard template gallery |
| `/dashboard?template=classic` | New draft with a preselected layout |
| `/dashboard/profile` | Master career profile |
| `/dashboard/jobs` | Job input, comparison and saved analysis history |
| `/dashboard/generate` | Set up generation. Use `?analysis=<id>` for a saved report or `?from=<id>` for regeneration |
| `/dashboard/resumes/:id` | Read-only preview, source comparison, version history and recommendations |
| `/dashboard/editor/:id` | Protected working draft, customization and paginated preview |
| Other paths | Page not found |

## API

All routes below are under `/api`. Use credentialed requests. POST, PUT and DELETE require the configured `Origin` and `X-Resumr-Request: 1`. Send JSON for requests with a body.

| Method and path | Behavior |
| --- | --- |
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
| POST `/resumes/:id/rewrite` | Request a suggestion for an entry UUID `id`, `kind`, `text` and `action` (improve, shorten, clarify, bullets or tailor) |
| POST `/job-analyses/extract` | Import a public posting from a JSON `url` field for review |
| GET, POST `/job-analyses` | List owned summaries or analyze and save `title`, `company`, `location` and `description` |
| GET, PUT, DELETE `/job-analyses/:id` | Read, reanalyze and replace, or delete one owned report |

Generation and regeneration accept an optional ISO `profileUpdatedAt` from GET `/profile`. For a new job-specific version send `analysisUpdatedAt` from the report listing as well. The UI supplies these values to catch stale source reviews. Reuse the same request UUID when retrying an uncertain result. An existing saved result returns 200, a new one returns 201 and a concurrent operation or stale review returns 409. JSON requests are capped at 256 KiB. The generation input sent for processing is capped at 64,000 bytes.

Editor saves use an atomic owner, draft and revision check. Existing drafts start at revision zero. A stale save returns 409. Drafts support up to 20 sections, up to 100 entries per skill section, one personal record and one summary, and up to 50 entries per other section. Descriptions are capped at 6,000 characters and the overall JSON size limit still applies. Templates, fonts and accent colors are allowlisted.

Each account can make 10 import attempts, 5 analysis attempts, 5 resume generation or regeneration attempts and 8 assistant requests per minute. Creation and replacement share the analysis limit. Import accepts HTTP(S) on standard ports and checks all resolved addresses at each hop. The request uses a vetted address with the original hostname for TLS. Import stops after 9 seconds, 3 redirects or 1.5 MB. AI requests have a shared 25-second deadline including at most one retry for a 502 or 503 response. Overload (429) and timeouts require a manual retry.

For production set `NODE_ENV=production`, use HTTPS for both origins, and keep the app and API on the same site for Strict cookies. Use a separate signing key per environment. Serve `index.html` for frontend deep links. Rate limits use the Express client IP and process memory. Configure trusted proxy handling for the actual deployment and shared counters and generation locking before scaling across instances. MongoDB unique indexes enforce one stored version per owner and request ID and one version number per series.

## Verification

Run `npm run lint` and `npm run build` in `client/`. The Express backend runs directly in Node without a compilation step. In `server/`, `npm test` runs local importer, matching, generation, editor validation and writing assistant tests. `npm run test:live` runs an opt-in integration test with an ephemeral loopback Express listener and the configured MongoDB database. The database is live and AI transport is mocked. The suite creates two random test accounts and removes those accounts and their associated data in teardown. Use a dedicated test database for routine runs.

Run `npm run test:ai` in `server/` to send one fictional posting to the configured live provider. This opt-in test checks all eight categories and profile matching without accessing MongoDB. It consumes provider quota and may incur charges. Run `npm run test:resume` for an independent live resume check with a fictional profile and job requirements. Run `npm run test:rewrite` for one live shortening check on a fictional experience entry. All three live AI tests use provider quota. The normal tests make no billable AI requests.

See the [development log](docs/DEVELOPMENT_LOG.md) for results and scope.
