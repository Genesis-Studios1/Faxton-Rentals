import test from "node:test";
import assert from "node:assert/strict";
import { METERED_TURN_API_KEY, TURN_DISABLED } from "../public/js/turn-config.js";

test("staging keeps TURN disabled until a dedicated staging credential exists", () => {
  assert.equal(TURN_DISABLED, true);
  assert.equal(METERED_TURN_API_KEY, "");
});
