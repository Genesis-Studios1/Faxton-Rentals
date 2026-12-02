// Make an offer: renters propose a yearly rent, owners accept, counter or decline, and the whole negotiation is kept.
import { db } from "./firebase.js";
import {
  collection,
  doc,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { $, $$, esc, naira, icon, toast, modal } from "./ui.js";
import { fxErr as friendlyErr, empty as fxEmpty } from "./fx.js";
import { moveIn } from "./area.js";
import { apiConfigured } from "./api-client.js";
import * as st from "./store.js";
import { toBackendOfferThread } from "./api-rental-mapper.js";
import { listBackendAdminRentalOffers } from "./api-rentals.js";

const FINAL = ["Accepted", "Declined", "Withdrawn", "Expired"];
export const isOpen = (o) => !FINAL.includes(o.status);
const pctOff = (ask, v) => Math.round(((ask - v) / ask) * 100);
const round10k = (n) => Math.round(n / 1e4) * 1e4;
const ago = (t) => {
  const s = t ? (typeof t === "number" ? t / 1000 : t.seconds) : 0;
  if (!s) return "Just now";
  const d = Math.max(0, Date.now() / 1000 - s);
  return d < 60
    ? "Just now"
    : d < 3600
      ? Math.floor(d / 60) + " min ago"
      : d < 86400
        ? Math.floor(d / 3600) + " h ago"
        : new Date(s * 1000).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
};
const digits = (v) => +String(v).replace(/\D/g, "") || 0;

// ---- data ----
const list = (s) =>
  s.docs
    .map((d) => ({ ...d.data(), id: d.id }))
    .sort(
      (a, b) =>
        (b.updatedAt?.seconds || b.createdAt?.seconds || 0) -
        (a.updatedAt?.seconds || a.createdAt?.seconds || 0)
    );
export const watchSent = (uid, cb) =>
  onSnapshot(
    query(collection(db, "offers"), where("uid", "==", uid)),
    (s) => cb(list(s)),
    () => cb([])
  );
export const watchReceived = (uid, cb) =>
  onSnapshot(
    query(collection(db, "offers"), where("ownerUid", "==", uid)),
    (s) => cb(list(s)),
    () => cb([])
  );
export const watchAll = (cb) =>
  onSnapshot(
    collection(db, "offers"),
    (s) => cb(list(s)),
    () => cb([])
  );
export async function getOffer(id) {
  try {
    const s = await getDoc(doc(db, "offers", id));
    return s.exists() ? { ...s.data(), id: s.id } : null;
  } catch {
    return null;
  }
}
export async function myOpenOffer(uid, listingId) {
  if (apiConfigured()) return null;
  try {
    return (
      list(await getDocs(query(collection(db, "offers"), where("uid", "==", uid)))).find(
        (o) => o.listingId === listingId && (isOpen(o) || o.status === "Accepted")
      ) || null
    );
  } catch {
    return null;
  }
}
const NOTICE_BODY = {
  "New rent offer": "A renter has sent you a rent offer. Open Offers to review it.",
  "New counter-offer": "There is a new counter-offer. Open Offers to review it.",
  "Offer accepted": "Your rent offer has been accepted.",
  "Offer declined": "Your rent offer has been declined.",
  "Offer withdrawn": "The renter has withdrawn the rent offer.",
};
const ping = (to, title, ref, eventNumber, actorUid) => {
  if (!to || !NOTICE_BODY[title] || !Number.isInteger(eventNumber) || eventNumber < 1 || !actorUid)
    return;
  const id = `offer_${ref}_${eventNumber}_${actorUid}`;
  // Firestore rules validate the event actor and expected ID; use a deterministic document so one event cannot be replayed.
  setDoc(doc(db, "notifications", id), {
    uid: to,
    read: false,
    kind: "offer",
    title,
    body: NOTICE_BODY[title],
    href: "/offers",
    ref,
    createdAt: serverTimestamp(),
  }).catch(() => {});
};

export async function sendOffer(user, l, amount, note) {
  const entry = {
    by: "renter",
    uid: user.uid,
    type: "offer",
    amount,
    note: note || "",
    at: Date.now(),
  };
  const ref = await addDoc(collection(db, "offers"), {
    uid: user.uid,
    name: user.displayName || user.email,
    ownerUid: l.ownerUid || null,
    ownerName: l.agent?.name || "Owner",
    listingId: l.id,
    title: l.title,
    area: l.area,
    image: l.thumb || l.images[0],
    listPrice: l.price,
    service: +l.service || 0,
    deposit: +l.deposit || 0,
    ...(l.agencyFee != null && l.agencyFee !== "" ? { agencyFee: +l.agencyFee } : {}),
    ...(l.legalFee != null && l.legalFee !== "" ? { legalFee: +l.legalFee } : {}),
    amount,
    status: "Pending",
    turn: "owner",
    history: [entry],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  ping(l.ownerUid, "New rent offer", ref.id, 1, user.uid);
  return ref.id;
}
// side: "renter" | "owner"; action: accept | counter | decline | withdraw
export async function respond(o, user, side, action, amount, note = "") {
  if (o?._backend) {
    const latest = o._latestOffer;
    if (!latest?.id) throw new Error("This offer is missing its backend reference.");
    if (action === "withdraw") return st.withdrawRentalOffer(latest.id);
    if (action === "accept") return st.respondRentalOffer(latest.id, "accept");
    if (action === "decline") return st.respondRentalOffer(latest.id, "reject", null, note);
    if (action === "counter")
      return st.respondRentalOffer(latest.id, "counter", {
        rentAmount: amount,
        currency: latest.currency,
        rentPeriod: latest.rentPeriod,
        depositAmount: Number(latest.depositAmount) || 0,
        leaseMonths: latest.leaseMonths ?? null,
        proposedMoveInDate: latest.proposedMoveInDate || null,
        message: note || null,
        expiresInHours: 72,
      });
    throw new Error("Unsupported offer action.");
  }
  const type = action,
    amt = action === "counter" ? amount : o.amount;
  const status =
    action === "accept"
      ? "Accepted"
      : action === "counter"
        ? side === "owner"
          ? "Countered"
          : "Pending"
        : side === "owner"
          ? "Declined"
          : "Withdrawn";
  const turn = action === "counter" ? (side === "owner" ? "renter" : "owner") : "";
  await updateDoc(doc(db, "offers", o.id), {
    status,
    amount: amt,
    turn,
    history: [...o.history, { by: side, uid: user.uid, type, amount: amt, note, at: Date.now() }],
    updatedAt: serverTimestamp(),
  });
  const to = side === "owner" ? o.uid : o.ownerUid,
    who = side === "owner" ? o.ownerName || "The owner" : o.name || "The renter";
  ping(
    to,
    {
      accept: "Offer accepted",
      counter: "New counter-offer",
      decline: "Offer declined",
      withdraw: "Offer withdrawn",
    }[action],
    o.id,
    (o.history?.length || 0) + 1,
    user.uid
  );
}

// ---- the offer dialog on a listing ----
export function offerDialog(ctx, l, done) {
  const ask = l.price,
    min = Math.round(ask * 0.5);
  const m =
    modal(`<div class="of-dlg"><h2>${icon("tag", 22)} Make an offer</h2><p class="muted">Offer a yearly rent. The owner can accept, counter or decline, and everything stays on record.</p>
    <div class="of-ask"><span>Asking rent</span><b>${naira(ask)} / year</b></div>
    <label class="rf-fl">Your offer (per year)<div class="of-in"><span>₦</span><input id="ofAmt" inputmode="numeric" autocomplete="off" placeholder="${Math.round(ask * 0.92).toLocaleString("en-NG")}" aria-label="Your offer per year"></div></label>
    <div class="of-chips">${[5, 8, 10, 15].map((p) => `<button type="button" data-p="${p}">${p}% off<small>${naira(round10k(ask * (1 - p / 100)))}</small></button>`).join("")}</div>
    <div class="of-sum" id="ofSum" aria-live="polite"></div>
    <label class="rf-fl">Message to the owner (optional)<textarea id="ofNote" rows="2" maxlength="300" placeholder="For example: I can pay the full year upfront."></textarea></label>
    <p class="rf-err" id="ofErr" role="alert"></p><div class="rf-dlg-act"><button class="btn" type="button" id="ofNo">Cancel</button><button class="btn primary" type="button" id="ofGo">Send offer ${icon("arrow", 18)}</button></div></div>`);
  const amt = $("#ofAmt", m.el);
  const sum = () => {
    const v = digits(amt.value),
      box = $("#ofSum", m.el);
    if (!v) {
      box.innerHTML = "";
      return;
    }
    const off = pctOff(ask, v),
      mi = moveIn(l, v),
      full = moveIn(l).total;
    box.innerHTML =
      v >= ask
        ? `<p class="of-warn">That’s not below the asking rent. You can simply apply at ${naira(ask)}.</p>`
        : `<div><span>You save</span><b>${naira(ask - v)} a year (${off}%)</b></div><div><span>Move-in cost at this rent</span><b>${naira(mi.total)}</b><small>instead of ${naira(full)}</small></div>${v < ask * 0.7 ? `<p class="of-warn">Offers more than 30% below the asking rent are rarely accepted.</p>` : ""}`;
  };
  amt.oninput = () => {
    const v = digits(amt.value);
    amt.value = v ? v.toLocaleString("en-NG") : "";
    sum();
  };
  $$("[data-p]", m.el).forEach(
    (b) =>
      (b.onclick = () => {
        amt.value = round10k(ask * (1 - +b.dataset.p / 100)).toLocaleString("en-NG");
        sum();
      })
  );
  $("#ofNo", m.el).onclick = m.close;
  $("#ofGo", m.el).onclick = async () => {
    const v = digits(amt.value),
      err = $("#ofErr", m.el);
    err.textContent = "";
    if (!v) return (err.textContent = "Enter the yearly rent you would like to offer.");
    if (v >= ask) return (err.textContent = "Your offer must be below the asking rent.");
    if (v < min)
      return (err.textContent = `Offers must be at least ${naira(min)} (half the asking rent).`);
    const b = $("#ofGo", m.el);
    b.disabled = true;
    try {
      const ex = await myOpenOffer(ctx.S.user.uid, l.id);
      if (ex && isOpen(ex)) {
        m.close();
        toast("You already have an offer on this home.");
        return ctx.go("#/offers");
      }
      await sendOffer(ctx.S.user, l, v, $("#ofNote", m.el).value.trim());
      m.close();
      toast("Offer sent. You’ll be notified when the owner replies.");
      done?.();
      ctx.go("#/offers");
    } catch (e) {
      err.textContent = friendlyErr(e);
      b.disabled = false;
    }
  };
  setTimeout(() => amt.focus(), 60);
}

// ---- counter dialog (either side) ----
function counterDialog(o, ctx, side, done) {
  const ask = o._backend ? Math.round(o.amount * 1.5) : o.listPrice,
    mid = round10k((o.amount + ask) / 2);
  const period =
    { daily: "day", weekly: "week", monthly: "month", yearly: "year" }[o.rentPeriod] || "year";
  const m =
    modal(`<div class="of-dlg"><h2>${icon("refresh", 22)} Counter-offer</h2><p class="muted">Current offer ${naira(o.amount)} · ${o._backend ? "counter range up to" : "asking"} ${naira(ask)}.</p>
    <label class="rf-fl">Your counter (per ${period})<div class="of-in"><span>₦</span><input id="coAmt" inputmode="numeric" autocomplete="off" value="${mid.toLocaleString("en-NG")}"></div></label>
    <label class="rf-fl">Message (optional)<textarea id="coNote" rows="2" maxlength="300"></textarea></label><p class="rf-err" id="coErr" role="alert"></p>
    <div class="rf-dlg-act"><button class="btn" type="button" id="coNo">Cancel</button><button class="btn primary" type="button" id="coGo">Send counter</button></div></div>`);
  const amt = $("#coAmt", m.el);
  amt.oninput = () => {
    const v = digits(amt.value);
    amt.value = v ? v.toLocaleString("en-NG") : "";
  };
  $("#coNo", m.el).onclick = m.close;
  $("#coGo", m.el).onclick = async () => {
    const v = digits(amt.value),
      err = $("#coErr", m.el);
    if (!v || v < ask * 0.5 || v > ask)
      return (err.textContent = `Enter an amount between ${naira(Math.round(ask * 0.5))} and ${naira(ask)}.`);
    if (v === o.amount)
      return (err.textContent = "That’s the same as the current offer. Choose Accept instead.");
    const b = $("#coGo", m.el);
    b.disabled = true;
    try {
      await respond(o, ctx.S.user, side, "counter", v, $("#coNote", m.el).value.trim());
      m.close();
      toast("Counter-offer sent.");
      done?.();
    } catch (e) {
      err.textContent = friendlyErr(e);
      b.disabled = false;
    }
  };
}

// ---- the Offers page ----
const STATUS_TONE = {
  Pending: "warn",
  Countered: "warn",
  Accepted: "",
  Declined: "bad",
  Withdrawn: "bad",
  Expired: "bad",
};
const label = (e, o, me) => {
  const who =
    e.uid === me ? "You" : e.by === "owner" ? o.ownerName || "The owner" : o.name || "The renter";
  return (
    {
      offer: `${who} offered`,
      counter: `${who} countered at`,
      accept: `${who} accepted`,
      decline: `${who} declined`,
      withdraw: `${who} withdrew the offer`,
      expire: `${who} offer expired`,
    }[e.type] || who
  );
};
function card(o, me, isAdmin) {
  const iRenter = o.uid === me,
    iOwner = !iRenter && (o._backend || o.ownerUid === me || (!o.ownerUid && isAdmin));
  const myTurn = (iOwner && o.turn === "owner") || (iRenter && o.turn === "renter");
  const off = pctOff(o.listPrice, o.amount);
  const period =
    { daily: "day", weekly: "week", monthly: "month", yearly: "year" }[o.rentPeriod] || "year";
  const state =
    o.status === "Accepted"
      ? `Agreed at ${naira(o.amount)} per ${period}.`
      : o.status === "Expired"
        ? "This offer expired."
        : o.status === "Declined"
          ? "The recipient declined this offer."
          : o.status === "Withdrawn"
            ? "The sender withdrew this offer."
            : myTurn
              ? "It’s your turn to respond."
              : o.turn === "owner"
                ? "Waiting for the listing manager to reply."
                : "Waiting for the renter to reply.";
  const acts = [];
  if (isOpen(o)) {
    if (o._backend) {
      const sender = o._latestOffer?.createdByUserId === me;
      if (myTurn)
        acts.push(
          '<button class="btn primary" data-a="accept">Accept ' +
            naira(o.amount) +
            '</button><button class="btn" data-a="counter">Counter</button><button class="btn red" data-a="decline">Decline</button>'
        );
      if (sender) acts.push('<button class="btn red-o" data-a="withdraw">Withdraw offer</button>');
    } else {
      if (iOwner && o.turn === "owner")
        acts.push(
          '<button class="btn primary" data-a="accept">Accept ' +
            naira(o.amount) +
            '</button><button class="btn" data-a="counter">Counter</button><button class="btn red" data-a="decline">Decline</button>'
        );
      if (iRenter && o.turn === "renter")
        acts.push(
          '<button class="btn primary" data-a="accept">Accept ' +
            naira(o.amount) +
            '</button><button class="btn" data-a="counter">Counter again</button><button class="btn red-o" data-a="withdraw">Withdraw</button>'
        );
      if (iRenter && o.turn === "owner")
        acts.push('<button class="btn red-o" data-a="withdraw">Withdraw offer</button>');
    }
  }
  if (iRenter && o._backend && o.status === "Accepted")
    acts.push(
      `<a class="btn primary" href="#/applications">View application ${icon("arrow", 18)}</a>`
    );
  if (iOwner && o._backend && o.status === "Accepted" && o.applicationId)
    acts.push('<button class="btn primary" type="button" data-a="agreement">Prepare tenancy agreement</button>');
  else if (iRenter && o.status === "Accepted")
    acts.push(
      `<a class="btn primary" href="#/apply/${esc(o.listingId)}?offer=${esc(o.id)}">Apply at ${naira(o.amount)} ${icon("arrow", 18)}</a>`
    );
  if (iRenter && o.status === "Declined")
    acts.push(`<a class="btn" href="#/home/${esc(o.listingId)}">View the home</a>`);
  const tone = o.status === "Accepted" ? "ok" : STATUS_TONE[o.status] === "bad" ? "bad" : "warn";
  return `<article class="of-card rf-card" data-id="${esc(o.id)}"><header><a href="#/home/${esc(o.listingId)}"><img src="${esc(o.image || "img/palm-court.webp")}" alt=""></a><div><h3><a href="#/home/${esc(o.listingId)}">${esc(o.title)}</a></h3><p class="rf-loc">${icon("pin", 14)} ${esc(o.area)}${iRenter ? "" : " · from " + esc(o.name || "a renter")}</p></div><span class="rf-pill ${tone}"><i></i>${esc(o.status)}</span></header>
    <div class="of-nums"><div><small>Asking rent</small><b>${naira(o.listPrice)}</b></div><div><small>${o.status === "Accepted" ? "Agreed rent" : "Latest offer"}</small><b>${naira(o.amount)}</b>${off > 0 ? `<em>${off}% off</em>` : ""}</div><div><small>Move-in cost</small><b>${naira(moveIn({ price: o.listPrice, service: o.service, deposit: o.deposit, agencyFee: o.agencyFee, legalFee: o.legalFee }, o.amount).total)}</b></div></div>
    <p class="of-state ${myTurn ? "me" : ""}">${icon(myTurn ? "bell" : o.status === "Accepted" ? "checkc" : "clock", 16)} ${state}</p>
    <ol class="rf-tl">${o.history.map((e) => `<li class="${e.type === "decline" || e.type === "withdraw" ? "bad" : "ok"}"><i>${icon(e.type === "decline" || e.type === "withdraw" ? "x" : "check", 12, 3.2)}</i><div><b>${esc(label(e, o, me))}${e.type === "offer" || e.type === "counter" || e.type === "accept" ? " " + naira(e.amount) : ""}</b>${e.note ? `<p>“${esc(e.note)}”</p>` : ""}</div><span>${ago(e.at)}</span></li>`).join("")}</ol>
    ${acts.length ? `<div class="of-act">${acts.join("")}</div>` : ""}</article>`;
}

async function backendOffersPage(ctx, rentalsNav) {
  const AX = await import("./ax.js");
  const me = ctx.S.user.uid,
    isAdmin = ctx.S.isAdmin;
  const ownerRole = ["landlord", "agency", "agent", "business"].includes(ctx.S.role);
  const manager = isAdmin || ownerRole;
  const html =
    '<div class="rf of-pg">' +
    (manager ? "" : rentalsNav("/offers")) +
    '<header class="rf-ph"><div><span class="rf-eyebrow">' +
    (manager ? "Rentals" : "My rentals") +
    '</span><h1 class="rf-h1">Rent offers</h1><p class="rf-sub">Offers and counter-offers linked to rental applications, with a complete negotiation history.</p></div></header>' +
    '<div class="rf-seg" id="ofTabs" role="tablist" style="margin-bottom:14px"></div><div id="ofList" class="of-list"><div class="rf-card">Loading offers…</div></div></div>';
  return {
    title: "Rent offers",
    ...(manager ? AX.staffFlags(ctx) : {}),
    html,
    mount(root) {
      let rows = [],
        tab = "all",
        busy = false;
      const host = $("#ofList", root);
      const refresh = async () => {
        if (busy) return;
        busy = true;
        host.innerHTML = '<div class="rf-card">Loading offers…</div>';
        try {
          if (isAdmin) {
            const offers = await listBackendAdminRentalOffers();
            const groups = new Map();
            for (const offer of offers) {
              let group = groups.get(offer.applicationId);
              if (!group) {
                const area = [offer.propertyCity, offer.propertyState].filter(Boolean).join(", ");
                const listing = {
                  id: offer.propertyId,
                  title: offer.propertyTitle || "Rental property",
                  price: Number(offer.propertyPriceAmount) || 0,
                  pricePeriod: offer.propertyPricePeriod || "yearly",
                  currency: offer.currency || "NGN",
                  area,
                  city: offer.propertyCity || "",
                  state: offer.propertyState || "",
                  ownerUid: offer.ownerUserId || "",
                  agent: { name: offer.ownerName || "Listing manager" },
                  images: [],
                };
                const application = {
                  id: offer.applicationId,
                  uid: offer.applicantUserId,
                  applicantUserId: offer.applicantUserId,
                  listingId: offer.propertyId,
                  title: offer.propertyTitle || "Rental property",
                  name: offer.applicantName || "Renter",
                  area,
                  rent: listing.price,
                  image: "",
                  createdAt: offer.submittedAt,
                };
                group = {
                  application,
                  listing,
                  profile: { name: offer.applicantName || "Renter" },
                  offers: [],
                };
                groups.set(offer.applicationId, group);
              }
              group.offers.push(offer);
            }
            rows = [...groups.values()]
              .map((group) =>
                toBackendOfferThread(
                  group.application,
                  group.offers,
                  group.listing,
                  group.profile,
                  ""
                )
              )
              .filter(Boolean);
          } else {
            const applications = await (manager
              ? st.ownerApplications(ctx.S.user)
              : st.myApplications(ctx.S.user));
            const threads = await Promise.all(
              applications.map(async (application) => {
                const offers = await st.listRentalOffers(application.id).catch(() => []);
                if (!offers.length) return null;
                const listing =
                  application.l ||
                  (await st.getListing(application.listingId).catch(() => null)) ||
                  {};
                const profile = manager
                  ? await st.getPublic(application.uid).catch(() => null)
                  : null;
                return toBackendOfferThread(application, offers, listing, profile || {}, me);
              })
            );
            rows = threads.filter(Boolean);
          }
          rows.sort(
            (a, b) =>
              Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)
          );
          draw();
        } catch (error) {
          host.innerHTML =
            '<div class="rf-card">' +
            esc(friendlyErr(error)) +
            ' <button class="btn" type="button" id="ofRetry">Try again</button></div>';
          $("#ofRetry", root)?.addEventListener("click", refresh);
        } finally {
          busy = false;
        }
      };
      const draw = () => {
        const tabs = [
          ["all", "All"],
          ["open", "Open"],
          ["closed", "Closed"],
        ];
        $("#ofTabs", root).innerHTML = tabs
          .map(
            ([key, label]) =>
              '<button type="button" role="tab" aria-selected="' +
              (tab === key) +
              '" class="' +
              (tab === key ? "on" : "") +
              '" data-backend-tab="' +
              key +
              '">' +
              label +
              " <b>" +
              rows.filter((o) => key === "all" || (key === "open" ? isOpen(o) : !isOpen(o)))
                .length +
              "</b></button>"
          )
          .join("");
        const current = rows.filter(
          (o) => tab === "all" || (tab === "open" ? isOpen(o) : !isOpen(o))
        );
        host.innerHTML = current.length
          ? current.map((o) => card(o, me, isAdmin)).join("")
          : '<div class="rf-card">' +
            fxEmpty({
              ic: "tag",
              title: "No offers yet",
              hint: manager
                ? "Offers can be sent after an application has been approved."
                : "A listing manager can send you proposed terms after reviewing your application.",
              action: manager
                ? ""
                : '<a class="btn primary" href="#/applications">View applications</a>',
            }) +
            "</div>";
        $("[data-backend-tab]", root).forEach(
          (button) =>
            (button.onclick = () => {
              tab = button.dataset.backendTab;
              draw();
            })
        );
        $(".of-card [data-a]", root).forEach(
          (button) =>
            (button.onclick = async () => {
              const offer = rows.find((o) => o.id === button.closest(".of-card")?.dataset.id);
              if (!offer || button.disabled) return;
              const action = button.dataset.a,
                side = offer.uid === me ? "renter" : "owner";
              if (action === "agreement") {
                if (!offer.applicationId || !isAdmin && !manager) {
                  toast("The accepted application is not available to this account.");
                  return;
                }
                button.disabled = true;
                try {
                  await st.createTenancyAgreement(offer.applicationId);
                  toast("Draft tenancy agreement prepared. Review it before sending for signatures.");
                  ctx.go("#/agreements");
                } catch (error) {
                  toast(friendlyErr(error));
                  button.disabled = false;
                }
                return;
              }
              if (action === "counter") return counterDialog(offer, ctx, side, refresh);
              if (action === "decline" || action === "withdraw") {
                const m = modal(
                  '<div class="of-dlg"><h2>' +
                    (action === "decline" ? "Decline this offer?" : "Withdraw your offer?") +
                    '</h2><p class="rf-dlg-p">This decision will be recorded in the negotiation history.</p><div class="rf-dlg-act"><button class="btn" type="button" id="ofCancel">Cancel</button><button class="btn red" type="button" id="ofConfirm">' +
                    (action === "decline" ? "Decline" : "Withdraw") +
                    "</button></div></div>"
                );
                $("#ofCancel", m.el).onclick = m.close;
                $("#ofConfirm", m.el).onclick = async () => {
                  m.close();
                  await run(offer, side, action, button);
                };
                return;
              }
              await run(offer, side, action, button);
            })
        );
      };
      const run = async (offer, side, action, button) => {
        button.disabled = true;
        try {
          await respond(offer, ctx.S.user, side, action, offer.amount);
          toast(
            { accept: "Offer accepted.", decline: "Offer declined.", withdraw: "Offer withdrawn." }[
              action
            ]
          );
          await refresh();
        } catch (error) {
          toast(friendlyErr(error));
          button.disabled = false;
        }
      };
      refresh();
      ctx.S.cleanups.push(() => {});
    },
  };
}
export function offersPage(ctx, rentalsNav) {
  if (apiConfigured()) return backendOffersPage(ctx, rentalsNav);
  const me = ctx.S.user.uid,
    isAdmin = ctx.S.isAdmin,
    ownerRole = ["landlord", "agency", "agent"].includes(ctx.S.role);
  if (isAdmin || ownerRole) return staffOffersPage(ctx);
  const staff = isAdmin ? { admin: true, pending: 0 } : ownerRole ? { role: ctx.S.role } : {};
  const html = `<div class="rf of-pg">${staff.admin || staff.role ? "" : rentalsNav("/offers")}<header class="rf-ph"><div><span class="rf-eyebrow">${isAdmin ? "Activity" : "My rentals"}</span><h1 class="rf-h1">Rent offers</h1><p class="rf-sub">${isAdmin ? "Every negotiation on the platform." : "Offers and counter-offers, with the full history of each."}</p></div></header>
    <div class="rf-seg" id="ofTabs" role="tablist" style="margin-bottom:14px"></div><div id="ofList" class="of-list"></div></div>`;
  return {
    title: "Rent offers",
    ...staff,
    html,
    mount(root) {
      let sent = [],
        recv = [],
        all = [],
        tab = isAdmin || ownerRole ? "recv" : "sent";
      const draw = () => {
        const recvList = isAdmin ? all : recv,
          mine = isAdmin ? [] : sent;
        const tabs = [
          ["recv", isAdmin ? "All offers" : "Received", recvList],
          ...(isAdmin ? [] : [["sent", "My offers", mine]]),
        ].filter(([k]) => k === "sent" || isAdmin || ownerRole || recv.length);
        if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
        $("#ofTabs", root).innerHTML =
          tabs.length > 1
            ? tabs
                .map(
                  ([k, t, l]) =>
                    `<button type="button" role="tab" aria-selected="${k === tab}" class="${k === tab ? "on" : ""}" data-t="${k}">${t} <b>${l.length}</b></button>`
                )
                .join("")
            : "";
        $("#ofTabs", root).hidden = tabs.length < 2;
        const cur = (tabs.find(([k]) => k === tab) || tabs[0])[2];
        $("#ofList", root).innerHTML = cur.length
          ? cur.map((o) => card(o, me, isAdmin)).join("")
          : `<div class="rf-card">${fxEmpty({ ic: "tag", title: "No offers yet", hint: tab === "sent" ? "Open a home and tap “Make an offer” to propose a rent. Offers can be up to half the asking rent." : "When a renter makes an offer on one of your homes, it appears here.", action: tab === "sent" ? `<a class="btn primary" href="#/search">Find a home</a>` : "" })}</div>`;
        $$("[data-t]", root).forEach(
          (b) =>
            (b.onclick = () => {
              tab = b.dataset.t;
              draw();
            })
        );
        $$(".of-card [data-a]", root).forEach(
          (b) =>
            (b.onclick = async () => {
              const o = [...sent, ...recv, ...all].find(
                (x) => x.id === b.closest(".of-card").dataset.id
              );
              if (!o) return;
              const side = o.uid === me ? "renter" : "owner",
                a = b.dataset.a;
              if (a === "counter") return counterDialog(o, ctx, side);
              if (a === "decline" || a === "withdraw") {
                const m = modal(
                  `<div class="of-dlg"><h2>${a === "decline" ? "Decline this offer?" : "Withdraw your offer?"}</h2><p class="rf-dlg-p">${a === "decline" ? "The renter will be told you declined." : "The owner will be told you withdrew it."}</p><div class="rf-dlg-act"><button class="btn" id="cfNo">Keep it</button><button class="btn red" id="cfYes">${a === "decline" ? "Decline" : "Withdraw"}</button></div></div>`
                );
                $("#cfNo", m.el).onclick = m.close;
                $("#cfYes", m.el).onclick = () => {
                  m.close();
                  run(o, side, a, b);
                };
                return;
              }
              run(o, side, a, b);
            })
        );
      };
      const run = async (o, side, a, b) => {
        b.disabled = true;
        try {
          await respond(o, ctx.S.user, side, a, o.amount);
          toast(
            { accept: "Offer accepted.", decline: "Offer declined.", withdraw: "Offer withdrawn." }[
              a
            ]
          );
        } catch (e) {
          toast(friendlyErr(e));
          b.disabled = false;
        }
      };
      const un = [];
      if (isAdmin)
        un.push(
          watchAll((l) => {
            all = l;
            draw();
          })
        );
      else {
        un.push(
          watchSent(me, (l) => {
            sent = l;
            draw();
          })
        );
        un.push(
          watchReceived(me, (l) => {
            recv = l;
            draw();
          })
        );
      }
      ctx.S.cleanups.push(() => un.forEach((f) => f && f()));
      draw();
    },
  };
}

// ---- the console version of the Offers page (admin, owners, agencies and agents) ----
async function staffOffersPage(ctx) {
  const AX = await import("./ax.js"),
    { createList } = await import("./ax-list.js");
  const {
    $,
    esc,
    I,
    btn,
    chipFor,
    chip,
    avatar,
    thumb,
    fmt,
    toast,
    dialog,
    confirm,
    dl,
    section,
    timeline,
    mini,
    empty,
    changed,
  } = AX;
  const me = ctx.S.user.uid,
    isAdmin = ctx.S.isAdmin,
    staff = AX.staffFlags(ctx),
    nf = (v) => fmt.naira(v);
  const off = (o) =>
    o.listPrice && o.amount ? Math.round(((o.listPrice - o.amount) / o.listPrice) * 100) : 0;
  const canAct = (o) =>
    isOpen(o) && o.turn === "owner" && (o.ownerUid === me || (!o.ownerUid && isAdmin));
  const who = (e, o) =>
    e.uid === me ? "You" : e.by === "owner" ? o.ownerName || "The owner" : o.name || "The renter";
  const verb = {
    offer: "offered",
    counter: "countered at",
    accept: "accepted",
    decline: "declined",
    withdraw: "withdrew the offer",
  };
  const html = `<header class="ax-ph"><div class="ax-ph-t"><span class="ax-eyebrow">${isAdmin ? "Activity" : "Rentals"}</span><h1>Offers</h1><p class="ax-sub">${isAdmin ? "Every rent negotiation on the platform, with its full history." : "Offers and counter-offers on your homes, with the full history of each."}</p></div><div class="ax-ph-a"><button type="button" class="ax-ib ax-refresh" data-ax="refresh" aria-label="Refresh">${I("refresh", 18)}</button></div></header><div id="ofl">${AX.skeleton.rows(6)}</div>`;
  const counter = (o, api) => {
    const ask = o.listPrice,
      mid = round10k((o.amount + ask) / 2);
    const d = dialog({
      title: "Counter-offer",
      size: "sm",
      icon: "refresh",
      body: `<p class="ax-p">Current offer ${nf(o.amount)}. Asking rent ${nf(ask)}.</p><label class="ax-lbl" for="coA">Your counter (per year)</label><input class="ax-input" id="coA" inputmode="numeric" autocomplete="off" value="${mid.toLocaleString("en-NG")}"><label class="ax-lbl" for="coN" style="margin-top:12px">Message (optional)</label><textarea class="ax-input" id="coN" rows="2" maxlength="300"></textarea><p class="ax-err" id="coE" role="alert"></p>`,
      footer: `${btn("Cancel", { attrs: "data-x" })}${btn("Send counter", { v: "primary", attrs: "data-ok" })}`,
    });
    const a = $("#coA", d.el);
    a.oninput = () => {
      const v = digits(a.value);
      a.value = v ? v.toLocaleString("en-NG") : "";
    };
    $("[data-ok]", d.el).onclick = async (e) => {
      const v = digits(a.value),
        err = $("#coE", d.el);
      if (!v || v < ask * 0.5 || v > ask)
        return (err.textContent = `Enter an amount between ${nf(Math.round(ask * 0.5))} and ${nf(ask)}.`);
      if (v === o.amount)
        return (err.textContent = "That’s the same as the current offer. Choose Accept instead.");
      e.currentTarget.disabled = true;
      try {
        await respond(o, ctx.S.user, "owner", "counter", v, $("#coN", d.el).value.trim());
        d.close();
        toast("Counter-offer sent.");
      } catch (x) {
        err.textContent = friendlyErr(x).replace(/\s*\([^)]*\)\s*$/, "");
        e.currentTarget.disabled = false;
      }
    };
  };
  const act = async (o, a) => {
    try {
      if (a === "counter") return counter(o);
      if (
        a === "decline" &&
        !(await confirm({
          title: "Decline this offer?",
          body: "The renter will be told you declined.",
          confirmLabel: "Decline",
          tone: "danger",
        }))
      )
        return;
      await respond(o, ctx.S.user, "owner", a, o.amount);
      toast({ accept: "Offer accepted.", decline: "Offer declined." }[a]);
    } catch (e) {
      toast(friendlyErr(e).replace(/\s*\([^)]*\)\s*$/, ""), { tone: "bad" });
    }
  };
  return {
    title: "Offers",
    ...staff,
    html,
    mount(root) {
      let list = null;
      const host = $("#ofl", root);
      const build = (rows) => {
        host.innerHTML = "";
        list = createList(host, {
          noun: "offers",
          label: "Offers",
          rows,
          placeholder: "Search property or renter…",
          sort: { k: "upd", dir: "desc" },
          tabs: [
            { k: "all", label: "All" },
            { k: "open", label: "Open", test: isOpen },
            { k: "Accepted", label: "Accepted", test: (o) => o.status === "Accepted" },
            {
              k: "closed",
              label: "Declined and withdrawn",
              test: (o) => ["Declined", "Withdrawn"].includes(o.status),
            },
          ],
          search: (o) => `${o.title} ${o.area} ${o.name} ${o.ownerName}`,
          cols: [
            {
              k: "prop",
              label: "Property",
              role: "title",
              cell: (o) =>
                `<div class="ax-id">${thumb(o.image, 32)}<div><b>${esc(o.title || "Home")}</b><small>${esc(o.area || "")}</small></div></div>`,
            },
            {
              k: "renter",
              label: "Renter",
              pri: 2,
              cell: (o) =>
                `<div class="ax-id">${avatar(o.name, o.uid, 28)}<b style="font-weight:500;color:var(--ax-text)">${esc(o.name || "Renter")}</b></div>`,
            },
            ...(isAdmin
              ? [{ k: "owner", label: "Owner", pri: 2, cell: (o) => esc(o.ownerName || "—") }]
              : []),
            {
              k: "ask",
              label: "Asking",
              align: "right",
              pri: 2,
              sort: (o) => +o.listPrice || 0,
              cell: (o) => `<span class="ax-money">${nf(o.listPrice)}</span>`,
            },
            {
              k: "latest",
              label: "Latest offer",
              align: "right",
              sort: (o) => +o.amount || 0,
              cell: (o) =>
                `<span class="ax-money">${nf(o.amount)}</span>${off(o) > 0 ? ` <small class="ax-muted">−${off(o)}% off asking</small>` : ""}`,
            },
            {
              k: "turn",
              label: "Turn",
              pri: 2,
              cell: (o) =>
                isOpen(o) ? (o.turn === "owner" ? "Waiting for owner" : "Waiting for renter") : "—",
            },
            {
              k: "status",
              label: "Status",
              role: "status",
              cell: (o) => chipFor("offer", o.status),
            },
            {
              k: "upd",
              label: "Updated",
              pri: 2,
              sort: (o) => AX.ms(o.updatedAt || o.createdAt),
              cell: (o) => fmt.rel(o.updatedAt || o.createdAt),
            },
          ],
          quick: (o) =>
            canAct(o)
              ? btn("Accept", { v: "soft", size: "xs", cls: "ax-qa", attrs: "data-qa=accept" })
              : "",
          onQuick: (k, o) => act(o, "accept"),
          csv: {
            name: "faxton-offers",
            head: ["Property", "Renter", "Owner", "Asking", "Latest offer", "Status", "Updated"],
            row: (o) => [
              o.title,
              o.name,
              o.ownerName,
              o.listPrice,
              o.amount,
              o.status,
              fmt.date(o.updatedAt || o.createdAt),
            ],
          },
          drawer: (o) => ({
            title: o.title || "Offer",
            sub: `${chipFor("offer", o.status)}<span>${esc(o.area || "")}</span>`,
            body: `<div class="ax-minis" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 16px">${[
              "Asking rent|" + nf(o.listPrice),
              (o.status === "Accepted" ? "Agreed rent" : "Latest offer") + "|" + nf(o.amount),
              "Move-in cost|" +
                nf(
                  moveIn(
                    {
                      price: o.listPrice,
                      service: o.service,
                      deposit: o.deposit,
                      agencyFee: o.agencyFee,
                      legalFee: o.legalFee,
                    },
                    o.amount
                  ).total
                ),
            ]
              .map((x) => {
                const [l, v] = x.split("|");
                return `<div class="ax-card" style="padding:10px"><span class="ax-eyebrow" style="font-size:10px">${l}</span><b class="num" style="font:700 15px var(--font-display);color:var(--ax-head)">${v}</b></div>`;
              })
              .join("")}</div>
          ${section(
            "People",
            dl([
              ["Renter", esc(o.name || "—")],
              ["Owner", esc(o.ownerName || "—")],
              [
                "Turn",
                isOpen(o)
                  ? o.turn === "owner"
                    ? "Waiting for the owner"
                    : "Waiting for the renter"
                  : "Closed",
              ],
            ])
          )}${section("History", timeline((o.history || []).map((e) => ({ title: `${who(e, o)} ${verb[e.type] || ""}${["offer", "counter", "accept"].includes(e.type) ? " " + nf(e.amount) : ""}`, text: e.note ? `“${e.note}”` : "", meta: ago(e.at) }))))}`,
            footer: canAct(o)
              ? `${btn("Accept " + nf(o.amount), { v: "primary", attrs: "data-a=accept" })}${btn("Counter", { attrs: "data-a=counter" })}${btn("Decline", { v: "danger", attrs: "data-a=decline" })}`
              : "",
            mount: (el, b, f) =>
              f
                .querySelectorAll("[data-a]")
                .forEach((x) => (x.onclick = () => act(o, x.dataset.a))),
          }),
          empty: {
            icon: "tag",
            title: "No offers yet",
            hint: isAdmin
              ? "Offers from renters appear here."
              : "When a renter makes an offer on one of your homes, it appears here.",
          },
        });
      };
      const un = isAdmin ? watchAll(upd) : watchReceived(me, upd);
      function upd(rows) {
        AX.data.invalidate("offers");
        if (!list) build(rows);
        else list.setRows(rows);
        AX.changed();
      }
      ctx.S.cleanups.push(() => {
        un && un();
      });
    },
  };
}
