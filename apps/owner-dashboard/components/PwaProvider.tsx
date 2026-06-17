"use client";

import { useEffect, useState } from "react";
import { OWNER_APP_NAME } from "../lib/brand";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "freshdrop-pwa-install-dismissed";

export function PwaProvider() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Install prompt still works without offline caching.
    });
  }, []);

  return <PwaInstallPrompt />;
}

function PwaInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (localStorage.getItem(DISMISS_KEY)) {
      return;
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setHidden(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (hidden || !deferred) {
    return null;
  }

  const install = async () => {
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") {
      setHidden(true);
      setDeferred(null);
    }
  };

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setHidden(true);
    setDeferred(null);
  };

  return (
    <div className="pwa-install-banner" role="region" aria-label="Install app">
      <p className="pwa-install-copy">
        Install <strong>{OWNER_APP_NAME}</strong> on this device for quick access from your dock or taskbar.
      </p>
      <div className="pwa-install-actions">
        <button type="button" className="btn" onClick={install}>
          Install
        </button>
        <button type="button" className="btn-secondary" onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}
