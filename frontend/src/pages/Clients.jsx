// frontend/src/pages/Clients.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { toFileUrl, uploadFile } from "../api";
import "./estimates.css"; // reutilizamos estilos base/tabla/modal

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

function ClientModal({ open, onClose, initial, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState(
    initial || {
      name: "",
      company: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      state: "",
      zip: "",
      website: "",
      resale: { taxExempt: false, certificateUrl: "" },
      notes: "",
    }
  );

  useEffect(() => {
    setF(
      initial || {
        name: "",
        company: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        state: "",
        zip: "",
        website: "",
        resale: { taxExempt: false, certificateUrl: "" },
        notes: "",
      }
    );
  }, [initial]);

  function setField(k, v) {
    setF((s) => ({ ...s, [k]: v }));
  }

  async function onPickCert(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFile(file); // { url, path }
      const url = res.url || res.path; // backend devuelve ambos
      setF((s) => ({ ...s, resale: { ...s.resale, certificateUrl: url } }));
    } catch (err) {
      alert("Upload failed: " + err.message);
    } finally {
      e.target.value = "";
    }
  }

  async function onSave() {
    try {
      setSaving(true);
      if (initial?.id) {
        await api.updClient(initial.id, f);
      } else {
        await api.addClient(f);
      }
      onSaved && onSaved();
      onClose && onClose();
    } catch (e) {
      alert("Error saving client: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ fontWeight: 700 }}>Edit client</div>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="modal-body">
          <div className="grid-2">
            <input
              className="input"
              placeholder="Name"
              value={f.name}
              onChange={(e) => setField("name", e.target.value)}
            />
            <input
              className="input"
              placeholder="Company"
              value={f.company}
              onChange={(e) => setField("company", e.target.value)}
            />

            <input
              className="input"
              placeholder="Email"
              value={f.email}
              onChange={(e) => setField("email", e.target.value)}
            />
            <input
              className="input"
              placeholder="Phone"
              value={f.phone}
              onChange={(e) => setField("phone", e.target.value)}
            />

            <input
              className="input"
              placeholder="Address"
              value={f.address}
              onChange={(e) => setField("address", e.target.value)}
            />
            <input
              className="input"
              placeholder="City"
              value={f.city}
              onChange={(e) => setField("city", e.target.value)}
            />

            <input
              className="input"
              placeholder="State"
              value={f.state}
              onChange={(e) => setField("state", e.target.value)}
            />
            <input
              className="input"
              placeholder="ZIP"
              value={f.zip}
              onChange={(e) => setField("zip", e.target.value)}
            />

            <input
              className="input"
              placeholder="Website"
              value={f.website}
              onChange={(e) => setField("website", e.target.value)}
            />
            <div className="row" style={{ gap: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={!!f?.resale?.taxExempt}
                  onChange={(e) =>
                    setF((s) => ({
                      ...s,
                      resale: { ...s.resale, taxExempt: e.target.checked },
                    }))
                  }
                />
                Tax Exempt
              </label>

              <div className="row" style={{ gap: 8 }}>
                <label className="btn small" style={{ cursor: "pointer" }}>
                  Upload certificate (PDF/JPG)
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    style={{ display: "none" }}
                    onChange={onPickCert}
                  />
                </label>

                {f?.resale?.certificateUrl ? (
                  <a
                    className="btn small"
                    href={toFileUrl(f.resale.certificateUrl)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View current file
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={saving} onClick={onSave}>
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Clients() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const navigate = useNavigate();

  async function refresh() {
    const cs = await api.clients();
    setRows(cs);
  }
  useEffect(() => {
    refresh().catch(console.error);
  }, []);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return rows;
    return rows.filter((r) =>
      [r.name, r.company, r.email, `${r.city}, ${r.state}`]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(n))
    );
  }, [rows, q]);

  // Sorting by name (requested: clients by name)
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  function toggleSort(k){
    setSort(s => s.key===k ? { key:k, dir: s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'});
  }
  const indicator = (k)=> sort.key===k ? (sort.dir==='asc'?'▲':'▼') : '';
  const sorted = useMemo(()=> {
    const arr = [...filtered];
    const { key, dir } = sort; const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=> {
      let va=a[key]??''; let vb=b[key]??'';
      const na=Number(va), nb=Number(vb);
      if(!isNaN(na)&&!isNaN(nb) && va!=='' && vb!=='') return (na-nb)*mul;
      return String(va).localeCompare(String(vb))*mul;
    });
    return arr;
  }, [filtered, sort]);

  async function remove(id) {
    if (!window.confirm("Delete client?")) return;
    await api.delClient(id);
    refresh();
  }

  return (
    <div className="page">
      <div className="card" style={{display:'flex',flexDirection:'column',gap:12}}>
        <div className="row between" style={{alignItems:'center'}}>
          <h2 style={{margin:0}}>Clients</h2>
          <div className="row">
            <input
              className="input"
              placeholder="Search..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button
              className="btn primary"
              onClick={() => {
                setEdit(null);
                setOpen(true);
              }}
            >
              Add
            </button>
          </div>
        </div>
        <table className="table" style={{margin:0}}>
          <thead>
            <tr>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('name')}>NAME {indicator('name')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('company')}>COMPANY {indicator('company')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('email')}>EMAIL {indicator('email')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('city')}>CITY, STATE {indicator('city')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('resale')}>RESALE {indicator('resale')}</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length ? (
              sorted.map((r) => (
                <tr
                  key={r.id}
                  style={{ cursor: "pointer" }}
                  onClick={(e) => {
                    if (
                      e.target.closest("button") ||
                      e.target.closest("a")
                    ) return;
                    navigate(`/clientdashboard/${r.id}`);
                  }}
                >
                  <td>{r.name}</td>
                  <td>{r.company}</td>
                  <td>{r.email}</td>
                  <td>
                    {r.city}, {r.state}
                  </td>
                  <td>{r?.resale?.taxExempt ? "Yes" : "No"}</td>
                  <td className="row" style={{ gap: 4 }}>
                    <button
                      className="btn small"
                      title="Edit"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEdit(r);
                        setOpen(true);
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
                    </button>
                    <button
                      className="btn small danger"
                      title="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(r.id);
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
                    </button>
                    {r?.resale?.certificateUrl && (
                      <button
                        className="btn small"
                        title="View certificate"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(toFileUrl(r.resale.certificateUrl), '_blank','noopener');
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} style={{ color: "#6b7280" }}>No clients</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ClientModal
        open={open}
        onClose={() => setOpen(false)}
        initial={edit}
        onSaved={refresh}
      />
    </div>
  );
}