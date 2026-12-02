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
  await setDoc(doc(d, "users/u2"), { role: "renter" });
  await setDoc(doc(d, "users/unverified"), { role: "renter" });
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
const verified = { email_verified: true };
const own = env.authenticatedContext("own", verified).firestore(),
  u2 = env.authenticatedContext("u2", verified).firestore(),
  adm = env.authenticatedContext("adm", verified).firestore(),
  unverified = env.authenticatedContext("unverified").firestore();
const call = (to) => ({
  convId: "",
  title: "",
  kind: "voice",
  status: "ringing",
  callerUid: "own",
  callerName: "O",
  callerPhoto: "",
  callerRole: "x",
  image: "",
  area: "",
  calleeUid: to,
  calleeName: "U2",
  members: ["own", to],
  createdAt: serverTimestamp(),
});
await t(
  "unverified user cannot initiate a call",
  addDoc(collection(unverified, "calls"), {
    ...call("u2"),
    callerUid: "unverified",
    members: ["unverified", "u2"],
  }),
  false
);
const r = await addDocSafe(own, call("u2"));
async function addDocSafe(db, d) {
  return addDoc(collection(db, "calls"), d);
}
await t("callee marks delivered", updateDoc(doc(u2, "calls", r.id), { delivered: true }));
await t(
  "caller can publish its own video source",
  updateDoc(doc(own, "calls", r.id), { videoCallerSource: "camera" })
);
await t(
  "caller can request a handoff from this device",
  updateDoc(doc(own, "calls", r.id), {
    handoffStatus: "requested",
    handoffByUid: "own",
    handoffFromDeviceId: "device-a",
    handoffFromRole: "caller",
    handoffRequestedAt: Date.now(),
  })
);
await t(
  "handoff cannot be accepted on the same device",
  updateDoc(doc(own, "calls", r.id), {
    handoffStatus: "accepted",
    handoffAcceptedByUid: "own",
    handoffAcceptedByDeviceId: "device-a",
    handoffAcceptedAt: Date.now(),
  }),
  false
);
await t(
  "other participant cannot accept the caller's device handoff",
  updateDoc(doc(u2, "calls", r.id), {
    handoffStatus: "accepted",
    handoffAcceptedByUid: "u2",
    handoffAcceptedByDeviceId: "device-c",
    handoffAcceptedAt: Date.now(),
  }),
  false
);
await t(
  "same account can accept its own device handoff",
  updateDoc(doc(own, "calls", r.id), {
    handoffStatus: "accepted",
    handoffAcceptedByUid: "own",
    handoffAcceptedByDeviceId: "device-b",
    handoffAcceptedAt: Date.now(),
    answer: null,
  })
);
await t(
  "callee can publish its own video source",
  updateDoc(doc(u2, "calls", r.id), { videoCalleeSource: "screen" })
);
await t(
  "caller cannot publish the callee video source",
  updateDoc(doc(own, "calls", r.id), { videoCalleeSource: "camera" }),
  false
);
await t(
  "callee cannot publish the caller video source",
  updateDoc(doc(u2, "calls", r.id), { videoCallerSource: "screen" }),
  false
);
await t(
  "caller cannot publish an unknown video source",
  updateDoc(doc(own, "calls", r.id), { videoCallerSource: "unknown" }),
  false
);
await t(
  "callee cannot set an unknown call status",
  updateDoc(doc(u2, "calls", r.id), { status: "admin" }),
  false
);
await t(
  "callee cannot send malformed SDP answer",
  updateDoc(doc(u2, "calls", r.id), { answer: { type: "offer", sdp: "x" } }),
  false
);
await t(
  "caller cannot set an unknown call status",
  updateDoc(doc(own, "calls", r.id), { status: "admin" }),
  false
);
await t(
  "caller cannot send malformed SDP offer",
  updateDoc(doc(own, "calls", r.id), { offer: { type: "answer", sdp: "x" } }),
  false
);
await t(
  "caller can add a bounded ICE candidate",
  addDoc(collection(own, "calls", r.id, "ice"), {
    from: "own",
    c: JSON.stringify({ candidate: "candidate:1 1 udp 1 192.0.2.1 1234 typ host" }),
  })
);
await t(
  "ICE candidate cannot contain extra fields",
  addDoc(collection(own, "calls", r.id, "ice"), { from: "own", c: "candidate", extra: "nope" }),
  false
);
await t(
  "ICE candidate payload is bounded",
  addDoc(collection(own, "calls", r.id, "ice"), { from: "own", c: "x".repeat(4001) }),
  false
);
await t(
  "callee cannot spoof ICE candidate sender",
  addDoc(collection(u2, "calls", r.id, "ice"), { from: "own", c: "candidate" }),
  false
);
await t(
  "callee cannot change other fields",
  updateDoc(doc(u2, "calls", r.id), { callerUid: "u2" }),
  false
);
await t(
  "callee cannot add a third party to call membership",
  updateDoc(doc(u2, "calls", r.id), { members: ["own", "u2", "adm"] }),
  false
);
await t(
  "callee cannot reassign the call to another user",
  updateDoc(doc(u2, "calls", r.id), { calleeUid: "adm" }),
  false
);
await t(
  "caller cannot add a third party to call membership",
  updateDoc(doc(own, "calls", r.id), { members: ["own", "u2", "adm"] }),
  false
);
await t(
  "u2 blocks own",
  setDoc(doc(u2, "blocks", "u2_own"), {
    blocker: "u2",
    blocked: "own",
    name: "O",
    at: serverTimestamp(),
  })
);
await t(
  "cannot forge a block as someone else",
  setDoc(doc(own, "blocks", "u2_zzz"), { blocker: "u2", blocked: "zzz", at: serverTimestamp() }),
  false
);
await t("blocked caller can read the block", getDoc(doc(own, "blocks", "u2_own")));
await t(
  "call to someone who blocked you is denied",
  addDoc(collection(own, "calls"), call("u2")),
  false
);
await t(
  "call to staff still allowed",
  addDoc(collection(own, "calls"), { ...call("staff"), members: ["own"] })
);
await t(
  "direct call cannot include an unrelated member",
  addDoc(collection(own, "calls"), { ...call("u2"), members: ["own", "u2", "adm"] }),
  false
);
const staffCall = await addDoc(collection(own, "calls"), { ...call("staff"), members: ["own"] });
await t(
  "ordinary user cannot claim a staff call",
  updateDoc(doc(u2, "calls", staffCall.id), {
    status: "active",
    answer: { type: "answer", sdp: "x" },
    answeredAt: Date.now(),
    calleeUid: "u2",
    members: ["own", "u2"],
  }),
  false
);
await t(
  "admin can claim a staff call and publish its camera state",
  updateDoc(doc(adm, "calls", staffCall.id), {
    status: "active",
    answer: { type: "answer", sdp: "x" },
    answeredAt: Date.now(),
    calleeUid: "adm",
    members: ["own", "adm"],
    videoCalleeSource: "camera",
  })
);
await t(
  "unrelated user cannot read the claimed staff call",
  getDoc(doc(u2, "calls", staffCall.id)),
  false
);
await t("u2 unblocks", deleteDoc(doc(u2, "blocks", "u2_own")));
await t("call allowed again", addDoc(collection(own, "calls"), call("u2")));
await t(
  "user files a report",
  addDoc(collection(u2, "reports"), {
    reporterUid: "u2",
    reporterName: "U",
    targetUid: "own",
    targetName: "O",
    convId: "c",
    reason: "Spam or scam",
    details: "x",
    status: "New",
    createdAt: serverTimestamp(),
  })
);
await t(
  "cannot report as someone else",
  addDoc(collection(u2, "reports"), { reporterUid: "own", reason: "x", details: "y" }),
  false
);
await t("user cannot read reports", getDoc(doc(u2, "reports", "nope")), false);
await t("admin reads reports", getDoc(doc(adm, "reports", "nope")));
await env.cleanup();
