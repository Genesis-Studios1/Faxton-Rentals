(() => {
  const hash = window.location.hash || "";
  const host = window.location.hostname.toLowerCase();
  const appHosts = new Set([
    "faxton-rentals.web.app",
    "faxton-rentals.firebaseapp.com",
    "faxton-rentals-staging.web.app",
    "faxton-rentals-staging.firebaseapp.com",
  ]);
  const appRoot = appHosts.has(host) && window.location.pathname === "/";
  if (!appRoot && !hash.startsWith("#/")) return;

  const target = new URL("/app/", window.location.origin);
  target.search = window.location.search;
  if (hash.startsWith("#/")) target.hash = hash;
  window.location.replace(target.href);
})();
