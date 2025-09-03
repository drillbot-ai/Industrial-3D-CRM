// frontend/src/pages/Invoices.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { api, toFileUrl, uploadFile } from "../api";
import { useSearchParams } from 'react-router-dom';
import "./estimates.css"; // Reusa exactamente el mismo CSS que Estimates (layout compacto)

/**
 * Invoices page
 * - CRUD + modal con editor de ítems idéntico a Estimates (compacto)
 * - Snapshot de items en el invoice (edición libre, impacta HTML/PDF)
 * - Pagos (date, amount, method, note)
 * - Status y totales (discount/shipping/tax) como en Estimates
 * - Botones HTML/PDF
 */

// util
const DEFAULT_TAX = 0.08875;
const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const uid = () =>
  crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const STATUS_OPTS = ["Draft", "Sent", "Partial", "Paid", "Overdue", "Void"];

/* =================== Subcomponentes idénticos a Estimates =================== */
/* ItemImage: usa la misma clase .imgbox que en Estimates (compacto) */
function ItemImage({ value, onChange }) {
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const cropperRef = useRef(null);
  const [cropModal, setCropModal] = useState(null); // { src }

  useEffect(() => {
    const box = boxRef.current; if(!box) return;
    const onPaste = (e)=>{ const it = Array.from(e.clipboardData?.items||[]).find(i=>i.type?.startsWith('image/')); if(!it) return; const blob = it.getAsFile(); if(blob) openCropper(blob); };
    const onDragOver = e=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; };
    const onDrop = e=>{ e.preventDefault(); const f=e.dataTransfer.files?.[0]; if(f && f.type.startsWith('image/')) openCropper(f); };
    box.addEventListener('paste', onPaste); box.addEventListener('dragover', onDragOver); box.addEventListener('drop', onDrop);
    return ()=>{ box.removeEventListener('paste', onPaste); box.removeEventListener('dragover', onDragOver); box.removeEventListener('drop', onDrop); };
  }, []);

  function onPick(e){ const f=e.target.files?.[0]; if(f) openCropper(f); }

  function openCropper(file){ const r=new FileReader(); r.onload=()=> setCropModal({ src: r.result }); r.readAsDataURL(file); }

  async function recropExisting(){ if(!value) return; try { const res = await fetch(toFileUrl(value)); const blob = await res.blob(); openCropper(blob);} catch(e){ alert('Failed to load image'); } }

  function initCropper(){ if(!cropperRef.current) return; if(cropperRef.current._instance) cropperRef.current._instance.destroy(); cropperRef.current._instance = new Cropper(cropperRef.current,{ viewMode:1, autoCropArea:1 }); }

  function applyCrop(){ const inst=cropperRef.current?._instance; if(!inst) return; const canvas= inst.getCroppedCanvas({ maxWidth:1600, maxHeight:1600, imageSmoothingQuality:'high'}); if(!canvas) return; canvas.toBlob(async (blob)=>{ if(!blob) return; try { const file=new File([blob], `cropped-${Date.now()}.png`, {type:'image/png'}); const res= await uploadFile(file); onChange(res.url || res.path); } catch(e){ alert('Upload failed: '+e.message);} finally { setCropModal(null);} }, 'image/png', 0.92); }

  return (<div style={{display:'flex',flexDirection:'column',alignItems:'stretch'}}>
    <div
      className="imgbox"
      tabIndex={0}
      ref={boxRef}
      title="Click / Enter, Pegar (Ctrl+V) o Arrastrar imagen"
      onClick={()=>{ if(value) recropExisting(); else inputRef.current?.click(); }}
      onKeyDown={e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); if(value) recropExisting(); else inputRef.current?.click(); }}}
      style={{width:'100%'}}
    >
      {value ? <img onClick={recropExisting} src={toFileUrl(value)} alt="" style={{maxWidth:'100%',maxHeight:'100%',objectFit:'contain',borderRadius:8,cursor:'pointer'}} /> : <div className="ph">Drop / Paste / Click</div>}
      <input ref={inputRef} type="file" accept="image/*" style={{display:'none'}} onChange={onPick} />
    </div>
    <div className="imgactions" style={{position:'static', marginTop:4, display:'flex', gap:6, justifyContent:'center'}}>
      <button className="btn small" onClick={()=>inputRef.current?.click()}>Upload</button>
      {value && <button className="btn small danger" onClick={()=>onChange('')}>Remove</button>}
      {value && <button className="btn small ghost" onClick={recropExisting}>Recrop</button>}
    </div>
    {cropModal && (
      <div className="modal-backdrop" style={{zIndex:2000}} onClick={()=>setCropModal(null)}>
        <div className="modal" style={{width:'min(760px,90vw)'}} onClick={e=>e.stopPropagation()}>
          <div className="modal-head"><strong>Crop image</strong><button className="btn small" onClick={()=>setCropModal(null)}>Close</button></div>
          <div className="modal-body" style={{maxHeight:'70vh', overflow:'auto'}}>
            <img ref={cropperRef} src={cropModal.src} onLoad={initCropper} alt="crop" style={{maxWidth:'100%'}} />
          </div>
          <div className="modal-foot" style={{display:'flex',justifyContent:'space-between'}}>
            <div style={{fontSize:12,color:'#6b7280'}}>Ajusta y aplica el recorte</div>
            <div className="row" style={{gap:8}}>
              <button className="btn" onClick={()=>setCropModal(null)}>Cancel</button>
              <button className="btn primary" onClick={applyCrop}>Apply</button>
            </div>
          </div>
        </div>
      </div>
    )}
  </div>);
}

