  // ...existing code...
  // Add new fields to item specs
  // Categoria, Rated, UL Listed, label and test
// frontend/src/pages/Estimates.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, estimateHtmlUrl, estimatePdfUrl, toFileUrl, uploadFile } from "../api"; // api.addOrder used to create Work Order
import "./estimates.css";

const uid = () => (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const DEFAULT_TAX = 0.08875;
const money = (n) => `$${Number(n || 0).toFixed(2)}`;

function ItemImage({ value, onChange }) {
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const cropperRef = useRef(null);
  const [cropModal, setCropModal] = useState(null); // { src, blob }
  const pendingFileRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const onPaste = async (e) => {
      const it = Array.from(e.clipboardData?.items || []).find(i => i.type?.startsWith('image/'));
      if (!it) return;
      const blob = it.getAsFile();
      if (blob) openCropperWithBlob(blob);
    };
    const onDragOver = (e)=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; };
    const onDrop = (e)=>{ e.preventDefault(); const f = e.dataTransfer.files?.[0]; if(f && f.type.startsWith('image/')) openCropperWithBlob(f); };
    box.addEventListener('paste', onPaste);
    box.addEventListener('dragover', onDragOver);
    box.addEventListener('drop', onDrop);
    return ()=>{ box.removeEventListener('paste', onPaste); box.removeEventListener('dragover', onDragOver); box.removeEventListener('drop', onDrop); };
  }, []);

  async function onPick(e){
    const f = e.target.files?.[0];
    if(!f) return; openCropperWithBlob(f);
  }

  function openCropperWithBlob(blob){
    const reader = new FileReader();
    reader.onload = ()=>{ setCropModal({ src: reader.result }); pendingFileRef.current = blob; };
    reader.readAsDataURL(blob);
  }

  async function recropExisting(){
    if(!value) return; try { const url = toFileUrl(value); const res = await fetch(url); const blob = await res.blob(); openCropperWithBlob(blob); } catch(e){ alert('Failed to load image for recrop'); }
  }

  function initCropper(){
    if(!cropperRef.current) return; if(cropperRef.current._instance) { cropperRef.current._instance.destroy(); }
    cropperRef.current._instance = new Cropper(cropperRef.current, { viewMode:1, aspectRatio: NaN, autoCropArea:1, movable:true, zoomable:true, scalable:true, rotatable:true });
  }

  async function applyCrop(){
    const inst = cropperRef.current?._instance; if(!inst) return;
    const canvas = inst.getCroppedCanvas({ maxWidth: 1600, maxHeight: 1600, imageSmoothingQuality:'high' });
    if(!canvas) return;
    canvas.toBlob(async (blob)=>{ if(!blob) return; try { const file = new File([blob], `cropped-${Date.now()}.png`, { type: 'image/png' }); const res = await uploadFile(file); onChange(res.url || res.path); } catch(e){ alert('Upload failed: '+ e.message);} finally { setCropModal(null); } }, 'image/png', 0.92);
  }

  return (<>
  <div className="imgbox" tabIndex={0} ref={boxRef} title="Click, paste (Ctrl+V), drag or drop image">
  {value ? <img src={toFileUrl(value)} alt="" style={{cursor:'pointer'}} onClick={recropExisting} /> : <div className="ph">Drop / Paste / Click</div>}
      <div className="imgactions">
        <button className="btn small" onClick={()=>inputRef.current?.click()}>Upload</button>
        {value && <button className="btn small danger" onClick={()=>onChange('')}>Remove</button>}
      </div>
      <input ref={inputRef} type="file" accept="image/*" style={{display:'none'}} onChange={onPick} />
    </div>
    {cropModal && (
      <div className="modal-backdrop" style={{zIndex:2000}} onClick={()=>setCropModal(null)}>
        <div className="modal" style={{width:'min(760px,90vw)', maxWidth:'90vw'}} onClick={e=>e.stopPropagation()}>
          <div className="modal-head"><strong>Crop image</strong><button className="btn small" onClick={()=>setCropModal(null)}>Close</button></div>
          <div className="modal-body" style={{maxHeight:'70vh', overflow:'auto'}}>
            <img ref={cropperRef} src={cropModal.src} onLoad={initCropper} alt="crop" style={{maxWidth:'100%'}} />
          </div>
          <div className="modal-foot" style={{display:'flex', justifyContent:'space-between'}}>
            <div style={{fontSize:12,color:'#6b7280'}}>Adjust the crop and press Apply</div>
            <div className="row" style={{gap:8}}>
              <button className="btn" onClick={()=>setCropModal(null)}>Cancel</button>
              <button className="btn primary" onClick={applyCrop}>Apply</button>
            </div>
          </div>
        </div>
      </div>
    )}
  </>);
}

