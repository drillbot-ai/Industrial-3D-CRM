import React, { useEffect, useMemo, useState } from "react";
import { api, uploadFile, toFileUrl } from "../api";

/**
 * Purchases page - renamed to PurchasesOld (will be used as a tab inside new Purchases)
 *
 * Allows the user to record and manage purchases of components.  Each
 * purchase captures the component id, name snapshot, quantity, unit
 * price, vendor and date.  Purchases can be created, edited and
 * deleted.  A search box filters the list by component name or
 * vendor.
 */
export default function PurchasesOld() {
  const [purchases, setPurchases] = useState([]);
  const [components, setComponents] = useState([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key:'date', dir:'desc'});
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
    purchaseLink: "",
    invoiceFile: "", // path returned by backend
  category: "parts",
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

  const sorted = useMemo(()=> {
    const arr=[...filtered]; const { key, dir } = sort; const mul= dir==='asc'?1:-1;
    arr.sort((a,b)=> {
      let av,bv;
      switch(key){
        case 'date': av=a.date; bv=b.date; break;
        case 'component': av=a.componentName||a.componentId||''; bv=b.componentName||b.componentId||''; break;
        case 'qty': av=Number(a.quantity)||0; bv=Number(b.quantity)||0; return (av-bv)*mul;
        case 'unit': av=Number(a.unitPrice)||0; bv=Number(b.unitPrice)||0; return (av-bv)*mul;
        case 'total': av=Number(a.total || ( (Number(a.unitPrice)||0)*(Number(a.quantity)||0))); bv=Number(b.total || ( (Number(b.unitPrice)||0)*(Number(b.quantity)||0))); return (av-bv)*mul;
        case 'vendor': av=a.vendor||''; bv=b.vendor||''; break;
        case 'category': av=a.category||''; bv=b.category||''; break;
        default: av=a.date; bv=b.date; break;
      }
      const an=Number(av); const bn=Number(bv);
      if(!isNaN(an)&&!isNaN(bn)) return (an-bn)*mul;
      return String(av||'').localeCompare(String(bv||''))*mul;
    });
    return arr;
  }, [filtered, sort]);
  function toggleSort(k){ setSort(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'}); }
  const ind = k => sort.key===k? (sort.dir==='asc'?'▲':'▼') : '';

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
      purchaseLink: "",
      invoiceFile: "",
  category: "parts",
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
      purchaseLink: p.purchaseLink || "",
      invoiceFile: p.invoiceFile || "",
  category: p.category || "parts",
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
        purchaseLink: form.purchaseLink,
        invoiceFile: form.invoiceFile,
  category: form.category || 'parts',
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
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('date')}>Date {ind('date')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('component')}>Component {ind('component')}</th>
              <th style={{textAlign:'right',cursor:'pointer'}} onClick={()=>toggleSort('qty')}>Qty {ind('qty')}</th>
              <th style={{textAlign:'right',cursor:'pointer'}} onClick={()=>toggleSort('unit')}>Unit {ind('unit')}</th>
              <th style={{textAlign:'right',cursor:'pointer'}} onClick={()=>toggleSort('total')}>Total {ind('total')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('vendor')}>Vendor {ind('vendor')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('category')}>Cat {ind('category')}</th>
              <th>Link</th>
              <th>Invoice</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => {
              const isImg = p.invoiceFile && /\.(png|jpe?g|gif|webp)$/i.test(p.invoiceFile);
              const isPdf = p.invoiceFile && /\.pdf$/i.test(p.invoiceFile);
              return (
                <tr key={p.id} onClick={(e)=> { if(e.target && e.target.closest && e.target.closest('a,button,img')) return; openEdit(p); }} style={{ cursor: "pointer" }}>
                  <td>{p.id}</td>
                  <td>{p.date?.slice(0, 10)}</td>
                  <td>{p.componentName || p.componentId || "—"}</td>
                  <td style={{ textAlign: "right" }}>{p.quantity}</td>
                  <td style={{ textAlign: "right" }}>${(Number(p.unitPrice) || 0).toFixed(2)}</td>
                  <td style={{ textAlign: "right" }}>${(Number(p.total) || 0).toFixed(2)}</td>
                  <td>{p.vendor || "—"}</td>
                  <td>{p.category||'—'}</td>
                  <td>{p.purchaseLink ? <a href={p.purchaseLink} target="_blank" rel="noreferrer" onClick={e=> e.stopPropagation()} style={{color:'#2563eb'}}>Link</a> : '—'}</td>
                  <td>
                    {p.invoiceFile ? (
                      isImg ? <img className="thumb" src={toFileUrl(p.invoiceFile)} alt="invoice" style={{width:38,height:38,objectFit:'cover',borderRadius:6,border:'1px solid #eee'}} onClick={e=> e.stopPropagation()} /> : (
                        <a href={toFileUrl(p.invoiceFile)} target="_blank" rel="noreferrer" onClick={e=> e.stopPropagation()} style={{fontSize:12}}>PDF</a>
                      )
                    ) : '—'}
                  </td>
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
              );
            })}
            {!sorted.length && (
              <tr>
                <td colSpan={11} style={{ textAlign: "center", padding: 20 }}>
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
              <div className="grid-2" style={{alignItems:'flex-start'}}>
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
                  <div>Category</div>
                  <select name="category" className="input" value={form.category} onChange={onChange}>
                    <option value="parts">Parts</option>
                    <option value="services">Services</option>
                    <option value="tools">Tools</option>
                    <option value="equipment">Equipment</option>
                    <option value="shipping">Shipping</option>
                    <option value="taxes">Taxes</option>
                    <option value="other">Other</option>
                  </select>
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
                <label>
                  <div>Purchase Link (URL)</div>
                  <input
                    className="input"
                    name="purchaseLink"
                    placeholder="https://..."
                    value={form.purchaseLink}
                    onChange={onChange}
                  />
                </label>
                <label style={{gridColumn:'1/-1'}}>
                  <div>Invoice File (image or PDF)</div>
                  <div style={{display:'flex', gap:12, alignItems:'center'}}>
                    {form.invoiceFile ? (
                      /\.(png|jpe?g|gif|webp)$/i.test(form.invoiceFile) ? <img className="thumb" src={toFileUrl(form.invoiceFile)} alt="invoice" style={{width:80,height:80,objectFit:'cover',borderRadius:8,border:'1px solid #eee'}} /> : <a href={toFileUrl(form.invoiceFile)} target="_blank" rel="noreferrer" style={{fontSize:13}}>Open invoice</a>
                    ) : <div style={{width:80,height:80,background:'#f3f4f6',border:'1px solid #e5e7eb',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',fontSize:12,color:'#999'}}>No file</div>}
                    <div>
                      <input type="file" accept="image/*,.pdf" onChange={async e=> { const f=e.target.files?.[0]; if(!f) return; try { const up = await uploadFile(f); setForm(s=> ({...s, invoiceFile: up.path||up.url||''})); } catch(err){ alert('Upload failed'); } }} />
                      {form.invoiceFile && <button type="button" className="btn small" style={{marginTop:4}} onClick={()=> setForm(s=> ({...s, invoiceFile:""}))}>Remove</button>}
                    </div>
                  </div>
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