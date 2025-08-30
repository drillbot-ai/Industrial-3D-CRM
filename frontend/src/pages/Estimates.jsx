  // ...existing code...
  // Add new fields to item specs
  // Categoria, Rated, UL Listed, label and test
// frontend/src/pages/Estimates.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from 'react-router-dom';
// @ts-ignore
import html2pdf from "html2pdf.js";
import { api, estimateHtmlUrl, estimatePdfUrl, toFileUrl, uploadFile } from "../api"; // api.addOrder usado para crear Work Order
import "./estimates.css";

const uid = () => (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const DEFAULT_TAX = 0.08875;
const money = (n) => `$${Number(n || 0).toFixed(2)}`;

function ItemImage({ value, onChange }) {
  const inputRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const onPaste = async (e) => {
      const it = Array.from(e.clipboardData?.items || []).find(i => i.type?.startsWith("image/"));
      if (!it) return;
      const blob = it.getAsFile();
      if (!blob) return;
      const file = new File([blob], `pasted-${Date.now()}.png`, { type: blob.type || "image/png" });
      const res = await uploadFile(file);
      onChange(res.url || res.path);
    };
    box.addEventListener("paste", onPaste);
    return () => box.removeEventListener("paste", onPaste);
  }, [onChange]);

  async function onPick(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const res = await uploadFile(f);
    onChange(res.url || res.path);
  }

  return (
    <div className="imgbox" tabIndex={0} ref={boxRef} title="Click o pega una imagen (Ctrl+V)">
      {value ? <img src={toFileUrl(value)} alt="" /> : <div className="ph">No image</div>}
      <div className="imgactions">
        <button className="btn small" onClick={() => inputRef.current?.click()}>Upload</button>
        <button className="btn small danger" onClick={() => onChange("")}>Remove</button>
      </div>
      <input ref={inputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={onPick} />
    </div>
  );
}

