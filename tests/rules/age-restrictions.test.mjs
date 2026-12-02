import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { setDoc, doc, serverTimestamp } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-faxton-age",
  firestore: {
    host: "127.0.0.1",
    port: 8089,
    rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"),
  },
});

const t = async (name, operation, expected = true) => {
  let allowed = true;
  try { await operation; } catch { allowed = false; }
  console.log(allowed === expected ? "PASS" : "FAIL", name);
};

const profile = (name, email, dateOfBirth, dateOfBirthAt) => ({
  name,
  email,
  dateOfBirth,
  dateOfBirthAt,
  role: "renter",
  saved: [],
  createdAt: serverTimestamp(),
  onboarding: { completed: false },
});

const adult = env.authenticatedContext("adult", { email: "adult@example.test" }).firestore();
const minor = env.authenticatedContext("minor", { email: "minor@example.test" }).firestore();

await t(
  "adult can create a renter profile",
  setDoc(doc(adult, "users/adult"), profile("Adult", "adult@example.test", "1990-01-01", new Date("1990-01-01T00:00:00.000Z")))
);
await t(
  "under-18 person cannot create a renter profile",
  setDoc(doc(minor, "users/minor"), profile("Minor", "minor@example.test", "2010-06-15", new Date("2010-06-15T00:00:00.000Z"))),
  false
);

await env.cleanup();
