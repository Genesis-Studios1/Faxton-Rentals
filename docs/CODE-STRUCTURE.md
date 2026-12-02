# Faxton Rentals web app: code map

This repository is the customer-facing web application. It is a static HTML, CSS and JavaScript ES-module app hosted on Firebase Hosting. It does not use a frontend framework or a bundler. Keep that architecture intact unless a separately reviewed change explicitly calls for an architectural migration.

## Where to look first

- `public/app/index.html` is the app document and loads the stylesheets and browser modules.
- `public/js/main.js` starts the app, coordinates authentication and routing, and connects the page modules.
- `public/js/firebase.js` initializes the Firebase client.
- `public/js/store.js` contains the Firestore data access layer used by the current client.
- `public/js/views.js` and `public/js/viewsafe.js` render shared screens and safer page flows.
- `public/js/dash.js`, `public/js/admin2.js`, and `public/js/phase8-*.js` contain dashboard and admin experiences.
- `public/js/calls.js` owns browser voice/video calling and WebRTC signalling.
- `public/js/api-*.js` contains the optional backend API client and feature-specific adapters.
- `public/css/` contains the app styles, split by shell, home, flows, admin, chat, auth and shared foundations.
- `firestore.rules` is the authorization boundary for Firestore. A UI change must never be treated as a substitute for a rules change when access control is involved.
- `public/sw.js` controls caching and offline behavior. Changes to assets or cache versions must be checked against the release script.
- `scripts/` contains release, build and smoke-test helpers; `tests/` contains automated regression and security-rule tests.

## How a screen is assembled

The HTML document loads the app shell and JavaScript entry points. The entry module initializes shared state and routes. Feature modules are loaded as ES modules and return page content or mount behavior. Shared UI helpers live in `ui.js`; data access and Firebase setup should remain separate from rendering wherever practical.

## Safe contribution rules

1. Prefer a small change in the existing feature module over moving code between files.
2. Keep data access, authorization, rendering and event wiring distinct where the current architecture allows it.
3. Do not rename exports, DOM IDs, CSS classes, route names, Firestore fields or storage keys as part of a formatting-only change.
4. Do not reorder module imports or script tags merely to make them look alphabetic; load order and preloading are intentional in places.
5. Treat `firestore.rules`, `public/sw.js`, `firebase.json`, the release-version constants and the HTML module-preload list as behavior-sensitive files.
6. Add comments to explain why a non-obvious decision exists, not to narrate each line.
7. Run the release check, browser-module syntax checks, unit tests and Firestore rules tests before proposing a merge.

## Formatting

The repository uses the shared Prettier configuration in `.prettierrc.json` and `.editorconfig`. Formatting is intended to change whitespace and line wrapping only. The dedicated readability branch formats the tracked source files, then runs the existing release and test checks. Do not combine formatting with functional refactors in the same commit.
