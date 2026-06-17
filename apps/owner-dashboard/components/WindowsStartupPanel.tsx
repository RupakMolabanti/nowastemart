"use client";

import { useEffect, useMemo, useState } from "react";

const REPO_SCRIPT = "C:\\SupermarketMarketplace\\tools\\SetupFreshDropStartup.ps1";

function isWindowsDesktop() {
  if (typeof navigator === "undefined") {
    return false;
  }

  const ua = navigator.userAgent ?? "";
  const platform = navigator.platform ?? "";
  return /win/i.test(platform) || /Windows/i.test(ua);
}

export function WindowsStartupPanel() {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [appUrl, setAppUrl] = useState("http://localhost:3000");

  useEffect(() => {
    setVisible(isWindowsDesktop());
    if (typeof window !== "undefined") {
      setAppUrl(window.location.origin);
    }
  }, []);

  const enableCommand = useMemo(
    () =>
      `powershell -ExecutionPolicy Bypass -File "${REPO_SCRIPT}" -Enable -Url "${appUrl}"`,
    [appUrl]
  );

  const disableCommand = useMemo(
    () => `powershell -ExecutionPolicy Bypass -File "${REPO_SCRIPT}" -Disable`,
    []
  );

  if (!visible) {
    return null;
  }

  const copyCommand = async (command: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setMessage(successMessage);
    } catch {
      setMessage("Copy failed. Use the download link below and run the script manually.");
    }
  };

  return (
    <div className="card full windows-startup-panel">
      <h3 style={{ marginTop: 0 }}>Start with Windows</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        PWAs cannot auto-launch by themselves. This one-time Windows setup opens FreshDrop Console
        automatically each time you sign in to this computer.
      </p>
      <ol className="startup-steps muted">
        <li>Install the app using the install banner (Chrome or Edge).</li>
        <li>Run the startup command below once as your Windows user.</li>
        <li>Restart or sign out and back in to confirm it opens on login.</li>
      </ol>
      <div className="startup-actions">
        <button
          type="button"
          className="btn"
          onClick={() =>
            copyCommand(
              enableCommand,
              "Startup command copied. Paste it into PowerShell and press Enter."
            )
          }
        >
          Copy enable command
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() =>
            copyCommand(disableCommand, "Disable command copied. Paste it into PowerShell.")
          }
        >
          Copy disable command
        </button>
        <a className="btn-secondary" href="/scripts/setup-windows-startup.ps1" download>
          Download script
        </a>
      </div>
      {message ? <p className="success startup-message">{message}</p> : null}
      <p className="muted startup-footnote">
        Current app URL: <code>{appUrl}</code>. Re-run the enable command after you deploy to production.
      </p>
    </div>
  );
}
