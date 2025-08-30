import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api";

/**
 * Purchases page
 *
 * Allows the user to record and manage purchases of components.  Each
 * purchase captures the component id, name snapshot, quantity, unit
 * price, vendor and date.  Purchases can be created, edited and
 * deleted.  A search box filters the list by component name or
 * vendor.
 */
export default function Purchases() {
  const [purchases, setPurchases] = useState([]);
  const [components, setComponents] = useState([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    componentId: "",
    componentName: "",
    quantity: 1,
    unitPrice: 0,
    vendor: "",
    notes: "",
  });

  async function reload() {
    const [ps, comps] = await Promise.all([api.purchases(), api.components()]);
    setPurchases(ps || []);
    setComponents(comps || []);
  }
  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const filtered = useMemo(() => {
    const s = query.trim().toLowerCase();
    if (!s) return purchases;
    return purchases.filter((p) => {
      return [p.componentName, p.vendor].some((x) => String(x || "").toLowerCase().includes(s));
    });
  }, [purchases, query]);

  function openNew() {
    setEdit(null);
    setForm({
      date: new Date().toISOString().slice(0, 10),
      componentId: "",
      componentName: "",
      quantity: 1,
      unitPrice: 0,
      vendor: "",
      notes: "",
    });
    setOpen(true);
  }
  function openEdit(p) {
    setEdit(p);
    setForm({
      date: p.date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      componentId: p.componentId || "",
      componentName: p.componentName || "",
      quantity: p.quantity || 1,
      unitPrice: p.unitPrice || 0,
      vendor: p.vendor || "",
      notes: p.notes || "",
    });
    setOpen(true);
  }
  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };
  async function onSave() {
    try {
      setSaving(true);
      const payload = {
        date: form.date,
        componentId: form.componentId || null,
        componentName: form.componentId
          ? components.find((c) => String(c.id) === String(form.componentId))?.name || ""
          : form.componentName,
        quantity: Number(form.quantity) || 0,
        unitPrice: Number(form.unitPrice) || 0,
        vendor: form.vendor,
        notes: form.notes,
      };
      if (edit?.id) await api.updPurchase(edit.id, payload);
      else await api.addPurchase(payload);
      await reload();
      setOpen(false);
    } catch (e) {
      alert(e.message || "Error saving purchase");
    } finally {
      setSaving(false);
    }
  }
  async function onDelete(id) {
    if (!window.confirm("Delete this purchase?")) return;
    await api.delPurchase(id);
    await reload();
  }
  return (
    <div className="card">
      <div className="row">
        <h2 style={{ flex: 1, margin: 0 }}>Purchases</h2>
        <input
          className="input"
          placeholder="Search…"
          style={{ maxWidth: 260 }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="btn primary" onClick={openNew}>
          + New purchase
        </button>
      </div>
      <div style={{ marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Date</th>
              <th>Component</th>
              <th>Qty</th>
              <th>Unit Price</th>
              <th>Total</th>
              <th>Vendor</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} onClick={() => openEdit(p)} style={{ cursor: "pointer" }}>
                <td>{p.id}</td>
                <td>{p.date?.slice(0, 10)}</td>
                <td>{p.componentName || p.componentId || "—"}</td>
                <td style={{ textAlign: "right" }}>{p.quantity}</td>
                <td style={{ textAlign: "right" }}>${(Number(p.unitPrice) || 0).toFixed(2)}</td>
                <td style={{ textAlign: "right" }}>${(Number(p.total) || 0).toFixed(2)}</td>
                <td>{p.vendor || "—"}</td>
                <td>
                  <button
                    className="btn small danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(p.id);
                    }}
                  >
                    Del
                  </button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 20 }}>
                  No purchases
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{edit ? "Edit purchase" : "New purchase"}</strong>
              <button className="btn" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <div className="modal-body">
              <div className="grid-2">
                <label>
                  <div>Date</div>
                  <input
                    className="input"
                    type="date"
                    name="date"
                    value={form.date}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Component</div>
                  <select
                    className="input"
                    name="componentId"
                    value={form.componentId}
                    onChange={onChange}
                  >
                    <option value="">— custom —</option>
                    {components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {!form.componentId && (
                    <input
                      className="input"
                      style={{ marginTop: 8 }}
                      placeholder="Component name"
                      name="componentName"
                      value={form.componentName}
                      onChange={onChange}
                    />
                  )}
                </label>
                <label>
                  <div>Quantity</div>
                  <input
                    className="input"
                    name="quantity"
                    type="number"
                    min="0"
                    value={form.quantity}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Unit price</div>
                  <input
                    className="input"
                    name="unitPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unitPrice}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Vendor</div>
                  <input
                    className="input"
                    name="vendor"
                    value={form.vendor}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Notes</div>
                  <input
                    className="input"
                    name="notes"
                    value={form.notes}
                    onChange={onChange}
                  />
                </label>
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={saving} onClick={onSave}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}