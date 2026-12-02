import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("slow-start prompt stays at the safe-area top, can be dismissed, and leaves after app-ready", () => {
  const boot = source("../public/js/boot.js");
  assert.ok(boot.includes("position:fixed;left:0;right:0;top:calc(8px + env(safe-area-inset-top))"));
  assert.ok(boot.includes('aria-label", "Dismiss refresh prompt"'));
  assert.ok(boot.includes("close.onclick = remove"));
  assert.ok(boot.includes('document.addEventListener("app-ready", remove, { once: true })'));
  assert.ok(!boot.includes("bottom:24px"));
});

test("mobile call status indicators share one stacked status group", () => {
  const calls = source("../public/js/calls.js");
  const css = source("../public/css/chat.css");
  const groupStart = calls.indexOf('class="cs-status"');
  const groupEnd = calls.indexOf('class="cs-tn"', groupStart);
  const group = calls.slice(groupStart, groupEnd);
  assert.ok(group.includes('id="clPeerMute"'));
  assert.ok(group.includes('id="clRec"'));
  assert.ok(group.includes('id="clSndOn"'));
  assert.ok(css.includes(".cs-top .cs-status"));
  assert.ok(css.includes("flex-direction: column"));
  assert.ok(css.includes("position: absolute"));
});

test("Google account creation passes the selected account type and date of birth", () => {
  const auth = source("../public/js/authviews.js");
  const main = source("../public/js/main.js");
  const start = auth.indexOf("google.onclick");
  const handler = auth.slice(start, auth.indexOf('const f = $("#forgot"', start));
  assert.ok(handler.includes('const dateOfBirth = login ? undefined : ($("#dateOfBirth", root)?.value || "");'));
  assert.ok(handler.includes("const chosenRole = login"));
  assert.ok(handler.includes(": role;"));
  assert.ok(handler.includes("ctx.signInGoogle("));
  assert.ok(handler.includes("chosenRole"));
  assert.ok(main.includes('role: ["landlord", "agency", "agent"]'));
  assert.ok(!handler.includes("v.dateOfBirth"));
});

test("backend admin listing screen shows all statuses by default", () => {
  const review = source("../public/js/phase8-property-review.js");
  assert.ok(review.includes('<option value="" selected>All statuses</option>'));
  assert.ok(review.includes('<h2 class="rf-h2" id="propertyRowsHeading">Listings</h2>'));
});

test("managed property dashboards expose edit, archive and restore through owner-scoped API calls", () => {
  const dashboard = source("../public/js/dash.js");
  const api = source("../public/js/api-properties.js");
  assert.ok(dashboard.includes("data-edit-listing="));
  assert.ok(dashboard.includes("data-delete-listing="));
  assert.ok(dashboard.includes("data-restore-listing="));
  assert.ok(dashboard.includes("archiveBackendProperty(property.id)"));
  assert.ok(dashboard.includes("updateBackendProperty(property.id"));
  assert.ok(api.includes("apiDelete("));
  assert.ok(api.includes("/restore"));
});

test("message and offer notifications trigger in-app alerts and distinct sound classes", () => {
  const main = source("../public/js/main.js");
  assert.ok(main.includes("offer|rental_offer"));
  assert.ok(main.includes('type === "offer" || type === "staff" ? "staff" : "message"'));
  assert.ok(main.includes("faxton:push-message"));
  assert.ok(main.includes("notifyIncoming("));
});

test("mobile property image requests run in parallel and keep an offline-safe fallback", () => {
  const store = source("../public/js/store.js");
  const cards = source("../public/js/cards.js");
  assert.ok(store.includes("await Promise.all("));
  assert.ok(store.includes("batches.map(async (batch)"));
  assert.ok(cards.includes("Photo unavailable"));
});

test("mobile homepage uses a smaller responsive hero asset", () => {
  const home = source("../public/js/home.js");
  assert.ok(home.includes('<source media="(max-width: 700px)" srcset="img/hero.webp">'));
  assert.ok(home.includes('src="img/hero-hd.webp"'));
});

test("browser notification permission remains available before FCM web push is configured", () => {
  const main = source("../public/js/main.js");
  assert.ok(main.includes('const browserReady = "Notification" in window;'));
  assert.ok(main.includes('Notification.requestPermission()'));
  assert.ok(main.includes("Browser notifications are on."));
});

