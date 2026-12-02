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
    ["lord", "landlord"],
    ["oth", "renter"],
  ])
    await setDoc(doc(d, "users/" + u), {
      role: r,
      ...(u === "ren" ? { dateOfBirthAt: new Date("1990-01-01T00:00:00.000Z") } : {}),
      ...(u === "oth" ? { dateOfBirthAt: new Date("2010-06-15T00:00:00.000Z") } : {}),
    });
  await setDoc(doc(d, "listings/l1"), { status: "active", ownerUid: "lord", title: "x" });
  await setDoc(doc(d, "listings/l2"), { status: "active", title: "platform" });
  await setDoc(doc(d, "applications/ap1"), {
    uid: "ren",
    ownerUid: "lord",
    listingId: "l1",
    status: "Under review",
    title: "x",
    name: "y",
  });
  await setDoc(doc(d, "applications/ap2"), {
    uid: "ren",
    ownerUid: null,
    listingId: "l2",
    status: "Approved",
    title: "x",
    name: "y",
  });
  await setDoc(doc(d, "applications/ap3"), {
    uid: "oth",
    ownerUid: "lord",
    listingId: "l1",
    status: "Approved",
    title: "x",
    name: "z",
  });
  await setDoc(doc(d, "viewings/v1"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Requested",
    title: "x",
    name: "y",
  });
  await setDoc(doc(d, "viewings/v2"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Confirmed",
    title: "x",
    name: "y",
    checkOut: { at: 1 },
  });
  await setDoc(doc(d, "viewings/v3"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Declined",
    title: "x",
    name: "y",
  });
  await setDoc(doc(d, "records/r1"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Due",
    paidOn: "",
    amount: 250000,
    label: "Rent",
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
const ren = env.authenticatedContext("ren").firestore(),
  lord = env.authenticatedContext("lord").firestore(),
  adm = env.authenticatedContext("adm").firestore(),
  oth = env.authenticatedContext("oth").firestore(),
  own = env.authenticatedContext("own").firestore();
await t(
  "tenant cannot mark a rent record as paid",
  updateDoc(doc(ren, "records/r1"), { status: "Paid" }),
  false
);
await t(
  "tenant may add payment-date metadata without changing status",
  updateDoc(doc(ren, "records/r1"), { paidOn: "2026-11-10" })
);
await t(
  "property owner can confirm a rent record",
  updateDoc(doc(lord, "records/r1"), { status: "Paid", confirmed: true })
);
await t(
  "unrelated renter cannot confirm another tenant's rent record",
  updateDoc(doc(oth, "records/r1"), { status: "Paid" }),
  false
);
// config/payments
const P = {
  bankName: "GTBank",
  accountNumber: "0123456789",
  accountName: "Faxton Rentals Ltd",
  instructions: "Use your name as reference.",
  enabled: true,
  updatedAt: serverTimestamp(),
};
await t("admin writes config/payments", setDoc(doc(adm, "config/payments"), P));
await t("owner writes config/payments", setDoc(doc(own, "config/payments"), P));
await t("renter cannot write config/payments", setDoc(doc(ren, "config/payments"), P), false);
await t("landlord cannot write config/payments", setDoc(doc(lord, "config/payments"), P), false);
await t("extra key rejected", setDoc(doc(adm, "config/payments"), { ...P, evil: 1 }), false);
await t(
  "overlong instructions rejected",
  setDoc(doc(adm, "config/payments"), { ...P, instructions: "x".repeat(1300) }),
  false
);
await t("renter reads config/payments", getDoc(doc(ren, "config/payments")));
await t(
  "signed-out cannot read config/payments",
  getDoc(doc(env.unauthenticatedContext().firestore(), "config/payments")),
  false
);
// Applications must be submitted by an adult renter.
const applicationDraft = { uid: "ren", ownerUid: "lord", listingId: "l1", status: "Under review", title: "Palm", name: "Ren" };
await t("adult renter creates an application", addDoc(collection(ren, "applications"), applicationDraft));
await t("under-18 renter cannot create an application", addDoc(collection(oth, "applications"), { ...applicationDraft, uid: "oth", name: "Other" }), false);

// paymentProofs
const PR = {
  uid: "ren",
  name: "Ren",
  ownerUid: "lord",
  listingId: "l1",
  applicationId: "ap1",
  title: "Palm",
  forLabel: "First payment",
  amount: 4200000,
  reference: "TRF123",
  paidOn: "2026-10-10",
  note: "Paid",
  status: "Submitted",
  createdAt: serverTimestamp(),
};
const a = await addDoc(collection(ren, "paymentProofs"), PR);
await t("renter creates own proof", Promise.resolve());
await t("under-18 renter cannot submit a payment proof", addDoc(collection(oth, "paymentProofs"), { ...PR, uid: "oth", applicationId: "ap3" }), false);
await t("create for someone else denied", addDoc(collection(oth, "paymentProofs"), PR), false);
await t(
  "status must start Submitted",
  addDoc(collection(ren, "paymentProofs"), { ...PR, status: "Confirmed" }),
  false
);
const proofWithoutApplication = { ...PR };
delete proofWithoutApplication.applicationId;
await t(
  "payment proof requires an application reference",
  addDoc(collection(ren, "paymentProofs"), proofWithoutApplication),
  false
);
await t(
  "cannot submit proof for another renter application",
  addDoc(collection(ren, "paymentProofs"), { ...PR, applicationId: "ap3" }),
  false
);
await t(
  "cannot claim self as listing owner",
  addDoc(collection(ren, "paymentProofs"), { ...PR, ownerUid: "ren" }),
  false
);
await t(
  "platform listing proof with null owner",
  addDoc(collection(ren, "paymentProofs"), {
    ...PR,
    applicationId: "ap2",
    listingId: "l2",
    ownerUid: null,
  })
);
await t(
  "platform listing proof with fake owner denied",
  addDoc(collection(ren, "paymentProofs"), {
    ...PR,
    applicationId: "ap2",
    listingId: "l2",
    ownerUid: "ren",
  }),
  false
);
await t(
  "proof for a different or missing listing denied",
  addDoc(collection(ren, "paymentProofs"), { ...PR, listingId: "seed-x", ownerUid: null }),
  false
);
await t(
  "zero amount denied",
  addDoc(collection(ren, "paymentProofs"), { ...PR, amount: 0 }),
  false
);
await t(
  "huge proof image denied",
  addDoc(collection(ren, "paymentProofs"), { ...PR, proof: "x".repeat(460000) }),
  false
);
await t(
  "proof image ok",
  addDoc(collection(ren, "paymentProofs"), {
    ...PR,
    proof: "data:image/jpeg;base64," + "x".repeat(300000),
  })
);
await t(
  "proof PDF is allowed",
  addDoc(collection(ren, "paymentProofs"), { ...PR, proof: "data:application/pdf;base64,JVBERi0=" })
);
await t(
  "proof HTML payload is rejected",
  addDoc(collection(ren, "paymentProofs"), { ...PR, proof: "data:text/html;base64,PHNjcmlwdD4=" }),
  false
);
await t(
  "proof SVG payload is rejected",
  addDoc(collection(ren, "paymentProofs"), { ...PR, proof: "data:image/svg+xml;base64,PHN2Zz4=" }),
  false
);
await t(
  "extra field denied",
  addDoc(collection(ren, "paymentProofs"), { ...PR, hack: true }),
  false
);
await t("renter reads own proof", getDoc(doc(ren, "paymentProofs", a.id)));
await t(
  "renter queries own proofs",
  getDocs(query(collection(ren, "paymentProofs"), where("uid", "==", "ren")))
);
await t("listing owner reads", getDoc(doc(lord, "paymentProofs", a.id)));
await t(
  "owner queries by ownerUid",
  getDocs(query(collection(lord, "paymentProofs"), where("ownerUid", "==", "lord")))
);
await t("admin reads", getDoc(doc(adm, "paymentProofs", a.id)));
await t("stranger cannot read", getDoc(doc(oth, "paymentProofs", a.id)), false);
await t(
  "renter cannot confirm own proof",
  updateDoc(doc(ren, "paymentProofs", a.id), { status: "Confirmed" }),
  false
);
await t(
  "stranger cannot confirm",
  updateDoc(doc(oth, "paymentProofs", a.id), { status: "Confirmed" }),
  false
);
await t(
  "listing owner confirms",
  updateDoc(doc(lord, "paymentProofs", a.id), {
    status: "Confirmed",
    reviewedAt: serverTimestamp(),
    reviewedBy: "lord",
  })
);
await t(
  "admin rejects with note",
  updateDoc(doc(adm, "paymentProofs", a.id), {
    status: "Rejected",
    reviewNote: "Amount does not match",
    reviewedAt: serverTimestamp(),
  })
);
await t(
  "admin console style decision (decidedAt, decidedBy)",
  updateDoc(doc(adm, "paymentProofs", a.id), {
    status: "Confirmed",
    decidedAt: Date.now(),
    decidedBy: "adm",
  })
);
await t(
  "owner cannot edit amount",
  updateDoc(doc(lord, "paymentProofs", a.id), { amount: 1 }),
  false
);
await t(
  "owner cannot set odd status",
  updateDoc(doc(lord, "paymentProofs", a.id), { status: "Paid" }),
  false
);
await t("nobody deletes", deleteDoc(doc(adm, "paymentProofs", a.id)), false);
// viewings
await t(
  "renter cancels Requested viewing",
  updateDoc(doc(ren, "viewings/v1"), { status: "Cancelled", cancelledAt: Date.now() })
);
await t(
  "cancelled viewing cannot be revived by renter",
  updateDoc(doc(ren, "viewings/v1"), { status: "Requested" }),
  false
);
await t(
  "renter cannot cancel a Declined viewing",
  updateDoc(doc(ren, "viewings/v3"), { status: "Cancelled" }),
  false
);
await t(
  "renter cannot confirm own viewing",
  updateDoc(doc(ren, "viewings/v3"), { status: "Confirmed" }),
  false
);
await t(
  "stranger cannot cancel",
  updateDoc(doc(oth, "viewings/v2"), { status: "Cancelled" }),
  false
);
await t(
  "renter cannot cancel a Confirmed viewing directly",
  updateDoc(doc(ren, "viewings/v2"), { status: "Cancelled" }),
  false
);
await t(
  "renter cannot change other fields while cancelling",
  updateDoc(doc(ren, "viewings/v1"), { status: "Cancelled", title: "z" }),
  false
);
await t(
  "renter asks to reschedule",
  updateDoc(doc(ren, "viewings/v2"), {
    reschedule: { when: "2026-11-01", slot: "2:00 PM", note: "Work", at: Date.now() },
  })
);
await t(
  "renter rates agent after viewing",
  updateDoc(doc(ren, "viewings/v2"), { rating: { stars: 5, text: "Great", at: Date.now() } })
);
await t(
  "renter cannot rate twice",
  updateDoc(doc(ren, "viewings/v2"), { rating: { stars: 1, at: 1 } }),
  false
);
await t(
  "rating out of range denied",
  updateDoc(doc(ren, "viewings/v3"), { rating: { stars: 9 } }),
  false
);
await t(
  "stranger cannot rate",
  updateDoc(doc(oth, "viewings/v3"), { rating: { stars: 4 } }),
  false
);
await t(
  "existing: renter check-in still works",
  updateDoc(doc(ren, "viewings/v3"), { checkIn: { at: 1 } })
);
await t(
  "existing: owner still sets status",
  updateDoc(doc(lord, "viewings/v3"), { status: "Confirmed" })
);
// Under-18 applicants cannot create a tenancy record, even if an old application exists.
await t("under-18 user cannot create a tenancy", setDoc(doc(oth, "tenancies/ap3"), { uid: "oth", ownerUid: "lord", title: "Palm" }), false);

// applications: withdraw
await env.withSecurityRulesDisabled(async (c) => {
  const d = c.firestore();
  await setDoc(doc(d, "applications/ap1"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Under review",
    title: "x",
    name: "y",
  });
  await setDoc(doc(d, "applications/ap2"), {
    uid: "ren",
    ownerUid: "lord",
    status: "Approved",
    title: "x",
    name: "y",
  });
});
await t(
  "renter withdraws an application under review",
  updateDoc(doc(ren, "applications/ap1"), { status: "Withdrawn", withdrawnAt: Date.now() })
);
await t(
  "renter cannot withdraw an approved application",
  updateDoc(doc(ren, "applications/ap2"), { status: "Withdrawn" }),
  false
);
await t(
  "renter cannot approve own application",
  updateDoc(doc(ren, "applications/ap2"), { status: "Approved", withdrawnAt: 1 }),
  false
);
await t(
  "stranger cannot withdraw",
  updateDoc(doc(oth, "applications/ap2"), { status: "Withdrawn" }),
  false
);
await t("owner still decides", updateDoc(doc(lord, "applications/ap2"), { status: "Rejected" }));
await env.cleanup();
