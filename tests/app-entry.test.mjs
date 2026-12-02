import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const main = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");
const authViews = await readFile(new URL("../public/js/authviews.js", import.meta.url), "utf8");
const views = await readFile(new URL("../public/js/views.js", import.meta.url), "utf8");
const redirect = await readFile(
  new URL("../public/js/legacy-redirect.js", import.meta.url),
  "utf8"
);
const publicHtml = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const appHtml = await readFile(new URL("../public/app/index.html", import.meta.url), "utf8");
const authCss = await readFile(new URL("../public/css/auth.css", import.meta.url), "utf8");
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");

test("the app root sends guests to sign-in and signed-in staff to their dashboard", () => {
  assert.ok(main.includes('path === "/" ? "#/login"'));
  assert.ok(main.includes('if (S.user && path === "/" && roleHome())'));
});

test("the three promotional intro screens and route are removed", () => {
  assert.ok(!authViews.includes("export function onboarding("));
  assert.ok(!authViews.includes("const OB = ["));
  assert.ok(!authViews.includes("ob2-"));
  assert.ok(authViews.includes("const logoLink"));
  assert.ok(authViews.includes("logoMark()"));
  assert.ok(!views.includes("AV.onboarding"));
  assert.ok(!main.includes("#/onboarding/1"));
  assert.ok(!authCss.includes(".ob2"));
  assert.ok(!appHtml.includes('id="splash"'));
});

test("required account personalization remains available for new profiles", () => {
  assert.ok(main.includes("S.profile?.onboarding?.completed === false"));
  assert.ok(main.includes('return go("#/onboarding/setup")'));
  assert.ok(views.includes('if (path === "/onboarding/setup") return AV.setupPage(ctx);'));
  assert.ok(authViews.includes("export function setupPage(ctx)"));
  assert.ok(authViews.includes("const setupArt = (role, step) =>"));
  assert.ok(authViews.includes("obp-step-art"));
  assert.ok(authViews.includes("aria-label="));
});

test("production and staging Firebase Hosting roots open the app without replacing the marketing domain", () => {
  for (const host of [
    "faxton-rentals.web.app",
    "faxton-rentals.firebaseapp.com",
    "faxton-rentals-staging.web.app",
    "faxton-rentals-staging.firebaseapp.com",
  ]) {
    assert.ok(redirect.includes(`"${host}"`), `${host} must redirect to the app`);
  }
  assert.ok(redirect.includes('window.location.pathname === "/"'));
  assert.ok(redirect.includes('new URL("/app/", window.location.origin)'));
  assert.ok(!redirect.includes('"faxtonrentals.com"'));
  assert.ok(
    !redirect.includes("display-mode") && !redirect.includes("navigator.standalone"),
    "standalone marketing roots must not be redirected"
  );
  assert.ok(sw.includes('"legacy-redirect"'));
  assert.ok(!sw.includes("splash-assets.js"));
  assert.ok(!sw.includes("img/splash-"));
  const scriptAt = publicHtml.indexOf('<script src="/js/legacy-redirect.js"></script>');
  const cssAt = publicHtml.indexOf('<link rel="stylesheet"');
  assert.ok(
    scriptAt >= 0 && cssAt >= 0 && scriptAt < cssAt,
    "redirect must run before marketing styles load"
  );
});

test("app readiness and the account lock no longer depend on a splash screen", async () => {
  const lock = await readFile(new URL("../public/js/applock.js", import.meta.url), "utf8");
  assert.ok(main.includes('document.dispatchEvent(new Event("app-ready"))'));
  assert.ok(main.includes('document.addEventListener("app-ready", run, { once: true })'));
  assert.ok(!main.includes("splash-done"));
  assert.ok(!lock.includes("splash-done"));
});