test("background push opens the message, offer or notification screen from the payload", () => {
  const worker = source("../public/push/firebase-messaging-sw.js");
  assert.ok(worker.includes('payload.data?.url || "/app/#/notifications"'));
  assert.ok(worker.includes('event.notification.data?.url || "/app/"'));
});

test("listing media file inputs marked hidden remain hidden despite upload styling", () => {
  const adminCss = source("../public/css/admin.css");
  const admin = source("../public/js/admin2.js");
  assert.ok(admin.includes('id="nlPhotoFiles" accept="image/jpeg,image/png,image/webp" multiple hidden'));
  assert.ok(admin.includes('id="nlVideoFile" accept="video/mp4,video/webm" hidden'));
  assert.ok(adminCss.includes('.nl-form .nl-media-section input[type="file"]:not([hidden])'));
  assert.ok(adminCss.includes('.nl-form .nl-media-section input[type="file"][hidden]'));
  assert.ok(adminCss.includes("display: none !important;"));
});

test("backend-mode admin overview and review queue read the Neon property source", () => {
  const dashboard = source("../public/js/dash.js");
  const admin = source("../public/js/admin2.js");
  assert.ok(dashboard.includes('listBackendAdminProperties({ limit: 50, offset: 0 })'));
  assert.ok(dashboard.includes("!apiConfigured() && !ls.length && st.demoMode()"));
  assert.ok(admin.includes('listBackendAdminProperties({ limit: 50, offset: 0 })'));
  assert.ok(admin.includes('btn("Open listings"'));
});

test("renter history prefers the submitted property snapshot and exposes agreement progress", () => {
  const pages = source("../public/js/pages.js");
  const applicationMapper = source("../public/js/api-rental-mapper.js");
  assert.ok(pages.includes("const l = act?.l || listings.find"));
  assert.ok(pages.includes("application.acceptedOfferId && application.rentalState === \"reserved\""));
  assert.ok(pages.includes("l: a.l || listings.find"));
  assert.ok(pages.includes("agreement?.rentAmount"));
  assert.ok(applicationMapper.includes('rentalState: row.rentalState || snapshot.rentalState || "available"'));
});

test("rental dashboards distinguish available, reserved and rented properties", () => {
  const dashboard = source("../public/js/dash.js");
  const status = source("../public/js/ax.js");
  assert.ok(dashboard.includes('if (l.rentalState === "reserved") return chipFor("listing", "reserved")'));
  assert.ok(dashboard.includes('if (l.rentalState === "rented") return chipFor("listing", "rented")'));
  assert.ok(status.includes('reserved: ["warn", "Reserved"]'));
  assert.ok(status.includes('rented: ["info", "Rented"]'));
});

test("agreement preparation accepts an existing live agreement and exposes safe cancellation", () => {
  const api = source("../public/js/api-tenancy.js");
  const store = source("../public/js/store.js");
  const page = source("../public/js/tenancy.js");
  assert.ok(api.includes('["draft", "awaiting_signatures", "executed"].includes(result.status)'));
  assert.ok(api.includes("cancelBackendTenancyAgreement"));
  assert.ok(store.includes("cancelTenancyAgreement"));
  assert.ok(page.includes('data-cancel="'));
  assert.ok(page.includes("The property will become available again"));
});

test("owner-only listing controls compare the Neon owner ID with the linked backend profile ID", () => {
  const dashboard = source("../public/js/dash.js");
  const mapper = source("../public/js/api-property-mapper.js");
  assert.ok(mapper.includes("ownerUid: property.ownerUserId || null"));
  assert.ok(dashboard.includes("property.ownerUid === currentUserId"));
  assert.ok(dashboard.includes("listingControls(l, ctx.S.profile?.id || ctx.S.user?.uid)"));
});

test("owner rent roll counts only applications linked to an executed agreement", () => {
  const mapper = source("../public/js/api-rental-mapper.js");
  const dashboard = source("../public/js/dash.js");
  assert.ok(mapper.includes("hasExecutedTenancy: row.hasExecutedTenancy === true"));
  assert.ok(dashboard.includes("application.hasExecutedTenancy === true"));
  assert.ok(dashboard.includes("!application.rentalState"));
  assert.ok(!dashboard.includes('application.rentalState === "rented" ||'));
});
