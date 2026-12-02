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
  await setDoc(doc(d, "users/own"), { role: "renter" });
  await setDoc(doc(d, "users/adm"), { role: "admin" });
  await setDoc(doc(d, "users/ren"), { role: "renter", dateOfBirthAt: new Date("1990-01-01T00:00:00.000Z") });
  await setDoc(doc(d, "users/oth"), { role: "renter", dateOfBirthAt: new Date("2010-06-15T00:00:00.000Z") });
  await setDoc(doc(d, "users/lord"), { role: "landlord" });
  await setDoc(doc(d, "listings/l1"), { status: "active", ownerUid: "lord", title: "x" });
  await setDoc(doc(d, "listings/seed"), { status: "active", title: "platform listing" });
  await setDoc(doc(d, "viewings/v1"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Confirmed",
    title: "x",
    name: "y",
  });
});
const t = async (n, p, want = true) => {
  let ok = true,
    error = null;
  try {
    await p;
  } catch (e) {
    ok = false;
    error = e;
  }
  console.log(
    ok === want ? "PASS" : "FAIL",
    n,
    ok === want || want === false ? "" : `(${error?.code || error?.message || "unknown error"})`
  );
};
const ren = env.authenticatedContext("ren").firestore(),
  lord = env.authenticatedContext("lord").firestore(),
  adm = env.authenticatedContext("adm").firestore(),
  oth = env.authenticatedContext("oth").firestore();
