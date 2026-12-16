# Faxton Rentals

A rental marketplace for Nigeria: find and compare homes, book viewings, apply to rent, negotiate offers, message and call agents, and run it all from
an admin console. Light and dark mode. Plain HTML, CSS and JavaScript (ES modules, hash routes), **no build step**.

> **Launching?** Read [LAUNCH.md](LAUNCH.md). It lists exactly what you must do or supply before real people use the site.

## What is in here

| Path                                     | What it is                                                                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public/`                                | The website (served by Firebase Hosting). `index.html` is the only page; the app draws everything with JavaScript.                                        |
| `public/js/`                             | App code. `main.js` starts everything, `store.js` talks to Firestore, `views.js` and friends draw pages, `robust.js` handles errors, offline and updates. |
| `public/css/`                            | Styles, loaded in this order: `fonts`, `app`, `theme` (design tokens), `shell`, `home`, `flow`, `admin`, `chat`, `auth`, `robust`.                        |
| `public/sw.js`                           | Service worker: makes the app installable, fast and usable offline. See "Offline, caching and updates".                                                   |
| `public/404.html`, `public/offline.html` | Friendly "not found" and "you are offline" pages.                                                                                                         |
| `public/.well-known/assetlinks.json`     | Lets the Android app open `faxton-rentals.web.app` links.                                                                                                 |
| `public/vendor/leaflet/`                 | The map library, hosted by us (no third party). Loaded only when a map opens.                                                                             |
| `firebase.json`                          | Hosting settings: security headers, the Content-Security-Policy, caching rules.                                                                           |
| `firestore.rules`                        | Who may read or write what. Deny by default.                                                                                                              |
| `firestore.indexes.json`                 | Search indexes. Faxton needs no custom ones; the file also switches off indexing for big picture fields.                                                  |
| `storage.rules`                          | Dormant rules for a future Firebase Storage setup. They are not active until a bucket is configured and the rules are deployed.                           |
| `scripts/check-release.mjs`              | `npm run check`: stops a broken release before it goes out.                                                                                               |
| `scripts/smoke-live.mjs`                 | `node scripts/smoke-live.mjs https://your-site`: checks the live site from outside.                                                                       |
| `tests/rules/`                           | Security-rule tests (`npm run test:rules`).                                                                                                               |
| `apps/mobile`, `apps/desktop`            | Android/iPhone (Capacitor) and Windows/Mac/Linux (Electron) wrappers. They load the live website.                                                         |
| `.github/workflows/`                     | `deploy.yml` (publish the site) and `release-apps.yml` (build the apps).                                                                                  |

## How the data is stored

- **Firebase Authentication**: email and password, and Google sign-in.
- **Cloud Firestore** on the free Spark plan. Firebase Storage is **not enabled**. Listing photos and videos currently use HTTPS links; direct uploads from
  the listing editor and app-installer editor are disabled until a Storage bucket is configured and its rules are deployed. Voice notes and documents
  that use data URLs remain in Firestore, so each document must stay under 1 MiB.
- **No sample homes are ever shown to visitors.** If there are no live listings the app shows an honest empty state. The sample homes in
  `public/js/data.js` (`DEMO_SEED`) exist only for tests and for the owner's optional demo mode (below).

### Demo mode (owner only, for look-and-feel checks)

Sign in as the owner and open `#/admin?demo=on` (add it to the end of the web address). On an empty site the Overview page then shows
**Add demo listings (sample data)**. Those homes are real documents marked `demo: true`, so visitors can see them too: delete them before launch.
`#/admin?demo=off` hides the button again. Demo mode is remembered only in that one browser.

## Roles

| Role                                       | Can do                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| **owner** (one person)                     | Everything an admin can, plus promote or demote people and hand over ownership                       |
| **admin**                                  | Approve listings, agents and verifications; manage applications, viewings, payments, support         |
| **support**                                | Tickets and suggestions                                                                              |
| **agency, agent, landlord ("Home owner")** | Their own listings, leads, viewings, offers and tenants (agents and agencies must be verified first) |
| **renter**                                 | Search, save, book, apply, pay by bank transfer, message                                             |

The owner's email is **not stored in this repository**. It lives in a private Firestore document (`config/bootstrap`, unreadable from the app)
that you create once in the Firebase console. The first _verified_ sign-in with that email becomes the owner. This is enforced in
`firestore.rules`, not only in the browser. See LAUNCH.md for the exact clicks.

## Run it on your computer

