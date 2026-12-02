(() => {
  const hash = window.location.hash || "";
  const host = window.location.hostname.toLowerCase();
  const appHost = host === "faxton-rentals.web.app" || host === "faxton-rentals.firebaseapp.com";
  const appRoot = appHost && window.location.pathname === "/";
  if (!appRoot && !hash.startsWith("#/")) return;

  const target = new URL("/app/", window.location.origin);
  target.search = window.location.search;
  if (hash.startsWith("#/")) target.hash = hash;
  window.location.replace(target.href);
})();