const E = (by, uid, type, amount) => ({ by, uid, type, amount, note: "", at: Date.now() });
const base = {
  uid: "ren",
  name: "R",
  ownerUid: "lord",
  ownerName: "L",
  listingId: "l1",
  title: "T",
  area: "A",
  image: "",
  listPrice: 3500000,
  amount: 3200000,
  status: "Pending",
  turn: "owner",
  history: [E("renter", "ren", "offer", 3200000)],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
};
await t(
  "under-18 renter cannot submit a rent offer",
  addDoc(collection(oth, "offers"), { ...base, uid: "oth", history: [E("renter", "oth", "offer", 3200000)] }),
  false
);
const r = await addDoc(collection(ren, "offers"), base);
const id = r.id;
await t(
  "offer at asking price denied",
  addDoc(collection(ren, "offers"), {
    ...base,
    amount: 3500000,
    history: [E("renter", "ren", "offer", 3500000)],
  }),
  false
);
await t(
  "offer below half denied",
  addDoc(collection(ren, "offers"), {
    ...base,
    amount: 1000000,
    history: [E("renter", "ren", "offer", 1000000)],
  }),
  false
);
await t(
  "offer as someone else denied",
  addDoc(collection(ren, "offers"), { ...base, uid: "oth" }),
  false
);
await t(
  "offer starting Accepted denied",
  addDoc(collection(ren, "offers"), { ...base, status: "Accepted" }),
  false
);
await t("stranger cannot read", getDoc(doc(oth, "offers", id)), false);
await t("renter reads", getDoc(doc(ren, "offers", id)));
await t("owner reads", getDoc(doc(lord, "offers", id)));
await t("admin reads", getDoc(doc(adm, "offers", id)));
await t(
  "renter cannot accept own offer",
  updateDoc(doc(ren, "offers", id), {
    status: "Accepted",
    turn: "",
    amount: 3200000,
    history: [...base.history, E("renter", "ren", "accept", 3200000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "owner cannot change amount while accepting",
  updateDoc(doc(lord, "offers", id), {
    status: "Accepted",
    turn: "",
    amount: 3000000,
    history: [...base.history, E("owner", "lord", "accept", 3000000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "owner cannot skip the history",
  updateDoc(doc(lord, "offers", id), {
    status: "Accepted",
    turn: "",
    amount: 3200000,
    history: base.history,
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "owner cannot rewrite an earlier history entry",
  updateDoc(doc(lord, "offers", id), {
    status: "Accepted",
    turn: "",
    amount: 3200000,
    history: [{ ...base.history[0], amount: 1 }, E("owner", "lord", "accept", 3200000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "owner cannot sign as someone else",
  updateDoc(doc(lord, "offers", id), {
    status: "Accepted",
    turn: "",
    amount: 3200000,
    history: [...base.history, E("owner", "ren", "accept", 3200000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
const h2 = [...base.history, E("owner", "lord", "counter", 3400000)];
await t(
  "owner counters",
  updateDoc(doc(lord, "offers", id), {
    status: "Countered",
    turn: "renter",
    amount: 3400000,
    history: h2,
    updatedAt: serverTimestamp(),
  })
);
await t(
  "owner cannot counter twice in a row",
  updateDoc(doc(lord, "offers", id), {
    status: "Countered",
    turn: "renter",
    amount: 3300000,
    history: [...h2, E("owner", "lord", "counter", 3300000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "renter cannot edit other fields",
  updateDoc(doc(ren, "offers", id), {
    listPrice: 100,
    status: "Pending",
    turn: "owner",
    amount: 3300000,
    history: [...h2, E("renter", "ren", "counter", 3300000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
const h3 = [...h2, E("renter", "ren", "counter", 3300000)];
await t(
  "renter counters back",
  updateDoc(doc(ren, "offers", id), {
    status: "Pending",
    turn: "owner",
    amount: 3300000,
    history: h3,
    updatedAt: serverTimestamp(),
  })
);
const h4 = [...h3, E("owner", "lord", "accept", 3300000)];
await t(
  "owner accepts",
  updateDoc(doc(lord, "offers", id), {
    status: "Accepted",
    turn: "",
    amount: 3300000,
    history: h4,
    updatedAt: serverTimestamp(),
  })
);
await t(
  "accepted offer is final",
  updateDoc(doc(ren, "offers", id), {
    status: "Withdrawn",
    turn: "",
    amount: 3300000,
    history: [...h4, E("renter", "ren", "withdraw", 3300000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
// notifications
await t(
  "owner cannot send a misleading offer notification",
  addDoc(collection(lord, "notifications"), {
    uid: "ren",
    read: false,
    kind: "offer",
    title: "Offer accepted",
    body: "Your payment has been received.",
    href: "/offers",
    ref: id,
    createdAt: serverTimestamp(),
  }),
  false
);
await t(
  "owner sends a truthful offer notification",
  setDoc(doc(lord, "notifications", `offer_${id}_4_lord`), {
    uid: "ren",
    read: false,
    kind: "offer",
    title: "Offer accepted",
    body: "Your rent offer has been accepted.",
    href: "/offers",
    ref: id,
    createdAt: serverTimestamp(),
  })
);
await t(
  "same offer event cannot be replayed",
  setDoc(doc(lord, "notifications", `offer_${id}_4_lord`), {
    uid: "ren",
    read: false,
    kind: "offer",
    title: "Offer accepted",
    body: "Your rent offer has been accepted.",
    href: "/offers",
    ref: id,
    createdAt: serverTimestamp(),
  }),
  false
);
await t(
  "offer event cannot use a random notification ID",
  setDoc(doc(lord, "notifications", "random-offer-notice"), {
    uid: "ren",
    read: false,
    kind: "offer",
    title: "Offer accepted",
    body: "Your rent offer has been accepted.",
    href: "/offers",
    ref: id,
    createdAt: serverTimestamp(),
  }),
  false
);
await t(
  "stranger cannot notify",
  addDoc(collection(oth, "notifications"), {
    uid: "ren",
    read: false,
    kind: "offer",
    title: "x",
    body: "x",
    href: "/offers",
    ref: id,
    createdAt: serverTimestamp(),
  }),
  false
);
await t(
  "cannot notify a third person",
  addDoc(collection(lord, "notifications"), {
    uid: "oth",
    read: false,
    kind: "offer",
    title: "x",
    body: "x",
    href: "/offers",
    ref: id,
    createdAt: serverTimestamp(),
  }),
  false
);
await t(
  "cannot send other kinds",
  addDoc(collection(lord, "notifications"), {
    uid: "ren",
    read: false,
    kind: "verified",
    title: "x",
    body: "x",
    ref: id,
    createdAt: serverTimestamp(),
  }),
  false
);
// ownerless offer handled by admin
const r2 = await addDoc(collection(ren, "offers"), { ...base, ownerUid: null, listingId: "seed" });
await t(
  "admin answers ownerless offer",
  updateDoc(doc(adm, "offers", r2.id), {
    status: "Declined",
    turn: "",
    amount: 3200000,
    history: [...base.history, E("owner", "adm", "decline", 3200000)],
    updatedAt: serverTimestamp(),
  })
);
const r3 = await addDoc(collection(ren, "offers"), base);
await t(
  "admin cannot answer an offer that has an owner",
  updateDoc(doc(adm, "offers", r3.id), {
    status: "Declined",
    turn: "",
    amount: 3200000,
    history: [...base.history, E("owner", "adm", "decline", 3200000)],
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "renter withdraws pending offer",
  updateDoc(doc(ren, "offers", r3.id), {
    status: "Withdrawn",
    turn: "",
    amount: 3200000,
    history: [...base.history, E("renter", "ren", "withdraw", 3200000)],
    updatedAt: serverTimestamp(),
  })
);
// viewing safety
await t("renter checks in", updateDoc(doc(ren, "viewings", "v1"), { checkIn: { at: Date.now() } }));
await t(
  "renter checks out",
  updateDoc(doc(ren, "viewings", "v1"), { checkOut: { at: Date.now() } })
);
await t(
  "renter raises sos",
  updateDoc(doc(ren, "viewings", "v1"), { sos: { at: Date.now(), lat: 6.4, lng: 3.4 } })
);
await t(
  "renter cannot confirm own viewing",
  updateDoc(doc(ren, "viewings", "v1"), { status: "Cancelled" }),
  false
);
await t(
  "stranger cannot check in",
  updateDoc(doc(oth, "viewings", "v1"), { checkIn: { at: 1 } }),
  false
);
await t("owner still confirms", updateDoc(doc(lord, "viewings", "v1"), { status: "Declined" }));
await env.cleanup();
