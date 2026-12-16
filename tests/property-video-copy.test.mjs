import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("property video upload hint matches the enforced size and duration limits", () => {
  const source = readFileSync(new URL("../public/js/dash.js", import.meta.url), "utf8");
  assert.match(source, /up to 25 MB and no longer than 1 minute 30 seconds/);
  assert.doesNotMatch(source, /250 MB and longer than 1 minute 30 seconds/);
});
