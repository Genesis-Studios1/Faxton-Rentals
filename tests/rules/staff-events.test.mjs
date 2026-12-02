import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "fs";
import {
  setDoc,
  doc,
  addDoc,
  collection,
  serverTimestamp,
  updateDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  deleteDoc,
} from "firebase/firestore";
const env = await initializeTestEnvironment({
  projectId: "demo-faxton",
  firestore: {
    host: "127.0.0.1",
    port: 8089,
    rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"),
  },
});
await env.withSecurityRulesDisabled(async (c) => {
  const d = c.firestore();
  await setDoc(doc(d, "config/owner"), { uid: "own" });
  for (const [u, r] of [
    ["own", "renter"],
    ["adm", "admin"],
    ["ren", "renter"],
    ["sup", "support"],
    ["oth", "renter"],
  ])
    await setDoc(doc(d, "users/" + u), { role: r, name: u, email: u + "@x.com", saved: [] });
});
const t = async (n, p, want = true) => {
  let ok = true;
  try {
    await p;
  } catch {
    ok = false;
  }
  console.log(ok === want ? "PASS" : "FAIL", n);
};
const ctxOf = (u, verified = true) =>
  env.authenticatedContext(u, { email_verified: verified, email: u + "@x.com" }).firestore();
const ren = ctxOf("ren", false),
  renV = ctxOf("ren"),
  adm = ctxOf("adm"),
  own = ctxOf("own"),
  sup = ctxOf("sup"),
  oth = ctxOf("oth"),
  anon = env.unauthenticatedContext().firestore();
const E = (o = {}) => ({
  type: "signup",
  uid: "ren",
  name: "Ren",
  role: "renter",
  at: serverTimestamp(),
  ...o,
});
// ---- staffEvents ----
await t(
  "user records their own sign-up (fixed id)",
  setDoc(doc(ren, "staffEvents/signup_ren"), E({ type: "signup" }))
);
await t(
  "the sign-up cannot be repeated by its owner (no update)",
  setDoc(doc(ren, "staffEvents/signup_ren"), E({ type: "signup" })),
  false
);
await t(
  "sign-up under a random id is refused",
  addDoc(collection(ren, "staffEvents"), E({ type: "signup" })),
  false
);
await t(
  "routine sign-ins are not recorded",
  addDoc(collection(ren, "staffEvents"), E({ type: "login" })),
  false
);
await t(
  "cannot record an event about someone else",
  addDoc(collection(ren, "staffEvents"), E({ uid: "oth" })),
  false
);
await t(
  "cannot use an unknown type",
  addDoc(collection(ren, "staffEvents"), E({ type: "ban" })),
  false
);
await t(
  "cannot add an extra field (email)",
  addDoc(collection(ren, "staffEvents"), E({ email: "ren@x.com" })),
  false
);
await t(
  "cannot send an over-long name",
  addDoc(collection(ren, "staffEvents"), E({ name: "x".repeat(121) })),
  false
);
await t(
  "cannot backdate the time",
  addDoc(collection(ren, "staffEvents"), E({ at: new Date(0) })),
  false
);
await t("signed-out visitor cannot write", addDoc(collection(anon, "staffEvents"), E()), false);
await t(
  "admin lists the newest events",
  getDocs(query(collection(adm, "staffEvents"), orderBy("at", "desc"), limit(30)))
);
await t(
  "owner reads events",
  getDocs(query(collection(own, "staffEvents"), orderBy("at", "desc"), limit(30)))
);
await t(
  "support reads events",
  getDocs(query(collection(sup, "staffEvents"), orderBy("at", "desc"), limit(30)))
);
await t("a normal user cannot list events", getDocs(collection(oth, "staffEvents")), false);
await t(
  "the person themself cannot read events",
  getDoc(doc(ren, "staffEvents/signup_ren")),
  false
);
await t("signed-out visitor cannot read events", getDocs(collection(anon, "staffEvents")), false);
await t(
  "admin may mark an event seen",
  updateDoc(doc(adm, "staffEvents/signup_ren"), { seen: true })
);
await t(
  "admin cannot rewrite an event",
  updateDoc(doc(adm, "staffEvents/signup_ren"), { name: "Hacked" }),
  false
);
await t(
  "a normal user cannot update an event",
  updateDoc(doc(ren, "staffEvents/signup_ren"), { seen: true }),
  false
);
await t("nobody deletes events", deleteDoc(doc(adm, "staffEvents/signup_ren")), false);
// ---- users.emailVerified ----
await t(
  "own profile may record emailVerified false",
  updateDoc(doc(ren, "users/ren"), { emailVerified: false })
);
await t(
  "unverified token cannot claim emailVerified true",
  updateDoc(doc(ren, "users/ren"), { emailVerified: true }),
  false
);
await t(
  "verified token records emailVerified true",
  updateDoc(doc(renV, "users/ren"), { emailVerified: true })
);
await t(
  "emailVerified must be a boolean",
  updateDoc(doc(renV, "users/ren"), { emailVerified: "yes" }),
  false
);
await t(
  "cannot set emailVerified on someone else's profile",
  updateDoc(doc(oth, "users/ren"), { emailVerified: true }),
  false
);
await t(
  "admin cannot set another user's emailVerified",
  updateDoc(doc(adm, "users/ren"), { emailVerified: false }),
  false
);
await env.cleanup();