function ItemRow({ it, i, products, onUpdate, onRemove }) {
  const isProduct = it.type === "product";
  const set = (k, v) => onUpdate({ ...it, [k]: v });

  function onPickProduct(e) {
    const id = e.target.value;
    // asegurar comparación flexible (número vs string)
    const p = products.find(x => String(x.id) === String(id));
    if (!p) {
      set("productId", null);
      return;
    }
    const specs = p.specs || {};
    const dims = specs.dims || specs.dimensions || {};
    const snapshot = {
      dimensions: { w: dims.w || "", h: dims.h || "", d: dims.d || "", unit: dims.unit || dims.u || "in" },
      material: specs.material || "",
      finish: specs.finish || "",
      voltage: specs.voltage || "",
      wattage: specs.wattage || "",
      socket: specs.socket || specs.sockets?.type || "",
      sockets: specs.sockets?.qty || "",
      categoria: specs.categoria || specs.category || "",
      rated: specs.rated || "",
      ulListed: specs.ulListed || specs.ul || ""
    };
    onUpdate({
      ...it,
      type: "product",
      productId: p.id,
      description: p.name || p.title || p.description || "",
      price: Number(p.price || 0),
      imageUrl: p.imageUrl || p.image || it.imageUrl || "",
      specsSnapshot: { ...(it.specsSnapshot||{}), ...snapshot }
    });
  }

  const [showSpecs, setShowSpecs] = useState(true);

  return (
    <div className="item-block">
      <div className="item-head">
        <div className="img-col">
          <ItemImage value={it.imageUrl} onChange={(v) => set("imageUrl", v)} />
        </div>
        <div style={{flex:1}}>
          <div className="row">
            <select className="input" value={it.type} onChange={(e)=>set("type", e.target.value)}>
              <option value="product">product</option>
              <option value="custom">custom</option>
            </select>

            {isProduct ? (
              <select className="input" value={it.productId || ""} onChange={onPickProduct}>
                <option value="">— select product —</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            ) : (
              <input className="input" placeholder="Description" value={it.description || ""} onChange={(e)=>set("description", e.target.value)} />
            )}

            <input className="input" style={{width:72}} placeholder="Qty" value={it.qty} onChange={(e)=>set("qty", e.target.value)} />
            <input className="input" style={{width:110}} placeholder="Price" value={it.price} onChange={(e)=>set("price", e.target.value)} />
            <div style={{minWidth:90, textAlign:"right"}}>{money((Number(it.qty)||0)*(Number(it.price)||0))}</div>
            <button className="btn danger small" onClick={onRemove}>Remove</button>
          </div>

          <div className="row">
            <button className="btn small ghost" onClick={()=>setShowSpecs(s=>!s)}>{showSpecs ? "Hide" : "Show"} specs</button>
            <input className="input" placeholder="Notes" value={it.notes || ""} onChange={(e)=>set("notes", e.target.value)} />
          </div>

          {showSpecs && (
            <div className="estimates-modal specsgrid">
              <label><span>Material</span>
                <input className="input" value={it.specsSnapshot?.material||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, material:e.target.value}})} />
              </label>
              <label><span>Finish</span>
                <input className="input" value={it.specsSnapshot?.finish||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, finish:e.target.value}})} />
              </label>
              <label><span>Voltage</span>
                <input className="input" value={it.specsSnapshot?.voltage||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, voltage:e.target.value}})} />
              </label>
              <label><span>Wattage</span>
                <input className="input" value={it.specsSnapshot?.wattage||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, wattage:e.target.value}})} />
              </label>
              <label><span>Socket type</span>
                <input className="input" value={it.specsSnapshot?.socket||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, socket:e.target.value}})} />
              </label>
              <label><span>Sockets qty</span>
                <input className="input" value={it.specsSnapshot?.sockets||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, sockets:e.target.value}})} />
              </label>
              <label><span>Width</span>
                <input className="input" value={it.specsSnapshot?.dimensions?.w||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, dimensions:{...it.specsSnapshot.dimensions, w:e.target.value}}})} />
              </label>
              <label><span>Height</span>
                <input className="input" value={it.specsSnapshot?.dimensions?.h||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, dimensions:{...it.specsSnapshot.dimensions, h:e.target.value}}})} />
              </label>
              <label><span>Depth</span>
                <input className="input" value={it.specsSnapshot?.dimensions?.d||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, dimensions:{...it.specsSnapshot.dimensions, d:e.target.value}}})} />
              </label>
              <label><span>Unit</span>
                <input className="input" value={it.specsSnapshot?.dimensions?.unit||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, dimensions:{...it.specsSnapshot.dimensions, unit:e.target.value}}})} />
              </label>
              <label><span>Category</span>
                <select className="input" value={it.specsSnapshot?.categoria||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, categoria:e.target.value}})}>
                  <option value="">—</option>
                  <option value="Wall sconce">Wall sconce</option>
                  <option value="Pendant">Pendant</option>
                  <option value="Flush Mount">Flush Mount</option>
                  <option value="Chandelier">Chandelier</option>
                  <option value="Table Lamp">Table Lamp</option>
                  <option value="Floor Lamp">Floor Lamp</option>
                </select>
              </label>
              <label><span>Rated</span>
                <select className="input" value={it.specsSnapshot?.rated||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, rated:e.target.value}})}>
                  <option value="">—</option>
                  <option value="Dry">Dry</option>
                  <option value="Damp">Damp</option>
                  <option value="Wet">Wet</option>
                </select>
              </label>
              <label><span>UL Listed</span>
                <select className="input" value={it.specsSnapshot?.ulListed||""} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, ulListed:e.target.value}})}>
                  <option value="">—</option>
                  <option value="YES">YES</option>
                  <option value="NO">NO</option>
                </select>
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Estimates() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [clients, setClients] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [products, setProducts] = useState([]);
  const [settings, setSettings] = useState(null);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);

  const [form, setForm] = useState({
    number: "(auto)",
    date: new Date().toISOString().slice(0,10),
    clientId: "",
    clientName: "",
    contactId: "",
    contactName: "",
  status: "Draft",
    applyTaxes: true,
    taxRate: DEFAULT_TAX,
    discount: { type:"amount", value:0 },
    shipping: 0,
    deposit: { type:"percent", value:0 },
    leadTime: "Estimated ship: 6–8 weeks",
    validityWeeks: 3,
    terms: "",
    notes: "",
    items: [
      {
        id: uid(), type: "custom", description: "", qty: 1, price: 0, productId: null, imageUrl: "",
        specsSnapshot: { dimensions:{ w:"", h:"", d:"", unit:"in" }, material:"", finish:"", voltage:"", wattage:"", socket:"", sockets:"" },
        notes: ""
      }
    ]
  });

  useEffect(() => {
    (async () => {
      const [es, cs, cts, ps, st] = await Promise.all([
        api.estimates(), api.clients(), api.contacts(), api.products(), api.settings()
      ]);
      // Enriquecer estimates si faltan clientName/contactName
      const enriched = es.map(e => ({
        ...e,
        clientName: e.clientName || cs.find(c=>String(c.id)===String(e.clientId))?.name || "",
  contactName: e.contactName || cts.find(ct=>String(ct.id)===String(e.contactId))?.name || "",
  status: e.status || "Draft"
      }));
      setRows(enriched); setClients(cs); setContacts(cts); setProducts(ps); setSettings(st);
      if (st?.tax?.defaultRate) setForm(s=>({ ...s, taxRate: st.tax.defaultRate }));
    })().catch(console.error);
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(r => {
      if (statusFilter && (r.status || 'Draft') !== statusFilter) return false;
      if (!needle) return true;
      return [r.number, r.clientName, r.contactName, r.date].filter(Boolean)
        .some(v => String(v).toLowerCase().includes(needle));
    });
  }, [rows, q, statusFilter]);

  const client = clients.find(c => c.id === form.clientId);
  const clientContacts = useMemo(() => contacts.filter(ct => ct.clientId === form.clientId), [contacts, form.clientId]);

  const totals = useMemo(() => {
    const subtotal = form.items.reduce((s,it)=>s+(Number(it.qty)||0)*(Number(it.price||0)),0);
    const discount = form.discount?.type==="percent" ? subtotal*((Number(form.discount?.value)||0)/100) : Number(form.discount?.value||0);
    const shipping = Number(form.shipping||0);
    const base = Math.max(subtotal - discount + shipping, 0);
    const tax = form.applyTaxes && !client?.resale?.taxExempt ? base * Number(form.taxRate||0) : 0;
    const total = base + tax;
    const deposit = form.deposit?.type==="percent" ? total*((Number(form.deposit?.value)||0)/100) : Number(form.deposit?.value||0);
    const balance = Math.max(total - deposit, 0);
    return { subtotal, discount, shipping, tax, total, deposit, balance };
  }, [form, client]);

  const setField = (k, v) => setForm(s => ({ ...s, [k]: v }));

  function openNew() {
    setEdit(null);
    setForm({
      number: "(auto)",
      date: new Date().toISOString().slice(0,10),
      clientId: "",
      clientName: "",
      contactId: "",
      contactName: "",
      applyTaxes: false,
      taxRate: 0.08875,
      discount: { type: "amount", value: 0 },
      shipping: 0,
      deposit: { type: "percent", value: 0 },
      leadTime: "6–8 weeks",
      validityWeeks: 3,
      terms: "",
      notes: "",
      items: [{
        id: uid(),
        type: "custom",
        description: "",
        qty: 1,
        price: 0,
        productId: null,
        imageUrl: "",
        specsSnapshot: {
          dimensions: { w: "", h: "", d: "", unit: "in" },
          material: "",
          finish: "",
          voltage: "",
          wattage: "",
          socket: "",
          sockets: ""
        },
        notes: ""
      }]
    });
    setOpen(true);
  }

  function openEdit(r) {
    setEdit(r);
    setForm({
      number: r.number || "(auto)",
      date: r.date || new Date().toISOString().slice(0,10),
      clientId: r.clientId || "",
      clientName: r.clientName || "",
      contactId: r.contactId || "",
      contactName: r.contactName || "",
  workOrderId: r.workOrderId || null,
  invoiceId: r.invoiceId || null,
  status: r.status || "Draft",
      applyTaxes: !!r.applyTaxes,
      taxRate: r.taxRate ?? DEFAULT_TAX,
      discount: r.discount || {type:"amount", value:0},
      shipping: r.shipping || 0,
      deposit: r.deposit || {type:"percent", value:0},
      leadTime: "6–8 weeks", // <-- fuerza el texto fijo
      validityWeeks: r.validityWeeks || 3,
      terms: r.terms || "",
      notes: r.notes || "",
      items: (r.items || []).map(x => ({ ...x, id: x.id || uid() }))
    });
    setOpen(true);
  }

  async function onSave() {
    try {
      setSaving(true);
      const payload = {
        ...form,
        number: undefined, // el backend asigna al guardar
        clientName: clients.find(c=>c.id===form.clientId)?.name || "",
  contactName: contacts.find(ct=>ct.id===form.contactId)?.name || "",
  status: form.status || "Draft"
      };
      let saved;
      if (edit?.id) saved = await api.updEstimate(edit.id, payload);
      else saved = await api.addEstimate(payload);
      // Always reload the latest list after save
      const es = await api.estimates();
      const enriched = es.map(e => ({
        ...e,
        clientName: e.clientName || clients.find(c=>String(c.id)===String(e.clientId))?.name || "",
  contactName: e.contactName || contacts.find(ct=>String(ct.id)===String(e.contactId))?.name || "",
  status: e.status || "Draft"
      }));
      setRows(enriched);
      // If just created, open edit modal for the new estimate so PDF/HTML buttons show
      if (!edit?.id && saved?.id) {
        const newEstimate = es.find(e => e.id === saved.id);
        if (newEstimate) {
          setEdit(newEstimate);
          setForm({
            number: newEstimate.number || "(auto)",
            date: newEstimate.date || new Date().toISOString().slice(0,10),
            clientId: newEstimate.clientId || "",
            clientName: newEstimate.clientName || "",
            contactId: newEstimate.contactId || "",
            contactName: newEstimate.contactName || "",
            applyTaxes: !!newEstimate.applyTaxes,
            taxRate: newEstimate.taxRate ?? DEFAULT_TAX,
            discount: newEstimate.discount || {type:"amount", value:0},
            shipping: newEstimate.shipping || 0,
            deposit: newEstimate.deposit || {type:"percent", value:0},
            leadTime: "6–8 weeks",
            validityWeeks: newEstimate.validityWeeks || 3,
            terms: newEstimate.terms || "",
            notes: newEstimate.notes || "",
            items: (newEstimate.items || []).map(x => ({ ...x, id: x.id || uid() }))
          });
          setOpen(true);
          setSaving(false);
          return;
        }
      }
      setOpen(false);
    } catch (e) {
      alert("Save failed: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function createWorkOrderFromEstimate(est) {
    try {
      if (!est?.id) return alert('No estimate ID');
      if (est.workOrderId) return alert('Work Order ya vinculado');
      // Construir payload básico para order
      const clientObj = clients.find(c=>String(c.id)===String(est.clientId));
      const orderPayload = {
        type: 'Work Order',
        estimateId: est.id,
        clientId: est.clientId,
        clientName: est.clientName || clientObj?.name || '',
        // copiar items principales (simplificado)
        items: est.items || [],
        status: 'Open'
      };
      const order = await api.addOrder(orderPayload);
      // Vincular en estimate
      await api.updEstimate(est.id, { workOrderId: order.id });
      setRows(rs => rs.map(e => e.id===est.id ? { ...e, workOrderId: order.id } : e));
      if (edit && edit.id === est.id) setEdit(ed => ({ ...ed, workOrderId: order.id }));
      alert('Work Order creado: ' + (order.number || order.id));
    } catch (e) {
      alert('Error creando Work Order: ' + e.message);
    }
  }

  async function createInvoiceFromEstimate(est) {
    try {
      if (!est?.id) return alert('No estimate ID');
      if (est.invoiceId) return alert('Invoice ya vinculado');
      const payload = {
        estimateId: est.id,
        clientName: est.clientName || clients.find(c=>String(c.id)===String(est.clientId))?.name || '',
        number: '(auto)',
  // No enviar items para que el backend clone correctamente
      };
      const invoice = await api.addInvoice(payload);
      await api.updEstimate(est.id, { invoiceId: invoice.id });
      setRows(rs => rs.map(e => e.id===est.id ? { ...e, invoiceId: invoice.id } : e));
      if (edit && edit.id === est.id) setEdit(ed => ({ ...ed, invoiceId: invoice.id }));
      alert('Invoice creado: ' + (invoice.number || invoice.id));
      // Navegar a invoices y abrir modal
      navigate(`/invoices?openInvoice=${invoice.id}`);
    } catch (e) {
      alert('Error creando Invoice: ' + e.message);
    }
  }

  async function onDelete(id) {
    if (!window.confirm("Delete estimate?")) return;
    await api.delEstimate(id);
    setRows(await api.estimates());
  }

  function addItem(kind="custom") {
    setForm(s => ({
      ...s,
      items: [...s.items, {
        id: uid(),
        type: kind,
        description: "",
        qty: 1,
        price: 0,
        productId: null,
        imageUrl: "",
        specsSnapshot: { dimensions:{w:"",h:"",d:"",unit:"in"}, material:"", finish:"", voltage:"", wattage:"", socket:"", sockets:"" },
        notes: ""
      }]
    }));
  }

  function updateItem(i, it) {
    setForm(s => {
      const items = s.items.slice();
      items[i] = it;
      return { ...s, items };
    });
  }

  function removeItem(i) {
    setForm(s => ({ ...s, items: s.items.filter((_,idx)=>idx!==i) }));
  }

  async function previewHtml(mode="client") {
    const payload = {
      ...form,
      clientName: clients.find(c=>c.id===form.clientId)?.name || "",
      contactName: contacts.find(ct=>ct.id===form.contactId)?.name || ""
    };
    const markup = await api.previewEstimateHtml(payload, mode);
    const w = window.open("", "_blank");
    w.document.open();
    if (markup && markup.trim()) {
      w.document.write(markup);
    } else {
      w.document.write("<h2 style='color:#b91c1c'>Error: No preview available</h2>");
    }
    w.document.close();
  }

  return (
    <div className="page">
      <div className="row between">
        <h2>Estimates</h2>
        <div className="row" style={{gap:8}}>
          <input className="input" placeholder="Search..." value={q} onChange={(e)=>setQ(e.target.value)} />
          <select className="input" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} style={{width:160}}>
            <option value="">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
          <button className="btn primary" onClick={openNew}>+ New estimate</button>
        </div>
      </div>

      <table className="table">
        <thead>
          <tr>
            <th className="col-thumb">Photo</th>
            <th>#</th>
            <th>Client</th>
            <th>Contact</th>
            <th>Date</th>
            <th>Status</th>
            <th>Items</th>
            <th>WO</th>
            <th>INV</th>
            <th className="nowrap">Total</th>
            <th className="nowrap">PDF / HTML / Del</th>
          </tr>
        </thead>
        <tbody>
          {filtered.length ? filtered.map(r => {
            const img = r.items?.[0]?.imageUrl || "";
            const total = r.items?.reduce((s,it)=>s+(Number(it.qty)||0)*(Number(it.price||0)),0);
            const clientName = r.clientName || clients.find(c=>String(c.id)===String(r.clientId))?.name || "";
            const contactName = r.contactName || contacts.find(ct=>String(ct.id)===String(r.contactId))?.name || "";
            return (
              <tr key={r.id}>
                <td>{img ? <img className="thumb" src={toFileUrl(img)} alt="" /> : "—"}</td>
                <td className="th-sort" onClick={()=>openEdit(r)}>{r.number}</td>
                <td className="th-sort" onClick={()=>openEdit(r)}>{clientName}</td>
                <td className="th-sort" onClick={()=>openEdit(r)}>{contactName || "—"}</td>
                <td className="th-sort" onClick={()=>openEdit(r)}>{r.date}</td>
                <td className="th-sort" onClick={()=>openEdit(r)}>{r.status || 'Draft'}</td>
                <td className="th-sort" onClick={()=>openEdit(r)}>{r.items?.length || 0}</td>
                <td>{r.workOrderId ? <button className="btn small" onClick={()=>navigate(`/orders?openOrder=${r.workOrderId}`)}>WO</button> : '—'}</td>
                <td>{r.invoiceId ? <button className="btn small" onClick={()=>navigate(`/invoices?openInvoice=${r.invoiceId}`)}>INV</button> : '—'}</td>
                <td className="nowrap">{money(total)}</td>
                <td className="nowrap">
                  {r.id && (
                    <>
                      <a className="btn small" href={api.estimatePdfUrl(r.id)} target="_blank" rel="noreferrer">PDF</a>
                      <a className="btn small" href={api.estimateHtmlUrl(r.id)} target="_blank" rel="noreferrer">HTML</a>
                    </>
                  )}
                  <button className="btn small danger" onClick={()=>onDelete(r.id)}>Del</button>
                </td>
              </tr>
            );
          }) : <tr><td colSpan={8} style={{color:"#6b7280"}}>No estimates</td></tr>}
        </tbody>
      </table>

      {open && (
        <div className="modal-backdrop" onClick={()=>setOpen(false)}>
          <div className="modal modal-wide estimates-modal" onClick={(e)=>e.stopPropagation()}>
            <div className="modal-head">
              <div className="row mid">
                <h3 style={{margin:0}}>{edit ? `Edit estimate ${form.number}` : 'New estimate'}</h3>
              </div>
              <div className="row">
                <button className="btn" onClick={()=>setOpen(false)}>Close</button>
              </div>
            </div>

            <div className="modal-body">

              <div className="grid-2">
                <div>
                  <div className="row"><div className="input" style={{width:"100%"}} readOnly>{form.number}</div></div>
                </div>
                <div>
                  <input className="input" type="date" value={form.date} onChange={(e)=>setField("date", e.target.value)} />
                </div>
                <div>
                  <select className="input" value={form.status} onChange={e=>setField('status', e.target.value)}>
                    <option value="Draft">Draft</option>
                    <option value="Sent">Sent</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <select className="input" value={form.clientId} onChange={(e)=>setField("clientId", e.target.value)}>
                    <option value="">— select client —</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <select className="input" value={form.contactId} onChange={(e)=>setField("contactId", e.target.value)}>
                    <option value="">— select contact —</option>
                    {contacts.filter(ct=>ct.clientId===form.clientId).map(ct => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="card" style={{marginTop:8}}>
                <div className="row between">
                  <div>
                    <div style={{fontSize:12, color:"#6b7280"}}>Your company</div>
                    <div style={{fontSize:13, color:"#6b7280"}}>
                      {settings ? (
                        [
                          settings.company?.name || settings.company?.legalName || settings.legalName || settings.name,
                          settings.company?.email || settings.email,
                          settings.company?.phone || settings.phone
                        ].filter(Boolean).join(" • ")
                      ) : (
                        <span style={{ color: '#999' }}>No company info</span>
                      )}
                    </div>
                  </div>
                  <div className="row">
                    <div style={{fontSize:12, color:"#6b7280", marginRight:6}}>Lead time</div>
                    <input className="input" value={form.leadTime} onChange={(e)=>setField("leadTime", e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="items-header">
                <h4 style={{margin:"8px 0"}}>Items</h4>
                <div className="row">
                  <button className="btn primary" onClick={()=>addItem("product")}>+ Add product</button>
                  <button className="btn" onClick={()=>addItem("custom")}>+ Add custom</button>
                </div>
              </div>

              <div className="items-list">
                {form.items.map((it, i) => (
                  <ItemRow
                    key={it.id || i}
                    it={it}
                    i={i}
                    products={products}
                    onUpdate={(val)=>updateItem(i, val)}
                    onRemove={()=>removeItem(i)}
                  />
                ))}
              </div>

              <div className="meta-row" style={{marginTop:12}}>
                <div className="card" style={{flex:1}}>
                  <div className="row">
                    <div style={{width:140}}>
                      <div style={{fontSize:12, color:"#6b7280"}}>Discount</div>
                      <div className="row">
                        <select className="input" value={form.discount.type} onChange={(e)=>setField("discount", {...form.discount, type:e.target.value})}>
                          <option value="amount">$ amount</option>
                          <option value="percent">% percent</option>
                        </select>
                        <input className="input" value={form.discount.value} onChange={(e)=>setField("discount", {...form.discount, value:e.target.value})} />
                      </div>
                    </div>

                    <div style={{width:120}}>
                      <div style={{fontSize:12, color:"#6b7280"}}>Shipping</div>
                      <input className="input" value={form.shipping} onChange={(e)=>setField("shipping", e.target.value)} />
                    </div>

                    <div style={{width:220}}>
                      <div className="row mid">
                        <label style={{fontSize:12, color:"#6b7280"}}>
                          <input type="checkbox" checked={form.applyTaxes && !client?.resale?.taxExempt} onChange={(e)=>setField("applyTaxes", e.target.checked)} /> Apply taxes
                        </label>
                        <input className="input" value={form.taxRate} onChange={(e)=>setField("taxRate", e.target.value)} />
                      </div>
                    </div>

                    <div style={{width:220}}>
                      <div style={{fontSize:12, color:"#6b7280"}}>Deposit</div>
                      <div className="row">
                        <select className="input" value={form.deposit.type} onChange={(e)=>setField("deposit", {...form.deposit, type:e.target.value})}>
                          <option value="amount">$ amount</option>
                          <option value="percent">% percent</option>
                        </select>
                        <input className="input" value={form.deposit.value} onChange={(e)=>setField("deposit", {...form.deposit, value:e.target.value})} />
                      </div>
                    </div>

                    <div style={{width:160}}>
                      <div style={{fontSize:12, color:"#6b7280"}}>Validity (weeks)</div>
                      <input className="input" value={form.validityWeeks} onChange={(e)=>setField("validityWeeks", e.target.value)} />
                    </div>
                  </div>
                </div>

                <div className="summarynumbers-wrap">
                  <div className="summarynumbers">
                    <div className="row between"><span>Subtotal</span><b>{money(totals.subtotal)}</b></div>
                    <div className="row between"><span>Discount</span><b>-{money(totals.discount)}</b></div>
                    <div className="row between"><span>Shipping</span><b>{money(totals.shipping)}</b></div>
                    <div className="row between"><span>Tax</span><b>{money(totals.tax)}</b></div>
                    <div className="row between total"><span>Total</span><b>{money(totals.total)}</b></div>
                    <div className="row between"><span>Deposit</span><b>-{money(totals.deposit)}</b></div>
                    <div className="row between"><span>Balance</span><b>{money(totals.balance)}</b></div>
                  </div>
                </div>
              </div>

              <div className="card" style={{marginTop:12}}>
                <div style={{fontSize:12, color:"#6b7280"}}>Terms & conditions</div>
                <textarea className="input" rows={3} placeholder="Payment methods, terms, etc." value={form.terms} onChange={(e)=>setField("terms", e.target.value)} />
                <div style={{height:8}} />
                <div style={{fontSize:12, color:"#6b7280"}}>Internal notes</div>
                <textarea className="input" rows={2} placeholder="Notes" value={form.notes} onChange={(e)=>setField("notes", e.target.value)} />
              </div>

            </div>

            <div className="modal-foot">
              {edit?.id && (
                <>
                  <a
                    className="btn"
                    href={`http://localhost:4000/api/estimates/${edit.id}/html`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Preview HTML
                  </a>
                  <button
                    className="btn primary"
                    onClick={async () => {
                      // Fetch HTML from backend
                      const res = await fetch(`http://localhost:4000/api/estimates/${edit.id}/html`);
                      const html = await res.text();
                      // Create a hidden iframe to render the HTML
                      const iframe = document.createElement("iframe");
                      iframe.style.display = "none";
                      document.body.appendChild(iframe);
                      iframe.contentDocument.open();
                      iframe.contentDocument.write(html);
                      iframe.contentDocument.close();
                      // Wait for iframe to load
                      setTimeout(() => {
                        html2pdf().from(iframe.contentDocument.body).set({ margin: 10, filename: `estimate-${edit.id}.pdf`, html2canvas: {}, jsPDF: { format: "a4" } }).save();
                        document.body.removeChild(iframe);
                      }, 800);
                    }}
                  >
                    PDF
                  </button>
                    {form.status === 'Approved' && !edit?.workOrderId && (
                      <button
                        className="btn"
                        onClick={()=>createWorkOrderFromEstimate(edit || form)}
                        type="button"
                      >
                        Create Work Order
                      </button>
                    )}
                    {edit?.workOrderId && (
                      <button
                        className="btn"
                        type="button"
                        onClick={()=>navigate(`/orders?openOrder=${edit.workOrderId}`)}
                      >
                        View Work Order
                      </button>
                    )}
                    {form.status === 'Approved' && !edit?.invoiceId && (
                      <button
                        className="btn"
                        type="button"
                        onClick={()=>createInvoiceFromEstimate(edit || form)}
                      >
                        Create Invoice
                      </button>
                    )}
                    {edit?.invoiceId && (
                      <button
                        className="btn"
                        type="button"
                        onClick={()=>navigate(`/invoices?openInvoice=${edit.invoiceId}`)}
                      >
                        View Invoice
                      </button>
                    )}
                </>
              )}
              <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
              <button className="btn primary" disabled={saving} onClick={onSave}>{saving ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