Windows: double-click **run-locally.bat**. Mac/Linux: `./run-locally.sh`. Or `npx serve public` and open http://localhost:3000.
(Do not open `index.html` straight from the folder: browsers block ES modules on `file://`.) Local servers do not apply the headers from
`firebase.json`, so the Content-Security-Policy is only exercised on the real site; the live check below covers that.

## Releasing a new version

1. Pick a version string, for example `2026-10-20.1`, and put the same value in **three places**:
   - `public/js/ui.js` (`BUILD`)
   - `public/sw.js` (`BUILD`)
   - every `?v=` in `public/index.html` (css and js links, 13 of them)
2. `npm run check` (it fails with a plain-English reason if the three disagree, a file is missing, or the code talks to a website the security policy would block).
3. `npm run deploy` (checks again, then publishes the site and the Firestore rules). Or push to `main` and GitHub does it (`deploy.yml`).
4. Run `node scripts/smoke-live.mjs https://faxton-rentals.web.app` and the by-hand test in LAUNCH.md.

People who already have the app open see **"A new version is ready. Reload"**; everyone else gets it on their next visit.

If you replace a picture in `public/img/` **keep the file name** and it updates on the next visit (pictures are refreshed in the background);
a different name updates at once.

## Offline, caching and updates

- `index.html`, `sw.js` and everything in `js/` and `css/` are revalidated on every visit (`no-cache`), so a release shows up immediately.
- Fonts and the map library are cached for a year; pictures for a day and are also refreshed in the background by the service worker. Files with a `?v=` build number are served straight from the service worker's saved copy (a new build number is a new file).
- The service worker saves the app shell and the Firebase SDK scripts so the app can open with no signal. It **never** saves Firestore or
  sign-in traffic, maps tiles or any other website. If it ever misbehaves, see "Emergency: switch the service worker off" in LAUNCH.md.
- If `localStorage` is blocked (private mode, some in-app browsers) the app keeps working with a temporary in-memory copy.

## Security

