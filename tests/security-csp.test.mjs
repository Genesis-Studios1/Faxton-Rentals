import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const appHtml = await readFile(new URL("../public/app/index.html", import.meta.url), "utf8");
const hosting = JSON.parse(await readFile(new URL("../firebase.json", import.meta.url), "utf8"));
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../public/js/ui.js", import.meta.url), "utf8");
const main = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");
const csp =
  hosting.hosting.headers
    .flatMap((entry) => entry.headers ?? [])
    .find((header) => header.key === "Content-Security-Policy")?.value ?? "";
const scriptPolicy =
  csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("script-src")) ?? "";

test("app HTML does not contain executable inline scripts blocked by its CSP", () => {
  const scripts = appHtml.split("<script").slice(1);
  const executableInline = scripts.filter((part) => {
    const endOfTag = part.indexOf(">");
    const endOfScript = part.indexOf("</script>");
    if (endOfTag < 0 || endOfScript < 0) return false;
    const attributes = part.slice(0, endOfTag);
    const body = part.slice(endOfTag + 1, endOfScript);
    return !attributes.includes("application/ld+json") && body.trim().length > 0;
  });
  assert.equal(
    executableInline.length,
    0,
    "executable inline scripts must be moved to same-origin files"
  );
  assert.ok(scriptPolicy.includes("'self'"));
  assert.ok(!scriptPolicy.includes("'unsafe-inline'"));
});

test("the branded app splash markup, script and cached images are fully removed", () => {
  assert.ok(appHtml.includes('<div id="app"></div>'));
  assert.ok(!appHtml.includes('id="splash"'));
  assert.ok(!appHtml.includes("splash-assets.js"));
  assert.ok(!appHtml.includes("img/splash-"));
  assert.ok(!sw.includes("splash-assets.js"));
  assert.ok(!sw.includes("img/splash-"));
  assert.ok(main.includes('document.dispatchEvent(new Event("app-ready"))'));
  const build = ui.match(/export const BUILD = "([^"]+)";/)?.[1];
  assert.ok(build, "the app build identifier must be declared");
  assert.ok(
    sw.includes(`const BUILD = "${build}";`),
    "service worker and UI build identifiers must match"
  );
  assert.ok(appHtml.includes(`?v=${build}`), "app assets must use the current build identifier");
});
