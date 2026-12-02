(() => {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const images = Array.from(splash.querySelectorAll("img"));
  Promise.all(
    images.map((img) =>
      img.decode
        ? img.decode().catch(() => {})
        : new Promise((resolve) => {
            if (img.complete) return resolve();
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          })
    )
  ).then(() => splash.classList.add("assets-ready"));
})();
