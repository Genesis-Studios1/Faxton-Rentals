import assert from "node:assert/strict";
import { test } from "node:test";
import { isAtLeast18, isValidDate } from "../public/js/age.js";

test("accepts a person on their eighteenth birthday", () => {
  assert.equal(isAtLeast18("2008-12-16", new Date(2026, 11, 16)), true);
});
test("rejects a person one day before their eighteenth birthday", () => {
  assert.equal(isAtLeast18("2008-12-17", new Date(2026, 11, 16)), false);
});
test("accepts adults whose eighteenth birthday has passed", () => {
  assert.equal(isAtLeast18("2008-12-15", new Date(2026, 11, 16)), true);
});
test("rejects missing, malformed, impossible and future dates", () => {
  for (const value of ["", "16-12-2008", "2008-02-30", "2027-01-01", null]) {
    assert.equal(isAtLeast18(value, new Date(2026, 11, 16)), false);
  }
});
test("validates leap days and impossible dates strictly", () => {
  assert.equal(isValidDate("2008-02-29"), true);
  assert.equal(isValidDate("2008-02-30"), false);
});
