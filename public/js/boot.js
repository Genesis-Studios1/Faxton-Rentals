// Safety nets that must run before anything else.
// 1) Some browsers (private windows, locked-down WebViews) throw when the page even touches localStorage/sessionStorage.
//    If that happens, swap in an in-memory copy so the app keeps working (nothing is saved for later in that case).
(function () {
  ["localStorage", "sessionStorage"].forEach(function (n) {
    try {
      window[n].getItem("__t");
      return;
    } catch (e) {}
    var m = {},
      st = {
        getItem: function (k) {
          return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null;
        },
        setItem: function (k, v) {
          m[k] = String(v);
        },
        removeItem: function (k) {
          delete m[k];
        },
        clear: function () {
          m = {};
        },
        key: function (i) {
          return Object.keys(m)[i] || null;
        },
      };
    Object.defineProperty(st, "length", {
      get: function () {
        return Object.keys(m).length;
      },
    });
    try {
      Object.defineProperty(window, n, { value: st, configurable: true });
    } catch (e) {}
  });
})();
// Keep in-app hash routes on the app document. The root base URL is used for shared assets,
// but native anchor resolution would otherwise send href="#/login" to the public homepage.
document.addEventListener(
  "click",
  function (event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href^="#/"]') : null;
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    var href = link.getAttribute("href");
    if (!href) return;
    event.preventDefault();
    if (location.hash === href) window.dispatchEvent(new HashChangeEvent("hashchange"));
    else location.hash = href.slice(1);
  },
  true
);

// 2) Uncaught errors and unhandled promise rejections are queued here; js/robust.js turns them into a calm, friendly message.
(function () {
  var q = (window.__fxq = []),
    add = function (k, e) {
      if (window.__fxReport) window.__fxReport(k, e);
      else if (q.length < 20) q.push([k, e]);
    };
  addEventListener("error", function (e) {
    if (e.error || e.message) add("error", e.error || e.message);
  });
  addEventListener("unhandledrejection", function (e) {
    add("rejection", e.reason);
  });
})();

// Runs before first paint. Light is the default; "dark" and "system" apply only if the user chose them.
try {
  const p = localStorage.getItem("theme");
  document.documentElement.dataset.theme =
    p === "dark" || (p === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
      ? "dark"
      : "light";
} catch {
  document.documentElement.dataset.theme = "light";
}

// Safety net: keep a reload action available after a slow start, but never leave it on a ready screen.
(function () {
  var timer = setTimeout(function () {
    var root = document.documentElement;
    if (root.classList.contains("ready")) return;
    var banner = document.createElement("div");
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.style.cssText =
      "position:fixed;left:0;right:0;top:calc(8px + env(safe-area-inset-top));z-index:10000;display:flex;justify-content:center;align-items:center;gap:8px;padding:0 12px;box-sizing:border-box";
    var action = document.createElement("button");
    action.type = "button";
    action.textContent = "Taking long? Tap to refresh";
    action.style.cssText =
      "font:600 15px var(--font-body,system-ui),system-ui,sans-serif;min-height:48px;padding:12px 18px;border-radius:14px;border:0;background:#13926f;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.3);flex:0 1 auto;max-width:calc(100vw - 76px)";
    var close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Dismiss refresh prompt");
    close.style.cssText =
      "font:500 26px/1 system-ui,sans-serif;width:42px;height:42px;flex:0 0 42px;border-radius:50%;border:1px solid rgba(255,255,255,.24);background:rgba(3,26,19,.92);color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.2)";
    var remove = function () {
      banner.remove();
      document.removeEventListener("app-ready", remove);
    };
    document.addEventListener("app-ready", remove, { once: true });
    action.onclick = function () {
      var done = function () { location.reload(); };
      Promise.all([
        navigator.serviceWorker
          ? navigator.serviceWorker.getRegistrations().then(function (registrations) {
              return Promise.all(registrations.map(function (registration) {
                return registration.unregister();
              }));
            })
          : Promise.resolve(),
        window.caches
          ? caches.keys().then(function (keys) {
              return Promise.all(keys.map(function (key) { return caches.delete(key); }));
            })
          : Promise.resolve()
      ]).then(done, done);
    };
    close.onclick = remove;
    banner.append(action, close);
    if (root.classList.contains("ready")) return;
    document.body.appendChild(banner);
  }, 12000);
  document.addEventListener("app-ready", function () { clearTimeout(timer); }, { once: true });
})();
