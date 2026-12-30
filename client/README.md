# Resumr client

See the [project setup](../README.md) for environment configuration, local development and verification.

- `src/App.jsx` defines public and protected routes.
- `src/auth/` restores the cookie session, handles account changes and guards routes.
- `src/layouts/` contains the public and dashboard shells.
- `src/pages/` contains landing, authentication, dashboard, career profile and fallback views.
- `src/components/` contains shared controls, navigation, draft creation and resume previews.
- `src/data/resumes.js` defines fictional examples and available templates.
- `src/services/` configures credentialed Axios requests and shared loading and retry behavior.
- `src/styles/` defines global styles and design variables. Page and component styles live alongside their JSX files.
