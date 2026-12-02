import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const main = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");

test("the app entry skips the three promotional intro screens", () => {
  assert.match(main, /const introPath = \/\^\\\/onboarding\\\/\[123\]\$\//);
  assert.match(main, /if \(!S\.user && introPath\) return go\("#\/login"\);/);
  assert.match(main, /path === "\/" \? "#\/login"/);
  assert.match(main, /if \(S\.user && introPath\) return go\("#" \+ \(roleHome\(\) \|\| "\/"\)\);/);
  assert.doesNotMatch(main, /path === "\/" \? "#\/onboarding\/1"/);
});

test("required onboarding setup for newly registered accounts is preserved", () => {
  assert.match(
    main,
    /S\.profile\?\.onboarding\?\.completed === false[\s\S]*?return go\("#\/onboarding\/setup"\)/
  );
});
