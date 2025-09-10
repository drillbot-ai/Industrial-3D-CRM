import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import "./estimates.css"; // reutilizamos estilos de tabla / modal ya existentes

function Row({ row, clients, onEdit, onDelete }) {
  // Coerce to string for robust matching (ids could be numeric or string)
  const client = clients.find((c) => String(c.id) === String(row.clientId));
  return (
    <tr onClick={() => onEdit(row)} style={{ cursor: "pointer" }}>
      <td>{row.name || "—"}</td>
      <td>{row.role || "—"}</td>
      <td>{row.email || "—"}</td>
      <td>{client?.company || client?.name || "—"}</td>
      <td className="nowrap" onClick={(e) => e.stopPropagation()} style={{display:'flex',gap:4}}>
        <button className="btn small" title="Edit" onClick={() => onEdit(row)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
        </button>
        <button className="btn small danger" title="Delete" onClick={() => onDelete(row.id)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
        </button>
      </td>
    </tr>
  );
}

export default function Contacts() {
  const [rows, setRows] = useState([]);
  const [clients, setClients] = useState([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    role: "",
    email: "",
    phone: "",
    clientId: "",
    notes: "",
  });

  async function safeCall(fn, fallback = []) {
    try {
      const r = await fn();
      return r ?? fallback;
    } catch (e) {
      console.error(e);
      setError((s) => s || e?.message || "Load error");
      return fallback;
    }
  }

  async function reload() {
    setError("");
    // Carga de CLIENTES INDEPENDIENTE (si falla contactos, igual tendremos clientes)
    const cls =
      (await safeCall(
        () =>
          (typeof api.clients === "function"
            ? api.clients()
            : typeof api.getClients === "function"
            ? api.getClients()
            : Promise.resolve([])),
        []
      )) || [];

    // ordénalos un poco para que el select sea amigable
    cls.sort((a, b) =>
      String(a.company || a.name || "").localeCompare(
        String(b.company || b.name || "")
      )
    );
    setClients(cls);

    // Carga de CONTACTOS (si falla, mostramos error pero mantenemos clientes)
    const cs =
      (await safeCall(
        () =>
          (typeof api.contacts === "function"
            ? api.contacts()
            : typeof api.getContacts === "function"
            ? api.getContacts()
            : Promise.resolve([])),
        []
      )) || [];
    setRows(cs);
  }

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const client = clients.find((c) => String(c.id) === String(r.clientId));
      const clientName = client?.company || client?.name || "";
      return [r.name, r.role, r.email, clientName]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(q));
    });
  }, [rows, clients, query]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const { key, dir } = sort;
    const mul = dir === 'asc' ? 1 : -1;
    arr.sort((a,b) => {
      let av, bv;
      if (key === 'client') {
        const ac = clients.find(c=> String(c.id)===String(a.clientId));
        const bc = clients.find(c=> String(c.id)===String(b.clientId));
        av = ac?.company || ac?.name || '';
        bv = bc?.company || bc?.name || '';
      } else {
        av = a[key] ?? '';
        bv = b[key] ?? '';
      }
      const an = Number(av); const bn = Number(bv);
      if(!isNaN(an) && !isNaN(bn)) return (an-bn)*mul;
      return String(av).localeCompare(String(bv))*mul;
    });
    return arr;
  }, [filtered, sort, clients]);

  function toggleSort(k){
    setSort(s => s.key===k ? { key:k, dir: s.dir==='asc' ? 'desc':'asc'} : { key:k, dir:'asc'});
  }
  const indicator = k => sort.key===k ? (sort.dir==='asc' ? '▲':'▼') : '';

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };

  const openNew = () => {
    setEdit(null);
    setForm({
      name: "",
      role: "",
      email: "",
      phone: "",
      clientId: "",
      notes: "",
    });
    setOpen(true);
  };

  const openEdit = (r) => {
    setEdit(r);
    setForm({
      name: r.name || "",
      role: r.role || "",
      email: r.email || "",
      phone: r.phone || "",
      clientId: r.clientId || "",
      notes: r.notes || "",
    });
    setOpen(true);
  };

  async function onDelete(id) {
    if (!window.confirm("Delete this contact?")) return;
    await api.delContact(id);
    await reload();
  }

  async function onSave() {
    try {
      setSaving(true);
      const payload = {
        name: form.name || "",
        role: form.role || "",
        email: form.email || "",
        phone: form.phone || "",
        clientId: form.clientId || "",
        notes: form.notes || "",
      };
      if (edit?.id) await api.updContact(edit.id, payload);
      else await api.addContact(payload);
      await reload();
      setOpen(false);
    } catch (e) {
      alert("Error saving contact: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ margin: 0, flex: 1 }}>Contacts</h2>
        <input
          className="input"
          placeholder="Search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 260 }}
        />
        <button className="btn primary" onClick={openNew}>
          Add
        </button>
      </div>

      {!!error && (
        <div
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: 8,
            background: "#FEF2F2",
            color: "#991B1B",
            border: "1px solid #FECACA",
          }}
        >
          {error}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('name')}>Name {indicator('name')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('role')}>Role {indicator('role')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('email')}>Email {indicator('email')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('client')}>Client {indicator('client')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <Row
                key={r.id}
                row={r}
                clients={clients}
                onEdit={openEdit}
                onDelete={onDelete}
              />
            ))}
            {!sorted.length && (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: 20 }}>
                  No contacts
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
              <strong>{edit ? "Edit contact" : "New contact"}</strong>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
            </div>

            <div className="modal-body">
              <div className="grid-2">
                <label>
                  <div>Name</div>
                  <input className="input" name="name" value={form.name} onChange={onChange} />
                </label>
                <label>
                  <div>Role</div>
                  <input className="input" name="role" value={form.role} onChange={onChange} />
                </label>
              </div>

              <div className="grid-2" style={{ marginTop: 8 }}>
                <label>
                  <div>Email</div>
                  <input className="input" name="email" value={form.email} onChange={onChange} />
                </label>
                <label>
                  <div>Phone</div>
                  <input className="input" name="phone" value={form.phone} onChange={onChange} />
                </label>
              </div>

              <div className="grid-2" style={{ marginTop: 8 }}>
                <label>
                  <div>Client</div>
                  <select
                    className="input"
                    name="clientId"
                    value={form.clientId}
                    onChange={onChange}
                  >
                    <option value="">— select client —</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company || c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <div>Notes</div>
                  <input className="input" name="notes" value={form.notes} onChange={onChange} />
                </label>
              </div>
            </div>

            <div className="modal-foot">
              <button className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={saving} onClick={onSave}>
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