// ---- Auto pricing (replica de Estimates) ----
const AUTO_PRICE = {
  tableLamp: { UL:{1:500,2:550,3:600}, nonUL:{1:400,2:450,3:500} },
  floorLamp: { UL:{1:550,2:600,3:625}, nonUL:{1:500,2:525,3:570} },
  sconce: { UL:775, nonUL:{ min:650, max:700, default:675 }},
  chandelier: { perArm:175 },
  pendant: 975,
  lampshade: { buckets:[ { name:'XS', min:3, max:6, base:{ Paper:[225,225], Linen:[275,275], Silk:[325,325] }, diffuser:null, trim:[50,100] }, { name:'S', min:7, max:10, base:{ Paper:[300,300], Linen:[350,350], Silk:[400,400] }, diffuser:[100,150], trim:[50,100] }, { name:'M', min:11, max:14, base:{ Paper:[350,350], Linen:[400,400], Silk:[450,450] }, diffuser:[100,150], trim:[50,100] }, { name:'L', min:15, max:19, base:{ Paper:[400,400], Linen:[450,450], Silk:[500,500] }, diffuser:[125,175], trim:[75,150] }, { name:'XL', min:20, max:25, base:{ Paper:[450,500], Linen:[500,550], Silk:[550,600] }, diffuser:[150,200], trim:[100,175] } ] }
};
function midpoint(pair){ if(!pair) return 0; const [a,b]=pair; return Math.round(((a??0)+(b??a??0))/2); }
function computeLampshadeLargest(sp){ const nums=[]; if(!sp) return null; const keys=['lsDimDiameter','lsDimHeight','lsDimTop','lsDimBottom','lsDimSide1Top','lsDimSide2Top','lsDimSide1Bottom','lsDimSide2Bottom','lsDimSideA','lsDimSideB']; for(const k of keys){ const v=parseFloat(sp[k]); if(!isNaN(v)) nums.push(v);} if(sp.lsDimCustom){ const m=String(sp.lsDimCustom).match(/\d+(?:\.\d+)?/g); if(m) m.forEach(n=>{ const v=parseFloat(n); if(!isNaN(v)) nums.push(v);}); } if(!nums.length) return null; return Math.max(...nums); }
function autoPriceForItem(it){ const cat=(it.specsSnapshot?.categoria||'').toLowerCase(); const sockets=Number(it.specsSnapshot?.sockets||1)||1; const ul=(it.specsSnapshot?.ulListed||'').toUpperCase()==='YES'; if(cat.includes('table lamp')){ const t=ul?AUTO_PRICE.tableLamp.UL:AUTO_PRICE.tableLamp.nonUL; return t[sockets]||t[1]; } if(cat.includes('floor lamp')){ const t=ul?AUTO_PRICE.floorLamp.UL:AUTO_PRICE.floorLamp.nonUL; return t[sockets]||t[1]; } if(cat.includes('sconce')) return AUTO_PRICE.sconce.UL; if(cat.includes('chandelier')) return sockets * AUTO_PRICE.chandelier.perArm; if(cat.includes('pendant')) return AUTO_PRICE.pendant; if(it.type==='lampshade'){ const sp=it.specsSnapshot||{}; const largest=computeLampshadeLargest(sp); if(!largest) return 0; const b=AUTO_PRICE.lampshade.buckets.find(b=> largest>=b.min && largest<=b.max); if(!b) return 0; const material=sp.lsMaterial||'Paper'; const base=midpoint(b.base[material]||b.base.Paper); let total=base; if(sp.lsDiffuser) total+=midpoint(b.diffuser); if(sp.lsTrim) total+=midpoint(b.trim); return total; } return 0; }

function SpecsSection({ title, children, when=true }){ const [open,setOpen]=useState(true); if(!when) return null; return (<div className="specs-section"><div className="specs-section-head" onClick={()=>setOpen(o=>!o)}><strong>{title}</strong><span style={{fontSize:11,opacity:.7}}>{open?'–':'+'}</span></div>{open && <div className="specs-section-body">{children}</div>}</div>); }

