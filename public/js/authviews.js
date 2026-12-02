// Account setup, sign up / log in and forgot password. One responsive layout for phones and desktops.
// Styling lives in css/auth.css (classes au-* and obp-*). Behaviour that other code relies on is kept:
// ids #f #err #email #password #name #terms #remember #forgot #google #avBtn #avFile, [data-role] tabs, the signupDraft in sessionStorage.
import { $, esc, icon, logoMark } from "./ui.js";
import { GOOGLE, EMAIL_RE, authErr, strength, fieldHtml, fieldError } from "./authkit.js";
import {
  ROLE_INFO,
  detailsFields,
  residenceFields,
  checkDetails,
  verifyPopup,
  resizePhoto,
  askResidence,
  mountResidence,
} from "./onboard.js";
import { saveProfile } from "./store.js";
import { locFields, mountLoc, resFields } from "./loc.js";
import { apiConfigured } from "./api-client.js";
import { submitBackendOnboarding } from "./api-onboarding.js";
import { isAtLeast18 } from "./age.js";
import { toBackendOnboardingPayload } from "./api-onboarding-mapper.js";
const selectAll = (selector, root = document) => [...root.querySelectorAll(selector)];
const logoLink = (cls = "", href = "#/") =>
  `<a class="${cls}" href="${href}" aria-label="Faxton Rentals">${logoMark()}<span class="logo-word"><b>Faxton</b> Rentals</span></a>`;

