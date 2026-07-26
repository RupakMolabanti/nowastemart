(function () {
  const cfg = window.NWM_SITE || {};
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const support = document.getElementById("support-link");
  if (support && cfg.supportEmail) {
    support.href = "mailto:" + cfg.supportEmail;
    support.textContent = cfg.supportEmail;
  }

  const manager = document.getElementById("cta-manager");
  if (manager && cfg.managerUrl) manager.href = cfg.managerUrl;

  function wireStore(id, url, labelReady) {
    const el = document.getElementById(id);
    if (!el) return;
    const href = (url || "").trim();
    if (href) {
      el.href = href;
      el.removeAttribute("aria-disabled");
      el.classList.remove("is-soon");
      el.textContent = labelReady;
      return;
    }
    el.removeAttribute("href");
    el.setAttribute("aria-disabled", "true");
    el.classList.add("is-soon");
    el.textContent = "Coming soon";
  }

  wireStore("cta-app-store", cfg.appStoreUrl, "App Store");
  wireStore("cta-play-store", cfg.playStoreUrl, "Google Play");
})();