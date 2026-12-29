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
