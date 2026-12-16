import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Admin listings defaults to all statuses so published properties remain visible", () => {
  const source = read("../public/js/phase8-property-review.js");
  assert.match(source, /<option value="" selected>All statuses<\/option>/);
  assert.match(source, /id="propertyRowsHeading">All listings<\/h2>/);
});

test("My Rentals shows approved applications while keeping executed agreements authoritative", () => {
  const source = read("../public/js/pages.js");
  assert.match(source, /st\.myTenancyAgreements\(\)/);
  assert.match(source, /item\?\.status === "executed"/);
  assert.match(source, /apps\.find\(\(item\) => item\.status === "Approved"\)/);
  assert.match(source, /liveListing \|\| act\.l/);
  assert.match(source, /agreement\?\.propertyTitle \|\| act\.title/);
  assert.match(source, /rentalStatus = agreement \? "active" : act \? "agreement_pending"/);
  assert.match(source, /Approved · agreement pending/);
  assert.match(source, /rentalStatus: act \? "active" : null/);
});

test("Admin Tenants loads backend agreements and approved applications", () => {
  const source = read("../public/js/tenants.js");
  const routes = read("../public/js/views.js");
  assert.match(source, /if \(apiConfigured\(\)\)/);
  assert.match(source, /st\.myTenancyAgreements\(\)/);
  assert.match(source, /toTenancyAgreementViewModel/);
  assert.match(source, /application\.status === "Approved"/);
  assert.match(source, /status: "awaiting_agreement"/);
  assert.match(routes, /tenantsPage\(ctx, path\.split\("\/"\)\[2\] \|\| ""\)/);
});

test("Firestore demo listings cannot be seeded into a backend-powered app", () => {
  const source = read("../public/js/store.js");
  assert.match(source, /if \(apiConfigured\(\)\) \{/);
  assert.match(source, /Demo listings are Firestore-only/);
});

test("Long-term listings default to annual pricing and cards render the actual billing period", () => {
  const mapper = read("../public/js/api-property-mapper.js");
  const cards = read("../public/js/cards.js");
  assert.ok(mapper.includes('property.listingMode === "shortlet" ? "nightly" : "yearly"'));
  assert.ok(cards.includes("pricePeriodLabel"));
  assert.ok(cards.includes("pricePeriodLabel(l)"));
});

test("Admin tenant rows never label the admin as landlord when the backend owner is unknown", () => {
  const source = read("../public/js/tenants.js");
  assert.match(source, /ownerUid: application\.ownerUid \|\| null/);
  assert.doesNotMatch(source, /ownerUid: application\.ownerUid \|\| me/);
});