const ROLES = ["renter", "landlord", "agency", "agent"];
const ROLE_ICON = { renter: "search", landlord: "home", agency: "building", agent: "handshake" };
const SIGNIN_BLURB = {
  renter: "Find homes, book viewings and manage your rentals.",
  landlord: "Manage your listings, viewings and tenants.",
  agency: "Manage your business, services and property listings.",
  agent: "Follow up leads, clients and your listings.",
};
const safeGet = (k, s = sessionStorage) => {
  try {
    return s.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k, v, s = sessionStorage) => {
  try {
    s.setItem(k, v);
  } catch {}
};
// ---------- sign up / log in ----------
export function authPage(ctx, mode) {
  const login = mode === "login",
    next = ctx.q.next || "/";
  const draft = (() => {
    try {
      return JSON.parse(safeGet("signupDraft") || "null") || {};
    } catch {
      return {};
    }
  })();
  let role = ROLES.includes(ctx.q.role)
    ? ctx.q.role
    : ROLES.includes(login ? safeGet("loginRole") : draft.role)
      ? login
        ? safeGet("loginRole")
        : draft.role
      : "renter";
  const remembered = safeGet("rememberMe", localStorage) !== "0";
  const tabs = ROLES.map(
    (r) =>
      `<button type="button" role="tab" id="rt-${r}" class="au-tab" data-role="${r}" aria-selected="${r === role}" aria-controls="roleInfo" tabindex="${r === role ? 0 : -1}">${ROLE_INFO[r].name}</button>`
  ).join("");
  const photoRow = `<div class="au-photo-row" id="avRow"><button type="button" id="avBtn" class="au-av" aria-label="Add a profile photo">${icon("camera", 24, 1.5)}</button>
      <input type="file" id="avFile" accept="image/*" hidden><input type="file" id="avCam" accept="image/*" capture="user" hidden>
      <div class="au-av-txt"><b>Profile photo <span class="au-opt">(optional)</span></b><small id="avHint">A clear face helps agents and owners trust you.</small>
        <span class="au-av-act"><button type="button" class="au-link" id="avPick">Choose photo</button><button type="button" class="au-link au-selfie" id="avSelfie">Take a selfie</button><button type="button" class="au-link au-danger" id="avRm" hidden>Remove</button></span>
        <small class="au-fe" id="avErr" role="alert" hidden></small></div></div>`;
  const pwField = login
    ? fieldHtml("password", "Password", {
        ic: "lock",
        type: "password",
        ph: "Enter your password",
        eye: true,
        attrs:
          'autocomplete="current-password" enterkeyhint="go" autocapitalize="none" spellcheck="false"',
      })
    : fieldHtml("password", "Password", {
        ic: "lock",
        type: "password",
        ph: "Create a password",
        eye: true,
        attrs:
          'autocomplete="new-password" minlength="8" enterkeyhint="next" autocapitalize="none" spellcheck="false"',
        hint: "Use at least 8 characters.",
      });
  const strengthUi = login
    ? ""
    : `<div class="au-meter" id="meter"><div class="au-mbars" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="au-mlabel" id="mlabel" role="status"></span></div>
      <ul class="au-req" id="req" aria-label="Password tips"><li data-k="len">8 or more characters</li><li data-k="num">A number or symbol</li><li data-k="mix">Upper and lower case</li></ul>`;
  const body = login
    ? `${fieldHtml("email", "Email address", { ic: "mail", type: "email", ph: "Enter your email address", attrs: 'autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next"' })}
      <div class="au-pw">${pwField}<p class="au-caps" id="caps" hidden>${icon("info", 16, 1.8)} Caps Lock is on</p></div>
      <div class="au-row"><label class="au-chk"><input type="checkbox" id="remember" ${remembered ? "checked" : ""}><span>Remember me</span></label><a href="#" id="forgot" class="au-link">Forgot password?</a></div>`
    : `${photoRow}
      ${fieldHtml("name", "Full name", { ic: "user", ph: "Your full name", attrs: 'autocomplete="name" autocapitalize="words" enterkeyhint="next" maxlength="80"' })}
      ${fieldHtml("email", "Email address", { ic: "mail", type: "email", ph: "you@example.com", attrs: 'autocomplete="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next"' })}
      ${fieldHtml("dateOfBirth", "Date of birth", { ic: "calendar", type: "date", attrs: 'required autocomplete="bday"' })}
      <p class="au-fine">You must be at least 18 years old to create a Faxton Rentals account.</p>
      <div class="au-pw">${pwField}<p class="au-caps" id="caps" hidden>${icon("info", 16, 1.8)} Caps Lock is on</p>${strengthUi}</div>
      <div class="au-f au-terms" data-f="terms"><label class="au-chk"><input type="checkbox" id="terms" aria-describedby="terms-e"><span>I agree to the <a class="au-link" href="#/terms">Terms</a> and <a class="au-link" href="#/privacy">Privacy Policy</a></span></label><p class="au-fe" id="terms-e" hidden></p></div>`;
  const html = `<div class="au au-${mode}">
    <aside class="au-photo"><img src="img/${login ? "login-hero" : "signup-hero"}.webp" alt="" decoding="async">${logoLink("au-logo")}
      <p class="au-cap">${login ? "A fresh start<br>begins here." : "Make room for<br>what comes next."}</p></aside>
    <main class="au-panel"><div class="au-col">
      <h1>${login ? "Welcome back" : "Find your place with Faxton"}</h1><p class="au-sub">${login ? "Sign in to find your next home." : "Create an account to get started."}</p>
      <form id="f" novalidate aria-busy="false">
        <p class="au-as" id="roleLbl">${login ? "Sign in as" : "I am a…"}</p>
        <div class="au-roles" role="tablist" aria-labelledby="roleLbl" id="roles">${tabs}</div>
        <div class="au-rolebox" id="roleInfo" role="tabpanel" aria-live="polite" aria-labelledby="rt-${role}"></div>
        <div class="au-fields">${body}</div>
        <div class="au-alert" id="err" role="alert" aria-live="assertive" data-default=""></div>
        <button class="au-btn primary" type="submit" id="submit"><span class="au-bl">${login ? "Sign in" : "Create account"}</span>${icon("arrow", 20, 1.9)}</button>
        <div class="au-or"><span>or</span></div>
        <button type="button" id="google" class="au-btn ghost">${GOOGLE}<span class="au-bl">Continue with Google</span></button>
        ${login ? "" : `<p class="au-fine">By continuing with Google you agree to our <a class="au-link" href="#/terms">Terms</a> and <a class="au-link" href="#/privacy">Privacy Policy</a>.</p>`}
      </form>
      <p class="au-foot">${login ? `New to Faxton Rentals? <a class="au-link" href="#/signup">Create an account ${icon("arrow", 16, 1.9)}</a>` : `Already have an account? <a class="au-link" href="#/login">Sign in</a>`}</p>
    </div></main></div>`;

  return {
    full: true,
    title: login ? "Sign in" : "Create account",
    html,
    mount(root) {
      const form = $("#f", root),
        err = $("#err", root),
        submit = $("#submit", root),
        google = $("#google", root);
      let photo = null,
        busy = false,
        fails = 0,
        lockTimer = 0,
        pendingLock = false;
      const store = {}; // typed agency / agent details, kept per account type so switching tabs never loses them
      // ----- the message line -----
      const say = (m, o = {}) => {
        err.className = "au-alert" + (m ? " bad" : "");
        if (m) {
          err.innerHTML = `<span class="au-ai">${icon("info", 18, 1.8)}</span><span class="au-am"><span>${esc(m)}</span>${o.act ? ` <a class="au-link" href="${esc(o.act.href)}">${esc(o.act.label)}</a>` : ""}${o.tech ? `<details class="au-tech"><summary>Details for support</summary><code>${esc(o.tech)}</code></details>` : ""}</span>`;
        } else if (err.dataset.default) {
          err.className = "au-alert note";
          err.innerHTML = `<span class="au-ai">${icon("info", 18, 1.8)}</span><span class="au-am">${esc(err.dataset.default)}</span>`;
        } else err.innerHTML = "";
      };
      const sayErr = (e) => {
        const r = authErr(e);
        say(r.msg, r);
      };
      if (ctx.S.deleteNote)
        err.dataset.default = "For your security, sign in again to finish deleting your account.";
      else if (login && ctx.q.next) err.dataset.default = "Please sign in to continue.";
      if (ctx.S.bannedNote) sayErr({ code: "app/banned" });
      else say("");

      // ----- account type tabs -----
      const info = $("#roleInfo", root),
        xtra = $("#xtra", root);
      const gatherDetails = () => {
        const o = {};
        selectAll("#xtraBody input, #xtraBody select", root).forEach((i) => (o[i.id] = i.value));
        return o;
      };
      const paintRole = (restore) => {
        const R = ROLE_INFO[role],
          asks = !login && R.ask.length;
        info.innerHTML = `<span class="au-ri">${icon(ROLE_ICON[role], 22, 1.6)}</span><div><b>${R.name}</b><p>${login ? SIGNIN_BLURB[role] : R.blurb}</p>${!login ? (asks ? `<p class="au-ask"><span>After signup, we’ll ask for:</span> ${R.ask.map((a) => `<em>${a}</em>`).join("")}<em class="more">${R.more}</em></p>` : `<p class="au-ask none">${icon("check", 14, 2.4)} A few quick setup questions follow signup.</p>`) : ""}</div>`;
        if (login) return;
        if (xtra) {
          xtra.hidden = true;
          xtra.open = false;
          const xb = $("#xtraBody", root);
          if (xb) xb.innerHTML = "";
        }
      };
      const setRole = (r, { focus = false, silent = false } = {}) => {
        if (!login && xtra && !xtra.hidden) store[role] = gatherDetails();
        role = r;
        selectAll("[data-role]", root).forEach((b) => {
          const on = b.dataset.role === r;
          b.setAttribute("aria-selected", on);
          b.tabIndex = on ? 0 : -1;
          if (on && focus) b.focus();
        });
        info.setAttribute("aria-labelledby", "rt-" + r);
        paintRole(store[r]);
        if (!silent) {
          if (login) safeSet("loginRole", r);
          else keep();
        }
        if (!login) selectAll("#xtraBody input", root).forEach(bindField);
      };
      selectAll("[data-role]", root).forEach((b) => (b.onclick = () => setRole(b.dataset.role)));
      $("#roles", root).addEventListener("keydown", (e) => {
        const i = ROLES.indexOf(role),
          k = e.key;
        let j = -1;
        if (k === "ArrowRight" || k === "ArrowDown") j = (i + 1) % ROLES.length;
        else if (k === "ArrowLeft" || k === "ArrowUp") j = (i + ROLES.length - 1) % ROLES.length;
        else if (k === "Home") j = 0;
        else if (k === "End") j = ROLES.length - 1;
        if (j < 0) return;
        e.preventDefault();
        setRole(ROLES[j], { focus: true });
      });

      // ----- remembering what was typed (never the password) -----
      const LOC = null;
      const resNow = () => {
        const country = $("#country", root).value,
          state = $("#state", root).value,
          city = $("#city", root).value.trim();
        return { country, state, city, lga: country === "Nigeria" ? city : "" };
      };
      const pickRes = (d) => ({
        country: d.country,
        state: d.state || "",
        city: d.city,
        lga: d.lga || "",
      });
      const keep = () => {
        if (login) return;
        const v = (id) => $("#" + id, root)?.value || "";
        if (xtra && !xtra.hidden) store[role] = gatherDetails();
        safeSet(
          "signupDraft",
          JSON.stringify({
            name: v("name"),
            email: v("email"),
            dateOfBirth: v("dateOfBirth"),
            role,
            terms: !!$("#terms", root)?.checked,
            country: v("country"),
            state: v("state"),
            city: v("city"),
            photo: photo || undefined,
            d: store,
          })
        );
      };
      let keepT = 0;
      const keepSoon = () => {
        clearTimeout(keepT);
        keepT = setTimeout(keep, 120);
      };

      // ----- inline validation -----
      const rules = {
        name: (v) => (v.trim().length < 2 ? "Enter your full name." : ""),
        dateOfBirth: (v) =>
          !v
            ? "Enter your date of birth."
            : !isAtLeast18(v)
              ? "You must be at least 18 years old to create an account."
              : "",
        email: (v) =>
          !v.trim()
            ? "Enter your email address."
            : !EMAIL_RE.test(v.trim())
              ? "That email address doesn’t look right. Check it for typos."
              : "",
        password: (v) =>
          login
            ? v
              ? ""
              : "Enter your password."
            : v.length < 8
              ? "Use at least 8 characters."
              : strength(v, { email: $("#email", root)?.value }).weak
                ? "That password is too easy to guess. Try mixing words and numbers."
                : "",
        state: (v) => (!v && $("#country", root)?.value === "Nigeria" ? "Choose your state." : ""),
        city: (v) =>
          v.trim().length < 2
            ? $("#country", root)?.value === "Nigeria"
              ? "Choose your local government area (LGA)."
              : "Enter your city or district."
            : "",
        country: (v) => (v ? "" : "Choose your country."),
      };
      const one = (id) => {
        const i = $("#" + id, root);
        if (!i) return "";
        const m = rules[id] ? rules[id](i.value) : "";
        fieldError(root, id, m);
        return m;
      };
      const bindField = (i) => {
        i.addEventListener("blur", () => {
          if (i.value || i.dataset.touched) {
            i.dataset.touched = "1";
            if (rules[i.id]) one(i.id);
            else if (!login && $("#xtraBody", root)?.contains(i)) detailOne(i.id);
          }
        });
        i.addEventListener("input", () => {
          if (i.closest(".au-f")?.classList.contains("bad")) {
            if (rules[i.id]) one(i.id);
            else fieldError(root, i.id, "");
          }
          say("");
        });
      };
      const DK = [
        "business",
        "cac",
        "supportEmail",
        "phone",
        "address",
        "registrar",
        "position",
        "opened",
        "dob",
        "website",
        "experience",
        "licence",
        "company",
        "areas",
      ];
      const rawDetails = () => {
        const raw = {};
        DK.forEach((k) => (raw[k] = $("#" + k, root)?.value ?? ""));
        raw.country = $("#country", root)?.value || "";
        raw.state = $("#state", root)?.value || (raw.country === "Nigeria" ? "ok" : "");
        raw.city = $("#city", root)?.value.trim().length >= 2 ? $("#city", root).value : "ok";
        return raw;
      };
      const detailOne = (id) => {
        const r = checkDetails(role, rawDetails());
        fieldError(root, id, r.all?.[id] || "");
      };
      selectAll(".au-fields input, .au-fields select", root).forEach(bindField);
      form.addEventListener("input", keepSoon);
      form.addEventListener("change", keepSoon);
      addEventListener("pagehide", keep);
      selectAll("a.au-link[href='#/terms'], a.au-link[href='#/privacy']", root).forEach((a) =>
        a.addEventListener("click", keep)
      );

      // ----- password: show/hide, caps lock, strength -----
      selectAll("[data-eye]", root).forEach(
        (b) =>
          (b.onclick = () => {
            const i = $("#" + b.dataset.eye, root),
              show = i.type === "password";
            i.type = show ? "text" : "password";
            b.setAttribute("aria-pressed", show);
            b.setAttribute("aria-label", show ? "Hide password" : "Show password");
            b.innerHTML = icon(show ? "eyeo" : "eye", 20, 1.6);
          })
      );
      const pw = $("#password", root),
        caps = $("#caps", root);
      const capsCheck = (e) => {
        if (e.getModifierState) caps.hidden = !e.getModifierState("CapsLock");
      };
      pw.addEventListener("keydown", capsCheck);
      pw.addEventListener("keyup", capsCheck);
      pw.addEventListener("blur", () => (caps.hidden = true));
      if (!login) {
        const meter = $("#meter", root),
          label = $("#mlabel", root),
          req = $("#req", root),
          hint = $("#password-h", root);
        const paintStrength = () => {
          const s = strength(pw.value, { email: $("#email", root).value });
          meter.dataset.s = s.score;
          label.textContent = s.label ? `Password strength: ${s.label}` : "";
          selectAll("li", req).forEach((li) => li.classList.toggle("ok", !!s.checks[li.dataset.k]));
          req.classList.toggle("on", !!pw.value);
          hint.hidden = !!pw.value;
        };
        pw.addEventListener("input", paintStrength);
        $("#email", root).addEventListener("input", () => pw.value && paintStrength());
        paintStrength();
      }

      // ----- profile photo (sign up only) -----
      const av = $("#avBtn", root);
      if (av) {
        const file = $("#avFile", root),
          cam = $("#avCam", root),
          rm = $("#avRm", root),
          hint = $("#avHint", root),
          aerr = $("#avErr", root);
        const paintPhoto = () => {
          const photoSrc =
            typeof photo === "string" &&
            (/^https:\/\//i.test(photo) ||
              /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(photo))
              ? photo
              : "";
          av.innerHTML = photoSrc
            ? `<img src="${esc(photoSrc)}" alt="Your profile photo">`
            : icon("camera", 24, 1.5);
          av.classList.toggle("has", !!photo);
          av.setAttribute(
            "aria-label",
            photo ? "Change your profile photo" : "Add a profile photo"
          );
          rm.hidden = !photo;
          $("#avPick", root).textContent = photo ? "Change photo" : "Choose photo";
          hint.textContent = photo
            ? "Looking good. This is how others will see you."
            : "A clear face helps agents and owners trust you.";
        };
        const take = async (f) => {
          aerr.hidden = true;
          if (!f) return;
          hint.textContent = "Getting your photo ready…";
          try {
            photo = await resizePhoto(f);
            keep();
          } catch (x) {
            aerr.textContent = x?.message || "That picture couldn’t be used. Try another.";
            aerr.hidden = false;
          }
          paintPhoto();
        };
        av.onclick = () => file.click();
        $("#avPick", root).onclick = () => file.click();
        $("#avSelfie", root).onclick = () => cam.click();
        file.onchange = () => {
          take(file.files[0]);
          file.value = "";
        };
        cam.onchange = () => {
          take(cam.files[0]);
          cam.value = "";
        };
        rm.onclick = () => {
          photo = null;
          aerr.hidden = true;
          paintPhoto();
          keep();
          av.focus();
        };
        const row = $("#avRow", root);
        ["dragenter", "dragover"].forEach((t) =>
          row.addEventListener(t, (e) => {
            e.preventDefault();
            row.classList.add("drop");
          })
        );
        ["dragleave", "drop"].forEach((t) =>
          row.addEventListener(t, (e) => {
            e.preventDefault();
            row.classList.remove("drop");
          })
        );
        row.addEventListener("drop", (e) => take(e.dataTransfer?.files?.[0]));
        if (draft.photo) {
          photo = draft.photo;
          paintPhoto();
        }
      }

      // ----- restore a draft after a reload or after reading the Terms -----
      if (!login) {
        Object.assign(store, draft.d || {});
        ["name", "email", "dateOfBirth"].forEach((k) => {
          if (draft[k] && $("#" + k, root)) $("#" + k, root).value = draft[k];
        });
        if (draft.terms) $("#terms", root).checked = true;
      }
      setRole(role, { silent: true });
      if (!login && draft.country && $("#country", root)) $("#country", root).value = draft.country;
      if (!login && draft.city && $("#city", root)) $("#city", root).value = draft.city;
      selectAll("#xtraBody input", root).forEach(bindField);

      // ----- sending -----
      const setBusy = (on, which) => {
        busy = on;
        form.setAttribute("aria-busy", on);
        selectAll("button", form).forEach((b) => {
          if (b.id === "submit" || b.id === "google" || b.classList.contains("au-tab"))
            b.disabled = on;
        });
        const btn = which === "google" ? google : submit,
          lbl = $(".au-bl", btn);
        btn.classList.toggle("loading", on);
        if (on) {
          lbl.dataset.t = lbl.textContent;
          lbl.textContent =
            which === "google"
              ? "Connecting to Google…"
              : login
                ? "Signing in…"
                : "Creating your account…";
        } else if (lbl.dataset.t) lbl.textContent = lbl.dataset.t;
      };
      const STAFF = ["admin", "owner", "support"],
        WHO = { landlord: "a home owner", agency: "an agency", agent: "an agent" };
      const run = async (fn, which) => {
        if (busy) return;
        if (navigator.onLine === false)
          return say("You’re offline. Connect to the internet and try again.");
        say("");
        setBusy(true, which);
        try {
          const got = await fn();
          // "Sign in as" a home owner or agency only works for accounts registered that way (staff can always sign in).
          if (login && WHO[role] && got && got !== role && !STAFF.includes(got)) {
            await ctx.logout();
            fails = 0;
            return say(
              `This account isn’t registered as ${WHO[role]}. Choose “Renter”, or create ${WHO[role]} account.`
            );
          }
          try {
            sessionStorage.removeItem("signupDraft");
          } catch {}
          fails = 0;
          const made = ctx.S.justCreated;
          ctx.S.justCreated = null;
          if (made) {
            ctx.go("#/onboarding/setup");
            return;
          }
          ctx.go("#" + next);
        } catch (e) {
          sayErr(e);
          if (
            login &&
            which !== "google" &&
            /invalid|wrong|user-not-found|no-account/.test(e?.code || "") &&
            ++fails >= 5
          )
            pendingLock = true;
        } finally {
          setBusy(false, which);
          if (pendingLock) {
            pendingLock = false;
            lockFor(30);
          }
        }
      };
      // After five wrong passwords in a row, pause for 30 seconds (Firebase rate-limits too, this just keeps people from hammering).
      const lockFor = (sec) => {
        fails = 0;
        submit.disabled = true;
        const lbl = $(".au-bl", submit);
        lbl.dataset.t = lbl.dataset.t || lbl.textContent;
        let n = sec;
        say("Too many attempts. For your security, please wait a moment, or reset your password.");
        lockTimer = setInterval(() => {
          n--;
          lbl.textContent = n > 0 ? `Try again in ${n}s` : lbl.dataset.t;
          if (n <= 0) {
            clearInterval(lockTimer);
            lockTimer = 0;
            submit.disabled = false;
          }
        }, 1000);
        lbl.textContent = `Try again in ${n}s`;
      };
      ctx.S.cleanups.push(() => {
        clearInterval(lockTimer);
        clearTimeout(keepT);
      });

      // Returns the details + residence when everything is fine; otherwise marks every problem and moves to the first one.
      const validateSignup = ({ google: g = false } = {}) => {
        const bad = [],
          chk = (id) => {
            if (one(id)) bad.push(id);
          };
        if (!g) ["name", "email", "dateOfBirth", "password"].forEach(chk);
        else chk("dateOfBirth");
        if (!g) {
          const terms = $("#terms", root),
            termsError = $("#terms-e", root);
          termsError.textContent = terms.checked
            ? ""
            : "Please accept the Terms and Privacy Policy to continue.";
          termsError.hidden = terms.checked;
          if (!terms.checked) bad.push("terms");
        }
        if (bad.length) {
          say(
            bad.length > 1
              ? "A few things need another look. We’ve marked them below."
              : "One thing needs another look. We’ve marked it below."
          );
          const id = ["name", "email", "dateOfBirth", "password", "terms"].find((x) => bad.includes(x)),
            input = $("#" + id, root);
          input?.focus();
          input?.scrollIntoView?.({ block: "center", behavior: "smooth" });
          return false;
        }
        return true;
      };

      form.onsubmit = (e) => {
        e.preventDefault();
        if (busy || submit.disabled) return;
        const v = Object.fromEntries(new FormData(form));
        if (login) {
          const em = one("email"),
            pwm = one("password");
          if (em || pwm) {
            say("");
            $("#" + (em ? "email" : "password"), root).focus();
            return;
          }
          try {
            safeSet("rememberMe", $("#remember", root).checked ? "1" : "0", localStorage);
          } catch {}
          return run(() => ctx.signIn(v.email.trim(), v.password, $("#remember", root).checked));
        }
        if (!validateSignup()) return;
        run(() => ctx.signUp(v.name.trim(), v.email.trim(), v.password, role, null, photo, null, v.dateOfBirth));
      };
      google.onclick = async () => {
        if (busy) return;
        // Google registration uses the selected role and its own form values; it does not share
        // the email/password submit handler's local FormData variable.
        if (!login && !validateSignup({ google: true })) return;
        const dateOfBirth = login ? undefined : ($("#dateOfBirth", root)?.value || "");
        const chosenRole = login
          ? (["landlord", "agent", "agency"].includes(role) ? role : "renter")
          : role;
        const accountDetails = login
          ? undefined
          : (Object.keys(store[role] || {}).length ? store[role] : gatherDetails());
        run(
          () => ctx.signInGoogle(
            chosenRole,
            accountDetails,
            null,
            photo || undefined,
            dateOfBirth
          ),
          "google"
        );
      };
      const f = $("#forgot", root);
      if (f)
        f.onclick = (e) => {
          e.preventDefault();
          const em = ($("#email", root)?.value || "").trim();
          ctx.go("#/forgot" + (em ? "?email=" + encodeURIComponent(em) : ""));
        };
    },
  };
}

const REFERRAL_SOURCES = [
  "Instagram",
  "TikTok",
  "X",
  "Facebook",
  "Google",
  "YouTube",
  "Friend or family",
  "Other",
];
const REAL_ESTATE_SERVICES = [
  "Property rentals",
  "Property sales",
  "Property management",
  "Shortlets",
  "Commercial properties",
  "Property consultancy",
];
const HOME_SERVICES = [
  "Plumbing",
  "Electrical services",
  "Cleaning",
  "Painting",
  "Tiling",
  "Home automation",
  "Appliance repairs",
  "Property maintenance",
  "Interior design",
];

const obField = (id, label, opts = {}) => fieldHtml(id, label, opts);
const obSelect = (id, label, options, required = true) =>
  `<div class="au-f"><label for="${id}">${label}</label><select id="${id}" name="${id}" ${required ? "required" : ""}><option value="">Choose an option</option>${options.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>`;
const obChecks = (name, title, options) =>
  `<fieldset class="obp-types"><legend>${title}</legend><div class="obp-type-grid">${options.map((x) => `<label class="obp-type"><input type="checkbox" name="${name}" value="${esc(x)}"><span>${esc(x)}</span></label>`).join("")}</div></fieldset>`;
const obLocation = (prefix, title) =>
  `<div class="obp-grid"><div class="au-f"><label for="${prefix}Address">Street address</label><input id="${prefix}Address" name="${prefix}Address" maxlength="200" required autocomplete="street-address" placeholder="Street and area"></div>${obField(prefix + "City", "City / LGA", { ph: "e.g. Lekki", attrs: 'maxlength="80" required' })}${obField(prefix + "State", "State", { ph: "e.g. Lagos", attrs: 'maxlength="80" required' })}</div>`;
const obReferral = `<section class="obp-section"><h2>How did you hear about Faxton Rentals?</h2><div class="obp-grid"><div class="au-f"><label for="referralSource">Where did you discover us?</label><select id="referralSource" name="referralSource" required><option value="">Choose a source</option>${REFERRAL_SOURCES.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>${obField("referralOther", "If other, tell us where", { ph: "Enter the source", req: false, attrs: 'maxlength="120"' })}</div><div class="obp-residence"><h3>Your area of residence</h3><p class="obp-hint">Tell us where you currently live so we can show you relevant homes. This is separate from your business or property location.</p>${locFields({ style: "au", flow: true, ids: { country: "resCountry", state: "resState", lga: "resLga" } })}</div></section>`;

function setupPanels(role) {
  if (role === "agency")
    return [
      {
        title: "Business details",
        hint: "Tell us about the company behind this account.",
        html: `
      ${obSelect("businessType", "What kind of business are you?", ["Real estate agency", "Home services provider"])}
      <div class="obp-grid">${obField("business", "Registered business name", { ph: "e.g. Faxton Properties Ltd", attrs: 'maxlength="120" required autocomplete="organization"' })}${obField("cac", "CAC registration number", { ph: "e.g. RC 1234567", attrs: 'maxlength="30" required autocapitalize="characters"' })}${obField("position", "Your position in the business", { ph: "e.g. Managing Director", attrs: 'maxlength="80" required' })}${obField("supportEmail", "Business contact email", { type: "email", ph: "support@yourbusiness.com", attrs: 'maxlength="120" required autocomplete="email"' })}${obField("phone", "Business phone number", { type: "tel", ph: "+234 …", attrs: 'maxlength="30" required autocomplete="tel"' })}</div>`,
      },
      {
        title: "Business location",
        hint: "Where is your business based, and which areas do you serve?",
        html: `${obLocation("office", "Business location")}${obField("areas", "Areas of operation", { ph: "e.g. Lekki, Ikoyi, Ajah", attrs: 'maxlength="240" required', hint: "Separate areas with commas." })}`,
      },
      {
        title: "Services and profile",
        hint: "The options below change depending on your business type.",
        html: `
      <div id="ob-real-estate-services">${obChecks("businessService", "Real estate services offered", REAL_ESTATE_SERVICES)}</div>
      <div id="ob-home-services" hidden>${obChecks("businessService", "Home services offered", HOME_SERVICES)}</div>
      ${obField("website", "Business website (optional)", { type: "url", ph: "https://", req: false, attrs: 'maxlength="180" inputmode="url"' })}
      <div class="au-f"><label for="description">Short business description</label><textarea id="description" name="description" maxlength="500" rows="4" required placeholder="Briefly describe your business and the services you provide"></textarea></div>`,
      },
      {
        title: "One last thing",
        hint: "This helps us understand how people discover Faxton Rentals.",
        html: obReferral,
      },
    ];
  if (role === "agent")
    return [
      {
        title: "Your contact details",
        hint: "Your name and email are already saved from signup.",
        html: `<div class="obp-grid">${obField("phone", "Phone number", { type: "tel", ph: "+234 …", attrs: 'maxlength="30" required autocomplete="tel"' })}${obField("dob", "Date of birth", { type: "date", attrs: 'required autocomplete="bday"' })}</div>`,
      },
      {
        title: "Your real estate experience",
        hint: "Help clients understand your professional background.",
        html: `<div class="obp-grid">${obField("experience", "Years of experience", { type: "number", ph: "e.g. 2", attrs: 'min="0" max="60" step="1" required' })}${obField("company", "Agency you work with (optional)", { ph: "Agency name", req: false, attrs: 'maxlength="120"' })}${obField("licence", "Real estate licence / ID (optional)", { ph: "Licence or registration number", req: false, attrs: 'maxlength="40"' })}</div>`,
      },
      {
        title: "Where do you operate?",
        hint: "Choose the areas where you work with clients.",
        html: `${obLocation("agent", "Operating location")}${obField("areas", "Other areas you cover", { ph: "e.g. Lekki, Ikoyi, Victoria Island", attrs: 'maxlength="240" required' })}`,
      },
      {
        title: "How did you hear about us?",
        hint: "This helps us improve how people find Faxton Rentals.",
        html: obReferral,
      },
    ];
  if (role === "landlord")
    return [
      {
        title: "Your contact details",
        hint: "Your name and email are already saved from signup.",
        html: `<div class="obp-grid">${obField("phone", "Phone number", { type: "tel", ph: "+234 …", attrs: 'maxlength="30" required autocomplete="tel"' })}${obField("dob", "Date of birth", { type: "date", attrs: 'required autocomplete="bday"' })}</div>`,
      },
      {
        title: "Tell us about your property",
        hint: "You can add more properties from your homeowner dashboard later.",
        html: `${obSelect("propertyType", "What type of property do you own?", ["House", "Apartment", "Duplex", "Bungalow", "Studio", "Land", "Other"])}${obLocation("property", "Property location")}`,
      },
      {
        title: "Property details",
        hint: "These details help us prepare your property profile.",
        html: `<div class="obp-grid">${obSelect("bedrooms", "Number of bedrooms", ["Studio", "1", "2", "3", "4", "5+"])}${obSelect("bathrooms", "Number of bathrooms", ["1", "2", "3", "4", "5+"])}${obField("propertySize", "Property size (optional)", { ph: "e.g. 1,200 sq ft", req: false, attrs: 'maxlength="40"' })}</div>${obChecks("propertyFeature", "Property features", ["Swimming pool", "Garden", "Parking", "Security", "Furnished", "Generator", "Air conditioning", "Wi-Fi", "24/7 water"])}`,
      },
      {
        title: "Rental information",
        hint: "You can change these details when you publish your listing.",
        html: `<div class="obp-grid">${obField("monthlyRent", "Expected rent per year (₦)", { type: "number", ph: "e.g. 2500000", attrs: 'min="0" step="1000" required' })}${obSelect("leaseDuration", "Preferred lease duration", ["6 months", "1 year", "2 years", "Flexible"])}${obSelect("tenantPreference", "Preferred tenant type", ["Anyone", "Individuals", "Families", "Corporate tenants"], false)}</div><div class="au-f"><label for="ownerNotes">Additional property information (optional)</label><textarea id="ownerNotes" name="ownerNotes" rows="3" maxlength="500" placeholder="Anything else we should know?"></textarea></div>`,
      },
      {
        title: "How did you hear about us?",
        hint: "One last question before your homeowner dashboard is ready.",
        html: obReferral,
      },
    ];
  return [
    {
      title: "Your contact details",
      hint: "Your name and email are already saved from signup.",
      html: `<div class="obp-grid">${obField("phone", "Phone number", { type: "tel", ph: "+234 …", attrs: 'maxlength="30" required autocomplete="tel"' })}${obField("dob", "Date of birth", { type: "date", attrs: 'required autocomplete="bday"' })}</div>`,
    },
    {
      title: "Where are you based?",
      hint: "This helps us understand the areas you are interested in.",
      html: `${obLocation("tenant", "Current location")}`,
    },
    {
      title: "What kind of home are you looking for?",
      hint: "We'll use these preferences to make property discovery more relevant.",
      html: `${obSelect("propertyType", "Preferred property type", ["Apartment", "House", "Duplex", "Bungalow", "Studio", "Shortlet"])}${obSelect("bedrooms", "Number of bedrooms", ["Any", "Studio", "1", "2", "3", "4+"])}<div class="obp-grid">${obField("budget", "Monthly or yearly budget (₦)", { type: "number", ph: "Enter your budget", attrs: 'min="0" step="1000" required' })}${obField("preferredAreas", "Preferred locations", { ph: "e.g. Lekki, Ajah, Ikeja", attrs: 'maxlength="240" required' })}</div>`,
    },
    {
      title: "Your must-have features",
      hint: "Select the amenities that matter to you most.",
      html: `${obChecks("tenantAmenity", "Preferred amenities", ["Parking", "Security", "Wi-Fi", "Generator", "Swimming pool", "Gym", "Air conditioning", "Fitted kitchen", "24/7 water"])}${obSelect("employment", "Employment status (optional)", ["Employed", "Self-employed", "Student", "Unemployed"], false)}${obField("moveIn", "When would you like to move? (optional)", { type: "date", req: false })}<div class="au-f"><label for="tenantNotes">Anything else? (optional)</label><textarea id="tenantNotes" name="tenantNotes" rows="3" maxlength="500" placeholder="Share any other preferences"></textarea></div>`,
    },
    {
      title: "How did you hear about us?",
      hint: "You're nearly ready to explore homes.",
      html: obReferral,
    },
  ];
}

// Required post-signup setup. Signup already collected the user's name, email and password,
// so those fields are deliberately not repeated here.
const setupArt = (role, step) => {
  const scenes = {
    renter: [
      ["Find your next place", "A home that fits your plans."],
      ["Choose your neighbourhood", "Get closer to the places that matter."],
      ["Make your shortlist", "Compare homes with confidence."],
      ["Your everyday essentials", "Keep the details that matter in view."],
      ["Ready to explore", "Your next chapter starts here."],
    ],
    landlord: [
      ["Meet your next tenant", "Set up a trusted owner profile."],
      ["Put your property on the map", "Help renters find the right location."],
      ["Show what makes it special", "Capture the details renters look for."],
      ["Set the rental expectations", "Keep your listing clear from the start."],
      ["Your property journey", "You're nearly ready to list."],
    ],
    agent: [
      ["Build your professional profile", "Help clients know who they're working with."],
      ["Know your market", "Show the areas where you can help."],
      ["Bring your experience forward", "Make your expertise easy to understand."],
      ["Stay connected", "A few details help us tailor your workspace."],
    ],
    agency: [
      ["Introduce your business", "Give your agency a strong first impression."],
      ["Show where you work", "Help clients find your services."],
      ["Highlight your services", "Tell people what your team does best."],
      ["Almost ready to grow", "One final detail before your workspace opens."],
    ],
  };
  const copy = (scenes[role] || scenes.renter)[step] || [
    "A better rental experience",
    "A few details make Faxton work better for you.",
  ];
  const palettes = [
    ["#d8f2e6", "#168a68"],
    ["#e5f3ea", "#137d5f"],
    ["#cdebdc", "#087b55"],
    ["#eaf6ef", "#168a68"],
    ["#d8f2e6", "#168a68"],
  ];
  const [wash, accent] = palettes[step % palettes.length];
  const building = role === "agency" || role === "agent";
  return `<div class="obp-art" role="img" aria-label="${copy[0]}. ${copy[1]}">
    <div class="obp-art-copy"><span>YOUR FAXTON JOURNEY</span><b>${copy[0]}</b><small>${copy[1]}</small></div>
    <svg class="obp-art-scene" viewBox="0 0 300 190" aria-hidden="true" focusable="false">
      <circle cx="225" cy="42" r="27" fill="${accent}" opacity=".13"/>
      <path d="M15 166c38-20 69-18 103-2 42 20 78 14 112-2 23-11 39-10 55-1v29H15z" fill="${accent}" opacity=".12"/>
      <rect x="43" y="77" width="214" height="93" rx="13" fill="#fff" stroke="${accent}" stroke-opacity=".25" stroke-width="2"/>
      ${building ? `<rect x="69" y="48" width="162" height="122" rx="9" fill="${wash}" stroke="${accent}" stroke-width="2"/><path d="M87 66h29v28H87zm49 0h29v28h-29zm49 0h29v28h-29z" fill="#fff" stroke="${accent}" stroke-opacity=".35"/><path d="M132 123h36v47h-36z" fill="${accent}" opacity=".8"/>` : `<path d="M58 91 150 30l92 61" fill="${wash}" stroke="${accent}" stroke-width="3" stroke-linejoin="round"/><path d="M78 86v84h144V86" fill="${wash}" stroke="${accent}" stroke-width="2"/><rect x="130" y="113" width="39" height="57" rx="4" fill="${accent}" opacity=".82"/><rect x="91" y="104" width="24" height="25" rx="3" fill="#fff" stroke="${accent}" stroke-opacity=".4"/><rect x="185" y="104" width="24" height="25" rx="3" fill="#fff" stroke="${accent}" stroke-opacity=".4"/>`}
      <path d="M28 167h244" stroke="${accent}" stroke-width="3" stroke-linecap="round" opacity=".45"/>
      <circle cx="258" cy="66" r="6" fill="${accent}"/><circle cx="34" cy="54" r="4" fill="${accent}" opacity=".55"/>
      <path d="M21 140c7-17 17-17 24 0m-17 0v26m17-26v26" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" opacity=".55"/>
    </svg>
    <span class="obp-art-tag"><i></i> A smoother way to rent</span>
  </div>`;
};

export function setupPage(ctx) {
  const profile = ctx.S.profile || {};
  const role = profile.role || "renter";
  const labels = {
    agency: "Business / agency",
    agent: "Real estate agent",
    landlord: "Homeowner",
    renter: "Renter",
  };
  const panels = setupPanels(role);
  let draft = { ...(profile.onboarding?.draft || {}) };
  let current = Math.min(Math.max(Number(profile.onboarding?.step ?? 0), 0), panels.length - 1);
  const panelHtml = panels
    .map(
      (p, i) =>
        `<section class="obp-section" data-ob-panel="${i}" ${i === current ? "" : "hidden"}><div class="obp-step-art">${setupArt(role, i)}</div><h2>${p.title}</h2><p class="obp-hint">${p.hint}</p>${p.html}</section>`
    )
    .join("");
  const html = `<main class="obp-page"><header class="obp-head">${logoLink("obp-logo", "#/")}<span class="obp-step" id="obp-progress">STEP ${current + 1} OF ${panels.length}</span></header>
    <section class="obp-card" aria-labelledby="obp-title"><div class="obp-mark">${icon("sparkle", 25, 1.8)}</div><p class="obp-kicker">FAXTON RENTALS · ${labels[role] || "ACCOUNT"} SETUP</p><h1 id="obp-title">${role === "agency" ? "Let's set up your business" : role === "agent" ? "Let's set up your agent profile" : role === "landlord" ? "Let's set up your homeowner profile" : "Let's personalise your rental experience"}</h1><p class="obp-sub">A few quick steps, then we'll take you straight to your dashboard.</p>
    <div class="obp-progress" aria-hidden="true"><div id="obp-progress-fill" style="width:${((current + 1) / panels.length) * 100}%"></div></div>
    <form id="obp-form" novalidate>${panelHtml}<p class="obp-error" id="obp-error" role="alert" aria-live="polite"></p>
      <div class="obp-actions"><button class="btn" type="button" id="obp-back" ${current === 0 ? "hidden" : ""}>Back</button><span class="obp-actions-spacer"></span><button class="obp-submit" type="button" id="obp-next">${current === panels.length - 1 ? "Finish setup" : "Continue"} ${icon("arrow", 19, 1.8)}</button></div>
      <p class="obp-foot">Your information is saved securely to your Faxton Rentals account.</p>
    </form></section></main>`;
  return {
    full: true,
    title: "Complete your profile",
    html,
    mount(root) {
      const form = $("#obp-form", root),
        error = $("#obp-error", root),
        next = $("#obp-next", root),
        back = $("#obp-back", root);
      const birthDateField = $("#dob", form);
      if (birthDateField && profile.dateOfBirth && !birthDateField.value) {
        birthDateField.value = profile.dateOfBirth;
      }
      const progress = $("#obp-progress", root),
        fill = $("#obp-progress-fill", root);
      const panelsEls = selectAll("[data-ob-panel]", root);
      const say = (m) => {
        error.textContent = m || "";
      };
      const allValues = () => {
        const data = {};
        selectAll("[name]", form).forEach((el) => {
          if (el.type === "checkbox") {
            data[el.name] ||= [];
            if (el.checked) data[el.name].push(el.value);
          } else data[el.name] = el.value;
        });
        return data;
      };
      const restore = () => {
        Object.entries(draft).forEach(([name, value]) => {
          const els = selectAll("[name]", form).filter((el) => el.name === name);
          els.forEach((el) => {
            if (el.type === "checkbox")
              el.checked = Array.isArray(value) && value.includes(el.value);
            else el.value = value ?? "";
          });
        });
      };
      const saveDraft = async (step = current) => {
        draft = allValues();
        try {
          await saveProfile(ctx.S.user.uid, { onboarding: { completed: false, step, draft } });
          ctx.S.profile = {
            ...(ctx.S.profile || {}),
            onboarding: { completed: false, step, draft },
          };
        } catch (e) {
          say(
            "We couldn't save your progress. Check your connection and try again before continuing."
          );
          throw e;
        }
      };
      const showStep = (n) => {
        current = Math.max(0, Math.min(n, panels.length - 1));
        panelsEls.forEach((p, i) => {
          p.hidden = i !== current;
        });
        progress.textContent = `STEP ${current + 1} OF ${panels.length}`;
        fill.style.width = `${((current + 1) / panels.length) * 100}%`;
        back.hidden = current === 0;
        next.innerHTML = `${current === panels.length - 1 ? "Finish setup" : "Continue"} ${icon("arrow", 19, 1.8)}`;
        say("");
        root.querySelector(".obp-card")?.scrollIntoView?.({ block: "start", behavior: "smooth" });
      };
      const validatePanel = () => {
        const active = panelsEls[current];
        if (current === panels.length - 1 && residencePicker) {
          const residence = residencePicker.commit();
          if (
            !residence.country ||
            (residence.country === "Nigeria" && !residence.state) ||
            !residence.lga
          ) {
            say("Choose your country, state and local government area (LGA) before finishing.");
            const target = !residence.country
              ? residencePicker.c.input
              : residence.country === "Nigeria" && !residence.state
                ? residencePicker.s.input
                : residencePicker.l.input;
            target?.focus();
            return false;
          }
        }
        const required = Array.from(active.querySelectorAll("[required]"));
        for (const el of required) {
          if (!el.checkValidity()) {
            el.reportValidity?.();
            el.focus();
            say("Please complete the required fields before continuing.");
            return false;
          }
        }
        if (
          role === "agency" &&
          current === 2 &&
          !selectAll('input[name="businessService"]:checked', active).length
        ) {
          say("Select at least one service your business provides.");
          return false;
        }
        return true;
      };
      if (role === "agency") {
        const type = $("#businessType", form),
          real = $("#ob-real-estate-services", form),
          home = $("#ob-home-services", form);
        const syncBusinessType = () => {
          const isHome = type.value === "Home services provider";
          real.hidden = isHome;
          home.hidden = !isHome;
        };
        type.addEventListener("change", syncBusinessType);
        syncBusinessType();
      }
      restore();
      const residencePicker = mountLoc(root, {
        ids: { country: "resCountry", state: "resState", lga: "resLga" },
      });
      if (role === "agency") $("#businessType", form)?.dispatchEvent(new Event("change"));
      let draftTimer = 0;
      const queueDraft = () => {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => saveDraft().catch(() => {}), 650);
      };
      form.addEventListener("input", () => {
        say("");
        queueDraft();
      });
      form.addEventListener("change", () => {
        say("");
        queueDraft();
      });
      back.onclick = async () => {
        clearTimeout(draftTimer);
        try {
          await saveDraft(current - 1);
          showStep(current - 1);
        } catch {
          /* Keep the user on this step until progress can be saved. */
        }
      };
      next.onclick = async () => {
        clearTimeout(draftTimer);
        if (!validatePanel()) return;
        if (current < panels.length - 1) {
          try {
            await saveDraft(current + 1);
            showStep(current + 1);
          } catch {
            /* Do not move forward if the draft could not be saved. */
          }
          return;
        }
        try {
          await saveDraft(current);
        } catch {
          return;
        }
        const v = allValues();
        if (v.referralSource === "Other" && !String(v.referralOther || "").trim()) {
          say("Please tell us where you heard about Faxton Rentals.");
          $("#referralOther", form)?.focus();
          return;
        }
        const residence = residencePicker?.commit() || {
          country: v.resCountry,
          state: v.resState,
          lga: v.resLga,
          city: v.resLga,
        };
        const residenceProfile = resFields(residence);
        const patch = {
          ...residenceProfile,
          referralSource: v.referralSource,
          referralOther: v.referralSource === "Other" ? String(v.referralOther || "").trim() : "",
          onboarding: { completed: true, step: current, draft: {} },
        };
        const phone = String(v.phone || "").trim();
        if (phone.replace(/\D/g, "").length < 8) {
          await saveDraft(0);
          showStep(0);
          say("Enter a valid phone number.");
          $("#phone", form)?.focus();
          return;
        }
        patch.phone = phone;
        if (role === "agency") {
          if (!/^(RC|BN|IT)?[\s-]?\d{4,9}$/i.test(String(v.cac || "").trim())) {
            showStep(0);
            say("Enter a valid CAC registration number, such as RC 1234567.");
            $("#cac", form)?.focus();
            return;
          }
          const servicePanel = $(
            v.businessType === "Home services provider"
              ? "#ob-home-services"
              : "#ob-real-estate-services",
            form
          );
          const selected = Array.from(
            servicePanel.querySelectorAll('input[name="businessService"]:checked'),
            (el) => el.value
          );
          patch.businessTypes = selected;
          patch.agency = {
            business: String(v.business || "").trim(),
            cac: String(v.cac || "")
              .trim()
              .toUpperCase(),
            position: String(v.position || "").trim(),
            supportEmail: String(v.supportEmail || "").trim(),
            phone,
            address: String(v.officeAddress || "").trim(),
            city: String(v.officeCity || "").trim(),
            state: String(v.officeState || "").trim(),
            areas: String(v.areas || "").trim(),
            website: String(v.website || "").trim(),
            businessType: v.businessType,
            businessTypes: selected,
            description: String(v.description || "").trim(),
          };
        } else if (role === "agent") {
          const dob = new Date(v.dob);
          if (Number.isNaN(dob.getTime()) || dob >= new Date()) {
            await saveDraft(0);
            showStep(0);
            say("Enter a valid date of birth.");
            $("#dob", form)?.focus();
            return;
          }
          patch.agentInfo = {
            phone,
            dob: v.dob,
            experience: Number(v.experience),
            company: String(v.company || "").trim(),
            licence: String(v.licence || "").trim(),
            areas: String(v.areas || "").trim(),
            address: String(v.agentAddress || "").trim(),
            city: String(v.agentCity || "").trim(),
            state: String(v.agentState || "").trim(),
          };
        } else if (role === "landlord") {
          const dob = new Date(v.dob);
          if (Number.isNaN(dob.getTime()) || dob >= new Date()) {
            showStep(0);
            say("Enter a valid date of birth.");
            $("#dob", form)?.focus();
            return;
          }
          patch.homeownerInfo = {
            phone,
            dob: v.dob,
            propertyType: v.propertyType,
            address: String(v.propertyAddress || "").trim(),
            city: String(v.propertyCity || "").trim(),
            state: String(v.propertyState || "").trim(),
            bedrooms: v.bedrooms,
            bathrooms: v.bathrooms,
            size: String(v.propertySize || "").trim(),
            features: v.propertyFeature || [],
            rent: Number(v.monthlyRent),
            leaseDuration: v.leaseDuration,
            tenantPreference: v.tenantPreference || "",
            notes: String(v.ownerNotes || "").trim(),
          };
        } else {
          const dob = new Date(v.dob);
          if (Number.isNaN(dob.getTime()) || dob >= new Date()) {
            showStep(0);
            say("Enter a valid date of birth.");
            $("#dob", form)?.focus();
            return;
          }
          patch.tenantInfo = {
            phone,
            dob: v.dob,
            address: String(v.tenantAddress || "").trim(),
            city: String(v.tenantCity || "").trim(),
            state: String(v.tenantState || "").trim(),
            propertyType: v.propertyType,
            bedrooms: v.bedrooms,
            budget: Number(v.budget),
            preferredAreas: String(v.preferredAreas || "").trim(),
            amenities: v.tenantAmenity || [],
            employment: v.employment || "",
            moveIn: v.moveIn || "",
            notes: String(v.tenantNotes || "").trim(),
          };
        }
        next.disabled = true;
        next.classList.add("loading");
        next.textContent = "Saving your details…";
        try {
          if (apiConfigured()) {
            // The backend has a dedicated, validated onboarding endpoint. The generic
            // profile PATCH intentionally rejects role changes and onboarding payloads.
            const details =
              role === "agency"
                ? patch.agency
                : role === "agent"
                  ? patch.agentInfo
                  : role === "landlord"
                    ? patch.homeownerInfo
                    : patch.tenantInfo;
            const location = [details?.city, details?.state].filter(Boolean).join(", ");
            const legacy = {
              role,
              name: profile.name || ctx.S.user?.displayName || "",
              phone,
              location: residenceProfile.location || location,
              country: residenceProfile.country,
              state: residenceProfile.state,
              city: residenceProfile.city,
              lga: residenceProfile.lga,
              ...(role === "agency" ? { agency: patch.agency } : {}),
              ...(role === "agent" ? { agentInfo: patch.agentInfo } : {}),
            };
            const payload = toBackendOnboardingPayload(legacy, ctx.S.user || {});
            await submitBackendOnboarding(payload);
            // Keep the legacy Firebase profile in sync with the backend role so the
            // auth listener and setup guard see completion after a reload.
            const onboarding = { completed: true, step: current, draft: {} };
            const roleDetails =
              role === "agency"
                ? { agency: patch.agency }
                : role === "agent"
                  ? { agentInfo: patch.agentInfo }
                  : role === "landlord"
                    ? { homeownerInfo: patch.homeownerInfo }
                    : { tenantInfo: patch.tenantInfo };
            await saveProfile(ctx.S.user.uid, {
              role,
              onboarding,
              referralSource: patch.referralSource,
              referralOther: patch.referralOther,
              ...roleDetails,
            });
          } else {
            await saveProfile(ctx.S.user.uid, patch);
          }
          ctx.S.profile = {
            ...(ctx.S.profile || {}),
            ...patch,
            role,
            onboarding: { completed: true, step: current, draft: {} },
          };
          ctx.go("#" + (ctx.dashHome?.() || "/"));
        } catch (e) {
          console.error("Faxton setup submission failed:", e);
          say(
            e?.message ||
              (e?.code === "permission-denied"
                ? "We couldn't save your details because the account permissions need updating. Please try again shortly."
                : "We couldn't save your details. Check your connection and try again.")
          );
        } finally {
          next.disabled = false;
          next.classList.remove("loading");
          next.innerHTML = `${current === panels.length - 1 ? "Finish setup" : "Continue"} ${icon("arrow", 19, 1.8)}`;
        }
      };
      showStep(current);
    },
  };
}