- Headers and the Content-Security-Policy are in `firebase.json`. Only these outside hosts are allowed: Google/Firebase (`gstatic`, `googleapis`, `apis.google.com`, the project's `firebaseapp.com` sign-in domain),
  reCAPTCHA Enterprise/App Check (`google.com/recaptcha`, `recaptchaenterprise.googleapis.com`, and Firebase App Check APIs), OpenStreetMap tiles
  (as images), `overpass-api.de` (nearby places), GitHub's API (app update check), and the TURN call-relay hosts (`metered`, Cloudflare). Pictures
  and videos from any `https://` address are allowed because agents paste photo links.
- Firestore rules are deny-by-default, with size limits and "who owns this" checks (for example a booking can only point at the real owner of the
  home). `npm run test:rules` runs the rules suite against the emulator; the current passing test total is reported in GitHub Actions.
- The Firebase _web config_ in `public/js/firebase.js` is public by design. Access is controlled by the rules, not by hiding it.
  Never commit service-account keys, signing keystores (`*.jks`, `*.keystore`, `*.p12`) or `.env` files. Android signing keystores and passwords must never be committed. The former sideload keystore was exposed in public Git history and has been removed from the current source; treat it as compromised, replace it using GitHub Actions Secrets, and rewrite repository history before relying on the removal.

## One-time Firebase setup

```bash
npm install -g firebase-tools     # or prefix the commands below with: npx
firebase login
firebase use faxton-rentals
```

In the Firebase console (project **faxton-rentals**):

1. Build > Authentication > Get started > Sign-in method: enable **Email/Password** and **Google**.
2. Authentication > Settings > Authorized domains: `faxton-rentals.web.app` and `faxton-rentals.firebaseapp.com` must be listed (add your custom domain later).
3. Build > Firestore Database > Create database (production mode).
4. Build > Hosting > Get started.

## Deploy from GitHub (no local tools)

1. Firebase console > Project settings > Service accounts > **Generate new private key** (a `.json` file; treat it like a password).
2. GitHub repository > Settings > Secrets and variables > Actions > New repository secret: `FIREBASE_SERVICE_ACCOUNT` = the whole file. Delete the download.
3. Actions > **Deploy to Firebase** > Run workflow. After that every push to `main` deploys: it runs the release check, publishes the site, rules and
   indexes, and then smoke-tests the live site (headers, 404 page, app-link file).

Troubleshooting deploys:

- _"resolving hosting target of a site with no site name"_: run `npm run setup:site` (or Console > Hosting > Get started). If the name is taken, put another in `firebase.json` as `"site"`.
- _Firestore error on deploy_: create the database first, or run `npm run deploy:hosting`.
- Firebase Storage is intentionally excluded from the standard deploy while the bucket is unconfigured. Do not deploy Storage rules or enable file uploads until the bucket, billing plan and rules have been reviewed.

## App Check and public write protection

The public marketing site currently directs visitors to the Faxton web app; it no longer needs anonymous writes to the `waitlist` collection. Firestore therefore keeps historical waitlist records readable by admins but rejects all new public creates. The old browser-side waitlist submission code has been removed.

### App Check setup

The production reCAPTCHA Enterprise key has been created, the **Faxton-Rentals Web App** has been registered in Firebase App Check with the **Fraud Defense** provider, and the public site key is configured on this PR branch in `public/js/app-check-config.js`. This configuration is not on the live site yet because the PR has not been merged or deployed. App Check enforcement is still **off**.

Before rollout:

1. In Google Cloud, verify that the key's allowed domains include every real production hostname that serves the app, including `faxtonrentals.com` if it serves the web app, `www.faxtonrentals.com` if used, and `faxton-rentals.web.app`. Do not add localhost to the production key. Use a separate key or the App Check debug provider for local development.
2. Confirm the Firebase App Check registration is attached to the correct Faxton web app (the web app used by this repository).
3. Merge and deploy the reviewed client change only when approved. Then inspect App Check request metrics for Firestore and test sign-in, signup, listings, messaging, calls, and the mobile/desktop wrappers.
4. Keep enforcement off during the observation period. Enforce Cloud Firestore only after legitimate production and wrapper traffic is accounted for; do not enable other services at the same time.
5. For local testing after enforcement, configure a separate App Check debug workflow and register its debug token in Firebase Console. Never commit or publish a debug token.

The production key must be **score-based** (invisible; do not select a checkbox challenge). Google says the root domain covers its subdomains, so add `faxtonrentals.com` and the separate Firebase Hosting host `faxton-rentals.web.app`; do not add `localhost` to the production key. Keep the default App Check token TTL while testing. The current no-billing reCAPTCHA Essentials tier includes 10,000 assessments per calendar month across the Google Cloud organization; after that, Essentials requests are rate-limited until the next month. Linking billing changes the tier and can create charges, so do not link billing just to set up the key. See the Google Cloud [reCAPTCHA billing information](https://docs.cloud.google.com/recaptcha/docs/billing-information) before making any billing change.

### TURN relay credentials

The old rule allowed every email-verified user to read `config/ice`, which can include static TURN usernames/passwords or a credentials URL containing a provider API key. The draft security rules now restrict that document to the owner/admin. This is an immediate containment measure, not the final calling architecture: ordinary callers will fall back to STUN-only connections, so calls may fail on restrictive networks until Faxton has a trusted backend that issues short-lived TURN credentials. Check the provider console and rotate any static password or API key that was stored in that document; existing users may have read it while the old rule was active. Do not put a provider master key back into a client-readable Firestore document.

Call creation also requires the Firebase Auth `email_verified` claim. The app refreshes the ID token after a user verifies their email; the Firestore emulator suite covers denial for unverified callers and acceptance for verified callers. This raises the bar for call spam but is not a per-user call quota.

App Check helps Firebase distinguish genuine app traffic from unverified requests, but it is not a per-user or per-IP quota. This repository does not currently have a trusted rate-limiting backend. The old public waitlist write route is closed instead; if a public waitlist form is reintroduced, route submissions through a server-side endpoint with App Check verification and transactional rate limits rather than reopening anonymous Firestore creates.

### Automated dependency updates

Dependabot proposes weekly npm dependency updates for the desktop, mobile and Firestore-rules test packages, plus GitHub Actions updates. Minor and patch updates are grouped to keep review volume manageable. These are proposals only: review and run CI before merging; no dependency is updated automatically in production.

## Apps (Android, iPhone, Windows, Mac, Linux)

The apps are thin wrappers that open the live website, so a website release updates them too. Build them from GitHub > Actions > **Build and release
apps**. Android sign-in details: `apps/mobile/ANDROID-GOOGLE-SIGNIN.md`. The apps are hard-wired to `https://faxton-rentals.web.app`
(`apps/mobile/capacitor.config.json`, `apps/desktop/main.js`); if you move to a custom domain, change those and rebuild.

### Backend profile integration

When `API_CONFIG.baseUrl` is configured, signed-in profile reads and editable profile fields use the authenticated `/v1/me/profile` API, and settings updates use `/v1/me/settings`. Profile-image uploads use the private upload endpoint and then attach the verified upload to the authenticated profile. Saved properties and account deletion are not switched by this phase; those need dedicated backend endpoints before Firestore can be retired.

Public profile cards use the backend's public profile lookup when API mode is enabled. Firebase UIDs are resolved through the backend's unique `users.firebase_uid` mapping; the browser never treats a Firebase UID as a Neon primary key. Public cards include only the fields allowed by profile visibility and role. Profile photos use a stable backend path that issues a fresh private R2 redirect. If the API lookup fails, the app does not fall back to Firestore.

## Tenancy agreements and payment requests (draft integration)

The backend tenancy screen is available at `#/agreements` when the authenticated API origin is configured. A listing manager can prepare an agreement only after the application's offer has been accepted, review the immutable offer/property/party terms snapshot, and send it for acknowledgement. The named landlord and renter record their own typed-name acknowledgements against the same terms hash. My Home is activated from an executed backend agreement, not merely an approved application.

Managers can create provider-neutral rent, deposit or other payment requests after execution. The renter and payee can view the request status; the app does not mark a request paid, collect funds or call a payment provider. Amounts are sent as integer minor units (kobo for NGN). Paystack remains a later, separate release phase.

The in-app acknowledgement is workflow evidence, not a representation that a typed-name record is legally enforceable in every jurisdiction. A locally reviewed tenancy agreement and appropriate legal formalities may still be required. Backend staging, legal review and migration approval remain prerequisites before setting the API origin in a release.

## Verification, support cases and disputes (draft integration)

When the authenticated backend origin is configured, the account menu exposes `#/verification` and `#/support-cases`. Identity submissions require a government ID and proof of address. Agency accounts can submit business registration evidence, and landlords/agencies can submit ownership evidence for one of their managed properties. Documents are uploaded through the private `verification-document` category; the API checks the upload owner, verified status and subject-specific document types before creating a case.

Admins review cases through the existing Admin Console verification queue. The detail view uses short-lived signed URLs for private documents and records approve, reject or needs-resubmission decisions with a reason. The backend is authoritative for role checks and case transitions.

The support page creates general support cases, property reports and rental disputes tied to the user's own rental application. Users can view their case history and reply while a case is open. Support staff can triage cases, change status/priority and record a reasoned resolution. No internal-note UI is exposed.

Verification remains a manual review workflow, not a guarantee of identity, business legitimacy or legal ownership. Before production, add malware scanning, reviewer procedures, document retention/deletion rules and local data-protection/legal review. Failed submissions after a successful document upload may leave an unlinked private upload for later retention cleanup. These routes are not production-enabled until the backend migrations and staging deployment are reviewed.

## Notifications and messaging API integration (draft)

When the shared backend origin is configured, the notification bell reads the authenticated Neon notification feed and polls every 15 seconds. Individual notifications and the "mark all as read" action use the backend notification endpoints. The notification payload remains generic; conversation IDs are retained as data but are not deep-linked into the legacy chat screen.

Push-device registration now reuses the shared backend origin instead of requiring a second API URL. Web push still requires a Firebase Web Push VAPID public key. Backend device registration requires the server-side `FCM_DEVICE_TOKEN_ENCRYPTION_KEY` (a base64-encoded 32-byte key) and Firebase Admin credentials. Do not put either secret in the frontend or commit them. The one-shot backend FCM worker is not scheduled by this app change; a reviewed Render cron configuration is still required before real push delivery.

The backend conversation adapter supports direct-conversation creation, paged message reads, text sends, private message-attachment uploads, read markers and the backend's 15-minute message-edit window. The existing chat UI remains on Firestore for now because it also relies on legacy calls, typing/presence, reactions, pins, blocking and voice/media workflows that do not yet have backend parity. No partial cutover is performed; a later integration stage must migrate these capabilities and test call compatibility before switching the chat UI.

## Backend property moderation (draft integration)

The Admin Console adds `#/admin/property-review` for authenticated administrators when the backend API origin is configured. It reads the backend listing queue and supports the moderation actions currently exposed by the API: publish, pause and archive. The original Firestore Listings screen remains available and is not switched over by this page.

The current backend property moderation endpoint does not accept a reason, create a property-moderation audit event, restore archived listings or return property media in the admin queue. The page states these limitations rather than implying the actions are audited. The backend property endpoints must be included in the deployed backend branch stack before this page is enabled in staging. No Firestore migration, production cutover or deployment is performed by this draft.

### Landlord-agent access

Landlords and agencies can invite an existing active agent or agency from **Agent access** in their portal. The invited account accepts the invitation from its own portal; the owner can revoke an active or pending authorisation. Only accepted authorisations allow an agent to create and manage listings on behalf of that owner. This screen requires the backend authorisation endpoints and does not replace the existing Firestore workflow while the backend API remains unconfigured.
