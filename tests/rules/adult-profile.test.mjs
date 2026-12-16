import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { doc, setDoc, updateDoc, serverTimestamp, Timestamp } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-faxton",
  firestore: {
    host: "127.0.0.1",
    port: 8089,
    rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"),
  },
});

const t = async (name, operation, expected = true) => {
  let ok = true;
  try {
    await operation;
  } catch {
    ok = false;
  }
  console.log(ok === expected ? "PASS" : "FAIL", name);
};

const profile = (email, overrides = {}) => ({
  name: "Adult User",
  email,
  role: "renter",
  dateOfBirth: "2000-01-01",
  dateOfBirthAt: Timestamp.fromDate(new Date("2000-01-01T00:00:00.000Z")),
  saved: [],
  createdAt: serverTimestamp(),
  ...overrides,
});

const adult = env.authenticatedContext("adult-profile", { email: "adult@example.com" }).firestore();
await t("new account with date of birth is accepted", setDoc(doc(adult, "users/adult-profile"), profile("adult@example.com")));

const missing = env.authenticatedContext("missing-dob", { email: "missing@example.com" }).firestore();
await t(
  "new account without date of birth is rejected",
  setDoc(doc(missing, "users/missing-dob"), {
    name: "Missing DOB",
    email: "missing@example.com",
    role: "renter",
    saved: [],
    createdAt: serverTimestamp(),
  }),
  false
);

const invalid = env.authenticatedContext("invalid-dob", { email: "invalid@example.com" }).firestore();
await t(
  "new account with malformed date of birth is rejected",
  setDoc(doc(invalid, "users/invalid-dob"), profile("invalid@example.com", { dateOfBirth: "not-a-date" })),
  false
);

const noTimestamp = env.authenticatedContext("missing-timestamp", { email: "timestamp@example.com" }).firestore();
await t(
  "new account without the DOB timestamp is rejected",
  setDoc(doc(noTimestamp, "users/missing-timestamp"), profile("timestamp@example.com", { dateOfBirthAt: undefined })),
  false
);

await t(
  "user cannot change date of birth after profile creation",
  updateDoc(doc(adult, "users/adult-profile"), {
    dateOfBirth: "2001-01-01",
    dateOfBirthAt: Timestamp.fromDate(new Date("2001-01-01T00:00:00.000Z")),
  }),
  false
);

await env.withSecurityRulesDisabled(async (context) => {
  await setDoc(doc(context.firestore(), "users/legacy-profile"), {
    name: "Legacy User",
    email: "legacy@example.com",
    role: "renter",
    saved: [],
    createdAt: serverTimestamp(),
  });
});
const legacy = env.authenticatedContext("legacy-profile", { email: "legacy@example.com" }).firestore();
await t(
  "legacy profile can add its missing date of birth once",
  updateDoc(doc(legacy, "users/legacy-profile"), {
    dateOfBirth: "2000-01-01",
    dateOfBirthAt: Timestamp.fromDate(new Date("2000-01-01T00:00:00.000Z")),
  })
);
await t(
  "legacy profile cannot change date of birth after adding it",
  updateDoc(doc(legacy, "users/legacy-profile"), {
    dateOfBirth: "2001-01-01",
    dateOfBirthAt: Timestamp.fromDate(new Date("2001-01-01T00:00:00.000Z")),
  }),
  false
);

await env.cleanup();
