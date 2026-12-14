import assert from "node:assert/strict";
import { test } from "node:test";
import { isAtLeast18 } from "../public/js/age.js";

test("the signup age gate accepts someone on their eighteenth birthday", () => {
  assert.equal(isAtLeast18("2008-12-14", new Date(2026, 11, 14)), true);
});

test("the signup age gate rejects someone one day before their eighteenth birthday", () => {
  assert.equal(isAtLeast18("2008-12-15", new Date(2026, 11, 14)), false);
});

test("the signup age gate rejects missing and impossible birth dates", () => {
  assert.equal(isAtLeast18("", new Date(2026, 11, 14)), false);
  assert.equal(isAtLeast18("2000-02-30", new Date(2026, 11, 14)), false);
  assert.equal(isAtLeast18(null, new Date(2026, 11, 14)), false);
});
