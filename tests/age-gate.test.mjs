import assert from "node:assert/strict";
import { test } from "node:test";
import { isAtLeast18 } from "../public/js/age.js";

test("minimum age check accepts a person on their 18th birthday", () => {
  assert.equal(isAtLeast18("2008-12-02", new Date(2026, 11, 2)), true);
});

test("minimum age check rejects a person one day before their 18th birthday", () => {
  assert.equal(isAtLeast18("2008-12-03", new Date(2026, 11, 2)), false);
});

test("minimum age check handles leap-day birthdays by calendar date", () => {
  assert.equal(isAtLeast18("2008-02-29", new Date(2026, 2, 1)), true);
});

test("minimum age check rejects missing and impossible dates", () => {
  assert.equal(isAtLeast18("", new Date(2026, 11, 2)), false);
  assert.equal(isAtLeast18("2008-02-30", new Date(2026, 11, 2)), false);
  assert.equal(isAtLeast18("not-a-date", new Date(2026, 11, 2)), false);
});