function ItemRow({ it, i, products, onUpdate, onRemove }) {
  const isProduct = it.type === "product";
  const set = (k, v) => onUpdate({ ...it, [k]: v });

  function onPickProduct(e) {
    const id = e.target.value;
  // ensure flexible comparison (number vs string)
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
            <select className="input" value={it.type} onChange={(e)=>{
              const val = e.target.value;
              if (val === 'lampshade' && !it.specsSnapshot?.lsShape) {
                set("specsSnapshot", { ...(it.specsSnapshot||{}), lsShape: 'drum' });
              }
              set("type", val);
            }}>
              <option value="product">product</option>
              <option value="custom">custom</option>
              <option value="lampshade">lampshade</option>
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
            <textarea className="input" style={{minHeight:50, resize:'vertical'}} placeholder="Notes" value={it.notes || ""} onChange={(e)=>set("notes", e.target.value)} />
          </div>

          {showSpecs && it.type !== 'lampshade' && (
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
              <label><span>Shape</span>
                <select className="input" value={it.specsSnapshot?.genShape||'rectangular'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, genShape:e.target.value}})}>
                  <option value="rectangular">Rectangular (W×H×D)</option>
                  <option value="round">Round (Diameter×H)</option>
                  <option value="taper">Taper (Top×Bottom×H)</option>
                  <option value="oval">Oval (Side1×Side2×H)</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              {(() => {
                const sp = it.specsSnapshot||{}; const sh = sp.genShape||'rectangular';
                if (sh === 'rectangular') return (<>
                  <label><span>Width</span><input className="input" value={sp.dimensions?.w||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), w:e.target.value}}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.dimensions?.h||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), h:e.target.value}}})} /></label>
                  <label><span>Depth</span><input className="input" value={sp.dimensions?.d||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), d:e.target.value}}})} /></label>
                </>);
                if (sh === 'round') return (<>
                  <label><span>Diameter</span><input className="input" value={sp.dimensions?.diameter||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), diameter:e.target.value}}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.dimensions?.h||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), h:e.target.value}}})} /></label>
                </>);
                if (sh === 'taper') return (<>
                  <label><span>Top</span><input className="input" value={sp.dimensions?.top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), top:e.target.value}}})} /></label>
                  <label><span>Bottom</span><input className="input" value={sp.dimensions?.bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), bottom:e.target.value}}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.dimensions?.h||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), h:e.target.value}}})} /></label>
                </>);
                if (sh === 'oval') return (<>
                  <label><span>Side 1</span><input className="input" value={sp.dimensions?.side1||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), side1:e.target.value}}})} /></label>
                  <label><span>Side 2</span><input className="input" value={sp.dimensions?.side2||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), side2:e.target.value}}})} /></label>
                  <label><span>Height</span><input className="input" value={sp.dimensions?.h||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), h:e.target.value}}})} /></label>
                </>);
                if (sh === 'custom') return (<label style={{gridColumn:'span 3'}}><span>Custom Dimensions</span><input className="input" value={sp.dimensions?.custom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, dimensions:{...(sp.dimensions||{}), custom:e.target.value}}})} /></label>);
                return null;
              })()}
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
          {showSpecs && it.type === 'lampshade' && (
            <div className="estimates-modal specsgrid">
              <label><span>Shape</span>
                <select className="input" value={it.specsSnapshot?.lsShape||'drum'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsShape:e.target.value}})}>
                  <option value="drum">Drum</option>
                  <option value="taper">Taper</option>
                  <option value="oval">Oval</option>
                  <option value="square">Square</option>
                  <option value="rectangular">Rectangular</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              {(() => {
                const sp = it.specsSnapshot||{}; const sh = sp.lsShape||'drum';
                if (sh === 'drum') return (
                  <>
                    <label><span>Diameter</span><input className="input" value={sp.lsDimDiameter||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimDiameter:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>
                );
                if (sh === 'taper') return (
                  <>
                    <label><span>Top</span><input className="input" value={sp.lsDimTop||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimTop:e.target.value}})} /></label>
                    <label><span>Bottom</span><input className="input" value={sp.lsDimBottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimBottom:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>
                );
                if (sh === 'oval') return (
                  <>
                    <label><span>Side 1 Top</span><input className="input" value={sp.lsDimSide1Top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide1Top:e.target.value}})} /></label>
                    <label><span>Side 2 Top</span><input className="input" value={sp.lsDimSide2Top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide2Top:e.target.value}})} /></label>
                    <label><span>Side 1 Bottom</span><input className="input" value={sp.lsDimSide1Bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide1Bottom:e.target.value}})} /></label>
                    <label><span>Side 2 Bottom</span><input className="input" value={sp.lsDimSide2Bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide2Bottom:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>
                );
                if (sh === 'square' || sh === 'rectangular') return (
                  <>
                    <label><span>Side A</span><input className="input" value={sp.lsDimSideA||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSideA:e.target.value}})} /></label>
                    <label><span>Side B</span><input className="input" value={sp.lsDimSideB||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSideB:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>
                );
                if (sh === 'custom') return (
                  <label style={{gridColumn:'span 3'}}><span>Custom Dimensions</span><input className="input" value={sp.lsDimCustom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimCustom:e.target.value}})} /></label>
                );
                return null;
              })()}
              <label><span>Sink</span><input className="input" value={(it.specsSnapshot||{}).lsSink||''} onChange={e=>onUpdate({...it, specsSnapshot:{...(it.specsSnapshot||{}), lsSink:e.target.value}})} /></label>
              <label><span>Material</span>
                <select className="input" value={it.specsSnapshot?.lsMaterial||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsMaterial:e.target.value}})}>
                  <option value="">—</option>
                  <option value="Paper">Paper</option>
                  <option value="Linen">Linen</option>
                  <option value="Silk">Silk</option>
                  <option value="Parchment">Parchment</option>
                  <option value="Custom">Custom</option>
                </select>
              </label>
              <label><span>Trim</span><input className="input" value={it.specsSnapshot?.lsTrim||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsTrim:e.target.value}})} /></label>
              <label><span>Shade Mechanism</span>
                <select className="input" value={it.specsSnapshot?.lsMechanism||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsMechanism:e.target.value}})}>
                  <option value="">—</option>
                  <option value="Harp">Harp</option>
                  <option value="Small Euro Fitter">Small Euro Fitter</option>
                  <option value="Medium Euro Fitter">Medium Euro Fitter</option>
                  <option value="Large Euro Fitter">Large Euro Fitter</option>
                </select>
              </label>
              <label><span>Spider Finish</span><input className="input" value={it.specsSnapshot?.lsSpiderFinish||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsSpiderFinish:e.target.value}})} /></label>
              <label><span>Diffuser</span><input className="input" value={it.specsSnapshot?.lsDiffuser||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsDiffuser:e.target.value}})} /></label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Estimates() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [clients, setClients] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [products, setProducts] = useState([]);
  const [settings, setSettings] = useState(null);
  const securityUsers = useMemo(()=> Array.isArray(settings?.security?.users)? settings.security.users: [], [settings]);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  // Unified preview modal (shared logic with ClientDashboard)
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewRecord, setPreviewRecord] = useState(null);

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
  sidemark: "",
  po: "",
  createdBy: "",
    items: [
      {
        id: uid(), type: "custom", description: "", qty: 1, price: 0, productId: null, imageUrl: "",
        specsSnapshot: { dimensions:{ w:"", h:"", d:"", unit:"in" }, material:"", finish:"", voltage:"", wattage:"", socket:"", sockets:"" },
        notes: ""
      }
    ]
  });
  const [nextNumber, setNextNumber] = useState(''); // stored but no separate preview

  useEffect(()=>{
    if(!open) return;
    if(form.number !== '(auto)') { setNextNumber(''); return; }
    let cancelled=false;
    (async ()=>{
      try { const r = await api.nextNumber('estimate'); if(!cancelled){ const nxt=r?.next||''; setNextNumber(nxt); if(nxt) setForm(f=> f.number==='(auto)'? { ...f, number:nxt }: f); } } catch {}
    })();
    return ()=>{ cancelled=true; };
  },[open, form.number]);

  useEffect(() => {
    (async () => {
      const [es, cs, cts, ps, st] = await Promise.all([
        api.estimates(), api.clients(), api.contacts(), api.products(), api.settings()
      ]);
  // Enrich estimates if clientName/contactName missing
      const enriched = es.map(e => ({
        ...e,
        clientName: e.clientName || cs.find(c=>String(c.id)===String(e.clientId))?.name || "",
  contactName: e.contactName || cts.find(ct=>String(ct.id)===String(e.contactId))?.name || "",
  status: e.status || "Draft"
      }));
      setRows(enriched); setClients(cs); setContacts(cts); setProducts(ps); setSettings(st);
      if (st?.tax?.defaultRate) setForm(s=>({ ...s, taxRate: st.tax.defaultRate }));
  // Open modal if ?openEstimate=ID present
      const openId = searchParams.get('openEstimate');
      if (openId) {
        const found = enriched.find(e => String(e.id) === String(openId));
        if (found) openEdit(found);
      }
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
  sidemark: r.sidemark || "",
  po: r.po || "",
  createdBy: r.createdBy || "",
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
  number: undefined, // backend assigns when saving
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
                  sidemark: newEstimate.sidemark || "",
                  po: newEstimate.po || "",
                  createdBy: newEstimate.createdBy || "",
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
  if (est.workOrderId) return alert('Work Order already linked');
  // Build basic payload for order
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
  // Link to estimate
      await api.updEstimate(est.id, { workOrderId: order.id });
      setRows(rs => rs.map(e => e.id===est.id ? { ...e, workOrderId: order.id } : e));
      if (edit && edit.id === est.id) setEdit(ed => ({ ...ed, workOrderId: order.id }));
      alert('Work Order creado: ' + (order.number || order.id));
    } catch (e) {
  alert('Error creating Work Order: ' + e.message);
    }
  }

  async function createInvoiceFromEstimate(est) {
    try {
      if (!est?.id) return alert('No estimate ID');
  if (est.invoiceId) return alert('Invoice already linked');
      const payload = {
        estimateId: est.id,
        clientName: est.clientName || clients.find(c=>String(c.id)===String(est.clientId))?.name || '',
        number: '(auto)',
  // Do not send items so backend can clone correctly
      };
      const invoice = await api.addInvoice(payload);
      await api.updEstimate(est.id, { invoiceId: invoice.id });
      setRows(rs => rs.map(e => e.id===est.id ? { ...e, invoiceId: invoice.id } : e));
      if (edit && edit.id === est.id) setEdit(ed => ({ ...ed, invoiceId: invoice.id }));
      alert('Invoice creado: ' + (invoice.number || invoice.id));
      // Navegar a invoices y abrir modal
      navigate(`/invoices?openInvoice=${invoice.id}`);
    } catch (e) {
  alert('Error creating Invoice: ' + e.message);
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

  // (Removed legacy previewHtml function; unified modal handles preview now)

  async function openPreview(row) {
    if(!row?.id) return;
    try {
      setPreviewLoading(true);
      setPreviewHtml("");
      setPreviewTitle(`Estimate ${row.number || row.id}`);
      setPreviewRecord(row);
      const base = import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api';
      const res = await fetch(`${base}/estimates/${row.id}/html`);
      const html = await res.text();
      setPreviewHtml(html);
    } catch(e) {
      setPreviewHtml(`<div style='padding:16px;color:#b91c1c;font-family:monospace'>Failed: ${e.message}</div>`);
    } finally { setPreviewLoading(false); }
  }

  return (
    <div className="page">
      <div className="card" style={{display:'flex',flexDirection:'column',gap:12,padding:'16px 16px 0'}}>
        <div className="row between" style={{alignItems:'center'}}>
          <h2 style={{margin:0}}>Estimates</h2>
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
        <table className="table" style={{margin:0}}>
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
            <th className="nowrap">Actions</th>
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
                <td className="nowrap" style={{display:'flex',gap:4}}>
                  <button className="btn small" title="View" onClick={()=>openPreview(r)}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                  <button className="btn small" title="Edit" onClick={(e)=>{e.stopPropagation();openEdit(r);}}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
                  </button>
                  <button className="btn small danger" title="Delete" onClick={()=>onDelete(r.id)}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
                  </button>
                </td>
              </tr>
            );
          }) : <tr><td colSpan={8} style={{color:"#6b7280"}}>No estimates</td></tr>}
        </tbody>
        </table>
      </div>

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
                  <div className="row" style={{alignItems:'center',gap:8}}>
                    <div className="input" style={{width:"100%"}} readOnly>{form.number}</div>
                  </div>
                  {/* Preview removed; number field shows resolved value */}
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
                  <select
                    className="input"
                    value={form.clientId}
                    onChange={(e)=>{
                      const id = e.target.value;
                      const clientObj = clients.find(c=> String(c.id) === String(id));
                      // Auto apply taxes if client is NOT tax-exempt
                      setForm(s=> ({
                        ...s,
                        clientId: id,
                        applyTaxes: !clientObj?.resale?.taxExempt
                      }));
                    }}
                  >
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
                  <div>
                    <input className="input" placeholder="Sidemark" value={form.sidemark||''} onChange={e=>setField('sidemark', e.target.value)} />
                  </div>
                  <div>
                    <input className="input" placeholder="PO" value={form.po||''} onChange={e=>setField('po', e.target.value)} />
                  </div>
                <div>
                  <select className="input" value={form.createdBy||''} onChange={e=>setField('createdBy', e.target.value)}>
                    <option value="">— created by —</option>
                    {securityUsers.map(u=> <option key={u.id} value={u.name}>{u.name}</option>)}
                    {form.createdBy && !securityUsers.some(u=>u.name===form.createdBy) && <option value={form.createdBy}>{form.createdBy}</option>}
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
                  <button className="btn" onClick={()=>openPreview(edit)}>Preview</button>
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
                <button disabled={previewLoading || !previewHtml} className="btn small" title="Export Word" onClick={async()=>{ if(!previewHtml) return; try { const blob= await api.renderWord(previewHtml, previewTitle||'document'); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=(previewTitle||'document').replace(/\s+/g,'_')+'.doc'; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url); a.remove();},200); } catch(e){ alert(e.message);} }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v16H4z"/><path d="M8 8l2 8 2-5 2 5 2-8"/></svg>
                </button>
                <button disabled={previewLoading} className="btn small" title="Send" onClick={()=>{ if(!previewRecord) return; const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; const link=`${base}/estimates/${previewRecord.id}/html`; const subj= encodeURIComponent(previewTitle); const body= encodeURIComponent(`Please review: ${link}`); window.location.href=`mailto:?subject=${subj}&body=${body}`; }}>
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
