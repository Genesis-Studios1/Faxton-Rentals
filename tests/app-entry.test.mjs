import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const main = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");

test("the app entry skips the three promotional intro screens", () => {
  assert.ok(main.includes("const introPath = /^\\/onboarding\\/[123]$/.test(path);"));
  assert.ok(main.includes('if (!S.user && introPath) return go("#/login");'));
  assert.ok(main.includes('path === "/" ? "#/login"'));
  assert.ok(main.includes('if (S.user && introPath) return go("#" + (roleHome() || "/"));'));
  assert.ok(!main.includes('path === "/" ? "#/onboarding/1"'));
});

test("required onboarding setup for newly registered accounts is preserved", () => {
  assert.ok(main.includes('S.profile?.onboarding?.completed === false'));
  assert.ok(main.includes('return go("#/onboarding/setup")'));
});
