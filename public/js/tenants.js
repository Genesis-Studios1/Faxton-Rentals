// The owner's side of My Home: maintenance requests, renewal and move-out replies, charges and property notices.
// Rendered inside the console (admin, owners, agencies and agents) with the shared list, drawer and dialog components.
import { db } from "./firebase.js";
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { $, esc, naira, icon, toast, friendlyErr } from "./ui.js";
import * as st from "./store.js";
import { apiConfigured } from "./api-client.js";
import { toTenancyAgreementViewModel } from "./api-tenancy-mapper.js";
const selectAll = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const safeDataImage = (v) =>
  typeof v === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)
    ? v
    : "";
const parse = (s) => {
  const d = new Date(String(s || "").slice(0, 10) + "T00:00:00");
  return isNaN(d) ? null : d;
};
const dshort = (d) =>
  d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const ago = (t) => {
  const s = typeof t === "number" ? t / 1000 : t?.seconds;
  if (!s) return "Just now";
  const d = Math.max(0, Date.now() / 1000 - s);
  return d < 60
    ? "Just now"
    : d < 3600
      ? Math.floor(d / 60) + " min ago"
      : d < 86400
        ? Math.floor(d / 3600) + " h ago"
        : new Date(s * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const sorted = (s) =>
  s.docs
    .map((d) => ({ ...d.data(), id: d.id }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
const watch = (col, admin, me, cb, onError) =>
  onSnapshot(
    admin ? collection(db, col) : query(collection(db, col), where("ownerUid", "==", me)),
    (s) => cb(sorted(s)),
    (error) => {
      if (onError) onError(error);
      else console.error(`[Faxton] Failed to watch ${col}.`, error);
      cb([]);
    }
  );
const TABS = [
  ["tenants", "Tenants"],
  ["maintenance", "Maintenance"],
  ["requests", "Renewals and move-outs"],
  ["charges", "Charges"],
  ["notices", "Notices"],
];
const fe = (e) => friendlyErr(e).replace(/\s*\([^)]*\)\s*$/, "");

export function tenantsPage(ctx, tab = "") {
  const me = ctx.S.user.uid,
    admin = ctx.S.isAdmin,
    staff = admin ? { admin: true, pending: 0 } : { role: ctx.S.role };
  if (!TABS.some((t) => t[0] === tab)) tab = admin ? "tenants" : "maintenance";
  const rf = icon("refresh", 18);
  return {
    title: "Tenants",
    ...staff,
    html: `<header class="ax-ph"><div class="ax-ph-t"><span class="ax-eyebrow">${admin ? "Activity" : "Rentals"}</span><h1>Tenants</h1><p class="ax-sub">View rental agreements and manage the requests, replies and notices for people living in your homes.</p></div><div class="ax-ph-a"><button type="button" class="ax-ib ax-refresh" data-ax="refresh" aria-label="Refresh">${rf}</button></div></header>
    <div class="ax-tabs" role="tablist" aria-label="Tenant pages" style="margin-bottom:12px">${TABS.map(([k, t]) => `<a role="tab" class="ax-tab" href="#/tenants/${k}" aria-selected="${k === tab}">${t}<b class="ax-tab-n" data-dot="${k}" hidden></b></a>`).join("")}</div><div id="tnBody"><div class="ax-card ax-tablecard" aria-hidden="true"><div class="ax-skrow"><i class="ax-skel" style="width:32px;height:32px;border-radius:8px"></i><i class="ax-skel" style="width:40%;height:12px"></i></div></div></div>`,
    async mount(root) {
      const AX = await import("./ax.js"),
        { createList } = await import("./ax-list.js");
      const {
        btn,
        chipFor,
        chip,
        avatar,
        fmt,
        dialog,
        confirm,
        dl,
        section,
        timeline,
        empty,
        changed,
        menu,
      } = AX;
      const D = { maint: [], tns: [], recs: [], notes: [] },
        body = $("#tnBody", root),
        nameOf = (id) => D.tns.find((t) => t.id === id)?.name || "Tenant";
      let list = null,
        alive = true;
      const have = { maint: false, tns: false, recs: false, notes: false };
      const prio = (p) =>
        chip(
          /urgent|high/i.test(p || "") ? "bad" : /low/i.test(p || "") ? "mute" : "info",
          p || "Normal"
        );
      const bad = (e) => toast(fe(e), { tone: "bad" });
      const chargeStatus = (r) =>
        r.status === "Paid"
          ? chip("ok", r.confirmed ? "Confirmed" : "Paid, to confirm")
          : chip("warn", "Due");
      const rowsFor = () =>
        ({
          tenants: D.tns,
          maintenance: D.maint,
          requests: D.tns.filter((t) => t.renewal || t.moveOut?.notice || t.moveOut?.refund),
          charges: D.recs,
          notices: D.notes,
        })[tab];

      // ---- maintenance ----
      const maintCfg = () => ({
        noun: "requests",
        label: "Maintenance requests",
        placeholder: "Search requests…",
        sort: { k: "age", dir: "desc" },
        tabs: [
          { k: "all", label: "All" },
          ...["Open", "In progress", "Resolved"].map((s) => ({
            k: s,
            label: s,
            test: (m) => m.status === s,
          })),
        ],
        defaultTab: (r) => (r.some((m) => m.status === "Open") ? "Open" : "all"),
        search: (m) => `${m.title} ${m.name || nameOf(m.tenancyId)} ${m.category} ${m.desc}`,
        cols: [
          {
            k: "req",
            label: "Request",
            role: "title",
            cell: (m) =>
              `<div class="ax-id"><span class="ax-tile sm">${AX.I("tool", 16)}</span><div><b>${esc(m.title)}</b><small>${esc(m.name || nameOf(m.tenancyId))}</small></div></div>`,
          },
          { k: "cat", label: "Category", pri: 2, cell: (m) => esc(m.category || "—") },
          { k: "prio", label: "Priority", pri: 2, cell: (m) => prio(m.priority) },
          {
            k: "status",
            label: "Status",
            role: "status",
            cell: (m) => chipFor("maintenance", m.status),
          },
          {
            k: "age",
            label: "Age",
            pri: 2,
            sort: (m) => AX.ms(m.createdAt),
            cell: (m) => ago(m.createdAt),
          },
        ],
        csv: {
          name: "faxton-maintenance",
          head: ["Request", "Tenant", "Category", "Priority", "Status", "Opened"],
          row: (m) => [
            m.title,
            m.name || nameOf(m.tenancyId),
            m.category,
            m.priority,
            m.status,
            fmt.date(m.createdAt),
          ],
        },
        drawer: (m) => ({
          title: m.title,
          sub: `${chipFor("maintenance", m.status)}${prio(m.priority)}`,
          body: `<p class="ax-p" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(m.desc || "")}</p>${safeDataImage(m.photo) ? `<img class="ax-hero" src="${esc(safeDataImage(m.photo))}" alt="Photo from the tenant" data-ph style="cursor:zoom-in;margin-bottom:12px">` : ""}${section(
            "Details",
            dl([
              ["Tenant", esc(m.name || nameOf(m.tenancyId))],
              ["Category", esc(m.category)],
              ["Opened", ago(m.createdAt)],
            ])
          )}${section("Updates", (m.updates || []).length ? timeline(m.updates.map((u) => ({ title: `${u.by === "owner" ? "You" : m.name || "Tenant"}${u.status && u.status !== "same" ? " · " + u.status : ""}`, text: u.text || "", meta: ago(u.at) }))) : `<span class="ax-muted">No updates yet.</span>`)}`,
          footer: `<div style="display:grid;gap:8px;width:100%"><div style="display:flex;gap:8px"><select class="ax-input" id="mhS" aria-label="Status" style="width:150px">${["Open", "In progress", "Resolved"].map((s) => `<option ${s === m.status ? "selected" : ""}>${s}</option>`).join("")}</select><input class="ax-input" id="mhT" maxlength="400" placeholder="Reply (optional)" aria-label="Reply"></div>${btn("Update tenant", { v: "primary", attrs: "id=mhGo" })}</div>`,
          mount: (el, b, f) => {
            const photo = safeDataImage(m.photo);
            if (photo)
              $("[data-ph]", el)?.addEventListener("click", () =>
                dialog({
                  title: "Photo",
                  size: "md",
                  body: `<img src="${esc(photo)}" alt="" style="max-width:100%;border-radius:10px">`,
                })
              );
            $("#mhGo", f).onclick = async (e) => {
              const status = $("#mhS", f).value,
                text = $("#mhT", f).value.trim();
              if (status === m.status && !text) return toast("Add a reply or change the status.");
              e.currentTarget.disabled = true;
              try {
                await updateDoc(doc(db, "maintenance", m.id), {
                  status,
                  updates: [
                    ...(m.updates || []),
                    {
                      uid: me,
                      by: "owner",
                      text,
                      status: status === m.status ? "same" : status,
                      at: Date.now(),
                    },
                  ],
                  updatedAt: serverTimestamp(),
                });
                toast("Tenant updated.");
              } catch (x) {
                bad(x);
                e.currentTarget.disabled = false;
              }
            };
          },
        }),
        empty: {
          icon: "tool",
          title: "No maintenance requests",
          hint: "When a tenant reports a problem it appears here.",
        },
      });

      // ---- renewals and move-outs ----
      const reqKind = (t) =>
        [
          t.renewal ? (t.renewal.choice === "renew" ? "Wants to renew" : "Plans to leave") : "",
          t.moveOut?.notice ? "Move-out notice" : "",
          t.moveOut?.refund ? "Refund requested" : "",
        ]
          .filter(Boolean)
          .join(" · ");
      const waiting = (t) =>
        (t.renewal && !t.reply?.renewal) ||
        (t.moveOut?.notice && !t.reply?.moveOut) ||
        (t.moveOut?.refund && !t.reply?.moveOut);
      const reqCfg = () => ({
        noun: "requests",
        label: "Renewals and move-outs",
        placeholder: "Search tenants…",
        sort: { k: "ends", dir: "asc" },
        tabs: [
          { k: "all", label: "All" },
          { k: "wait", label: "Waiting for you", test: waiting },
          { k: "done", label: "Replied", test: (t) => !waiting(t) },
        ],
        defaultTab: (r) => (r.some(waiting) ? "wait" : "all"),
        search: (t) => `${t.name} ${t.title} ${reqKind(t)}`,
        cols: [
          {
            k: "who",
            label: "Tenant",
            role: "title",
            cell: (t) =>
              `<div class="ax-id">${avatar(t.name, t.uid, 32)}<div><b>${esc(t.name || "Tenant")}</b><small>${esc(t.title || "")}</small></div></div>`,
          },
          { k: "req", label: "Request", cell: (t) => esc(reqKind(t)) },
          {
            k: "ends",
            label: "Lease ends",
            pri: 2,
            sort: (t) => t.endDate || "",
            cell: (t) => dshort(parse(t.endDate)),
          },
          {
            k: "status",
            label: "Status",
            role: "status",
            cell: (t) => (waiting(t) ? chip("warn", "Waiting for you") : chip("ok", "Replied")),
          },
        ],
        drawer: (t) => ({
          title: t.name || "Tenant",
          sub: `<span>${esc(t.title || "")}</span><span>Lease ends ${dshort(parse(t.endDate))}</span>`,
          body: `${t.renewal ? section(t.renewal.choice === "renew" ? "Wants to renew" : "Plans to leave", `<p class="ax-p">${ago(t.renewal.at)}${t.renewal.note ? ` · “${esc(t.renewal.note)}”` : ""}</p><label class="ax-lbl" for="rt1">Your reply</label><input class="ax-input" id="rt1" maxlength="300" value="${esc(t.reply?.renewal?.text || "")}"><label class="ax-lbl" for="rr1" style="margin-top:10px">New rent (₦, optional)</label><input class="ax-input" id="rr1" inputmode="numeric" value="${t.reply?.renewal?.rent || ""}"><div style="margin-top:10px">${btn("Send reply", { v: "primary", size: "sm", attrs: "data-rep=renewal" })}</div>`) : ""}
          ${t.moveOut?.notice ? section("Moving out", `<p class="ax-p"><b>${dshort(parse(t.moveOut.notice.date))}</b> · ${esc(t.moveOut.notice.reason || "")} · ${ago(t.moveOut.notice.at)}</p>`) : ""}${t.moveOut?.refund ? section("Caution refund", `<p class="ax-p">Refund of <b>${naira(t.deposit || 0)}</b> requested ${ago(t.moveOut.refund.at)}.</p>`) : ""}
          ${t.moveOut?.notice || t.moveOut?.refund ? section("Reply about the move-out or refund", `<input class="ax-input" id="rt2" maxlength="300" aria-label="Reply" value="${esc(t.reply?.moveOut?.text || "")}"><div style="margin-top:10px">${btn("Send reply", { v: "primary", size: "sm", attrs: "data-rep=moveOut" })}</div>`) : ""}`,
          mount: (el) =>
            selectAll("[data-rep]", el).forEach(
              (b) =>
                (b.onclick = async () => {
                  const k = b.dataset.rep,
                    text = $(k === "renewal" ? "#rt1" : "#rt2", el).value.trim();
                  if (!text) return toast("Write a reply first.");
                  const rent =
                    k === "renewal" ? +String($("#rr1", el).value).replace(/\D/g, "") || 0 : 0;
                  b.disabled = true;
                  try {
                    await updateDoc(doc(db, "tenancies", t.id), {
                      reply: {
                        ...(t.reply || {}),
                        [k]: { text, ...(rent ? { rent } : {}), at: Date.now() },
                      },
                      updatedAt: serverTimestamp(),
                    });
                    toast("Reply sent.");
                  } catch (x) {
                    bad(x);
                    b.disabled = false;
                  }
                })
            ),
        }),
        empty: {
          icon: "refresh",
          title: "Nothing waiting",
          hint: "Renewal, move-out and refund requests from tenants appear here.",
        },
      });

      // ---- charges ----
      const chargeCfg = () => ({
        noun: "charges",
        label: "Charges",
        placeholder: "Search charges…",
        sort: { k: "due", dir: "desc" },
        tabs: [
          { k: "all", label: "All" },
          { k: "Due", label: "Due", test: (r) => r.status !== "Paid" },
          { k: "confirm", label: "To confirm", test: (r) => r.status === "Paid" && !r.confirmed },
          { k: "Paid", label: "Paid", test: (r) => r.status === "Paid" && r.confirmed },
        ],
        search: (r) => `${nameOf(r.tenancyId)} ${r.label} ${r.kind}`,
        filterExtra: apiConfigured() ? "" : btn("Add a charge", {
          v: "primary",
          ic: "plus",
          attrs: `id=addCh ${D.tns.length ? "" : "disabled"}`,
        }),
        cols: [
          {
            k: "who",
            label: "Tenant",
            role: "title",
            cell: (r) =>
              `<div class="ax-id">${avatar(nameOf(r.tenancyId), r.uid, 28)}<b>${esc(nameOf(r.tenancyId))}</b></div>`,
          },
          {
            k: "item",
            label: "Item",
            cell: (r) =>
              `<b style="font-weight:600">${esc(r.label)}</b> <small class="ax-muted">${esc(r.kind || "")}</small>`,
          },
          {
            k: "due",
            label: "Due",
            pri: 2,
            sort: (r) => r.due || "",
            cell: (r) => (r.due ? dshort(parse(r.due)) : "—"),
          },
          {
            k: "amt",
            label: "Amount",
            align: "right",
            sort: (r) => +r.amount || 0,
            cell: (r) => `<span class="ax-money">${naira(r.amount)}</span>`,
          },
          { k: "status", label: "Status", role: "status", cell: chargeStatus },
        ],
        quick: (r) =>
          r.status === "Paid" && !r.confirmed
            ? btn("Confirm", { v: "soft", size: "xs", cls: "ax-qa", attrs: "data-qa=confirm" })
            : "",
        onQuick: (k, r) =>
          updateDoc(doc(db, "records", r.id), { confirmed: true, updatedAt: serverTimestamp() })
            .then(() => toast("Payment confirmed."))
            .catch(bad),
        menu: (r) => [
          ...(r.status === "Paid" && !r.confirmed
            ? [
                {
                  label: "Confirm payment",
                  icon: "check",
                  act: () =>
                    updateDoc(doc(db, "records", r.id), {
                      confirmed: true,
                      updatedAt: serverTimestamp(),
                    })
                      .then(() => toast("Payment confirmed."))
                      .catch(bad),
                },
              ]
            : []),
          ...(r.status === "Due" && r.by === "owner"
            ? [
                {
                  label: "Mark paid",
                  icon: "check",
                  act: () =>
                    updateDoc(doc(db, "records", r.id), {
                      status: "Paid",
                      paidOn: iso(new Date()),
                      confirmed: true,
                      updatedAt: serverTimestamp(),
                    })
                      .then(() => toast("Marked paid."))
                      .catch(bad),
                },
                { sep: 1 },
                {
                  label: "Delete charge",
                  icon: "trash",
                  tone: "bad",
                  act: async () => {
                    if (
                      await confirm({
                        title: "Delete this charge?",
                        body: "The tenant will no longer see it.",
                        confirmLabel: "Delete",
                        tone: "danger",
                        icon: "trash",
                      })
                    )
                      deleteDoc(doc(db, "records", r.id))
                        .then(() => toast("Charge deleted."))
                        .catch(bad);
                  },
                },
              ]
            : []),
        ],
        csv: {
          name: "faxton-charges",
          head: ["Tenant", "Item", "Due", "Amount", "Status"],
          row: (r) => [
            nameOf(r.tenancyId),
            r.label,
            r.due,
            r.amount,
            r.status === "Paid" ? (r.confirmed ? "Confirmed" : "Paid, to confirm") : "Due",
          ],
        },
        drawer: (r) => ({
          title: r.label,
          sub: chargeStatus(r),
          body: dl([
            ["Tenant", esc(nameOf(r.tenancyId))],
            ["Type", esc(r.kind || "")],
            ["Amount", `<b>${naira(r.amount)}</b>`],
            ["Due", r.due ? dshort(parse(r.due)) : ""],
            ["Paid on", r.paidOn ? dshort(parse(r.paidOn)) : ""],
          ]),
        }),
        empty: {
          icon: "wallet",
          title: D.tns.length ? "No charges yet" : "No tenants yet",
          hint: D.tns.length
            ? "Add the service charge or a utility bill for a tenant."
            : "Charges appear once a tenant has opened My Home.",
        },
      });

      // ---- notices ----
      const noteCfg = () => ({
        noun: "notices",
        label: "Notices",
        placeholder: "Search notices…",
        sort: { k: "date", dir: "desc" },
        search: (n) => `${n.title} ${n.text} ${n.kind}`,
        filterExtra: apiConfigured() ? "" : btn("New notice", {
          v: "primary",
          ic: "plus",
          attrs: `id=newNote ${D.tns.length ? "" : "disabled"}`,
        }),
        cols: [
          {
            k: "t",
            label: "Notice",
            role: "title",
            cell: (n) =>
              `<div class="ax-id"><span class="ax-tile sm">${AX.I("bell", 16)}</span><div><b>${esc(n.title)}</b><small>${esc(n.kind || "Notice")}</small></div></div>`,
          },
          {
            k: "aud",
            label: "Sent to",
            pri: 2,
            cell: (n) =>
              `${(n.tenants || []).length} tenant${(n.tenants || []).length === 1 ? "" : "s"}`,
          },
          {
            k: "date",
            label: "Date",
            sort: (n) => AX.ms(n.createdAt),
            cell: (n) => ago(n.createdAt),
          },
        ],
        menu: (n) => [
          {
            label: "Delete notice",
            icon: "trash",
            tone: "bad",
            act: async () => {
              if (
                await confirm({
                  title: "Delete this notice?",
                  body: "Tenants will no longer see it.",
                  confirmLabel: "Delete",
                  tone: "danger",
                  icon: "trash",
                })
              )
                deleteDoc(doc(db, "notices", n.id))
                  .then(() => toast("Notice deleted."))
                  .catch(bad);
            },
          },
        ],
        drawer: (n) => ({
          title: n.title,
          sub: `<span>${esc(n.kind || "Notice")}</span><span>${ago(n.createdAt)}</span>`,
          body: `<p class="ax-p" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(n.text)}</p><p class="ax-help">Sent to ${(n.tenants || []).length} tenant${(n.tenants || []).length === 1 ? "" : "s"}.</p>`,
        }),
        empty: {
          icon: "bell",
          title: D.tns.length ? "No notices yet" : "No tenants yet",
          hint: D.tns.length
            ? "Send tenants a notice about maintenance, visitors or house rules."
            : "Notices can be sent once a tenant has opened My Home.",
        },
      });

      function chargeDialog() {
        const d = dialog({
          title: "Add a charge",
          size: "sm",
          icon: "wallet",
          body: `<label class="ax-field"><span>Tenant</span><select class="ax-input" id="chT">${D.tns.map((t) => `<option value="${esc(t.id)}">${esc(t.name || "Tenant")} · ${esc(t.title)}</option>`).join("")}</select></label><label class="ax-field"><span>Type</span><select class="ax-input" id="chK">${["Service charge", "Rent", "Electricity", "Water", "Waste", "Other"].map((k) => `<option>${k}</option>`).join("")}</select></label><label class="ax-field"><span>Label</span><input class="ax-input" id="chL" maxlength="80" placeholder="e.g. Service charge 2026"></label><div class="ax-form" style="margin:0"><label class="ax-field"><span>Amount (₦)</span><input class="ax-input" id="chA" inputmode="numeric"></label><label class="ax-field"><span>Due date</span><input class="ax-input" id="chD" type="date" value="${iso(new Date())}"></label></div><p class="ax-err" id="chE" role="alert"></p>`,
          footer: `${btn("Cancel", { attrs: "data-x" })}${btn("Add charge", { v: "primary", attrs: "data-ok" })}`,
        });
        $("[data-ok]", d.el).onclick = async (e) => {
          const t = D.tns.find((x) => x.id === $("#chT", d.el).value),
            amt = +String($("#chA", d.el).value).replace(/\D/g, ""),
            err = $("#chE", d.el);
          if (!amt) return (err.textContent = "Enter the amount.");
          e.currentTarget.disabled = true;
          try {
            await addDoc(collection(db, "records"), {
              uid: t.uid,
              ownerUid: t.ownerUid || me,
              tenancyId: t.id,
              listingId: t.listingId,
              kind: $("#chK", d.el).value,
              label: $("#chL", d.el).value.trim() || $("#chK", d.el).value,
              amount: amt,
              due: $("#chD", d.el).value,
              status: "Due",
              by: "owner",
              createdAt: serverTimestamp(),
            });
            d.close();
            toast("Charge added. The tenant can see it.");
          } catch (x) {
            err.textContent = fe(x);
            e.currentTarget.disabled = false;
          }
        };
      }
      function noticeDialog() {
        const homes = [...new Map(D.tns.map((t) => [t.listingId, t.title])).entries()];
        const d = dialog({
          title: "New notice",
          size: "sm",
          icon: "bell",
          body: `<label class="ax-field"><span>Home</span><select class="ax-input" id="ntH">${homes.map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join("")}</select></label><label class="ax-field"><span>Type</span><select class="ax-input" id="ntK">${["Notice", "Maintenance", "Visitors", "Rules"].map((k) => `<option>${k}</option>`).join("")}</select></label><label class="ax-field"><span>Title</span><input class="ax-input" id="ntT" maxlength="120" placeholder="e.g. Water tank cleaning on Saturday"></label><label class="ax-field"><span>Message</span><textarea class="ax-input" id="ntM" rows="4" maxlength="1500"></textarea></label><p class="ax-err" id="ntE" role="alert"></p>`,
          footer: `${btn("Cancel", { attrs: "data-x" })}${btn("Send to tenants", { v: "primary", attrs: "data-ok" })}`,
        });
        $("[data-ok]", d.el).onclick = async (e) => {
          const id = $("#ntH", d.el).value,
            t = $("#ntT", d.el).value.trim(),
            x = $("#ntM", d.el).value.trim(),
            err = $("#ntE", d.el);
          if (t.length < 3 || x.length < 3) return (err.textContent = "Add a title and a message.");
          e.currentTarget.disabled = true;
          try {
            await addDoc(collection(db, "notices"), {
              ownerUid: me,
              listingId: id,
              title: t,
              text: x,
              kind: $("#ntK", d.el).value,
              tenants: D.tns.filter((n) => n.listingId === id).map((n) => n.uid),
              createdAt: serverTimestamp(),
            });
            d.close();
            toast("Notice sent.");
          } catch (y) {
            err.textContent = fe(y);
            e.currentTarget.disabled = false;
          }
        };
      }
      const tenantStatus = (t) => {
        const status = t.status || "executed";
        if (status === "executed") return chip("ok", "Executed");
        if (status === "awaiting_agreement") return chip("warn", "Agreement pending");
        if (status === "awaiting_signatures") return chip("warn", "Awaiting signatures");
        if (status === "draft") return chip("mute", "Draft");
        return chip("bad", status.replaceAll("_", " "));
      };
      const tenantCfg = () => ({
        noun: "tenancies",
        label: "Tenants",
        placeholder: "Search tenant or property…",
        sort: { k: "created", dir: "desc" },
        tabs: [
          { k: "all", label: "All" },
          { k: "executed", label: "Executed", test: (t) => (t.status || "executed") === "executed" },
          { k: "approved", label: "Agreement pending", test: (t) => t.status === "awaiting_agreement" },
          { k: "pending", label: "Awaiting signatures", test: (t) => t.status === "awaiting_signatures" },
          { k: "draft", label: "Draft", test: (t) => t.status === "draft" },
        ],
        search: (t) => `${t.name || ""} ${t.title || ""} ${t.area || ""} ${t.ownerName || ""} ${t.uid || ""}`,
        cols: [
          {
            k: "tenant",
            label: "Tenant",
            role: "title",
            cell: (t) => `<div class="ax-id">${avatar(t.name, t.uid, 32)}<div><b>${esc(t.name || "Tenant")}</b><small>${esc(t.email || t.uid || "")}</small></div></div>`,
          },
          {
            k: "property",
            label: "Property",
            cell: (t) => `<div><b>${esc(t.title || "Rental property")}</b><small>${esc(t.area || "Location unavailable")}</small></div>`,
          },
          { k: "rent", label: "Rent", cell: (t) => `${naira(t.rent)} / ${t.rentPeriod === "monthly" ? "month" : "year"}` },
          { k: "status", label: "Agreement", role: "status", cell: tenantStatus },
          { k: "start", label: "Move-in", cell: (t) => esc(dshort(parse(t.startDate))) },
          { k: "created", label: "Recorded", pri: 2, sort: (t) => AX.ms(t.createdAt), cell: (t) => ago(t.createdAt) },
        ],
        csv: {
          name: "faxton-tenants",
          head: ["Tenant", "Property", "Location", "Rent", "Agreement status", "Move-in", "Lease end"],
          row: (t) => [t.name, t.title, t.area, t.rent, t.status || "executed", t.startDate, t.endDate],
        },
        drawer: (t) => ({
          title: t.name || "Tenant",
          sub: tenantStatus(t),
          body: section("Tenancy details", dl([
            ["Property", esc(t.title || "Rental property")],
            ["Location", esc(t.area || "—")],
            ["Tenant", esc(t.name || "—")],
            ["Landlord", esc(t.ownerName || "—")],
            [t.rentPeriod === "monthly" ? "Monthly rent" : "Yearly rent", naira(t.rent)],
            ["Refundable deposit", naira(t.deposit)],
            ["Move-in", esc(dshort(parse(t.startDate)))],
            ["Lease end", esc(dshort(parse(t.endDate)))],
            ["Agreement", esc((t.status || "executed").replaceAll("_", " "))],
            ["Agreement reference", esc(t.agreementId || t.id)],
          ])),
        }),
        empty: {
          icon: "home",
          title: "No tenancy records yet",
          hint: "Executed rental agreements appear here once both parties have signed.",
        },
      });
      const cfgFor = {
        tenants: tenantCfg,
        maintenance: maintCfg,
        requests: reqCfg,
        charges: chargeCfg,
        notices: noteCfg,
      };
      function draw() {
        if (
          !alive ||
          !have.tns ||
          (tab === "maintenance" && !have.maint) ||
          (tab === "charges" && !have.recs) ||
          (tab === "notices" && !have.notes)
        )
          return;
        const dots = {
          maintenance: D.maint.filter((m) => m.status === "Open").length,
          requests: D.tns.filter(waiting).length,
        };
        selectAll("[data-dot]", root).forEach((b) => {
          const n = dots[b.dataset.dot] || 0;
          b.hidden = !n;
          b.textContent = n || "";
        });
        if (!list) {
          body.innerHTML = "";
          list = createList(body, { ...cfgFor[tab](), rows: rowsFor() });
          body.addEventListener("click", (e) => {
            if (e.target.closest("#addCh")) chargeDialog();
            else if (e.target.closest("#newNote")) noticeDialog();
          });
        } else {
          const a = $("#addCh", body),
            n = $("#newNote", body);
          if (a) a.disabled = apiConfigured() || !D.tns.length;
          if (n) n.disabled = apiConfigured() || !D.tns.length;
          list.setRows(rowsFor());
        }
      }
      const reportWatchError = (error) => {
        console.error("[Faxton] Tenant workspace data failed to load.", error);
        bad(error);
      };
      const un = [
        watch("maintenance", admin, me, (l) => {
          D.maint = l;
          have.maint = true;
          draw();
        }, reportWatchError),
        watch("records", admin, me, (l) => {
          D.recs = l;
          have.recs = true;
          draw();
        }, reportWatchError),
        watch("notices", admin, me, (l) => {
          D.notes = l;
          have.notes = true;
          draw();
        }, reportWatchError),
      ];
      if (apiConfigured()) {
        Promise.all([
          st.myTenancyAgreements(),
          st.ownerApplications(ctx.S.user).catch((error) => {
            console.warn("[Faxton] Agreement property details could not be enriched.", error);
            return [];
          }),
        ]).then(([rows, applications]) => {
          if (!alive) return;
          const byApplication = new Map(applications.map((application) => [application.id, application]));
          const agreements = rows.map(toTenancyAgreementViewModel).filter(Boolean).map((agreement) => {
            const application = byApplication.get(agreement.applicationId);
            const start = parse(agreement.moveInDate);
            const end = start ? new Date(start) : null;
            if (end) {
              end.setMonth(end.getMonth() + (agreement.leaseMonths || 12));
              end.setDate(end.getDate() - 1);
            }
            return {
              id: agreement.id,
              agreementId: agreement.id,
              applicationId: agreement.applicationId,
              uid: agreement.tenantUserId,
              ownerUid: agreement.landlordUserId,
              name: agreement.tenantName,
              ownerName: agreement.landlordName,
              title: agreement.propertyTitle || application?.title || "Rental property",
              area: application?.area || "",
              image: application?.image || "",
              listingId: application?.listingId || "",
              rent: agreement.rentAmount,
              rentPeriod: agreement.rentPeriod,
              deposit: agreement.depositAmount,
              currency: agreement.currency,
              startDate: agreement.moveInDate || "",
              endDate: end ? iso(end) : "",
              status: agreement.status,
              createdAt: agreement.executedAt || agreement.sentForSignatureAt || new Date().toISOString(),
            };
          });
          const agreementApplications = new Set(agreements.map((agreement) => agreement.applicationId));
          const approvedApplications = applications
            .filter((application) => application.status === "Approved" && !agreementApplications.has(application.id))
            .map((application) => ({
              id: `application-${application.id}`,
              applicationId: application.id,
              uid: application.uid,
              ownerUid: application.ownerUid || null,
              name: application.name || "Renter",
              ownerName: application.l?.agent?.name || "Property manager",
              title: application.title || "Rental property",
              area: application.area || application.l?.area || "",
              image: application.image || application.l?.thumb || "",
              listingId: application.listingId || "",
              rent: application.agreedRentAmount ?? application.rent ?? application.l?.price ?? 0,
              rentPeriod: application.rentPeriod || application.l?.pricePeriod || "yearly",
              deposit: application.l?.deposit || 0,
              currency: application.currency || "NGN",
              startDate: application.moveIn || "",
              endDate: "",
              status: "awaiting_agreement",
              createdAt: application.updatedAt || application.createdAt || new Date().toISOString(),
            }));
          D.tns = [...approvedApplications, ...agreements];
          have.tns = true;
          draw();
        }).catch((error) => {
          if (!alive) return;
          have.tns = true;
          reportWatchError(error);
          draw();
        });
      } else {
        un.push(watch("tenancies", admin, me, (l) => {
          D.tns = l;
          have.tns = true;
          draw();
        }, reportWatchError));
      }
      ctx.S.cleanups.push(() => {
        alive = false;
        un.forEach((f) => f && f());
      });
    },
  };
}
