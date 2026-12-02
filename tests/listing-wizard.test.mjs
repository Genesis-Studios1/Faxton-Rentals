import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const dash = await readFile(new URL("../public/js/dash.js", import.meta.url), "utf8");
const home = await readFile(new URL("../public/js/home.js", import.meta.url), "utf8");
const documents = await readFile(new URL("../public/js/pages.js", import.meta.url), "utf8");
const maintenance = await readFile(new URL("../public/js/myhome.js", import.meta.url), "utf8");
const admin = await readFile(new URL("../public/js/admin2.js", import.meta.url), "utf8");
const flowCss = await readFile(new URL("../public/css/flow.css", import.meta.url), "utf8");
const adminCss = await readFile(new URL("../public/css/admin.css", import.meta.url), "utf8");
const adminCss = await readFile(new URL("../public/css/admin.css", import.meta.url), "utf8");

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

test("owner listing media uses accessible drag-and-drop zones and keeps media validation", () => {
  assert.ok(dash.includes('id="npPhotoDrop"'));
  assert.ok(dash.includes('id="npVideoDrop"'));
  assert.ok(dash.includes('wireFileDrop("#npPhotoDrop"'));
  assert.ok(dash.includes('wireFileDrop("#npVideoDrop"'));
  assert.ok(dash.includes("mediaCore.validateListingMedia("));
  assert.ok(dash.includes("await uploadBackendPropertyImage(backendListing.id, file)"));
  assert.ok(adminCss.includes(".np-drop-zone.is-dragging"));
});

test("private document uploads use the guided accessible dropzone and keep the save path", () => {
  assert.ok(documents.includes('id="docDrop"'));
  assert.ok(documents.includes('drop.addEventListener("drop"'));
  assert.ok(documents.includes('fileInput.onchange'));
  assert.ok(documents.includes("shrinkImage(f, { max: 1600, bytes: 600000 })"));
  assert.ok(documents.includes("await st.addDocument(ctx.S.user, rec)"));
  assert.ok(flowCss.includes(".rf-upload-drop.is-dragging"));
});

test("maintenance photo uploads include validation, preview and removal", () => {
  assert.ok(maintenance.includes('id="rqDrop"'));
  assert.ok(maintenance.includes('id="rqPhotoPreview"'));
  assert.ok(maintenance.includes('id="rqRemovePhoto"'));
  assert.ok(maintenance.includes("await shrink(file)"));
  assert.ok(maintenance.includes("...(photo ? { photo } : {})"));
});

test("admin property media panels have dedicated responsive styling", () => {
  assert.ok(admin.includes('class="nl-upload-grid"'));
  assert.ok(admin.includes('class="nl-upload-zone"'));
  assert.ok(admin.includes('class="nl-photo-preview"'));
  assert.ok(admin.includes("uploadBackendPropertyImage(backendPropertyId, file)"));
  assert.ok(adminCss.includes(".nl-upload-zone"));
  assert.ok(adminCss.includes(".nl-photo-thumb"));
});
