import React, { useEffect, useState } from "react";
import { api } from "../api";
import "./settings.css";

export default function Settings() {
  const [s, setS] = useState({
    company: "LUNVYR",
    brandColor: "#111827",
    taxRateNYC: 0.08875,
    email: "",
    phone: "",
    website: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    zip: "",
    country: "",
    logoUrl: "",
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => res && setS(res))
      .finally(() => setLoading(false));
  }, []);

  const on = (k, v) => setS((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await api.saveSettings(s);
      // notifica al layout que refresque branding
      window.dispatchEvent(new CustomEvent("settings:changed"));
      alert("Settings saved");
    } catch (e) {
      alert("Error saving settings: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const resetDb = async () => {
    if (!window.confirm("This will wipe all data (testing only). Continue?")) return;
    try {
      // The API exposes resetDatabase() to avoid name collision.  Use
      // resetDatabase instead of the old resetDb helper.
      if (typeof api.resetDatabase === "function") {
        await api.resetDatabase();
      } else if (typeof api.resetDb === "function") {
        // fallback for older API versions
        await api.resetDb();
      }
      alert("Database reset complete");
    } catch (e) {
      alert("Reset failed: " + e.message);
    }
  };

  if (loading) return <div className="card">Loading…</div>;

  const companyLine = s.company;

  return (
    <div className="card">
      <h2 className="title" style={{ marginTop: 0 }}>
        Settings
      </h2>

      <div className="grid-2">
        <label>
          <div>Company</div>
          <input className="input" value={s.company} onChange={(e) => on("company", e.target.value)} />
        </label>
        <label>
          <div>Brand Color</div>
          <input
            className="input"
            value={s.brandColor}
            onChange={(e) => on("brandColor", e.target.value)}
          />
        </label>

        <label>
          <div>Tax Rate (NYC)</div>
          <input
            className="input"
            value={s.taxRateNYC}
            onChange={(e) => on("taxRateNYC", e.target.value)}
          />
        </label>
        <label>
          <div>Logo URL</div>
          <input
            className="input"
            placeholder="/files/logo.png or https://…"
            value={s.logoUrl}
            onChange={(e) => on("logoUrl", e.target.value)}
          />
        </label>

        <label>
          <div>Email</div>
          <input className="input" value={s.email} onChange={(e) => on("email", e.target.value)} />
        </label>
        <label>
          <div>Phone</div>
          <input className="input" value={s.phone} onChange={(e) => on("phone", e.target.value)} />
        </label>

        <label>
          <div>Website</div>
          <input
            className="input"
            value={s.website}
            onChange={(e) => on("website", e.target.value)}
          />
        </label>
        <div />

        <label>
          <div>Address line 1</div>
          <input
            className="input"
            value={s.addressLine1}
            onChange={(e) => on("addressLine1", e.target.value)}
          />
        </label>
        <label>
          <div>Address line 2</div>
          <input
            className="input"
            value={s.addressLine2}
            onChange={(e) => on("addressLine2", e.target.value)}
          />
        </label>

        <label>
          <div>City</div>
          <input className="input" value={s.city} onChange={(e) => on("city", e.target.value)} />
        </label>
        <label>
          <div>State</div>
          <input className="input" value={s.state} onChange={(e) => on("state", e.target.value)} />
        </label>

        <label>
          <div>ZIP</div>
          <input className="input" value={s.zip} onChange={(e) => on("zip", e.target.value)} />
        </label>
        <label>
          <div>Country</div>
          <input
            className="input"
            value={s.country}
            onChange={(e) => on("country", e.target.value)}
          />
        </label>
      </div>

      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn primary" onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button className="btn danger" onClick={resetDb}>
          Reset database (testing)
        </button>
      </div>
    </div>
  );
}
