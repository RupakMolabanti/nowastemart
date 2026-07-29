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

  const form = document.getElementById("join-form");
  const statusEl = document.getElementById("join-status");
  const submitBtn = document.getElementById("join-submit");

  function setStatus(message, kind) {
    if (!statusEl) return;
    statusEl.hidden = !message;
    statusEl.textContent = message || "";
    statusEl.classList.remove("is-ok", "is-err");
    if (kind) statusEl.classList.add(kind);
  }

  if (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      setStatus("", null);

      if (!form.reportValidity()) return;

      const apiBase = (cfg.apiBaseUrl || "").replace(/\/$/, "");
      if (!apiBase) {
        setStatus("Form is not configured yet. Email us at " + (cfg.supportEmail || "support@nowastemart.com") + ".", "is-err");
        return;
      }

      const data = new FormData(form);
      const payload = {
        fullName: String(data.get("fullName") || "").trim(),
        email: String(data.get("email") || "").trim(),
        phone: String(data.get("phone") || "").trim(),
        shopName: String(data.get("shopName") || "").trim(),
        location: String(data.get("location") || "").trim(),
        state: String(data.get("state") || "").trim() || null,
        postcode: String(data.get("postcode") || "").trim() || null,
        abn: String(data.get("abn") || "").trim() || null,
        message: String(data.get("message") || "").trim() || null,
        companyWebsite: String(data.get("companyWebsite") || "").trim() || null,
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending…";
      }

      try {
        const res = await fetch(apiBase + "/api/public/owner-join", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
        });

        let body = null;
        try {
          body = await res.json();
        } catch (_) {
          body = null;
        }

        if (!res.ok) {
          const detail =
            (body && (body.message || body.title || body.detail)) ||
            (body && body.errors && Object.values(body.errors).flat().join(" ")) ||
            "Something went wrong. Please try again or email " + (cfg.supportEmail || "support@nowastemart.com") + ".";
          setStatus(detail, "is-err");
          return;
        }

        form.reset();
        setStatus((body && body.message) || "Thanks — we received your details and will be in touch soon.", "is-ok");
      } catch (err) {
        const offline = typeof navigator !== "undefined" && navigator.onLine === false;
        setStatus(
          offline
            ? "You appear to be offline. Check your connection or email " + (cfg.supportEmail || "support@nowastemart.com") + "."
            : "Could not reach the API (often a CORS/network block). Email " + (cfg.supportEmail || "support@nowastemart.com") + " or try again shortly.",
          "is-err"
        );
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Send details";
        }
      }
    });
  }
})();
