import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchBackendPublicProfile,
  publicProfilePath,
  toPublicProfileViewModel,
} from "../public/js/api-public-profiles-mapper.js";

const neonId = "11111111-1111-4111-8111-111111111111";
const firebaseUid = "google-user_123";

test("public profile paths distinguish Firebase UIDs from canonical Neon UUIDs", () => {
  assert.equal(publicProfilePath(neonId), `/v1/profiles/${neonId}`);
  assert.equal(
    publicProfilePath(firebaseUid),
    `/v1/profiles/by-firebase-uid/${firebaseUid}`
  );
  assert.throws(() => publicProfilePath("../private"), /Invalid public profile identifier/);
  assert.throws(() => publicProfilePath("a".repeat(129)), /Invalid public profile identifier/);
});

test("public profile requests are unauthenticated and map only approved public fields", async () => {
  let call;
  const profile = await fetchBackendPublicProfile(firebaseUid, async (...args) => {
    call = args;
    return {
      id: neonId,
      displayName: "A landlord",
      role: "landlord",
      verified: true,
      profile: {
        bio: "Available for enquiries",
        serviceArea: "Lagos",
        avatarUrl: `/v1/profiles/${neonId}/avatar`,
      },
      agency: null,
      email: "private@example.test",
      phoneNumber: "+2348000000000",
      accountStatus: "active",
    };
  }, "https://api.example.test");
  assert.deepEqual(call, [`/v1/profiles/by-firebase-uid/${firebaseUid}`, { authenticated: false }]);
  assert.deepEqual(profile, {
    id: neonId,
    uid: firebaseUid,
    name: "A landlord",
    role: "landlord",
    verified: true,
    photo: `https://api.example.test/v1/profiles/${neonId}/avatar`,
    about: "Available for enquiries",
    serviceArea: "Lagos",
    website: "",
    agency: null,
  });
  assert.equal("email" in profile, false);
  assert.equal("phoneNumber" in profile, false);
});

test("missing public profiles return null while backend failures do not trigger another source", async () => {
  assert.equal(
    await fetchBackendPublicProfile(firebaseUid, async () => {
      throw Object.assign(new Error("not found"), { status: 404 });
    }),
    null
  );
  const failure = Object.assign(new Error("network"), { code: "NETWORK_ERROR" });
  await assert.rejects(fetchBackendPublicProfile(firebaseUid, async () => { throw failure; }), failure);
});

test("public profile mapper rejects staff roles and unsafe avatar paths", () => {
  const value = {
    id: neonId,
    displayName: "User",
    role: "admin",
    verified: true,
    profile: {},
    agency: null,
  };
  assert.throws(() => toPublicProfileViewModel(value, firebaseUid, "https://api.example.test"), /Invalid public profile/);
  assert.throws(() => toPublicProfileViewModel({
    ...value,
    role: "renter",
    profile: { avatarUrl: "https://attacker.example/avatar" },
  }, firebaseUid, "https://api.example.test"), /unsafe public profile link/);
});