/* ItemRow agrupado igual que Estimates */
function ItemRow({ it, products, onUpdate, onRemove, onAddBlank, onClear }) {
  // Helper to get UL Service Number for this item (display only)
  const [ulServiceNumber, setUlServiceNumber] = useState("");
  useEffect(() => {
    async function fetchULServiceId() {
      if (it.specsSnapshot?.ulListed === "YES") {
        try {
          const res = await fetch(`${import.meta.env?.VITE_API_BASE || "http://localhost:4000/api"}/ulservice`);
          const ulData = await res.json();
          let match = null;
          if (it.ulItemId) {
            match = ulData.find(u => String(u.ulItemId) === String(it.ulItemId));
          }
          if (!match && it.description) {
            match = ulData.find(u => u.name === it.description);
          }
          setUlServiceNumber(match ? (match.number || match.id) : "");
        } catch (e) { setUlServiceNumber(""); }
      } else {
        setUlServiceNumber("");
      }
    }
    fetchULServiceId();
  }, [it.specsSnapshot?.ulListed, it.description, it.ulItemId]);
  // Auto-fill UL attributes if UL Listed is YES and ulservice data is available
  React.useEffect(() => {
    async function fetchULService() {
      if (it.specsSnapshot?.ulListed === "YES") {
        try {
          const res = await fetch("/api/ulservice");
          const ulData = await res.json();
          // Find matching UL entry by ulItemId or name
          let match = null;
          if (it.ulItemId) {
            match = ulData.find(u => String(u.ulItemId) === String(it.ulItemId));
          }
          if (!match) {
            match = ulData.find(u => u.name === it.description);
          }
          if (match) {
            const displayNumber = match.number || match.id;
            if (it.specsSnapshot?.ulConsecutiveNumber !== displayNumber) {
              onUpdate({
                ...it,
                specsSnapshot: {
                  ...it.specsSnapshot,
                  categoria: match.categoria,
                  socket: match.socket,
                  sockets: match.qty,
                  wattage: match.wattage,
                  rated: match.rated,
                  ulConsecutiveNumber: displayNumber
                },
                ulItemId: match.ulItemId || it.ulItemId
              });
            }
          }
        } catch (e) { /* ignore errors */ }
      }
    }
    fetchULService();
  }, [it.specsSnapshot?.ulListed, it.description, it.ulItemId, it.specsSnapshot?.ulConsecutiveNumber]);
  const isProduct = it.type === "product";
  const set = (k, v) => onUpdate({ ...it, [k]: v });

  function onPickProduct(e) {
    const id = e.target.value;
    const p = products.find((x) => String(x.id) === String(id));
    if (!p) return set("productId", null);
    const dims = p.specs?.dims || p.specs?.dimensions || {};
    const snapshot = {
      dimensions: {
        w: dims.w || "",
        h: dims.h || "",
        d: dims.d || "",
        unit: dims.unit || "in",
      },
      material: p.specs?.material || "",
      finish: p.specs?.finish || "",
      voltage: p.specs?.voltage || "",
      wattage: p.specs?.wattage || "",
      socket: p.specs?.socket || p.specs?.sockets?.type || "",
      sockets: p.specs?.sockets?.qty || "",
    };
    onUpdate({
      ...it,
      type: "product",
      productId: p.id,
      description: p.name || "",
      price: Number(p.price || 0),
      imageUrl: p.image || it.imageUrl || "",
      specsSnapshot: snapshot,
    });
  }

  const [showSpecs, setShowSpecs] = useState(true);

  return (
    <div className="item-block">
      <div className="item-head">
        <div className="img-col" style={{width:140, minWidth:140, height:140, display:'flex', alignItems:'center', justifyContent:'center', overflow:'hidden'}}>
          <div style={{width:128, height:128, display:'flex', alignItems:'center', justifyContent:'center', background:'#f3f3f3', borderRadius:8, overflow:'hidden'}}>
            <ItemImage value={it.imageUrl} onChange={(v) => set("imageUrl", v)} />
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div className="row">
            <select className="input" value={it.type} onChange={(e) => set("type", e.target.value)}>
              <option value="product">product</option>
              <option value="custom">custom</option>
            </select>
            {isProduct ? (
              <select className="input" value={it.productId || ""} onChange={onPickProduct}>
                <option value="">— select product —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            ) : (
              <input className="input" placeholder="Description" value={it.description || ""} onChange={(e) => set("description", e.target.value)} />
            )}
            <input className="input" style={{ width: 72 }} placeholder="Qty" value={it.qty} onChange={(e) => set("qty", e.target.value)} />
            <div style={{display:'flex',alignItems:'center',gap:4}}>
              <input className="input" style={{ width: 110 }} placeholder="Price" value={it.price} onChange={(e) => onUpdate({ ...it, price:e.target.value, autoPrice:false })} />
              <label style={{fontSize:10,display:'flex',alignItems:'center',gap:2}} title="Auto pricing"><input type="checkbox" checked={it.autoPrice!==false} onChange={e=> onUpdate({ ...it, autoPrice:e.target.checked })} />Auto</label>
            </div>
            <div style={{ minWidth: 90, textAlign: "right" }}>{money((Number(it.qty) || 0) * (Number(it.price) || 0))}</div>
            {onAddBlank && <button className="btn small" onClick={()=>onAddBlank()}>New</button>}
            {onClear && <button className="btn small ghost" onClick={()=>onClear()}>Clear</button>}
            <button className="btn danger small" onClick={onRemove}>Remove</button>
          </div>
          <div className="row">
            <button className="btn small ghost" onClick={() => setShowSpecs((s) => !s)}>{showSpecs ? "Hide" : "Show"} specs</button>
            <input className="input" placeholder="Notes" value={it.notes || ""} onChange={(e) => set("notes", e.target.value)} />
          </div>
          {showSpecs && it.type!=='lampshade' && (
            <div className="specs-sections">
              <SpecsSection title="Basics">
                <label><span>Category</span><select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,categoria:e.target.value}})}><option value="">—</option><option value="Wall sconce">Wall sconce</option><option value="Pendant">Pendant</option><option value="Flush Mount">Flush Mount</option><option value="Chandelier">Chandelier</option><option value="Table Lamp">Table Lamp</option><option value="Floor Lamp">Floor Lamp</option><option value="Lantern">Lantern</option></select></label>
                <label><span>UL Listed</span><select className="input" value={it.specsSnapshot?.ulListed||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,ulListed:e.target.value}})}><option value="">—</option><option value="YES">YES</option><option value="NO">NO</option></select></label>
                <label><span>Sockets qty</span><input className="input" value={it.specsSnapshot?.sockets||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,sockets:e.target.value}})} /></label>
                <label><span>Socket type</span><input className="input" value={it.specsSnapshot?.socket||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,socket:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Electrical">
                <label><span>Voltage</span><input className="input" value={it.specsSnapshot?.voltage||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,voltage:e.target.value}})} /></label>
                <label><span>Wattage</span><input className="input" value={it.specsSnapshot?.wattage||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,wattage:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Construction">
                <label><span>Material</span><input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,material:e.target.value}})} /></label>
                <label><span>Finish</span><input className="input" value={it.specsSnapshot?.finish||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finish:e.target.value}})} /></label>
                <label><span>Finish Code</span><input className="input" value={it.specsSnapshot?.finishCode||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finishCode:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Finish Flags">
                <label><span>With Lacquer</span><input type="checkbox" checked={it.specsSnapshot?.finishWithLacquer==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finishWithLacquer:e.target.checked?'yes':''}})} /></label>
                <label><span>No Lacquer</span><input type="checkbox" checked={it.specsSnapshot?.finishNoLacquer==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finishNoLacquer:e.target.checked?'yes':''}})} /></label>
                <label><span>Match Color Body</span><input type="checkbox" checked={it.specsSnapshot?.matchColorBody==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,matchColorBody:e.target.checked?'yes':''}})} /></label>
              </SpecsSection>
              <SpecsSection title="Adjustments">
                <label><span>Keep Overall H.</span><input type="checkbox" checked={it.specsSnapshot?.keepOverallHeight==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,keepOverallHeight:e.target.checked?'yes':''}})} /></label>
                {(/table lamp/i.test(it.specsSnapshot?.categoria||'')||/floor lamp/i.test(it.specsSnapshot?.categoria||'')) && (<>
                  <label><span>Switch Distance</span><input className="input" value={it.specsSnapshot?.switchDistance||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,switchDistance:e.target.value}})} /></label>
                  <label><span>Adj Center Rod</span><input type="checkbox" checked={it.specsSnapshot?.adjustableCenterRod==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,adjustableCenterRod:e.target.checked?'yes':''}})} /></label>
                  <label><span>Cord Type</span><input className="input" value={it.specsSnapshot?.cordType||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,cordType:e.target.value}})} /></label>
                </>)}
              </SpecsSection>
              <SpecsSection title="Mounting / Chain" when={/chandelier|pendant|lantern|flush mount/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Chain Length</span><input className="input" value={it.specsSnapshot?.chainLength||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,chainLength:e.target.value}})} /></label>
                <label><span>Chain Type</span><input className="input" value={it.specsSnapshot?.chainType||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,chainType:e.target.value}})} /></label>
                <label><span>Canopy Action</span><select className="input" value={it.specsSnapshot?.canopyAction||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,canopyAction:e.target.value}})}><option value="">—</option><option value="provide">Provide</option><option value="replace">Replace</option></select></label>
                <label><span>Canopy Style</span><input className="input" value={it.specsSnapshot?.canopyStyle||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,canopyStyle:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Candle Sleeves" when={/sconce|chandelier|pendant|flush mount|lantern/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Sleeve Mat.</span><input className="input" value={it.specsSnapshot?.candleSleeveMaterial||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,candleSleeveMaterial:e.target.value}})} /></label>
                <label><span>Sleeve Height</span><input className="input" value={it.specsSnapshot?.candleSleeveHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,candleSleeveHeight:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Dynamic Flags">
                <label><span>Fabrication</span><input type="checkbox" checked={it.specsSnapshot?.fabrication==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,fabrication:e.target.checked?'yes':''}})} /></label>
                <label><span>Rewire USA</span><input type="checkbox" checked={it.specsSnapshot?.rewireAmerican==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,rewireAmerican:e.target.checked?'yes':''}})} /></label>
                <label><span>Retrofit Mtg.</span><input type="checkbox" checked={it.specsSnapshot?.retrofitMounting==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,retrofitMounting:e.target.checked?'yes':''}})} /></label>
              </SpecsSection>
            </div>
          )}
          {showSpecs && it.type==='lampshade' && (
            <div className="specs-sections">
              <SpecsSection title="Basics">
                <label><span>Shape</span><select className="input" value={it.specsSnapshot?.lsShape||'drum'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsShape:e.target.value}})}><option value="drum">Drum</option><option value="taper">Taper</option><option value="oval">Oval</option><option value="square">Square</option><option value="rectangular">Rectangular</option><option value="custom">Custom</option></select></label>
                <label><span>Material</span><select className="input" value={it.specsSnapshot?.lsMaterial||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsMaterial:e.target.value}})}><option value="">—</option><option value="Paper">Paper</option><option value="Linen">Linen</option><option value="Silk">Silk</option></select></label>
              </SpecsSection>
              <SpecsSection title="Dimensions">{(()=>{ const sp=it.specsSnapshot||{}; const sh=sp.lsShape||'drum'; if(sh==='drum') return (<><label><span>Diameter</span><input className="input" value={sp.lsDimDiameter||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimDiameter:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='taper') return (<><label><span>Top</span><input className="input" value={sp.lsDimTop||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimTop:e.target.value}})} /></label><label><span>Bottom</span><input className="input" value={sp.lsDimBottom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimBottom:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='oval') return (<><label><span>Side1 Top</span><input className="input" value={sp.lsDimSide1Top||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide1Top:e.target.value}})} /></label><label><span>Side2 Top</span><input className="input" value={sp.lsDimSide2Top||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide2Top:e.target.value}})} /></label><label><span>Side1 Bot</span><input className="input" value={sp.lsDimSide1Bottom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide1Bottom:e.target.value}})} /></label><label><span>Side2 Bot</span><input className="input" value={sp.lsDimSide2Bottom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide2Bottom:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='square'||sh==='rectangular') return (<><label><span>Side A</span><input className="input" value={sp.lsDimSideA||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSideA:e.target.value}})} /></label><label><span>Side B</span><input className="input" value={sp.lsDimSideB||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSideB:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='custom') return <label><span>Custom dims</span><input className="input" value={sp.lsDimCustom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimCustom:e.target.value}})} /></label>; return null; })()}</SpecsSection>
              <SpecsSection title="Extras">
                <label><span>Trim</span><input className="input" value={it.specsSnapshot?.lsTrim||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsTrim:e.target.value}})} /></label>
                <label><span>Diffuser</span><input className="input" value={it.specsSnapshot?.lsDiffuser||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsDiffuser:e.target.value}})} /></label>
                <label><span>Show Pricing Table</span><input type="checkbox" checked={it.specsSnapshot?.showShadePricing==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,showShadePricing:e.target.checked?'yes':''}})} /></label>
              </SpecsSection>
              <div style={{gridColumn:'1 / -1',fontSize:11,color:'#6b7280',marginTop:-4}}>Auto price: mayor dimensión → bucket → material (+diffuser/trim).</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const _OriginalItemRow = ItemRow;
