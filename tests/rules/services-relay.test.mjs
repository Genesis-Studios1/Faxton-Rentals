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
  where,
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
    await setDoc(doc(d, "users/" + u), { role: r });
  await setDoc(doc(d, "config/ice"), {
    servers: [{ urls: ["turn:x.example:80"], username: "u", credential: "secret" }],
    credsUrl: "",
    updatedAt: 1,
  });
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
const ren = ctxOf("ren"),
  adm = ctxOf("adm"),
  own = ctxOf("own"),
  sup = ctxOf("sup"),
  oth = ctxOf("oth"),
  unv = ctxOf("oth", false),
  anon = env.unauthenticatedContext().firestore();
// ---- config/ice (call relay) ----
const ICE = {
  servers: [{ urls: ["turn:g.relay.metered.ca:80"], username: "u", credential: "p" }],
  credsUrl: "",
  updatedAt: serverTimestamp(),
};
await t("admin saves the relay", setDoc(doc(adm, "config/ice"), ICE));
await t("owner saves the relay", setDoc(doc(own, "config/ice"), ICE));
await t("renter cannot save the relay", setDoc(doc(ren, "config/ice"), ICE), false);
await t("support cannot save the relay", setDoc(doc(sup, "config/ice"), ICE), false);
await t(
  "relay with an extra key is rejected",
  setDoc(doc(adm, "config/ice"), { ...ICE, evil: 1 }),
  false
);
await t(
  "relay with an over-long credentials URL is rejected",
  setDoc(doc(adm, "config/ice"), { ...ICE, credsUrl: "https://" + "a".repeat(420) }),
  false
);
await t("admin can read relay settings", getDoc(doc(adm, "config/ice")));
await t("owner can read relay settings", getDoc(doc(own, "config/ice")));
await t("verified renter cannot read relay credentials", getDoc(doc(ren, "config/ice")), false);
await t("support cannot read relay credentials", getDoc(doc(sup, "config/ice")), false);
await t("unverified email cannot read relay credentials", getDoc(doc(unv, "config/ice")), false);
await t("signed-out visitor cannot read relay credentials", getDoc(doc(anon, "config/ice")), false);
// ---- serviceRequests ----
const R = (o = {}) => ({
  uid: "ren",
  name: "Ren",
  phone: "08012345678",
  email: "ren@x.com",
  addressLine1: "12 Test Street",
  area: "Lekki",
  category: "Plumbing",
  description: "Leaking tap",
  preferredDate: "2026-11-02",
  status: "New",
  createdAt: serverTimestamp(),
  ...o,
});
const rid = (await addDoc(collection(ren, "serviceRequests"), R())).id;
console.log("PASS user creates own service request");
await t(
  "cannot create for someone else",
  addDoc(collection(ren, "serviceRequests"), R({ uid: "oth" })),
  false
);
await t("signed-out cannot create", addDoc(collection(anon, "serviceRequests"), R()), false);
await t(
  "cannot create already Done",
  addDoc(collection(ren, "serviceRequests"), R({ status: "Done" })),
  false
);
await t(
  "cannot create without a phone",
  addDoc(collection(ren, "serviceRequests"), R({ phone: "" })),
  false
);
await t(
  "cannot create with an extra field",
  addDoc(collection(ren, "serviceRequests"), R({ admin: true })),
  false
);
await t(
  "cannot create with a huge description",
  addDoc(collection(ren, "serviceRequests"), R({ description: "x".repeat(1600) })),
  false
);
await t("owner of request reads it", getDoc(doc(ren, "serviceRequests", rid)));
await t("another user cannot read it", getDoc(doc(oth, "serviceRequests", rid)), false);
await t(
  "another user's query for all is refused",
  getDocs(collection(oth, "serviceRequests")),
  false
);
await t(
  "user lists only own requests",
  getDocs(query(collection(ren, "serviceRequests"), where("uid", "==", "ren")))
);
await t("admin reads it", getDoc(doc(adm, "serviceRequests", rid)));
await t("support reads it", getDoc(doc(sup, "serviceRequests", rid)));
await t(
  "support sets status and note",
  updateDoc(doc(sup, "serviceRequests", rid), {
    status: "Contacted",
    note: "Called back",
    updatedAt: serverTimestamp(),
  })
);
await t(
  "admin sets status",
  updateDoc(doc(adm, "serviceRequests", rid), { status: "Scheduled", updatedAt: serverTimestamp() })
);
await t(
  "admin cannot invent a status",
  updateDoc(doc(adm, "serviceRequests", rid), { status: "Hacked", updatedAt: serverTimestamp() }),
  false
);
await t(
  "admin cannot rewrite the description",
  updateDoc(doc(adm, "serviceRequests", rid), { description: "x", updatedAt: serverTimestamp() }),
  false
);
await t(
  "requester cannot mark it Done",
  updateDoc(doc(ren, "serviceRequests", rid), { status: "Done", updatedAt: serverTimestamp() }),
  false
);
await t(
  "requester cannot change the phone",
  updateDoc(doc(ren, "serviceRequests", rid), { phone: "0801", updatedAt: serverTimestamp() }),
  false
);
await t(
  "another user cannot cancel it",
  updateDoc(doc(oth, "serviceRequests", rid), {
    status: "Cancelled",
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "requester cancels it",
  updateDoc(doc(ren, "serviceRequests", rid), { status: "Cancelled", updatedAt: serverTimestamp() })
);
await env.cleanup();
