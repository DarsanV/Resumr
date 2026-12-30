# Resumr

Preview Modern, Classic and Studio templates, save resume drafts and compare job postings with your master career profile. Each draft keeps a copy of your details at creation time. A draft created before you save a profile has a blank layout. The landing page AI tip and ATS score are examples. Resume editing and export are outside this milestone.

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

The chat adapter requests [strict JSON Schema output](https://platform.openai.com/docs/guides/structured-outputs?api-mode=chat). The Gemini adapter uses [generateContent](https://ai.google.dev/api/generate-content). The provider receives the reviewed description, including anything you paste there. Profile data stays on the Resumr server. Missing configuration, provider errors or unverifiable responses leave the input available for correction and retry. No sample response is substituted.

### Reading a report

Resumr checks extracted phrases against the submitted description. If some phrases cannot be verified, the report shows an omission count and excludes those phrases from scoring. Invalid response structures and responses without any supported requirements are rejected. Resumr compares verified skill names with the saved skills, project names and descriptions, and role titles and descriptions. Required technical skills earn 2 points each. Preferred technical skills and soft skills earn 1 each. Equivalent names count once, with required skills taking priority. The percentage is earned points divided by possible points, rounded to the nearest integer.

This is a skill coverage estimate. It cannot predict an employer's ATS decision or verify proficiency. Text matching handles case, punctuation and a small set of common spellings. It can miss synonyms, negation and context. Experience, education and certificates appear separately for review. No score appears when there are no scorable skills or no saved profile. You can still view the extracted requirements.

Each saved analysis contains the reviewed job fields, requirements, a profile snapshot if available, the comparison and timestamps. Editing or deleting the master profile leaves prior reports unchanged. **Reanalyze and replace** explicitly updates one report using the current profile. Use **New analysis** to keep both versions. Delete a report to remove its profile copy. Company checks and resume generation are separate from analysis.

## Frontend

| Path | View |
| --- | --- |
| `/` | Landing page and sample template previews |
| `/login`, `/register` | Account access |
| `/dashboard` | Saved drafts, samples, search and filters |
| `/dashboard?view=templates` | Dashboard template gallery |
| `/dashboard?template=classic` | New draft with a preselected layout |
| `/dashboard/profile` | Master career profile |
| `/dashboard/jobs` | Job input, comparison and saved analysis history |
| Other paths | Page not found |

## API

All routes below are under `/api`. Use credentialed requests. POST, PUT and DELETE require the configured `Origin` and `X-Resumr-Request: 1`. Send JSON for requests with a body.

| Method and path | Behavior |
| --- | --- |
| POST `/auth/register` | Accepts name, email and password, starts a session |
| POST `/auth/login`, `/auth/logout` | Starts or revokes the current session |
| GET `/auth/me` | Public account fields or a null user for guests |
| GET, PUT, DELETE `/profile` | Read, create or replace, or delete the signed-in user's profile |
| GET, POST `/resumes` | List owned drafts or create one with a title and template |
| GET `/resumes/:id` | Retrieve an owned draft with its saved profile snapshot |
| POST `/job-analyses/extract` | Import a public posting from a JSON `url` field for review |
| GET, POST `/job-analyses` | List owned summaries or analyze and save `title`, `company`, `location` and `description` |
| GET, PUT, DELETE `/job-analyses/:id` | Read, reanalyze and replace, or delete one owned report |

Each account can make 10 import attempts and 5 analysis attempts per minute. Creation and replacement share the analysis limit. Import accepts HTTP(S) on standard ports and checks all resolved addresses at each hop. The request uses a vetted address with the original hostname for TLS. Import stops after 9 seconds, 3 redirects or 1.5 MB. AI requests time out after 25 seconds.

For production set `NODE_ENV=production`, use HTTPS for both origins, and keep the app and API on the same site for Strict cookies. Use a separate signing key per environment. Serve `index.html` for frontend deep links. Rate limits use the Express client IP and process memory. Configure trusted proxy handling for the actual deployment and shared counters before scaling across instances.

## Verification

Run `npm run lint` and `npm run build` in `client/`. The Express backend runs directly in Node without a compilation step. In `server/`, `npm test` runs local importer, matching and AI adapter tests. `npm run test:live` runs an opt-in integration test with an ephemeral loopback Express listener and the configured MongoDB database. The database is live and AI transport is mocked. The suite creates two random test accounts and removes those accounts and their associated data in teardown. Use a dedicated test database for routine runs.

Run `npm run test:ai` in `server/` to send one fictional posting to the configured live provider. This opt-in test checks all eight categories and profile matching without accessing MongoDB. It consumes provider quota and may incur charges. The normal tests make no billable AI requests.

See the [development log](docs/DEVELOPMENT_LOG.md) for results and scope.
