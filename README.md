# Resumr

Preview Modern, Classic and Studio templates, create an account and save resume drafts from a master career profile. Each draft keeps a copy of your details at creation time. A draft created before you save a profile has a blank layout. The landing page AI tip and ATS score are examples. Resume editing and export are outside this milestone.

## Local setup

Use a Node.js version supported by the installed Vite release and a MongoDB deployment accessible from your development environment.

1. Run `npm ci` in both `server/` and `client/`.
2. For each missing local environment file, copy the corresponding `.env.example` to `.env` in that directory. Keep existing local values and never commit these files.
3. In `server/.env`, configure `MONGODB_URI`, `PORT=5001`, `CLIENT_URL=http://localhost:5173` and a private `JWT_SECRET`. Generate an independent key with at least 32 random bytes in a password manager. The server requires a key on startup. Keep Atlas certificate validation enabled.
4. In `client/.env`, set `VITE_API_URL=http://localhost:5001`. Client configuration is public. Use the same hostname on both sides and omit trailing slashes from origins.
5. Run `npm run dev` in each directory in separate terminals. Visit [localhost:5173](http://localhost:5173).

Express waits for MongoDB and indexes before listening. The public landing page can be browsed offline. The status indicator checks API availability at `GET /api/health`. Sessions, profiles and drafts require the live API.

## Frontend

| Path | View |
| --- | --- |
| `/` | Landing page and sample template previews |
| `/login`, `/register` | Account access |
| `/dashboard` | Saved drafts, samples, search and filters |
| `/dashboard?view=templates` | Dashboard template gallery |
| `/dashboard?template=classic` | New draft with a preselected layout |
| `/dashboard/profile` | Master career profile |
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

For production set `NODE_ENV=production`, use HTTPS for both origins, and keep the app and API on the same site for Strict cookies. Use a separate signing key per environment. Serve `index.html` for frontend deep links. Rate limits use the Express client IP and process memory. Configure trusted proxy handling for the actual deployment and shared counters before scaling across instances.

## Verification

Run `npm run lint` and `npm run build` in `client/`. In `server/`, `npm run test:live` runs an opt-in integration test with an ephemeral loopback Express listener and the configured MongoDB database. It creates two random test accounts and removes those accounts and their associated data in teardown. Use a dedicated test database for routine runs.

See the [development log](docs/DEVELOPMENT_LOG.md) for results and scope.
