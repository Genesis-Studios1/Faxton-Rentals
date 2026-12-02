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
    ["lord", "landlord"],
    ["oth", "landlord"],
  ])
    await setDoc(doc(d, "users/" + u), {
      role: r,
      ...(u === "ren" ? { dateOfBirthAt: new Date("1990-01-01T00:00:00.000Z") } : {}),
      ...(u === "oth" ? { dateOfBirthAt: new Date("2010-06-15T00:00:00.000Z") } : {}),
    });
  await setDoc(doc(d, "listings/l1"), {
    status: "active",
    ownerUid: "lord",
    title: "x",
    price: 3000000,
    featured: false,
    verified: false,
    createdBy: "adm",
  });
  await setDoc(doc(d, "listings/l2"), { status: "active", title: "platform home", price: 2000000 });
  await setDoc(doc(d, "listings/l3"), { status: "pending", ownerUid: "lord", title: "draft" });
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
const ren = env.authenticatedContext("ren").firestore(),
  lord = env.authenticatedContext("lord").firestore(),
  oth = env.authenticatedContext("oth").firestore(),
  adm = env.authenticatedContext("adm").firestore(),
  anon = env.unauthenticatedContext().firestore();
const V = (o) => ({
  uid: "ren",
  name: "R",
  listingId: "l1",
  ownerUid: "lord",
  title: "T",
  area: "A",
  when: "2026-11-01",
  slot: "10:00 AM",
  status: "Requested",
  createdAt: serverTimestamp(),
  ...o,
});
await t("viewing at the real owner", addDoc(collection(ren, "viewings"), V({})));
await t(
  "viewing pointing at a stranger denied",
  addDoc(collection(ren, "viewings"), V({ ownerUid: "oth" })),
  false
);
await t(
  "viewing claiming self as owner denied",
  addDoc(collection(ren, "viewings"), V({ ownerUid: "ren" })),
  false
);
await t(
  "viewing on platform home (no owner)",
  addDoc(collection(ren, "viewings"), V({ listingId: "l2", ownerUid: null }))
);
await t(
  "viewing on platform home with invented owner denied",
  addDoc(collection(ren, "viewings"), V({ listingId: "l2", ownerUid: "lord" })),
  false
);
await t(
  "viewing on missing home with owner denied",
  addDoc(collection(ren, "viewings"), V({ listingId: "nope" })),
  false
);
await t(
  "viewing on missing home without owner denied",
  addDoc(collection(ren, "viewings"), V({ listingId: "nope", ownerUid: null })),
  false
);
const A = (o) => ({
  uid: "ren",
  name: "R",
  listingId: "l1",
  ownerUid: "lord",
  title: "T",
  status: "Under review",
  createdAt: serverTimestamp(),
  ...o,
});
await t("application at the real owner", addDoc(collection(ren, "applications"), A({})));
await t(
  "application at a stranger denied",
  addDoc(collection(ren, "applications"), A({ ownerUid: "oth" })),
  false
);
await t(
  "application for a missing listing denied",
  addDoc(collection(ren, "applications"), A({ listingId: "nope", ownerUid: null })),
  false
);
const E = (by, uid, type, amount) => ({ by, uid, type, amount, note: "", at: Date.now() });
const O = (o) => ({
  uid: "ren",
  name: "R",
  ownerUid: "lord",
  ownerName: "L",
  listingId: "l1",
  title: "T",
  area: "A",
  image: "",
  listPrice: 3000000,
  amount: 2800000,
  status: "Pending",
  turn: "owner",
  history: [E("renter", "ren", "offer", 2800000)],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...o,
});
await t("offer at the real owner", addDoc(collection(ren, "offers"), O({})));
await t(
  "offer at a stranger denied",
  addDoc(collection(ren, "offers"), O({ ownerUid: "oth" })),
  false
);
await t(
  "offer for a missing listing denied",
  addDoc(collection(ren, "offers"), O({ listingId: "nope", ownerUid: null })),
  false
);
// listings
await t("owner edits own listing", updateDoc(doc(lord, "listings/l1"), { title: "New title" }));
await t(
  "owner cannot activate pending listing",
  updateDoc(doc(lord, "listings/l3"), { status: "active" }),
  false
);
await t(
  "owner cannot hand listing to someone else",
  updateDoc(doc(lord, "listings/l1"), { ownerUid: "oth" }),
  false
);
await t(
  "owner cannot add arbitrary listing fields",
  updateDoc(doc(lord, "listings/l1"), { injectedFlag: true }),
  false
);
await t(
  "owner cannot change an existing featured flag",
  updateDoc(doc(lord, "listings/l1"), { featured: true }),
  false
);
await t(
  "owner cannot change an existing verification flag",
  updateDoc(doc(lord, "listings/l1"), { verified: true }),
  false
);
await t(
  "owner cannot alter listing creator metadata",
  updateDoc(doc(lord, "listings/l1"), { createdBy: "lord" }),
  false
);
await t(
  "other landlord cannot edit",
  updateDoc(doc(oth, "listings/l1"), { title: "hijack" }),
  false
);
const many = {};
for (let i = 0; i < 45; i++) many["f" + i] = i;
await t("owner cannot stuff 45 extra fields", updateDoc(doc(lord, "listings/l1"), many), false);
await t(
  "owner cannot set a 200-char title",
  updateDoc(doc(lord, "listings/l1"), { title: "x".repeat(200) }),
  false
);
await t("admin edits any listing", updateDoc(doc(adm, "listings/l1"), { title: "Admin edit" }));
await t("anyone reads an active listing", getDoc(doc(anon, "listings/l1")));
await t("anyone cannot read a pending listing", getDoc(doc(anon, "listings/l3")), false);
await t(
  "active listings query works signed out",
  getDocs(query(collection(anon, "listings"), where("status", "==", "active")))
);
await t("unfiltered listings query denied", getDocs(collection(anon, "listings")), false);
await t("signed-out cannot read config/owner", getDoc(doc(anon, "config/owner")), false);
await t("nobody reads config/bootstrap", getDoc(doc(adm, "config/bootstrap")), false);
await t("renter cannot read users/lord", getDoc(doc(ren, "users/lord")), false);
await t(
  "public profile accepts a safe HTTPS website",
  setDoc(doc(ren, "profiles/ren"), { name: "R", role: "renter", website: "https://example.com" })
);
await t(
  "public profile rejects javascript website URL",
  setDoc(doc(ren, "profiles/ren"), { name: "R", role: "renter", website: "javascript:alert(1)" }),
  false
);
await t(
  "public profile cannot be changed to a javascript URL",
  updateDoc(doc(ren, "profiles/ren"), { website: "javascript:alert(1)" }),
  false
);
await t(
  "renter cannot make themselves admin",
  updateDoc(doc(ren, "users/ren"), { role: "admin" }),
  false
);
await t("renter cannot set verified", updateDoc(doc(ren, "users/ren"), { verified: true }), false);
await t(
  "renter cannot create a listing",
  setDoc(doc(ren, "listings/new1"), { status: "pending", ownerUid: "ren", title: "x" }),
  false
);
await t(
  "landlord creates a pending listing",
  setDoc(doc(lord, "listings/new2"), { status: "pending", ownerUid: "lord", title: "x" })
);
await t(
  "landlord cannot create an active listing",
  setDoc(doc(lord, "listings/new3"), { status: "active", ownerUid: "lord", title: "x" }),
  false
);
await env.cleanup();
process.exit(0);
