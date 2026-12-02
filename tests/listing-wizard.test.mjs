import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const dash = await readFile(new URL("../public/js/dash.js", import.meta.url), "utf8");
const home = await readFile(new URL("../public/js/home.js", import.meta.url), "utf8");

test("property creation is a six-stage guided listing flow", () => {
  for (const label of ["Basics", "Location", "Details", "Pricing", "Photos", "Review"]) {
    assert.ok(dash.includes(`label: "${label}"`), `missing ${label} stage`);
  }
  assert.ok(dash.includes('data-np-tab='));
  assert.ok(dash.includes('async () => {\n    nextButton.disabled = true;'));
  assert.ok(dash.includes("const validateWizardStep = async () =>"));
  assert.ok(dash.includes('const message = listingLocError(L, readValue("area"));'));
});

test("the listing wizard keeps map, media, review and existing save paths", () => {
  assert.ok(dash.includes('$("#npLoc", d.el).onclick = async () =>'));
  assert.ok(dash.includes("URL.createObjectURL(file)"));
  assert.ok(dash.includes("URL.revokeObjectURL(url)"));
  assert.ok(dash.includes('$("#npReview", d.el).innerHTML'));
  assert.ok(dash.includes("await submitBackendPropertyForReview(backendListing.id)"));
  assert.ok(dash.includes("await st.createListing({"));
});

test("home shows a retry state when the listings service fails", () => {
  assert.ok(home.includes("if (all?.failed)"));
  assert.ok(home.includes('title: "Homes are temporarily unavailable"'));
  assert.ok(home.includes('actions: [["#/", "Try again", true]]'));
});