// ---------- forgot password ----------
export function forgotPage(ctx) {
  const pre = ctx.q.email || "",
    sent = ctx.q.sent === "1";
  const panel = sent
    ? `<span class="au-bigic">${icon("mail", 30, 1.5)}</span><h1>Check your email</h1><p class="au-sub">If there’s an account for <b class="au-em">${esc(pre)}</b>, we’ve sent a link to choose a new password.</p>
       <p class="au-sub">It can take a minute to arrive. Check your spam or promotions folder too.</p>
       <div class="au-alert" id="err" role="alert" aria-live="assertive"></div>
       <div class="au-stack"><a class="au-btn primary" href="#/login"><span class="au-bl">Back to sign in</span>${icon("arrow", 20, 1.9)}</a><button type="button" class="au-btn ghost" id="resend"><span class="au-bl">Resend email</span></button></div>
       <p class="au-foot"><a class="au-link" href="#/forgot?email=${encodeURIComponent(pre)}">Use a different email</a></p>`
    : `<span class="au-bigic">${icon("lock", 30, 1.5)}</span><h1>Forgot your password?</h1><p class="au-sub">No worries. Enter the email linked to your account and we’ll send you a link to reset it.</p>
       <form id="fg" novalidate>${fieldHtml("fge", "Email address", { ic: "mail", type: "email", ph: "Enter your email address", attrs: `autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" value="${esc(pre)}"` })}
       <div class="au-alert" id="err" role="alert" aria-live="assertive"></div>
       <button class="au-btn primary" type="submit" id="submit"><span class="au-bl">Send reset link</span>${icon("arrow", 20, 1.9)}</button></form>
       <p class="au-foot"><a class="au-link" href="#/login">${icon("left", 16, 1.9)} Back to sign in</a></p>`;
  const html = `<div class="au au-forgot"><aside class="au-photo"><img src="img/login-hero.webp" alt="" decoding="async">${logoLink("au-logo")}<p class="au-cap">We’ll get you<br>back in.</p></aside><main class="au-panel"><div class="au-col">${panel}</div></main></div>`;
  return {
    title: "Reset password",
    full: true,
    html,
    mount(root) {
      const err = $("#err", root);
      const say = (m) => {
        err.className = "au-alert" + (m ? " bad" : "");
        err.innerHTML = m
          ? `<span class="au-ai">${icon("info", 18, 1.8)}</span><span class="au-am">${esc(m)}</span>`
          : "";
      };
      const send = async (em, btn) => {
        if (navigator.onLine === false) {
          say("You’re offline. Connect to the internet and try again.");
          return false;
        }
        say("");
        btn.disabled = true;
        btn.classList.add("loading");
        const l = $(".au-bl", btn),
          t = l.textContent;
        l.textContent = "Sending…";
        try {
          await ctx.resetPassword(em);
          return true;
        } catch (e) {
          say(authErr(e).msg);
          return false;
        } finally {
          btn.classList.remove("loading");
          l.textContent = t;
          btn.disabled = false;
        }
      };
      const f = $("#fg", root);
      if (f) {
        const i = $("#fge", root);
        i.addEventListener("input", () => {
          fieldError(root, "fge", "");
          say("");
        });
        f.onsubmit = async (e) => {
          e.preventDefault();
          const em = i.value.trim();
          if (!EMAIL_RE.test(em)) {
            fieldError(
              root,
              "fge",
              em
                ? "That email address doesn’t look right. Check it for typos."
                : "Enter your email address."
            );
            i.focus();
            return;
          }
          if (await send(em, $("#submit", root)))
            ctx.go("#/forgot?sent=1&email=" + encodeURIComponent(em));
        };
        if (!pre) i.focus();
      }
      const r = $("#resend", root);
      if (r) {
        let n = 0,
          tm = 0;
        const l = $(".au-bl", r);
        r.onclick = async () => {
          if (n) return;
          if (await send(pre, r)) {
            say("");
            err.className = "au-alert note";
            err.innerHTML = `<span class="au-ai">${icon("check", 18, 2)}</span><span class="au-am">Sent again. Check your inbox.</span>`;
            n = 30;
            r.disabled = true;
            l.textContent = `Resend in ${n}s`;
            tm = setInterval(() => {
              n--;
              l.textContent = n > 0 ? `Resend in ${n}s` : "Resend email";
              if (n <= 0) {
                clearInterval(tm);
                r.disabled = false;
              }
            }, 1000);
          }
        };
        ctx.S.cleanups.push(() => clearInterval(tm));
      }
    },
  };
}
