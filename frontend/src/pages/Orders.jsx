// frontend/src/pages/Orders.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from 'react-router-dom';
import { api } from "../api";

/**
 * Orders page
 * - CRUD básico (igual al tuyo)
 * - Botones para abrir HTML/PDF del Work Order o Pick Up Order
 *   según el tipo de orden y su estimateId vinculado.
 *
 * Para Work Order:
 *   HTML:  /api/orders/:id/work/html
 *   PDF:   /api/orders/:id/work/pdf
 * Para Pick Up:
 *   HTML:  /api/orders/:id/pickup/html
 *   PDF:   /api/orders/:id/pickup/pdf
 */
export default function Orders() {
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [estimates, setEstimates] = useState([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);

  function makeForm(data = {}) {
    return {
      number: "(auto)",
      date: new Date().toISOString().slice(0, 10),
      type: "Work Order",
      estimateId: "",
      clientName: "",
      startDate: "",
      dueDate: "",
      status: "Open",
      title: "",
      ...data,
    };
  }
  const [form, setForm] = useState(makeForm());

  async function reload() {
    const [ords, ests] = await Promise.all([api.orders(), api.estimates()]);
    setOrders(ords || []);
    setEstimates(ests || []);
  }
  useEffect(() => {
    reload().catch(console.error);
  }, []);

  useEffect(()=>{
    const id = searchParams.get('openOrder');
    if (id && orders.length) {
      const o = orders.find(or => String(or.id) === String(id));
      if (o) openEdit(o);
    }
  }, [searchParams, orders]);

  const filtered = useMemo(() => {
    const s = query.trim().toLowerCase();
    if (!s) return orders;
    return orders.filter((r) =>
      [r.number, r.clientName, r.status, r.type].some((x) =>
        String(x || "").toLowerCase().includes(s)
      )
    );
  }, [orders, query]);

  function openNew() {
    setEdit(null);
    setForm(makeForm());
    setOpen(true);
  }
  function openEdit(row) {
    setEdit(row);
    setForm(
      makeForm({
        ...row,
        startDate: row.startDate ? String(row.startDate).slice(0,10) : "",
        dueDate: row.dueDate ? String(row.dueDate).slice(0,10) : "",
      })
    );
    setOpen(true);
  }

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };

  function onEstimateChange(e) {
    const id = e.target.value;
    const est = estimates.find((es) => String(es.id) === String(id));
    setForm((f) => ({
      ...f,
      estimateId: id,
      clientName: est?.clientName || est?.clientId || "",
      title: (est?.items?.[0]?.description || "").slice(0, 80),
    }));
  }

  async function onSave() {
    try {
      setSaving(true);
      const payload = {
        number: form.number,
        date: form.date,
        type: form.type,
        estimateId: form.estimateId || null,
        clientName: form.clientName,
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
        status: form.status,
        title: form.title,
      };
      if (edit?.id) await api.updOrder(edit.id, payload);
      else await api.addOrder(payload);
      await reload();
      setOpen(false);
    } catch (e) {
      alert(e.message || "Error saving order");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id) {
    if (!window.confirm("Delete this order?")) return;
    await api.delOrder(id);
    await reload();
  }

  // Helpers para URLs de HTML/PDF por tipo
  function htmlUrl(row) {
    if (!row?.id) return "#";
    return row.type === "Work Order"
      ? `http://localhost:4000/api/orders/${row.id}/work/html`
      : `http://localhost:4000/api/orders/${row.id}/pickup/html`;
  }
  function pdfUrl(row) {
    if (!row?.id) return "#";
    return row.type === "Work Order"
      ? `http://localhost:4000/api/orders/${row.id}/work/pdf`
      : `http://localhost:4000/api/orders/${row.id}/pickup/pdf`;
  }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ flex: 1, margin: 0 }}>Orders</h2>
        <input
          className="input"
          placeholder="Search…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 260 }}
        />
        <button className="btn primary" onClick={openNew}>
          + New order
        </button>
      </div>

      <div style={{ marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Client</th>
              <th>Type</th>
              <th>Status</th>
              <th className="nowrap">Docs</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} style={{ cursor: "pointer" }}>
                <td onClick={() => openEdit(r)}>{r.number}</td>
                <td onClick={() => openEdit(r)}>{String(r.date || "").slice(0,10)}</td>
                <td onClick={() => openEdit(r)}>{r.clientName || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.type || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.status || "—"}</td>
                <td className="nowrap">
                  {r.id ? (
                    <>
                      <a className="btn small" href={pdfUrl(r)} target="_blank" rel="noreferrer">PDF</a>
                      <a className="btn small" href={htmlUrl(r)} target="_blank" rel="noreferrer">HTML</a>
                    </>
                  ) : "—"}
                </td>
                <td>
                  <button
                    className="btn small danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(r.id);
                    }}
                  >
                    Del
                  </button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: 20 }}>
                  No orders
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
              <strong>{edit ? "Edit order" : "New order"}</strong>
              <div className="row">
                {edit?.id && (
                  <>
                    <a className="btn small" href={htmlUrl(edit)} target="_blank" rel="noreferrer">Preview HTML</a>
                    <a className="btn small" href={pdfUrl(edit)} target="_blank" rel="noreferrer">PDF</a>
                  </>
                )}
                <button className="btn" onClick={() => setOpen(false)}>Close</button>
              </div>
            </div>

            <div className="modal-body">
              <div className="grid-2">
                <label>
                  <div>Number</div>
                  <input
                    className="input"
                    name="number"
                    value={form.number}
                    onChange={onChange}
                  />
                </label>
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
                  <div>Type</div>
                  <select
                    className="input"
                    name="type"
                    value={form.type}
                    onChange={onChange}
                  >
                    <option value="Work Order">Work Order</option>
                    <option value="Pick Up">Pick Up</option>
                  </select>
                </label>

                <label>
                  <div>Estimate</div>
                  <select
                    className="input"
                    name="estimateId"
                    value={form.estimateId}
                    onChange={onEstimateChange}
                  >
                    <option value="">— select —</option>
                    {estimates.map((es) => (
                      <option key={es.id} value={es.id}>
                        {es.number || es.id} — {es.clientName || es.clientId || ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <div>Client</div>
                  <input
                    className="input"
                    name="clientName"
                    value={form.clientName}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Start Date</div>
                  <input
                    className="input"
                    type="date"
                    name="startDate"
                    value={form.startDate}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Due Date</div>
                  <input
                    className="input"
                    type="date"
                    name="dueDate"
                    value={form.dueDate}
                    onChange={onChange}
                    disabled={form.type === "Pick Up"}
                  />
                </label>
                <label>
                  <div>Status</div>
                  <input
                    className="input"
                    name="status"
                    value={form.status}
                    onChange={onChange}
                  />
                </label>
                <label>
                  <div>Title</div>
                  <input
                    className="input"
                    name="title"
                    value={form.title}
                    onChange={onChange}
                    placeholder="Optional title/notes"
                  />
                </label>
              </div>
            </div>

            <div className="modal-foot">
              <button className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                className="btn primary"
                disabled={saving}
                onClick={onSave}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
