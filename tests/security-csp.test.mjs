import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const appHtml = await readFile(new URL("../public/app/index.html", import.meta.url), "utf8");
const hosting = JSON.parse(await readFile(new URL("../firebase.json", import.meta.url), "utf8"));
const csp = hosting.hosting.headers
  .flatMap((entry) => entry.headers ?? [])
  .find((header) => header.key === "Content-Security-Policy")?.value ?? "";

test("app HTML does not contain executable inline scripts blocked by its CSP", () => {
  const scripts = [...appHtml.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi)];
  const executableInline = scripts.filter(([_, attrs, body]) =>
    !/\\btype\\s*=\\s*["']application\\/ld\\+json["']/i.test(attrs) &&
    body.trim().length > 0
  );
  assert.equal(executableInline.length, 0, "executable inline scripts must be moved to same-origin files");
  assert.match(csp, /script-src\\s+'self'/);
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
});

test("splash asset handler is loaded from the same origin", async () => {
  assert.match(appHtml, /<script\\s+src=["']js\\/splash-assets\\.js\\?v=2026-12-02\\.1["']><\\/script>/);
  const script = await readFile(new URL("../public/js/splash-assets.js", import.meta.url), "utf8");
  assert.match(script, /assets-ready/);
});
