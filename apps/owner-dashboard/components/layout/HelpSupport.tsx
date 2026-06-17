import { SUPPORT_EMAIL } from "../../lib/brand";

export function HelpSupport() {
  return (
    <div className="card" style={{ maxWidth: 640, marginTop: 20 }}>
      <h3 style={{ marginTop: 0 }}>Help & support</h3>
      <p className="muted" style={{ marginBottom: 12 }}>
        Questions about alerts, inventory, or your account? Our team is happy to help.
      </p>
      <a className="btn-secondary" href={`mailto:${SUPPORT_EMAIL}`} style={{ display: "inline-flex" }}>
        Email {SUPPORT_EMAIL}
      </a>
    </div>
  );
}
