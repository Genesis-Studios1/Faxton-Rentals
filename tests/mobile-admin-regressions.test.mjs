import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("slow-start prompt stays at the safe-area top, can be dismissed, and leaves after app-ready", () => {
  const boot = source("../public/js/boot.js");
  assert.match(boot, /position:fixed;left:0;right:0;top:calc\\(8px \\+ env\\(safe-area-inset-top\\)\\)/);
  assert.match(boot, /aria-label", "Dismiss refresh prompt"/);
  assert.match(boot, /close\\.onclick = remove/);
  assert.match(boot, /document\\.addEventListener\\("app-ready", remove, \\{ once: true \\}\\)/);
  assert.doesNotMatch(boot, /bottom:24px/);
});

test("mobile call status indicators share one stacked status group", () => {
  const calls = source("../public/js/calls.js");
  const css = source("../public/css/chat.css");
  assert.match(calls, /class="cs-status"[^>]*>[\\s\\S]*?id="clPeerMute"[\\s\\S]*?id="clRec"[\\s\\S]*?id="clSndOn"/);
  assert.match(css, /\\.cs-top \\.cs-status\\s*\\{[\\s\\S]*?display:\\s*flex[\\s\\S]*?flex-direction:\\s*column/);
  assert.match(css, /\\.cs-top \\.cs-status\\s*\\{[\\s\\S]*?position:\\s*absolute[\\s\\S]*?top:/);
});

test("Google account creation passes the selected account type and date of birth", () => {
  const auth = source("../public/js/authviews.js");
  const main = source("../public/js/main.js");
  const handler = auth.slice(auth.indexOf("google.onclick"), auth.indexOf('const f = $("#forgot"', auth.indexOf("google.onclick")));
  assert.match(handler, /const dateOfBirth = login \\? undefined : \\(\\$\\("#dateOfBirth", root\\)/);
  assert.match(handler, /const chosenRole = login[\\s\\S]*?: role/);
  assert.match(handler, /ctx\\.signInGoogle\\(\\s*chosenRole/);
  assert.match(main, /pendingGoogleProfileIntent = \\{[\\s\\S]*?role: \\["landlord", "agency", "agent"\\]/);
  assert.doesNotMatch(handler, /v\\.dateOfBirth/);
});

test("backend admin listing screen shows all statuses by default", () => {
  const review = source("../public/js/phase8-property-review.js");
  assert.match(review, /<option value="" selected>All statuses<\\/option>/);
  assert.match(review, /<h2 class="rf-h2" id="propertyRowsHeading">Listings<\\/h2>/);
});

test("managed property dashboards expose edit, archive and restore through owner-scoped API calls", () => {
  const dashboard = source("../public/js/dash.js");
  const api = source("../public/js/api-properties.js");
  assert.match(dashboard, /data-edit-listing=/);
  assert.match(dashboard, /data-delete-listing=/);
  assert.match(dashboard, /data-restore-listing=/);
  assert.match(dashboard, /archiveBackendProperty\\(property\\.id\\)/);
  assert.match(dashboard, /updateBackendProperty\\(property\\.id/);
  assert.match(api, /apiDelete\\(/);
  assert.match(api, /\\/restore/);
});

test("message and offer notifications trigger in-app alerts and distinct sound classes", () => {
  const main = source("../public/js/main.js");
  assert.match(main, /rental_offer_received|offer\\|i/);
  assert.match(main, /type === "offer" \\|\\| type === "staff" \\? "staff" : "message"/);
  assert.match(main, /faxton:push-message/);
  assert.match(main, /notifyIncoming\\(/);
});

test("mobile property image requests run in parallel and keep an offline-safe fallback", () => {
  const store = source("../public/js/store.js");
  const cards = source("../public/js/cards.js");
  assert.match(store, /await Promise\\.all\\(\\s*batches\\.map/);
  assert.match(cards, /Photo unavailable/);
});

test("mobile homepage uses a smaller responsive hero asset", () => {
  const home = source("../public/js/home.js");
  assert.match(home, /<source media="\\(max-width: 700px\\)" srcset="img\\/hero\\.webp">/);
  assert.match(home, /src="img\\/hero-hd\\.webp"/);
});