function ItemRowWithAutoPricing(props){ const { it, onUpdate } = props; useEffect(()=>{ if(it.autoPrice===false) return; if(it.type==='product') return; const price=autoPriceForItem(it); if(price && Number(it.price)!==price) onUpdate({ ...it, price, autoPrice:true }); },[it.type,it.specsSnapshot?.categoria,it.specsSnapshot?.sockets,it.specsSnapshot?.ulListed,it.specsSnapshot?.lsShape,it.specsSnapshot?.lsMaterial,it.specsSnapshot?.lsTrim,it.specsSnapshot?.lsDiffuser,it.specsSnapshot?.lsDimDiameter,it.specsSnapshot?.lsDimHeight,it.specsSnapshot?.lsDimTop,it.specsSnapshot?.lsDimBottom,it.specsSnapshot?.lsDimSide1Top,it.specsSnapshot?.lsDimSide2Top,it.specsSnapshot?.lsDimSide1Bottom,it.specsSnapshot?.lsDimSide2Bottom,it.specsSnapshot?.lsDimSideA,it.specsSnapshot?.lsDimSideB,it.specsSnapshot?.lsDimCustom,it.autoPrice]); return <_OriginalItemRow {...props} />; }
/* =================== Página principal =================== */
export default function Invoices() {
  const [searchParams] = useSearchParams();
  const [invoices, setInvoices] = useState([]);
  const [estimates, setEstimates] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [query, setQuery] = useState("");
  const [settings, setSettings] = useState(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  // Unified preview modal state
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewRecord, setPreviewRecord] = useState(null);

  function makeForm(data = {}) {
    return {
      number: "(auto)",
      date: new Date().toISOString().slice(0, 10),
      estimateId: "",
      clientId: "",
      clientName: "",
      status: "Draft",
      // flags de totales (idénticos a Estimates)
      applyTaxes: true,
      taxRate: DEFAULT_TAX,
      discount: { type: "amount", value: 0 },
      shipping: 0,
      // ítems (snapshot del invoice; se inicializan con uno vacío)
      items: [
        {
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
            sockets: "",
          },
          notes: "",
        },
      ],
      // pagos
      payments: [],
      ...data,
    };
  }
  const [form, setForm] = useState(makeForm());
  const [nextNumber, setNextNumber] = useState(''); // internal only
  useEffect(()=>{
    if(!open) return; if(form.number !== '(auto)') { setNextNumber(''); return; }
    let cancelled=false;
    (async ()=>{ try { const r= await api.nextNumber('invoice'); if(!cancelled){ const nxt=r?.next||''; setNextNumber(nxt); if(nxt) setForm(f=> f.number==='(auto)'? {...f, number:nxt}: f); } } catch{} })();
    return ()=>{ cancelled=true; };
  },[open, form.number]);

  async function reload() {
    const [ins, ests, prods, st, cls] = await Promise.all([
      api.invoices(),
      api.estimates(),
      api.products(),
      api.getSettings?.() || api.settings(),
      api.clients?.() || []
    ]);
    setInvoices(ins || []);
    setEstimates(ests || []);
    setProducts(prods || []);
    setSettings(st || null);
    setClients(cls || []);
  }
  useEffect(() => {
    reload().catch(console.error);
  }, []);

  // Abrir invoice recién creada si viene ?openInvoice=ID
  useEffect(()=>{
    const id = searchParams.get('openInvoice');
    if (id && invoices.length) {
      const inv = invoices.find(i => String(i.id) === String(id));
      if (inv) openEdit(inv);
    }
  }, [searchParams, invoices]);

  const filtered = useMemo(() => {
    const s = query.trim().toLowerCase();
    if (!s) return invoices;
    return invoices.filter((r) =>
      [r.number, r.clientName, r.status].some((x) =>
        String(x || "").toLowerCase().includes(s)
      )
    );
  }, [invoices, query]);

  // Only allow sorting by number, client, date. Default number desc.
  const [sort, setSort] = useState({ key: 'number', dir: 'desc' });
  const sorted = useMemo(()=> {
    const arr=[...filtered]; const { key, dir } = sort; const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=> {
      let av,bv;
      if(key==='number'){ av=a.number; bv=b.number; }
      else if(key==='client'){ av=a.clientName||''; bv=b.clientName||''; }
      else if(key==='date'){ av=a.date||''; bv=b.date||''; }
      else return 0; // ignore other columns
      if(av==null) av=''; if(bv==null) bv='';
      const an=Number(av); const bn=Number(bv);
      if(!isNaN(an)&&!isNaN(bn) && av!=='' && bv!=='') return (an-bn)*mul;
      return String(av).localeCompare(String(bv))*mul;
    });
    return arr;
  },[filtered, sort]);
  function toggleSort(k){ if(!['number','client','date'].includes(k)) return; setSort(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'}); }
  const ind = k => ['number','client','date'].includes(k)? (sort.key===k? (sort.dir==='asc'?'▲':'▼') : '↕') : '';

  // Totales (idéntico a Estimates)
  const totals = useMemo(() => {
    const subtotal = (form.items || []).reduce(
      (s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0),
      0
    );
    const discount =
      form.discount?.type === "percent"
        ? subtotal * ((Number(form.discount?.value) || 0) / 100)
        : Number(form.discount?.value || 0);
    const shipping = Number(form.shipping || 0);
    const base = Math.max(subtotal - discount + shipping, 0);
    const tax = form.applyTaxes ? base * Number(form.taxRate || 0) : 0;
    const total = base + tax;
    const paymentsTotal = (form.payments || []).reduce(
      (s, p) => s + (Number(p.amount) || 0),
      0
    );
    const balance = Math.max(total - paymentsTotal, 0);
    return { subtotal, discount, shipping, tax, total, paymentsTotal, balance };
  }, [
    form.items,
    form.discount,
    form.shipping,
    form.applyTaxes,
    form.taxRate,
    form.payments,
  ]);

  function openNew() {
    setEdit(null);
    setForm(makeForm());
    setOpen(true);
  }
  function openEdit(r) {
    setEdit(r);
    setForm(
      makeForm({
        ...r,
        clientId: r.clientId || "",
        items:
          Array.isArray(r.items) && r.items.length ? r.items : makeForm().items,
        payments: Array.isArray(r.payments) ? r.payments : [],
      })
    );
    setOpen(true);
  }

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };

  // Al cambiar estimate, clona items + flags como en Estimates
  function onEstimateChange(e) {
    const id = e.target.value;
    const est = estimates.find((es) => String(es.id) === String(id));
    const items = (est?.items || []).map((x) => JSON.parse(JSON.stringify(x)));
    setForm((f) => ({
      ...f,
      estimateId: id,
      clientId: est?.clientId || f.clientId,
      clientName: est?.clientName || (clients.find(c=>String(c.id)===String(est?.clientId))?.name) || est?.clientId || "",
      applyTaxes: !!est?.applyTaxes,
      taxRate: Number(est?.taxRate ?? DEFAULT_TAX),
      discount: est?.discount || { type: "amount", value: 0 },
      shipping: Number(est?.shipping || 0),
      items: items.length ? items : f.items,
    }));
  }

  function onClientChange(e){
    const id = e.target.value;
    setForm(f=>{
      const keepEstimate = f.estimateId && estimates.find(es=> String(es.id)===String(f.estimateId) && String(es.clientId)===String(id));
      return {
        ...f,
        clientId: id,
        clientName: clients.find(c=> String(c.id)===String(id))?.name || "",
        estimateId: keepEstimate ? f.estimateId : "",
      };
    });
  }

  const approvedEstimates = React.useMemo(()=>{
    return estimates.filter(es=> es.status === 'Approved' || String(es.id)===String(form.estimateId));
  }, [estimates, form.estimateId]);

  const clientsWithApproved = React.useMemo(()=>{
    const ids = new Set(approvedEstimates.map(e=> String(e.clientId)));
    return clients.filter(c=> ids.has(String(c.id)) || String(c.id)===String(form.clientId));
  }, [approvedEstimates, clients, form.clientId]);

  const estimatesForClient = React.useMemo(()=>{
    if(!form.clientId) return approvedEstimates;
    return approvedEstimates.filter(es=> String(es.clientId)===String(form.clientId));
  }, [form.clientId, approvedEstimates]);

  // Items
  function upsertItem(i, patch) {
    setForm((f) => ({
      ...f,
      items: f.items.map((it, idx) => (idx === i ? patch : it)),
    }));
  }
  function blankItem(){ return { id:uid(), type:'custom', description:'', qty:1, price:0, productId:null, imageUrl:'', specsSnapshot:{ dimensions:{ w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'', fabrication:'', rewireAmerican:'', retrofitMounting:'', switchDistance:'', adjustableCenterRod:'', cordType:'', keepOverallHeight:'', chainLength:'', chainType:'', canopyAction:'', canopyStyle:'', candleSleeveMaterial:'', candleSleeveHeight:'', finishCode:'', finishWithLacquer:'', finishNoLacquer:'', matchColorBody:'', showShadePricing:'' }, notes:'' }; }
  function addItem(){ setForm(f=> ({ ...f, items:[...f.items, blankItem()] })); }
  function removeItem(i) {
    setForm((f) => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));
  }

  // Payments
  function addPayment() {
    setForm((f) => ({
      ...f,
      payments: [
        ...(f.payments || []),
        {
          date: new Date().toISOString().slice(0, 10),
          amount: 0,
          method: "",
          note: "",
        },
      ],
    }));
  }
  function updPayment(i, patch) {
    setForm((f) => ({
      ...f,
      payments: f.payments.map((p, idx) => (idx === i ? { ...p, ...patch } : p)),
    }));
  }
  function delPayment(i) {
    setForm((f) => ({
      ...f,
      payments: f.payments.filter((_, idx) => idx !== i),
    }));
  }

  async function onSave() {
    try {
      setSaving(true);
      const payload = {
        number: form.number,
        date: form.date,
        estimateId: form.estimateId || null,
        clientId: form.clientId || null,
        clientName: form.clientName,
        status: form.status,
        // flags totales
        applyTaxes: !!form.applyTaxes,
        taxRate: Number(form.taxRate || 0),
        discount: form.discount,
        shipping: Number(form.shipping || 0),
        // items + pagos
        items: form.items,
        payments: (form.payments || []).map((p) => ({
          date: p.date,
          amount: Number(p.amount) || 0,
          method: p.method || "",
          note: p.note || "",
        })),
  sidemark: form.sidemark || '',
  po: form.po || '',
  createdBy: form.createdBy || '',
      };
      if (edit?.id) await api.updInvoice(edit.id, payload);
      else await api.addInvoice(payload);
      await reload();
      setOpen(false);
    } catch (e) {
      alert(e.message || "Error saving invoice");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id) {
    if (!window.confirm("Delete this invoice?")) return;
    await api.delInvoice(id);
    await reload();
  }

  async function openPreview(row){
    if(!row?.id) return;
    setPreviewLoading(true); setPreviewHtml(""); setPreviewTitle(`Invoice ${row.number||row.id}`); setPreviewRecord(row);
    try { const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; const res= await fetch(`${base}/invoices/${row.id}/html`); const html= await res.text(); setPreviewHtml(html);} catch(e){ setPreviewHtml(`<div style='padding:16px;color:#b91c1c'>Failed: ${e.message}</div>`);} finally { setPreviewLoading(false);} }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ flex: 1, margin: 0 }}>Invoices</h2>
        <input
          className="input"
          placeholder="Search…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 260 }}
        />
        <button className="btn primary" onClick={openNew}>
          + New invoice
        </button>
      </div>

      <div style={{ marginTop: 12 }}>
    <table className="table">
          <thead>
            <tr>
              <th>Photo</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('number')}>Number {ind('number')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('date')}>Date {ind('date')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('client')}>Client {ind('client')}</th>
              <th>Total</th>
              <th>Status</th>
              <th>Sidemark</th>
              <th>PO</th>
              <th>Created By</th>
              <th className="nowrap">Actions</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              // calcular totales desde el snapshot del invoice
              const items = Array.isArray(r.items) ? r.items : [];
      const firstImg = items.find(it=>it.imageUrl)?.imageUrl || items[0]?.imageUrl || "";
              const subtotal = items.reduce(
                (s, it) =>
                  s + (Number(it.qty) || 0) * (Number(it.price) || 0),
                0
              );
              const discount =
                r.discount?.type === "percent"
                  ? subtotal * ((Number(r.discount?.value) || 0) / 100)
                  : Number(r.discount?.value || 0);
              const shipping = Number(r.shipping || 0);
              const base = Math.max(subtotal - discount + shipping, 0);
              const tax = r.applyTaxes ? base * Number(r.taxRate || 0) : 0;
              const total = base + tax;
              const paid = (Array.isArray(r.payments) ? r.payments : []).reduce(
                (s, p) => s + (Number(p.amount) || 0),
                0
              );
              return (
                <tr key={r.id} style={{ cursor: "pointer" }}>
                  <td>{firstImg ? <img className="thumb" src={firstImg.startsWith('http')?firstImg: (toFileUrl? toFileUrl(firstImg): firstImg)} alt="" /> : '—'}</td>
                  <td onClick={() => openEdit(r)}>{r.number}</td>
                  <td onClick={() => openEdit(r)}>
                    {String(r.date || "").slice(0, 10)}
                  </td>
                  <td onClick={() => openEdit(r)}>{r.clientName || "—"}</td>
                  <td onClick={() => openEdit(r)}>{money(total)}</td>
                  <td onClick={() => openEdit(r)}>{r.status || "Draft"}</td>
                  <td onClick={() => openEdit(r)}>{r.sidemark || '—'}</td>
                  <td onClick={() => openEdit(r)}>{r.po || '—'}</td>
                  <td onClick={() => openEdit(r)}>{r.createdBy || '—'}</td>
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
              );
            })}
            {!sorted.length && (
              <tr>
                <td colSpan={11} style={{ textAlign: "center", padding: 20 }}>
                  No invoices
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal modal-wide estimates-modal" onClick={(e) => e.stopPropagation()}>
            {/* Head */}
            <div className="modal-head">
              <strong>{edit ? "Edit invoice" : "New invoice"}</strong>
              <div className="row">
                {edit?.id && (
                  <button className="btn small" onClick={()=>openPreview(edit)}>Preview</button>
                )}
                <button className="btn" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="modal-body">
              {/* Cabecera */}
              <div className="grid-2">
                <label>
                  <div>Number</div>
                  <input
                    className="input"
                    name="number"
                    value={form.number}
                    onChange={onChange}
                  />
                  {/* Preview removed; number auto-filled */}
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
                  <div>Estimate</div>
                  <select
                    className="input"
                    name="estimateId"
                    value={form.estimateId}
                    onChange={onEstimateChange}
                  >
                    <option value="">— {form.clientId ? 'select' : 'all approved'} —</option>
                    {estimatesForClient.map((es) => (
                      <option key={es.id} value={es.id}>
                        {es.number || es.id}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <div>Client</div>
                  <select className="input" value={form.clientId} onChange={onClientChange}>
                    <option value="">— any client —</option>
                    {clientsWithApproved.map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {/* clientName autocompletado; se oculta input editable */}
                </label>

                <label>
                  <div>Status</div>
                  <select
                    className="input"
                    name="status"
                    value={form.status}
                    onChange={onChange}
                  >
                    {STATUS_OPTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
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
                      <option key={u.id} value={u.name}>{u.name}</option>
                    ))}
                    {form.createdBy && !(settings?.security?.users||[]).some(u=>u.name===form.createdBy) && (
                      <option value={form.createdBy}>{form.createdBy}</option>
                    )}
                  </select>
                </label>
              </div>

              <div className="card" style={{marginTop:8}}>
                <div className="items-header">
                  <h4 style={{margin:"8px 0"}}>Items</h4>
                  <div className="row">
                    <button className="btn primary" onClick={()=>addItem()}>+ Add product</button>
                    <button className="btn" onClick={()=>addItem()}>+ Add custom</button>
                  </div>
                </div>
                <div className="items-list">
                  {form.items.map((it,i)=> (
                    <ItemRowWithAutoPricing
                      key={it.id||i}
                      it={it}
                      i={i}
                      products={products}
                      onUpdate={(val)=>upsertItem(i,val)}
                      onRemove={()=>removeItem(i)}
                      onAddBlank={()=> setForm(f=>{ const items=f.items.slice(); items.splice(i+1,0, blankItem()); return {...f, items}; })}
                      onClear={()=> setForm(f=>{ const items=f.items.slice(); items[i]= blankItem(); return {...f, items}; })}
                    />
                  ))}
                </div>
              </div>

              {/* Totales + Pagos */}
              <div className="meta-row" style={{ marginTop: 12 }}>
                {/* Pagos */}
                <div style={{ flex: 1 }}>
                  <h3 className="title" style={{ margin: "8px 0" }}>
                    Payments
                  </h3>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Method</th>
                        <th>Description</th>
                        <th className="right">Amount</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {(form.payments || []).map((p, i) => (
                        <tr key={i}>
                          <td>
                            <input
                              className="input"
                              type="date"
                              value={p.date || ""}
                              onChange={(e) => updPayment(i, { date: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              className="input"
                              placeholder="Wire, Cash, CC..."
                              value={p.method || ""}
                              onChange={(e) => updPayment(i, { method: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              className="input"
                              placeholder="Deposit / Balance / Note"
                              value={p.note || ""}
                              onChange={(e) => updPayment(i, { note: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              className="input"
                              placeholder="0.00"
                              value={p.amount}
                              onChange={(e) => updPayment(i, { amount: e.target.value })}
                            />
                          </td>
                          <td className="nowrap">
                            <button
                              className="btn small danger"
                              onClick={() => delPayment(i)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!form.payments?.length && (
                        <tr>
                          <td colSpan={5} style={{ color: "#999" }}>
                            No payments
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <button className="btn small" onClick={addPayment}>
                    + Add payment
                  </button>
                </div>

                {/* Totals (idéntico a Estimates) */}
                <div className="totals-box">
                  <div>
                    Subtotal <span style={{ float: "right" }}>{money(totals.subtotal)}</span>
                  </div>
                  <div>
                    Discount{" "}
                    <span style={{ float: "right" }}>
                      -{money(totals.discount)}
                    </span>
                  </div>
                  <div>
                    Shipping{" "}
                    <span style={{ float: "right" }}>{money(totals.shipping)}</span>
                  </div>
                  <div>
                    Tax <span style={{ float: "right" }}>{money(totals.tax)}</span>
                  </div>
                  <div className="total">
                    <strong>Total</strong>{" "}
                    <span style={{ float: "right" }}>{money(totals.total)}</span>
                  </div>
                  <div>
                    Payments{" "}
                    <span style={{ float: "right" }}>
                      -{money(totals.paymentsTotal)}
                    </span>
                  </div>
                  <div className="total">
                    <strong>Balance due</strong>{" "}
                    <span style={{ float: "right" }}>{money(totals.balance)}</span>
                  </div>

                  {/* Controles iguales a Estimates */}
                  <div style={{ marginTop: 10 }}>
                    <label className="row" style={{ justifyContent: "space-between" }}>
                      <span>Apply taxes</span>
                      <input
                        type="checkbox"
                        checked={!!form.applyTaxes}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, applyTaxes: e.target.checked }))
                        }
                      />
                    </label>

                    <label className="row" style={{ justifyContent: "space-between" }}>
                      <span>Tax rate</span>
                      <input
                        className="input"
                        style={{ width: 90, textAlign: "right" }}
                        value={form.taxRate}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, taxRate: e.target.value }))
                        }
                      />
                    </label>

                    <label className="row" style={{ justifyContent: "space-between" }}>
                      <span>Discount</span>
                      <select
                        className="input"
                        style={{ width: 110 }}
                        value={form.discount?.type}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            discount: { ...f.discount, type: e.target.value },
                          }))
                        }
                      >
                        <option value="amount">amount</option>
                        <option value="percent">percent</option>
                      </select>
                      <input
                        className="input"
                        style={{ width: 110, textAlign: "right" }}
                        value={form.discount?.value}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            discount: { ...f.discount, value: e.target.value },
                          }))
                        }
                      />
                    </label>

                    <label className="row" style={{ justifyContent: "space-between" }}>
                      <span>Shipping</span>
                      <input
                        className="input"
                        style={{ width: 110, textAlign: "right" }}
                        value={form.shipping}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, shipping: e.target.value }))
                        }
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Foot */}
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
              <button disabled={previewLoading} className="btn small" title="Send" onClick={()=>{ if(!previewRecord) return; const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; const link=`${base}/invoices/${previewRecord.id}/html`; const subj= encodeURIComponent(previewTitle); const body= encodeURIComponent(`Please review: ${link}`); window.location.href=`mailto:?subject=${subj}&body=${body}`; }}>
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
