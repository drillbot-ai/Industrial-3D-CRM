// frontend/src/pages/Products.jsx
import React, { useEffect, useMemo, useState } from "react";
import { api, toFileUrl, uploadFile } from "../api";

const VOLTAGES = ["12", "24", "120", "240"];
const WATTAGES = ["15", "25", "40", "60", "75", "100"];
const SOCKETS  = ["E12", "E14", "E26", "E27", "GU10", "GU24", "G4", "G9"];
const FINISHES = ["Satin Brass", "Unfinished Brass", "Black", "White", "Chrome", "Nickel", "Bronze", "Other"];

function blankProduct() {
  return {
    name: "",
    sku: "",
    price: "",
    image: "",
    specs: {
      voltage: "120",
      wattage: "60",
      socket: "E26",
      finish: "Satin Brass",
      dimensions: { width: "", height: "", depth: "" }, // <<< nuevo
    },
    bom: [], // [{ componentId, qty }]
  };
}

export default function Products() {
  const [rows, setRows] = useState([]);
  const [components, setComponents] = useState([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key:'name', dir:'asc'});
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(blankProduct());
  const [selComp, setSelComp] = useState("");
  const [selQty, setSelQty] = useState("1");

  async function reload() {
    const [ps, cs] = await Promise.all([api.products(), api.components()]);
    setRows(ps);
    setComponents(cs);
  }
  useEffect(() => { reload().catch(console.error); }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return rows;
    return rows.filter(r => [r.name, r.sku].some(x => x?.toLowerCase().includes(q)));
  }, [rows, query]);

  const sorted = useMemo(()=> {
    const arr=[...filtered]; const { key, dir } = sort; const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=> {
      let av, bv;
      if(key==='components') { av = (a.bom||[]).length; bv = (b.bom||[]).length; return (av-bv)*mul; }
      av = a[key]; bv = b[key];
      if(key==='price'){ return ((Number(av)||0)-(Number(bv)||0))*mul; }
      const an=Number(av); const bn=Number(bv);
      if(!isNaN(an) && !isNaN(bn)) return (an-bn)*mul;
      return String(av||'').localeCompare(String(bv||''))*mul;
    });
    return arr;
  },[filtered, sort]);
  function toggleSort(k){ setSort(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'}); }
  const indicator = k => sort.key===k? (sort.dir==='asc'?'▲':'▼') : '';

  function openNew() {
    setEdit(null);
    setForm(blankProduct());
    setOpen(true);
  }
  function openEdit(r) {
    setEdit(r);
    setForm({
      name: r.name || "",
      sku: r.sku || "",
      price: r.price ?? "",
      image: r.image || r.imageUrl || "",
      specs: {
        voltage: r.specs?.voltage || "120",
        wattage: r.specs?.wattage || "60",
        socket:  r.specs?.socket  || "E26",
        finish:  r.specs?.finish  || "",
        dimensions: {
          width:  r.specs?.dimensions?.width  || "",
          height: r.specs?.dimensions?.height || "",
          depth:  r.specs?.dimensions?.depth  || "",
        },
      },
      bom: Array.isArray(r.bom) ? r.bom : [],
    });
    setOpen(true);
  }

  const bomCost = useMemo(() =>
    form.bom.reduce((sum, it) => {
      const comp = components.find(c => c.id === it.componentId);
      const qty = Number(it.qty) || 0;
      return sum + (Number(comp?.cost) || 0) * qty;
    }, 0), [form.bom, components]);

  function upd(path, value) {
    setForm(prev => {
      const next = structuredClone(prev);
      const parts = path.split(".");
      let cur = next;
      for (let i = 0; i < parts.length - 1; i++) {
        cur[parts[i]] ??= {};
        cur = cur[parts[i]];
      }
      cur[parts.at(-1)] = value;
      return next;
    });
  }

  async function chooseImage(file) {
    if (!file) return;
    const { path } = await uploadFile(file);
    setForm(f => ({ ...f, image: path }));
  }

  function addBom(compId, qty) {
    if (!compId) return;
    // Normaliza a número para coincidir con ids numéricos del backend
    const cidNum = isNaN(Number(compId)) ? compId : Number(compId);
    setForm(f => {
      const q = Number(qty) || 1;
      const exists = f.bom.find(b => String(b.componentId) === String(cidNum));
      if (exists) {
        return {
          ...f,
            bom: f.bom.map(b => String(b.componentId) === String(cidNum)
              ? { ...b, qty: (Number(b.qty) || 0) + q }
              : b)
        };
      }
      return { ...f, bom: [...f.bom, { componentId: cidNum, qty: q }] };
    });
  }
  function delBom(compId) {
    const cidNum = isNaN(Number(compId)) ? compId : Number(compId);
    setForm(f => ({ ...f, bom: f.bom.filter(b => String(b.componentId) !== String(cidNum)) }));
  }

  async function onSave() {
    try {
      setSaving(true);
      const payload = { ...form, price: Number(form.price || 0) };
      if (edit?.id) await api.updProduct(edit.id, payload);
      else await api.addProduct(payload);
      await reload();
      setOpen(false);
    } catch (e) {
      alert(`Error saving product: ${e.message}`);
    } finally { setSaving(false); }
  }

  async function onDelete(id) {
    if (!confirm("Delete product?")) return;
    await api.delProduct(id);
    await reload();
  }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ margin: 0, flex: 1 }}>Products</h2>
        <input className="input" placeholder="Search..." value={query} onChange={e => setQuery(e.target.value)} style={{ maxWidth: 260 }} />
        <button className="btn primary" onClick={openNew}>Add</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Photo</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('name')}>Name {indicator('name')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('sku')}>SKU {indicator('sku')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('price')}>Price {indicator('price')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('components')}>Components {indicator('components')}</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(r => (
              <tr
                key={r.id}
                onClick={() => openEdit(r)}
                style={{ cursor: 'pointer' }}
                title="Click to view / edit"
              >
                <td>
                  {r.image ? (
                    <img
                      alt=""
                      className="thumb"
                      src={toFileUrl(r.image)}
                      onClick={e => e.stopPropagation()} // prevent opening modal when clicking the image
                    />
                  ) : (
                    "-"
                  )}
                </td>
                <td>{r.name}</td>
                <td>{r.sku}</td>
                <td>${Number(r.price || 0).toFixed(2)}</td>
                <td>{Array.isArray(r.bom) ? r.bom.length : 0}</td>
                <td style={{ whiteSpace: "nowrap", display:'flex',gap:4 }} onClick={e => e.stopPropagation()}>
                  <button className="btn small" title="Edit" onClick={() => openEdit(r)}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
                  </button>
                  <button className="btn small danger" title="Delete" onClick={() => onDelete(r.id)}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
                  </button>
                </td>
              </tr>
            ))}
            {!sorted.length && <tr><td colSpan="6" style={{ textAlign: "center", padding: 20 }}>No products</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal" style={{ maxWidth: 980 }} onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{edit ? "Edit product" : "New product"}</strong>
              <button className="btn" onClick={() => setOpen(false)}>Close</button>
            </div>

            <div className="modal-body">
              <div className="grid-2" style={{ alignItems: "start", gap: 16 }}>
                {/* PREVIEW + COST */}
                <div>
                  <div style={{
                    width: 280, height: 260, border: "1px solid #ddd", borderRadius: 8,
                    overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: "#fafafa"
                  }}>
                    {form.image ? (
                      <img
                        className="thumb"
                        style={{ width: "100%", height: "100%", objectFit: "contain" }}
                        src={toFileUrl(form.image)}
                        alt="preview"
                      />
                    ) : (
                      <span style={{ color: "#999" }}>No image</span>
                    )}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <label className="btn">
                      Choose image
                      <input type="file" style={{ display: "none" }} onChange={e => chooseImage(e.target.files?.[0])} />
                    </label>
                  </div>

                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>BOM cost estimate</div>
                    <div>${bomCost.toFixed(2)}</div>
                    <div style={{ color: "#666", fontSize: 12 }}>
                      Margin vs Price (${Number(form.price || 0).toFixed(2)}): {(
                        Number(form.price || 0) ? (100 - (bomCost / Number(form.price || 0)) * 100) : 0
                      ).toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* FORM */}
                <div>
                  <div className="grid-2">
                    <label><div>Name</div><input className="input" value={form.name} onChange={e => upd("name", e.target.value)} /></label>
                    <label><div>SKU</div><input className="input" value={form.sku} onChange={e => upd("sku", e.target.value)} /></label>
                  </div>

                  <label style={{ marginTop: 8 }}><div>Price</div>
                    <input className="input" value={form.price} onChange={e => upd("price", e.target.value)} />
                  </label>

                  <div style={{ marginTop: 10, fontWeight: 600 }}>Specs</div>
                  <div className="grid-2">
                    <label>
                      <div>Voltage</div>
                      <select className="input" value={form.specs.voltage} onChange={e => upd("specs.voltage", e.target.value)}>
                        {VOLTAGES.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </label>
                    <label>
                      <div>Wattage</div>
                      <select className="input" value={form.specs.wattage} onChange={e => upd("specs.wattage", e.target.value)}>
                        {WATTAGES.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </label>
                  </div>

                  <div className="grid-2">
                    <label>
                      <div>Socket</div>
                      <select className="input" value={form.specs.socket} onChange={e => upd("specs.socket", e.target.value)}>
                        {SOCKETS.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </label>
                    <label>
                      <div>Finish</div>
                      <select className="input" value={form.specs.finish} onChange={e => upd("specs.finish", e.target.value)}>
                        {FINISHES.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </label>
                  </div>

                  {/* Dimensiones – NUEVO */}
                  <div className="grid-3" style={{ marginTop: 8, gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    <label>
                      <div>Width (in)</div>
                      <input className="input" value={form.specs.dimensions.width} onChange={e => upd("specs.dimensions.width", e.target.value)} />
                    </label>
                    <label>
                      <div>Height (in)</div>
                      <input className="input" value={form.specs.dimensions.height} onChange={e => upd("specs.dimensions.height", e.target.value)} />
                    </label>
                    <label>
                      <div>Depth (in)</div>
                      <input className="input" value={form.specs.dimensions.depth} onChange={e => upd("specs.dimensions.depth", e.target.value)} />
                    </label>
                  </div>

                  <div style={{ marginTop: 14, fontWeight: 600 }}>Components (BOM)</div>
                  <div className="row" style={{ gap: 8 }}>
                    <select className="input" style={{ minWidth: 280 }} value={selComp} onChange={e => setSelComp(e.target.value)}>
                      <option value="">— select component —</option>
                      {components.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <select className="input" style={{ maxWidth: 80 }} value={selQty} onChange={e => setSelQty(e.target.value)}>
                      {Array.from({ length: 10 }, (_, i) => String(i + 1)).map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <button className="btn" onClick={() => { addBom(selComp, selQty); setSelQty("1"); setSelComp(""); }}>Add</button>
                  </div>

                  <table className="table" style={{ marginTop: 8 }}>
                    <thead><tr><th>Component</th><th>Qty</th><th>Cost</th><th>Subtotal</th><th></th></tr></thead>
                    <tbody>
                      {form.bom.map(b => {
                        const c = components.find(x => String(x.id) === String(b.componentId));
                        const cost = Number(c?.cost) || 0;
                        const qty = Number(b.qty) || 0;
                        return (
                          <tr key={b.componentId}>
                            <td>{c?.name || "(deleted)"}</td>
                            <td>{qty}</td>
                            <td>${cost.toFixed(2)}</td>
                            <td>${(cost * qty).toFixed(2)}</td>
                            <td><button className="btn small danger" title="Remove" onClick={() => delBom(b.componentId)}>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="M6 6l12 12"/></svg>
                            </button></td>
                          </tr>
                        );
                      })}
                      {!form.bom.length && <tr><td colSpan="5" style={{ textAlign: "center", padding: 8 }}>No components</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn primary" disabled={saving} onClick={onSave}>{saving ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
