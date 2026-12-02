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
  await setDoc(doc(d, "dataRequests/seed"), {
    uid: "ren",
    name: "Ren",
    role: "renter",
    status: "client-reported-downloaded",
    at: new Date(),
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
const ctxOf = (u) =>
  env.authenticatedContext(u, { email_verified: true, email: u + "@x.com" }).firestore();
const ren = ctxOf("ren"),
  adm = ctxOf("adm"),
  own = ctxOf("own"),
  sup = ctxOf("sup"),
  oth = ctxOf("oth"),
  anon = env.unauthenticatedContext().firestore();
const R = (o = {}) => ({
  uid: "ren",
  name: "Ren",
  role: "renter",
  status: "client-reported-downloaded",
  at: serverTimestamp(),
  ...o,
});
await t("user files their own data request", addDoc(collection(ren, "dataRequests"), R()));
await t(
  "cannot file one for someone else",
  addDoc(collection(ren, "dataRequests"), R({ uid: "oth" })),
  false
);
await t(
  "cannot claim server-verified download status",
  addDoc(collection(ren, "dataRequests"), R({ status: "verified-downloaded" })),
  false
);
await t(
  "cannot choose another status",
  addDoc(collection(ren, "dataRequests"), R({ status: "reviewed" })),
  false
);
await t(
  "cannot claim another role",
  addDoc(collection(ren, "dataRequests"), R({ role: "admin" })),
  false
);
await t(
  "cannot backdate the time",
  addDoc(collection(ren, "dataRequests"), R({ at: new Date(0) })),
  false
);
await t(
  "cannot add a data field",
  addDoc(collection(ren, "dataRequests"), R({ data: "{}" })),
  false
);
await t(
  "cannot leave a field out",
  addDoc(collection(ren, "dataRequests"), (({ name, ...x }) => x)(R())),
  false
);
await t(
  "cannot send an over-long name",
  addDoc(collection(ren, "dataRequests"), R({ name: "x".repeat(121) })),
  false
);
await t("signed-out visitor cannot file", addDoc(collection(anon, "dataRequests"), R()), false);
await t("the person cannot read the records", getDoc(doc(ren, "dataRequests/seed")), false);
await t("another user cannot read the records", getDocs(collection(oth, "dataRequests")), false);
await t("signed-out visitor cannot read", getDocs(collection(anon, "dataRequests")), false);
await t("admin lists records", getDocs(collection(adm, "dataRequests")));
await t("owner reads records", getDoc(doc(own, "dataRequests/seed")));
await t("support reads records", getDocs(collection(sup, "dataRequests")));
await t(
  "support marks reviewed with a note",
  updateDoc(doc(sup, "dataRequests/seed"), { status: "reviewed", note: "Checked." })
);
await t(
  "support cannot revert a reviewed record",
  updateDoc(doc(sup, "dataRequests/seed"), { status: "client-reported-downloaded" }),
  false
);
await t("admin may add a note", updateDoc(doc(adm, "dataRequests/seed"), { note: "ok" }));
await t(
  "staff cannot rewrite the uid",
  updateDoc(doc(adm, "dataRequests/seed"), { uid: "oth" }),
  false
);
await t(
  "staff cannot set an unknown status",
  updateDoc(doc(adm, "dataRequests/seed"), { status: "deleted" }),
  false
);
await t(
  "the person cannot update their record",
  updateDoc(doc(ren, "dataRequests/seed"), { note: "x" }),
  false
);
await t("nobody deletes (admin)", deleteDoc(doc(adm, "dataRequests/seed")), false);
await t("nobody deletes (person)", deleteDoc(doc(ren, "dataRequests/seed")), false);
await env.cleanup();
