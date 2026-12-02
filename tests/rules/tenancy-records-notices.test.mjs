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
    ["ten", "renter"],
    ["lord", "landlord"],
    ["oth", "renter"],
  ])
    await setDoc(doc(d, "users/" + u), {
      role: r,
      ...(u === "ten" ? { dateOfBirthAt: new Date("1990-01-01T00:00:00.000Z") } : {}),
      ...(u === "oth" ? { dateOfBirthAt: new Date("2010-06-15T00:00:00.000Z") } : {}),
    });
  await setDoc(doc(d, "listings/l1"), { ownerUid: "lord", status: "active", title: "Home" });
  await setDoc(doc(d, "applications/a1"), {
    uid: "ten",
    ownerUid: "lord",
    status: "Approved",
    title: "x",
  });
  await setDoc(doc(d, "applications/a2"), {
    uid: "oth",
    ownerUid: "lord",
    status: "Under review",
    title: "x",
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
const ten = env.authenticatedContext("ten").firestore(),
  lord = env.authenticatedContext("lord").firestore(),
  adm = env.authenticatedContext("adm").firestore(),
  oth = env.authenticatedContext("oth").firestore();
const T = {
  uid: "ten",
  ownerUid: "lord",
  listingId: "l1",
  title: "T",
  area: "A",
  image: "",
  rent: 3000000,
  startDate: "2026-01-01",
  createdAt: serverTimestamp(),
};
await t("approved tenant creates tenancy", setDoc(doc(ten, "tenancies/a1"), T));
await t(
  "not-yet-approved applicant cannot",
  setDoc(doc(oth, "tenancies/a2"), { ...T, uid: "oth" }),
  false
);
await t(
  "cannot claim someone else's application",
  setDoc(doc(oth, "tenancies/a1"), { ...T, uid: "oth" }),
  false
);
await t(
  "cannot point tenancy at another owner",
  setDoc(doc(ten, "tenancies/a1"), { ...T, ownerUid: "adm" }),
  false
);
await t("owner reads tenancy", getDoc(doc(lord, "tenancies/a1")));
await t("stranger cannot read tenancy", getDoc(doc(oth, "tenancies/a1")), false);
await t(
  "tenant requests renewal",
  updateDoc(doc(ten, "tenancies/a1"), {
    renewal: { choice: "renew", at: Date.now() },
    updatedAt: serverTimestamp(),
  })
);
await t(
  "tenant cannot write owner reply",
  updateDoc(doc(ten, "tenancies/a1"), { reply: { x: 1 } }),
  false
);
await t("tenant cannot change rent", updateDoc(doc(ten, "tenancies/a1"), { rent: 1 }), false);
await t(
  "owner replies",
  updateDoc(doc(lord, "tenancies/a1"), {
    reply: { renewal: "Agreed, same rent", at: Date.now() },
    updatedAt: serverTimestamp(),
  })
);
await t(
  "owner cannot edit tenant's request",
  updateDoc(doc(lord, "tenancies/a1"), { renewal: { choice: "leave" } }),
  false
);
// maintenance
const M = {
  uid: "ten",
  ownerUid: "lord",
  tenancyId: "a1",
  listingId: "l1",
  title: "Leaking tap",
  desc: "Kitchen",
  category: "Plumbing",
  priority: "Normal",
  status: "Open",
  updates: [],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
};
const m = await addDoc(collection(ten, "maintenance"), M);
await t(
  "maintenance accepts a JPEG data URL",
  addDoc(collection(ten, "maintenance"), { ...M, photo: "data:image/jpeg;base64,AAAA" })
);
await t(
  "maintenance rejects HTML data URLs",
  addDoc(collection(ten, "maintenance"), { ...M, photo: "data:text/html;base64,PHNjcmlwdD4=" }),
  false
);
await t(
  "user can store a PDF document",
  setDoc(doc(ten, "documents/lease-pdf"), {
    uid: "ten",
    name: "lease.pdf",
    size: 8,
    data: "data:application/pdf;base64,JVBERi0=",
  })
);
await t(
  "user cannot store an HTML document payload",
  setDoc(doc(ten, "documents/html-payload"), {
    uid: "ten",
    name: "payload.html",
    size: 8,
    data: "data:text/html;base64,PHNjcmlwdD4=",
  }),
  false
);
await t(
  "create maintenance as someone else denied",
  addDoc(collection(oth, "maintenance"), M),
  false
);
await t(
  "maintenance request must reference an actual tenancy",
  addDoc(collection(ten, "maintenance"), { ...M, tenancyId: "missing" }),
  false
);
await t(
  "maintenance cannot claim another tenancy owner",
  addDoc(collection(ten, "maintenance"), { ...M, ownerUid: "oth" }),
  false
);
await t("owner reads maintenance", getDoc(doc(lord, "maintenance", m.id)));
await t("stranger cannot read maintenance", getDoc(doc(oth, "maintenance", m.id)), false);
const U1 = [
  {
    uid: "lord",
    by: "owner",
    text: "Plumber coming Tuesday",
    status: "In progress",
    at: Date.now(),
  },
];
await t(
  "owner updates status with one entry",
  updateDoc(doc(lord, "maintenance", m.id), {
    status: "In progress",
    updates: U1,
    updatedAt: serverTimestamp(),
  })
);
await t(
  "cannot skip the entry",
  updateDoc(doc(lord, "maintenance", m.id), {
    status: "Resolved",
    updates: U1,
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "cannot sign as someone else",
  updateDoc(doc(lord, "maintenance", m.id), {
    status: "Resolved",
    updates: [...U1, { uid: "ten", text: "x", at: 1 }],
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "tenant confirms resolved",
  updateDoc(doc(ten, "maintenance", m.id), {
    status: "Resolved",
    updates: [
      ...U1,
      { uid: "ten", by: "tenant", text: "Fixed, thanks", status: "Resolved", at: Date.now() },
    ],
    updatedAt: serverTimestamp(),
  })
);
await t(
  "stranger cannot update",
  updateDoc(doc(oth, "maintenance", m.id), {
    status: "Open",
    updates: [...U1, { uid: "oth" }, { uid: "oth" }],
  }),
  false
);
// records
const R = {
  uid: "ten",
  ownerUid: "lord",
  tenancyId: "a1",
  listingId: "l1",
  kind: "Service charge",
  label: "Service charge 2026",
  amount: 350000,
  due: "2026-12-01",
  status: "Due",
  by: "owner",
  createdAt: serverTimestamp(),
};
await t("owner adds a charge for the tenant", addDoc(collection(lord, "records"), R));
await t("tenant adds own record", addDoc(collection(ten, "records"), { ...R, by: "tenant" }));
await t(
  "stranger cannot add record to a tenancy",
  addDoc(collection(oth, "records"), { ...R, uid: "oth", by: "tenant" }),
  false
);
await t(
  "owner cannot add for a different tenant",
  addDoc(collection(lord, "records"), { ...R, uid: "oth" }),
  false
);
const r = await addDoc(collection(lord, "records"), R);
await t(
  "tenant cannot mark rent as paid",
  updateDoc(doc(ten, "records", r.id), {
    status: "Paid",
    paidOn: "2026-10-01",
    updatedAt: serverTimestamp(),
  }),
  false
);
await t(
  "tenant may submit payment date without changing status",
  updateDoc(doc(ten, "records", r.id), { paidOn: "2026-10-01", updatedAt: serverTimestamp() })
);
await t(
  "owner can mark rent as paid",
  updateDoc(doc(lord, "records", r.id), {
    status: "Paid",
    confirmed: true,
    updatedAt: serverTimestamp(),
  })
);
await t(
  "tenant cannot change the owner confirmation",
  updateDoc(doc(ten, "records", r.id), { confirmed: false }),
  false
);
await t(
  "owner confirms",
  updateDoc(doc(lord, "records", r.id), { confirmed: true, updatedAt: serverTimestamp() })
);
await t(
  "tenant reads own records by query",
  getDocs(query(collection(ten, "records"), where("uid", "==", "ten")))
);
// notices
const N = {
  ownerUid: "lord",
  listingId: "l1",
  title: "Water tank cleaning",
  text: "Saturday",
  kind: "Notice",
  tenants: ["ten"],
  createdAt: serverTimestamp(),
};
const n = await addDoc(collection(lord, "notices"), N);
await t(
  "notice cannot claim a listing owned by another account",
  addDoc(collection(lord, "notices"), { ...N, ownerUid: "lord", listingId: "missing" }),
  false
);
await t(
  "renter cannot post a notice",
  addDoc(collection(ten, "notices"), { ...N, ownerUid: "ten" }),
  false
);
await t(
  "tenant reads notices addressed to them",
  getDocs(query(collection(ten, "notices"), where("tenants", "array-contains", "ten")))
);
await t("other tenant cannot read it", getDoc(doc(oth, "notices", n.id)), false);
await t("owner deletes notice", deleteDoc(doc(lord, "notices", n.id)));
await env.cleanup();
