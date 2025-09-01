// frontend/src/pages/Orders.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from 'react-router-dom';
import { api, toFileUrl } from "../api";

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
  const [settings, setSettings] = useState(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  // unified preview modal
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewRecord, setPreviewRecord] = useState(null);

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
  sidemark: "",
  po: "",
  createdBy: "",
      ...data,
    };
  }
  const [form, setForm] = useState(makeForm());

  async function reload() {
    const [ords, ests, st] = await Promise.all([api.orders(), api.estimates(), api.getSettings?.() || api.settings()]);
    setOrders(ords || []);
    setEstimates(ests || []);
    setSettings(st || null);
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
        sidemark: form.sidemark || "",
        po: form.po || "",
        createdBy: form.createdBy || "",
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
  function buildHtmlUrl(row){
    if(!row?.id) return '#';
    const base = import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api';
    const kind = row.type === 'Work Order' ? 'work' : 'pickup';
    return `${base}/orders/${row.id}/${kind}/html`;
  }
  async function openPreview(row){
    if(!row?.id) return; setPreviewLoading(true); setPreviewHtml("");
    setPreviewTitle(`${row.type||'Order'} ${row.number||row.id}`); setPreviewRecord(row);
    try{ const res= await fetch(buildHtmlUrl(row)); const html= await res.text(); setPreviewHtml(html);}catch(e){ setPreviewHtml(`<div style='padding:16px;color:#b91c1c'>Failed: ${e.message}</div>`);} finally { setPreviewLoading(false);} }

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
              <th>Photo</th>
              <th>#</th>
              <th>Date</th>
              <th>Client</th>
              <th>Type</th>
              <th>Status</th>
              <th>Sidemark</th>
              <th>PO</th>
              <th>Created By</th>
              <th className="nowrap">Actions</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => { const items= Array.isArray(r.items)? r.items: []; const firstImg= items.find(it=>it.imageUrl)?.imageUrl || items[0]?.imageUrl || ""; return (
              <tr key={r.id} style={{ cursor: "pointer" }}>
                <td>{firstImg ? <img className="thumb" src={firstImg.startsWith('http')?firstImg: (toFileUrl? toFileUrl(firstImg): firstImg)} alt="" /> : '—'}</td>
                <td onClick={() => openEdit(r)}>{r.number}</td>
                <td onClick={() => openEdit(r)}>{String(r.date || "").slice(0,10)}</td>
                <td onClick={() => openEdit(r)}>{r.clientName || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.type || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.status || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.sidemark || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.po || "—"}</td>
                <td onClick={() => openEdit(r)}>{r.createdBy || "—"}</td>
                <td className="nowrap" style={{display:'flex',gap:4}}>
                  <button className="btn small" title="View" onClick={(e)=>{e.stopPropagation();openPreview(r);}}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                  <button className="btn small" title="Edit" onClick={(e)=>{e.stopPropagation();openEdit(r);}}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
                  </button>
                  <button className="btn small danger" title="Delete" onClick={(e)=>{e.stopPropagation();onDelete(r.id);}}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
                  </button>
                </td>
              </tr>
            ); })}
            {!filtered.length && (
              <tr>
                <td colSpan={12} style={{ textAlign: "center", padding: 20 }}>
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
                  <button className="btn small" onClick={()=>openPreview(edit)}>Preview</button>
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
                  <select
                    className="input"
                    name="status"
                    value={form.status}
                    onChange={onChange}
                  >
                    <option value="Open">Open</option>
                    <option value="Closed">Closed</option>
                  </select>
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
                <label>
                  <div>Sidemark</div>
                  <input className="input" name="sidemark" value={form.sidemark} onChange={onChange} />
                </label>
                <label>
                  <div>PO</div>
                  <input className="input" name="po" value={form.po} onChange={onChange} />
                </label>
                <label>
                  <div>Created By</div>
                  <select className="input" name="createdBy" value={form.createdBy} onChange={onChange}>
                    <option value="">— select —</option>
                    {Array.isArray(settings?.security?.users) && settings.security.users.map(u => (
                      <option key={u.id} value={u.name}>{u.name}{u.role?` (${u.role})`:''}</option>
                    ))}
                    {form.createdBy && !(settings?.security?.users||[]).some(u=>u.name===form.createdBy) && (
                      <option value={form.createdBy}>{form.createdBy} (legacy)</option>
                    )}
                  </select>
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
    {(previewLoading || previewHtml) && (
      <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.55)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1100}} onClick={()=>{setPreviewHtml('');setPreviewLoading(false);}}>
        <div style={{background:'#fff', width:'min(1000px,92vw)', maxHeight:'85vh', overflow:'auto', borderRadius:14,boxShadow:'0 8px 30px -4px rgba(0,0,0,.15)', display:'flex', flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center', padding:'12px 20px', borderBottom:'1px solid #e5e7eb'}}>
            <h3 style={{margin:0,fontSize:18}}>{previewTitle}</h3>
            <div style={{display:'flex',alignItems:'center',gap:6}}>
              <button disabled={previewLoading} className="btn small" title="Print" onClick={()=>{ if(!previewHtml) return; const w=window.open('', '_blank'); if(w){ w.document.write(previewHtml); w.document.close(); w.focus(); setTimeout(()=>{try{w.print();}catch{}},300);} }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/></svg>
              </button>
              <button disabled={previewLoading || !previewHtml} className="btn small" title="Download PDF" onClick={async()=>{ try { if(!previewHtml) return; const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; const attempt= async(simpleFlag)=>{ const res= await fetch(`${base}/render/pdf`,{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ html: previewHtml, title: previewTitle, simple: simpleFlag })}); if(!res.ok) throw new Error('Render failed'); return res.blob();}; let blob; try{ blob= await attempt(false);} catch{ blob= await attempt(true);} const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`${(previewTitle||'document').replace(/\s+/g,'_')}.pdf`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url); a.remove();},100);} catch(e){ alert(e.message);} }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="14" height="14" rx="2"/><path d="M17 7h4v13a1 1 0 0 1-1 1H7v-4"/><path d="M12 11v6"/><path d="M9 14h6"/></svg>
              </button>
              <button disabled={previewLoading || !previewHtml} className="btn small" title="Export Word" onClick={()=>{ if(!previewHtml) return; const blob=new Blob([`<!DOCTYPE html><html><head><meta charset='utf-8'></head><body>${previewHtml}</body></html>`],{type:'application/msword'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(previewTitle||'document').replace(/\s+/g,'_')+'.doc'; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url); a.remove();},100); }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v16H4z"/><path d="M8 8l2 8 2-5 2 5 2-8"/></svg>
              </button>
              <button disabled={previewLoading} className="btn small" title="Send" onClick={()=>{ if(!previewRecord) return; const link= buildHtmlUrl(previewRecord); const subj= encodeURIComponent(previewTitle); const body= encodeURIComponent(`Please review: ${link}`); window.location.href=`mailto:?subject=${subj}&body=${body}`; }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22 11 13 2 9Z"/></svg>
              </button>
              <button className="btn small" onClick={()=>{setPreviewHtml('');setPreviewLoading(false);}}>Close</button>
            </div>
          </div>
          <div style={{flex:1, overflow:'auto'}}>
            {previewLoading && <div style={{padding:24}}>Loading…</div>}
            {!previewLoading && previewHtml && <iframe title="preview" style={{border:0,width:'100%',height:'80vh'}} srcDoc={previewHtml} />}
          </div>
        </div>
      </div>
    )}
    </div>
  );
}
