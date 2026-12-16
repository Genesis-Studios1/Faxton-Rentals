import test from "node:test";
import assert from "node:assert/strict";
import { isAtLeast18 } from "../public/js/age.js";

test("age validation uses the user's local calendar date in UTC+1", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "Africa/Lagos";
  try {
    const onBirthday = new Date(2026, 11, 16, 0, 0, 0);
    const dayBefore = new Date(2026, 11, 15, 0, 0, 0);

    assert.equal(isAtLeast18("2008-12-16", onBirthday), true);
    assert.equal(isAtLeast18("2008-12-16", dayBefore), false);
    assert.equal(isAtLeast18("2008-12-17", onBirthday), false);
    assert.equal(isAtLeast18("2008-12-15", onBirthday), true);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test("age validation rejects malformed and impossible dates", () => {
  const today = new Date(2026, 11, 16, 12, 0, 0);
  assert.equal(isAtLeast18("2008-12-16", today), true);
  assert.equal(isAtLeast18("2008-02-30", today), false);
  assert.equal(isAtLeast18("not-a-date", today), false);
  assert.equal(isAtLeast18("", today), false);
});
