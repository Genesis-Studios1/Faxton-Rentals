import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const appHtml = await readFile(new URL("../public/app/index.html", import.meta.url), "utf8");
const hosting = JSON.parse(await readFile(new URL("../firebase.json", import.meta.url), "utf8"));
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../public/js/ui.js", import.meta.url), "utf8");
const csp = hosting.hosting.headers
  .flatMap((entry) => entry.headers ?? [])
  .find((header) => header.key === "Content-Security-Policy")?.value ?? "";
const scriptPolicy = csp.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src")) ?? "";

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
  assert.equal(executableInline.length, 0, "executable inline scripts must be moved to same-origin files");
  assert.ok(scriptPolicy.includes("'self'"));
  assert.ok(!scriptPolicy.includes("'unsafe-inline'"));
});

test("splash asset handler is loaded and precached from the same origin", async () => {
  assert.ok(appHtml.includes('<script src="/js/splash-assets.js?v=2026-12-02.1"></script>'));
  assert.ok(sw.includes('const BUILD = "2026-12-02.1";'));
  assert.ok(ui.includes('export const BUILD = "2026-12-02.1";'));
  assert.ok(sw.includes('"js/splash-assets.js" + V'));
  const script = await readFile(new URL("../public/js/splash-assets.js", import.meta.url), "utf8");
  assert.ok(script.includes("assets-ready"));
});
