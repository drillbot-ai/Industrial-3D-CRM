import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatDate } from '../util/formatDate';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, estimateHtmlUrl, estimatePdfUrl, toFileUrl, uploadFile } from "../api";
import "./estimates.css";

const uid = () => (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const DEFAULT_TAX = 0.08875;
const money = (n) => `$${Number(n || 0).toFixed(2)}`;

// ---- Auto pricing configuration ----
const AUTO_PRICE = {
  tableLamp: { UL:{1:500,2:550,3:600}, nonUL:{1:400,2:450,3:500} },
  floorLamp: { UL:{1:550,2:600,3:625}, nonUL:{1:500,2:525,3:570} },
  sconce: { UL:775, nonUL:{ min:650, max:700, default:675 }}, // we will assume UL for sconces per user note
  chandelier: { perArm:175 },
  pendant: 975,
  lampshade: {
    // size buckets based on largest dimension in inches
    buckets:[
      { name:'XS', min:3, max:6, base:{ Paper:[225,225], Linen:[275,275], Silk:[325,325] }, diffuser:null, trim:[50,100] },
      { name:'S',  min:7, max:10, base:{ Paper:[300,300], Linen:[350,350], Silk:[400,400] }, diffuser:[100,150], trim:[50,100] },
      { name:'M',  min:11, max:14, base:{ Paper:[350,350], Linen:[400,400], Silk:[450,450] }, diffuser:[100,150], trim:[50,100] },
      { name:'L',  min:15, max:19, base:{ Paper:[400,400], Linen:[450,450], Silk:[500,500] }, diffuser:[125,175], trim:[75,150] },
      { name:'XL', min:20, max:25, base:{ Paper:[450,500], Linen:[500,550], Silk:[550,600] }, diffuser:[150,200], trim:[100,175] }
    ]
  }
};

function midpoint(pair){ if(!pair) return 0; const [a,b]=pair; return Math.round(((a??0)+(b??a??0))/2); }

function computeLampshadeLargest(sp){
  const nums=[]; if(!sp) return null;
  // gather potential numeric dimension fields
  const candKeys=['lsDimDiameter','lsDimHeight','lsDimTop','lsDimBottom','lsDimSide1Top','lsDimSide2Top','lsDimSide1Bottom','lsDimSide2Bottom','lsDimSideA','lsDimSideB'];
  for(const k of candKeys){ const v=parseFloat(sp[k]); if(!isNaN(v)) nums.push(v); }
  if(sp.lsDimCustom){ const matches= String(sp.lsDimCustom).match(/\d+(?:\.\d+)?/g); if(matches) matches.forEach(m=>{ const v=parseFloat(m); if(!isNaN(v)) nums.push(v); }); }
  if(!nums.length) return null; return Math.max(...nums);
}

function autoPriceForItem(it){
  const cat=(it.specsSnapshot?.categoria||'').toLowerCase();
  const sockets= Number(it.specsSnapshot?.sockets||1)||1;
  const ul= (it.specsSnapshot?.ulListed||'').toUpperCase()==='YES';
  if(cat.includes('table lamp')){
    const table = ul? AUTO_PRICE.tableLamp.UL : AUTO_PRICE.tableLamp.nonUL; return table[sockets] || table[1];
  }
  if(cat.includes('floor lamp')){
    const table = ul? AUTO_PRICE.floorLamp.UL : AUTO_PRICE.floorLamp.nonUL; return table[sockets] || table[1];
  }
  if(cat.includes('sconce')){ // assume UL per user (except table/floor we respect)
    return AUTO_PRICE.sconce.UL;
  }
  if(cat.includes('chandelier')){
    return sockets * AUTO_PRICE.chandelier.perArm;
  }
  if(cat.includes('pendant')){
    return AUTO_PRICE.pendant;
  }
  if(it.type==='lampshade'){
    const sp = it.specsSnapshot||{}; const largest= computeLampshadeLargest(sp); if(!largest) return 0;
    const b = AUTO_PRICE.lampshade.buckets.find(b=> largest>=b.min && largest<=b.max); if(!b) return 0;
    const material = sp.lsMaterial || 'Paper';
    const basePair = b.base[material] || b.base.Paper; const base= midpoint(basePair);
    let total= base;
    if(sp.lsDiffuser){ total += midpoint(b.diffuser); }
    if(sp.lsTrim){ total += midpoint(b.trim); }
    return total;
  }
  return 0;
}

// Compute how many active (non-Closed) per-item Work Orders exist for a given estimate
function workOrderCoverage(orders, estimateId){
  const rel = orders.filter(o=> o.type==='Work Order' && String(o.estimateId)===String(estimateId) && o.status!=='Closed');
  const idxs = new Set(rel.filter(o=> typeof o.itemIndex==='number').map(o=> Number(o.itemIndex)));
  return { count: idxs.size, idxs };
}

function ItemImage({ value, onChange, active }) {
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const cropperRef = useRef(null);
  const [cropModal, setCropModal] = useState(null); // { src, blob }
  const pendingFileRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // Handler re-usable for box-level and (when active) window-level paste
    const onPaste = async (e) => {
      try {
        const dt = e.clipboardData;
        if(!dt) return;
        // 1) Direct image item
        const items = Array.from(dt.items || []);
        const imgItem = items.find(i => i.type && i.type.startsWith('image/'));
        if (imgItem) {
          const blob = imgItem.getAsFile();
          if (blob) { e.preventDefault(); openCropperWithBlob(blob); return; }
        }
        // 2) Files collection (some apps put the image only here)
        const fileImage = Array.from(dt.files || []).find(f=> f.type.startsWith('image/'));
        if(fileImage){ e.preventDefault(); openCropperWithBlob(fileImage); return; }
        // 3) Data URL inside HTML (Word / some emails) - look for data:image
        const html = dt.getData('text/html');
        if(html && html.includes('data:image')){
          const m = html.match(/src=["'](data:image\/(?:png|jpe?g|gif);base64,[^"']+)["']/i);
          if(m){
            e.preventDefault();
            const dataUrl = m[1];
            // Convert dataURL to blob
            const comma = dataUrl.indexOf(',');
            const meta = dataUrl.slice(0, comma);
            const b64 = dataUrl.slice(comma+1);
            const mime = /data:(.*?);/.exec(meta)?.[1] || 'image/png';
            const bin = atob(b64);
            const arr = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
            const blob = new Blob([arr], {type:mime});
            openCropperWithBlob(blob);
            return;
          }
        }
        // 4) Data URL pasted as plain text
        const txt = dt.getData('text/plain');
        if(txt && /^data:image\//.test(txt)){
          e.preventDefault();
          const comma = txt.indexOf(',');
          const meta = txt.slice(0, comma);
            const b64 = txt.slice(comma+1);
            const mime = /data:(.*?);/.exec(meta)?.[1] || 'image/png';
            const bin = atob(b64);
            const arr = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
            const blob = new Blob([arr], {type:mime});
            openCropperWithBlob(blob);
            return;
        }
        // If we reach here and this was a window-level listener, give subtle feedback once.
        if(active && !boxRef.current?.dataset._noImageToastShown){
          boxRef.current.dataset._noImageToastShown = '1';
          console.info('[ItemImage] No image data found in clipboard. Types:', dt.types);
        }
      } catch(err){
        console.warn('Paste handler error', err);
      }
    };
    const onDragOver = (e)=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; };
    const onDrop = (e)=>{ e.preventDefault(); const f = e.dataTransfer.files?.[0]; if(f && f.type.startsWith('image/')) openCropperWithBlob(f); };
    box.addEventListener('paste', onPaste);
    box.addEventListener('dragover', onDragOver);
    box.addEventListener('drop', onDrop);
    let winListenerAttached = false;
    if(active){
      window.addEventListener('paste', onPaste, true); // capture to intercept even if focus in input
      winListenerAttached = true;
    }
    return ()=>{ 
      box.removeEventListener('paste', onPaste); 
      box.removeEventListener('dragover', onDragOver); 
      box.removeEventListener('drop', onDrop); 
      if(winListenerAttached) window.removeEventListener('paste', onPaste, true);
    };
  }, [active]);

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
  return (
    <>
      <div
        className="imgbox"
        tabIndex={0}
        ref={boxRef}
        title="Click / Enter, Paste (Ctrl+V), Drag or Drop image"
        onClick={()=>{ if(!value) inputRef.current?.click(); }}
        onKeyDown={e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); if(value) recropExisting(); else inputRef.current?.click(); }} }
      >
        {value ? <img src={toFileUrl(value)} alt="" /> : <div className="ph">Drop / Paste / Click</div>}
        <div className="imgtools">
          {!value && (
            <button className="imgtool" type="button" title="Upload" onClick={()=>inputRef.current?.click()}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><polyline points="7 9 12 4 17 9"/><line x1="12" y1="4" x2="12" y2="16"/></svg>
            </button>
          )}
          {value && (
            <button className="imgtool" type="button" title="Recrop" onClick={recropExisting}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
            </button>
          )}
          {value && (
            <button className="imgtool" type="button" title="Remove" onClick={()=>onChange('')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
            </button>
          )}
          {value && (
            <button className="imgtool" type="button" title="Replace" onClick={()=>inputRef.current?.click()}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
            </button>
          )}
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
    </>
  );
}
function ItemRow({ it, i, products, onUpdate, onRemove, onAddBlank, onClear, active, onSelect }) {
  const isProduct = it.type === "product";
  const set = (k,v)=> onUpdate({ ...it, [k]: v });
  function onPickProduct(e){
    const id = e.target.value;
    const p = products.find(x=> String(x.id)===String(id));
    if(!p){ set('productId', null); return; }
    const specs = p.specs || {}; const dims = specs.dims || specs.dimensions || {};
    const snapshot = {
      dimensions:{ w:dims.w||"", h:dims.h||"", d:dims.d||"", unit:dims.unit||dims.u||"in" },
      material: specs.material||"",
      finish: specs.finish||"",
      voltage: specs.voltage||"",
      wattage: specs.wattage||"",
      socket: specs.socket || specs.sockets?.type || "",
      sockets: specs.sockets?.qty || "",
      categoria: specs.categoria || specs.category || "",
      rated: specs.rated || "",
      ulListed: specs.ulListed || specs.ul || "",
      fabrication:"", rewireAmerican:"", retrofitMounting:"", switchDistance:"", adjustableCenterRod:"", cordType:"", keepOverallHeight:"", chainLength:"", chainType:"", canopyAction:"", canopyStyle:"", candleSleeveMaterial:"", candleSleeveHeight:"", finishCode:"", finishWithLacquer:"", finishNoLacquer:"", matchColorBody:"", showShadePricing:""
    };
    onUpdate({ ...it, type:'product', productId:p.id, description:p.name||p.title||p.description||"", price:Number(p.price||0), imageUrl:p.imageUrl||p.image||it.imageUrl||"", specsSnapshot:{ ...(it.specsSnapshot||{}), ...snapshot } });
  }
  const [showSpecs, setShowSpecs] = useState(true);
  return (
  <div className={"item-block" + (active? ' item-block-active':'')} onClick={onSelect}>
      <div className="item-head">
    <div className="img-col"><ItemImage value={it.imageUrl} onChange={v=>set('imageUrl', v)} active={active} /></div>
        <div style={{flex:1}}>
          <div className="row">
            <select className="input" value={it.type} onChange={e=>{ const val=e.target.value; if(val==='lampshade' && !it.specsSnapshot?.lsShape){ set('specsSnapshot', { ...(it.specsSnapshot||{}), lsShape:'drum'});} set('type', val); }}>
              <option value="product">product</option>
              <option value="custom">custom</option>
              <option value="lampshade">lampshade</option>
            </select>
            {isProduct ? (
              <select className="input" value={it.productId||''} onChange={onPickProduct}>
                <option value="">— select product —</option>
                {products.map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            ) : (
              <input className="input" placeholder="Description" value={it.description||''} onChange={e=>set('description', e.target.value)} />
            )}
            <input className="input" style={{width:72}} placeholder="Qty" value={it.qty} onChange={e=>set('qty', e.target.value)} />
            <div style={{display:'flex',alignItems:'center',gap:4}}>
              <input className="input" style={{width:110}} placeholder="Price" value={it.price} onChange={e=>{ onUpdate({ ...it, price:e.target.value, autoPrice:false }); }} />
              <label style={{fontSize:10,display:'flex',alignItems:'center',gap:2}} title="Auto actualizar precio segun categoria y specs">
                <input type="checkbox" checked={it.autoPrice!==false} onChange={e=> onUpdate({ ...it, autoPrice:e.target.checked })} /> Auto
              </label>
            </div>
            <div style={{minWidth:90,textAlign:'right'}}>{money((Number(it.qty)||0)*(Number(it.price)||0))}</div>
            {onAddBlank && <button className="btn small" title="Add blank item" onClick={()=>onAddBlank(i)}>New</button>}
            {onClear && <button className="btn small ghost" title="Clear this item" onClick={()=>onClear(i)}>Clear</button>}
            <button className="btn danger small" onClick={onRemove}>Remove</button>
          </div>
          <div className="row">
            <button className="btn small ghost" onClick={()=>setShowSpecs(s=>!s)}>{showSpecs? 'Hide':'Show'} specs</button>
            <textarea className="input" style={{minHeight:50, resize:'vertical'}} placeholder="Notes" value={it.notes||''} onChange={e=>set('notes', e.target.value)} />
          </div>
          {showSpecs && it.type!=='lampshade' && (
            <div className="specs-sections">
              <SpecsSection title="Basics">
                <label><span>Category</span>
                  <select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, categoria:e.target.value}})}>
                    <option value="">—</option>
                    <option value="Wall sconce">Wall sconce</option>
                    <option value="Pendant">Pendant</option>
                    <option value="Flush Mount">Flush Mount</option>
                    <option value="Chandelier">Chandelier</option>
                    <option value="Table Lamp">Table Lamp</option>
                    <option value="Floor Lamp">Floor Lamp</option>
                    <option value="Lantern">Lantern</option>
                  </select>
                </label>
                <label><span>UL Listed</span>
                  <select className="input" value={it.specsSnapshot?.ulListed||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, ulListed:e.target.value}})}>
                    <option value="">—</option>
                    <option value="YES">YES</option>
                    <option value="NO">NO</option>
                  </select>
                </label>
                <label><span>Sockets qty</span><input className="input" value={it.specsSnapshot?.sockets||''} onChange={e=>onUpdate({ ...it, specsSnapshot:{...it.specsSnapshot, sockets:e.target.value.replace(/[^0-9]/g,'')}})} /></label>
                <label><span>Socket type</span><select className="input" value={it.specsSnapshot?.socket||''} onChange={e=>onUpdate({ ...it, specsSnapshot:{...it.specsSnapshot, socket:e.target.value}})}><option value="">—</option><option value="E12">E12</option><option value="E26">E26</option><option value="14">14</option><option value="E27">E27</option><option value="G4">G4</option><option value="G9">G9</option></select></label>
              </SpecsSection>
              <SpecsSection title="Electrical">
                <label><span>Voltage</span><select className="input" value={it.specsSnapshot?.voltage||'120V'} onChange={e=>onUpdate({ ...it, specsSnapshot:{...it.specsSnapshot, voltage:e.target.value}})}><option value="120V">120 V</option><option value="240V">240 V</option></select></label>
                <label><span>Wattage</span><select className="input" value={it.specsSnapshot?.wattage||''} onChange={e=>onUpdate({ ...it, specsSnapshot:{...it.specsSnapshot, wattage:e.target.value}})}><option value="">—</option><option value="15">15</option><option value="25">25</option><option value="40">40</option><option value="60">60</option><option value="75">75</option><option value="100">100</option></select></label>
              </SpecsSection>
              <SpecsSection title="Construction">
                <label><span>Material</span><input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({ ...it, specsSnapshot:{...it.specsSnapshot, material:e.target.value}})} /></label>
                <label><span>Finish</span><select className="input" value={it.specsSnapshot?.finish||''} onChange={e=>onUpdate({ ...it, specsSnapshot:{...it.specsSnapshot, finish:e.target.value}})}><option value="">—</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option><option value="7">7</option><option value="8">8</option><option value="9">9</option><option value="10">10</option><option value="polished nickel">polished nickel</option><option value="polished chrome">polished chrome</option><option value="Custom">Custom</option></select></label>
                <label><span>Finish Code</span><input className="input" value={it.specsSnapshot?.finishCode||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, finishCode:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Finish Flags">
                <label><span>With Lacquer</span><input type="checkbox" checked={it.specsSnapshot?.finishWithLacquer==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, finishWithLacquer:e.target.checked?'yes':''}})} /></label>
                <label><span>No Lacquer</span><input type="checkbox" checked={it.specsSnapshot?.finishNoLacquer==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, finishNoLacquer:e.target.checked?'yes':''}})} /></label>
                <label><span>Match Color Body</span><input type="checkbox" checked={it.specsSnapshot?.matchColorBody==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, matchColorBody:e.target.checked?'yes':''}})} /></label>
              </SpecsSection>
              <SpecsSection title="Adjustments">
                <label><span>Keep Overall H.</span><input type="checkbox" checked={it.specsSnapshot?.keepOverallHeight==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, keepOverallHeight:e.target.checked?'yes':''}})} /></label>
                {/table lamp/i.test(it.specsSnapshot?.categoria||'') || /floor lamp/i.test(it.specsSnapshot?.categoria||'') ? (<>
                  <label><span>Switch Distance</span><input className="input" value={it.specsSnapshot?.switchDistance||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, switchDistance:e.target.value}})} /></label>
                  <label><span>Adj Center Rod</span><input type="checkbox" checked={it.specsSnapshot?.adjustableCenterRod==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, adjustableCenterRod:e.target.checked?'yes':''}})} /></label>
                  <label><span>Cord Type</span><input className="input" value={it.specsSnapshot?.cordType||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, cordType:e.target.value}})} /></label>
                </>) : null}
              </SpecsSection>
              <SpecsSection title="Mounting / Chain" when={/chandelier|pendant|lantern|flush mount/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Chain Length</span><input className="input" value={it.specsSnapshot?.chainLength||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, chainLength:e.target.value}})} /></label>
                <label><span>Chain Type</span><input className="input" value={it.specsSnapshot?.chainType||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, chainType:e.target.value}})} /></label>
                <label><span>Canopy Action</span>
                  <select className="input" value={it.specsSnapshot?.canopyAction||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, canopyAction:e.target.value}})}>
                    <option value="">—</option>
                    <option value="provide">Provide</option>
                    <option value="replace">Replace</option>
                  </select>
                </label>
                <label><span>Canopy Style</span><input className="input" value={it.specsSnapshot?.canopyStyle||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, canopyStyle:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Candle Sleeves" when={/sconce|chandelier|pendant|flush mount|lantern/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Sleeve Mat.</span><input className="input" value={it.specsSnapshot?.candleSleeveMaterial||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, candleSleeveMaterial:e.target.value}})} /></label>
                <label><span>Sleeve Height</span><input className="input" value={it.specsSnapshot?.candleSleeveHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, candleSleeveHeight:e.target.value}})} /></label>
              </SpecsSection>
              <SpecsSection title="Dynamic Flags">
                <label><span>Fabrication</span><input type="checkbox" checked={it.specsSnapshot?.fabrication==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, fabrication:e.target.checked?'yes':''}})} /></label>
                <label><span>Rewire USA</span><input type="checkbox" checked={it.specsSnapshot?.rewireAmerican==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, rewireAmerican:e.target.checked?'yes':''}})} /></label>
                <label><span>Retrofit Mtg.</span><input type="checkbox" checked={it.specsSnapshot?.retrofitMounting==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, retrofitMounting:e.target.checked?'yes':''}})} /></label>
              </SpecsSection>
            </div>
          )}
          {showSpecs && it.type==='lampshade' && (
            <div className="specs-sections">
              <SpecsSection title="Basics">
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
                <label><span>Material</span>
                  <select className="input" value={it.specsSnapshot?.lsMaterial||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsMaterial:e.target.value}})}>
                    <option value="">—</option>
                    <option value="Paper">Paper</option>
                    <option value="Linen">Linen</option>
                    <option value="Silk">Silk</option>
                  </select>
                </label>
              </SpecsSection>
              <SpecsSection title="Dimensions">
                {(() => { const sp=it.specsSnapshot||{}; const sh=sp.lsShape||'drum';
                  if(sh==='drum') return (<>
                    <label><span>Diameter</span><input className="input" value={sp.lsDimDiameter||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimDiameter:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>);
                  if(sh==='taper') return (<>
                    <label><span>Top</span><input className="input" value={sp.lsDimTop||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimTop:e.target.value}})} /></label>
                    <label><span>Bottom</span><input className="input" value={sp.lsDimBottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimBottom:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>);
                  if(sh==='oval') return (<>
                    <label><span>Side1 Top</span><input className="input" value={sp.lsDimSide1Top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide1Top:e.target.value}})} /></label>
                    <label><span>Side2 Top</span><input className="input" value={sp.lsDimSide2Top||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide2Top:e.target.value}})} /></label>
                    <label><span>Side1 Bot</span><input className="input" value={sp.lsDimSide1Bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide1Bottom:e.target.value}})} /></label>
                    <label><span>Side2 Bot</span><input className="input" value={sp.lsDimSide2Bottom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSide2Bottom:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>);
                  if(sh==='square' || sh==='rectangular') return (<>
                    <label><span>Side A</span><input className="input" value={sp.lsDimSideA||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSideA:e.target.value}})} /></label>
                    <label><span>Side B</span><input className="input" value={sp.lsDimSideB||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimSideB:e.target.value}})} /></label>
                    <label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimHeight:e.target.value}})} /></label>
                  </>);
                  if(sh==='custom') return <label><span>Custom dims</span><input className="input" value={sp.lsDimCustom||''} onChange={e=>onUpdate({...it, specsSnapshot:{...sp, lsDimCustom:e.target.value}})} /></label>;
                  return null; })()}
              </SpecsSection>
              <SpecsSection title="Extras">
                <label><span>Trim</span><input className="input" value={it.specsSnapshot?.lsTrim||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsTrim:e.target.value}})} /></label>
                <label><span>Diffuser</span><input className="input" value={it.specsSnapshot?.lsDiffuser||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, lsDiffuser:e.target.value}})} /></label>
                <label><span>Show Pricing Table</span><input type="checkbox" checked={it.specsSnapshot?.showShadePricing==='yes'} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, showShadePricing:e.target.checked?'yes':''}})} /></label>
              </SpecsSection>
              <div style={{gridColumn:'1 / -1',fontSize:11,color:'#6b7280',marginTop:-4}}>
                Auto price: largest dimension → bucket → material (+diffuser/trim if present).
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// React effect after component definition can't go inside function's body above; incorporate auto pricing in ItemRow via patching with hook below.
// We'll wrap ItemRow with a proxy to inject auto pricing effect by re-defining it using a higher-order pattern (simpler: modify original but patch after definition):

// NOTE: We redefine ItemRow to include auto pricing using original reference; keep minimal overhead.
// (Alternative would be to merge into definition; kept separate to minimize diff risk.)

const _OriginalItemRow = ItemRow;
function ItemRowWithAutoPricing(props){
  const { it, onUpdate } = props;
  React.useEffect(()=>{
    if(it.autoPrice===false) return; // manual override
    if(it.type==='product') return; // skip products
    const price = autoPriceForItem(it);
    if(price && Number(it.price)!==price){ onUpdate({ ...it, price, autoPrice:true }); }
  // dependencies: relevant spec fields
  }, [it.type, it.specsSnapshot?.categoria, it.specsSnapshot?.sockets, it.specsSnapshot?.ulListed, it.specsSnapshot?.lsShape, it.specsSnapshot?.lsMaterial, it.specsSnapshot?.lsTrim, it.specsSnapshot?.lsDiffuser, it.specsSnapshot?.lsDimDiameter, it.specsSnapshot?.lsDimHeight, it.specsSnapshot?.lsDimTop, it.specsSnapshot?.lsDimBottom, it.specsSnapshot?.lsDimSide1Top, it.specsSnapshot?.lsDimSide2Top, it.specsSnapshot?.lsDimSide1Bottom, it.specsSnapshot?.lsDimSide2Bottom, it.specsSnapshot?.lsDimSideA, it.specsSnapshot?.lsDimSideB, it.specsSnapshot?.lsDimCustom, it.autoPrice]);
  return <_OriginalItemRow {...props} />;
}

// Collapsible section component
function SpecsSection({ title, children, when=true }){
  const [open,setOpen]=React.useState(true);
  if(!when) return null;
  return (
    <div className="specs-section">
      <div className="specs-section-head" onClick={()=>setOpen(o=>!o)}>
        <strong>{title}</strong>
        <span style={{fontSize:11,opacity:.7}}>{open? '–':'+'}</span>
      </div>
      {open && <div className="specs-section-body">{children}</div>}
    </div>
  );
}


export default function Estimates() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [ordersCache, setOrdersCache] = useState([]); // for WO coverage & item WOs
  const [clients, setClients] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [products, setProducts] = useState([]);
  const [settings, setSettings] = useState(null);
  // UI state that was referenced but not previously declared
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewRecord, setPreviewRecord] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null); // item index activo para pegar imagen
  function pushToast(t){ const id=uid(); const toast={ id, progress:0, total:t.total, ...t }; setToasts(ts=>[...ts, toast]); if(t.total){ let p=0; const int=setInterval(()=>{ p++; setToasts(ts=> ts.map(x=> x.id===id? { ...x, progress:p }: x)); if(p>=t.total) clearInterval(int); },250);} setTimeout(()=> removeToast(id), 4000); }
  function removeToast(id){ setToasts(ts=> ts.filter(t=> t.id!==id)); }
  const securityUsers = useMemo(()=> Array.isArray(settings?.security?.users)? settings.security.users: [], [settings]);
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
      { id: uid(), type: "custom", description: "", qty:1, price:0, productId:null, imageUrl:"", specsSnapshot:{ dimensions:{ w:"", h:"", d:"", unit:"in" }, material:"", finish:"", voltage:"", wattage:"", socket:"", sockets:"" }, notes:"" }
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
    let cancelled = false;
    (async () => {
      try {
        const [es, cs, cts, ps, st, ords] = await Promise.all([
          api.estimates(), api.clients(), api.contacts(), api.products(), api.settings(), api.orders()
        ]);
        const enriched = es.map(e => ({
          ...e,
          clientName: e.clientName || cs.find(c=> String(c.id)===String(e.clientId))?.name || "",
          contactName: e.contactName || cts.find(ct=> String(ct.id)===String(e.contactId))?.name || ""
        }));
        if(cancelled) return;
        setRows(enriched);
        setClients(cs);
        setContacts(cts);
        setProducts(ps);
        setSettings(st);
        setOrdersCache(ords);
        if(typeof window!== 'undefined') window.__ORDERS_CACHE = ords;
      } catch(e){ console.error('Load failed', e); }
    })();
    return ()=>{ cancelled = true; };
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

  // Sorting (clickable headers) -------------------------------------------
  // Default: sort by number descending (most recent / highest first)
  const [sort, setSort] = useState({ key: 'number', dir: 'desc' }); // dir asc|desc
  function toggleSort(key){
    setSort(s=> s.key===key ? { key, dir: s.dir==='asc'?'desc':'asc'} : { key, dir: 'asc'});
  }
  const sorted = useMemo(()=>{
    const arr=[...filtered];
    const { key, dir } = sort; const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=>{
      let va, vb;
  if(key==='number'){ va=a.number; vb=b.number; }
  else if(key==='client'){ va=a.clientName; vb=b.clientName; }
  else if(key==='date'){ va=a.date; vb=b.date; }
  else return 0;
      if(va==null) va=''; if(vb==null) vb='';
      const na=Number(va), nb=Number(vb);
      if(!isNaN(na)&&!isNaN(nb) && va!=='' && vb!=='') return (na-nb)*mul;
      return String(va).localeCompare(String(vb))*mul;
    });
    return arr;
  },[filtered, sort]);
  // Show active arrow ▲/▼ and placeholder ↕ on other sortable columns
  const indicator = (key)=> sort.key===key? (sort.dir==='asc'?'▲':'▼') : '↕';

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
      sidemark: "",
      po: "",
      createdBy: "",
      items: [{
        id: uid(),
        type: "custom",
        description: "",
        qty: 1,
        price: 0,
        productId: null,
        imageUrl: "",
        specsSnapshot: { dimensions:{ w:"", h:"", d:"", unit:"in" }, material:"", finish:"", voltage:"", wattage:"", socket:"", sockets:"", categoria:"", rated:"", ulListed:"", fabrication:"", rewireAmerican:"", retrofitMounting:"", switchDistance:"", adjustableCenterRod:"", cordType:"", keepOverallHeight:"", chainLength:"", chainType:"", canopyAction:"", canopyStyle:"", candleSleeveMaterial:"", candleSleeveHeight:"", finishCode:"", finishWithLacquer:"", finishNoLacquer:"", matchColorBody:"", showShadePricing:"" },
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
      leadTime: "6–8 weeks",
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
  status: 'Open',
  applyTaxes: !!est.applyTaxes,
  taxRate: est.taxRate ?? DEFAULT_TAX,
  discount: est.discount || { type:'amount', value:0 },
  shipping: est.shipping || 0,
  deposit: est.deposit || { type:'percent', value:0 },
  validityWeeks: est.validityWeeks || 0,
  leadTime: est.leadTime || '',
  sidemark: est.sidemark || '',
  po: est.po || '',
  createdBy: est.createdBy || '',
  terms: est.terms || '',
  notes: est.notes || ''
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

  async function bulkGenerateWorkOrders(est){
    try {
      if(!est?.id) return;
      const orders = await api.orders();
      const cov = workOrderCoverage(orders, est.id);
      const items = est.items||[];
      const missing = items.map((_,i)=>i).filter(i=> !cov.idxs.has(i));
      if(!missing.length){ return alert('All items already have an active Work Order'); }
      if(!window.confirm(`Generate ${missing.length} Work Orders (one per remaining item)?`)) return;
      const clientObj = clients.find(c=>String(c.id)===String(est.clientId));
      for(const idx of missing){
        const payload={
          type:'Work Order',
          estimateId: est.id,
          clientId: est.clientId,
          clientName: est.clientName||clientObj?.name||'',
          status:'Open',
          itemIndex: idx,
          items: est.items || [],
          applyTaxes: !!est.applyTaxes,
          taxRate: est.taxRate ?? DEFAULT_TAX,
          discount: est.discount || { type:'amount', value:0 },
          shipping: est.shipping || 0,
          deposit: est.deposit || { type:'percent', value:0 },
          validityWeeks: est.validityWeeks || 0,
          leadTime: est.leadTime || '',
          sidemark: est.sidemark || '',
          po: est.po || '',
          createdBy: est.createdBy || '',
          terms: est.terms || '',
          notes: est.notes || ''
        };
        try { await api.addOrder(payload); } catch(e){ console.warn('WO create failed item', idx, e); }
      }
  // refresh orders cache
  const refreshed = await api.orders(); setOrdersCache(refreshed); if(typeof window!=='undefined') window.__ORDERS_CACHE=refreshed;
  alert('Bulk generation complete');
    } catch(e){ alert('Bulk generation failed: '+ e.message); }
  }

  async function createWorkOrderForItem(est, idx){
    try {
      if(!est?.id) return alert('Save estimate first');
      const exists = ordersCache.some(o=> o.type==='Work Order' && o.status!=='Closed' && String(o.estimateId)===String(est.id) && Number(o.itemIndex)===idx);
      if(exists) return alert('Work Order already exists for that item');
      const clientObj = clients.find(c=>String(c.id)===String(est.clientId));
      const payload={
        type:'Work Order',
        estimateId: est.id,
        clientId: est.clientId,
        clientName: est.clientName||clientObj?.name||'',
        status:'Open',
        itemIndex: idx,
        items: est.items || [],
        applyTaxes: !!est.applyTaxes,
        taxRate: est.taxRate ?? DEFAULT_TAX,
        discount: est.discount || { type:'amount', value:0 },
        shipping: est.shipping || 0,
        deposit: est.deposit || { type:'percent', value:0 },
        validityWeeks: est.validityWeeks || 0,
        leadTime: est.leadTime || '',
        sidemark: est.sidemark || '',
        po: est.po || '',
        createdBy: est.createdBy || '',
        terms: est.terms || '',
        notes: est.notes || ''
      };
      await api.addOrder(payload);
      const refreshed = await api.orders(); setOrdersCache(refreshed); if(typeof window!=='undefined') window.__ORDERS_CACHE=refreshed;
      pushToast({msg:`Work Order created for item ${idx+1}`});
    } catch(e){ alert('Create WO failed: '+ e.message); }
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
        specsSnapshot: { dimensions:{w:"",h:"",d:"",unit:"in"}, material:"", finish:"", voltage:"", wattage:"", socket:"", sockets:"",
          fabrication:"", rewireAmerican:"", retrofitMounting:"", switchDistance:"", adjustableCenterRod:"", cordType:"", keepOverallHeight:"", chainLength:"", chainType:"", canopyAction:"", canopyStyle:"", candleSleeveMaterial:"", candleSleeveHeight:"", finishCode:"", finishWithLacquer:"", finishNoLacquer:"", matchColorBody:"", showShadePricing:"" },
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

  function blankItem(){
    return {
      id: uid(),
      type: 'custom',
      description: '',
      qty: 1,
      price: 0,
      productId: null,
      imageUrl: '',
      specsSnapshot: { dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'', fabrication:'', rewireAmerican:'', retrofitMounting:'', switchDistance:'', adjustableCenterRod:'', cordType:'', keepOverallHeight:'', chainLength:'', chainType:'', canopyAction:'', canopyStyle:'', candleSleeveMaterial:'', candleSleeveHeight:'', finishCode:'', finishWithLacquer:'', finishNoLacquer:'', matchColorBody:'', showShadePricing:'' },
      notes: ''
    };
  }

  function addBlankItemAtIndex(index){
    setForm(s=>{ const items=s.items.slice(); items.splice(index+1,0, blankItem()); return { ...s, items }; });
  }

  function clearItem(index){
    setForm(s=>{ const items=s.items.slice(); const original=items[index]; if(!original) return s; items[index]= blankItem(); return { ...s, items }; });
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
            <th style={{cursor:'pointer'}} onClick={()=>toggleSort('number')}>Number {indicator('number')}</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSort('client')}>Client {indicator('client')}</th>
            <th>Contact</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSort('date')}>Date {indicator('date')}</th>
            <th>Status</th>
            <th>Items</th>
            <th>WO</th>
            <th>INV</th>
            <th className="nowrap">Total</th>
            <th className="nowrap">Actions</th>
          </tr>
        </thead>
        <tbody>
      {sorted.length ? sorted.map(r => {
            const img = r.items?.[0]?.imageUrl || "";
            const total = r.items?.reduce((s,it)=>s+(Number(it.qty)||0)*(Number(it.price||0)),0);
            const clientName = r.clientName || clients.find(c=>String(c.id)===String(r.clientId))?.name || "";
            const contactName = r.contactName || contacts.find(ct=>String(ct.id)===String(r.contactId))?.name || "";
            return (
              <tr key={r.id}>
                <td>{img ? <img className="thumb" src={toFileUrl(img)} alt="" /> : "—"}</td>
        <td onClick={()=>openEdit(r)}>{r.number}</td>
        <td onClick={()=>openEdit(r)}>{clientName}</td>
        <td onClick={()=>openEdit(r)}>{contactName || "—"}</td>
  <td onClick={()=>openEdit(r)}>{formatDate(r.date)}</td>
        <td onClick={()=>openEdit(r)}>{r.status || 'Draft'}</td>
        <td onClick={()=>openEdit(r)}>{r.items?.length || 0}</td>
                <td>
                  {(() => {
                    const cov = workOrderCoverage(window.__ORDERS_CACHE||[], r.id); // may be empty until hydrated
                    const total = (r.items||[]).length;
                    const pct = total? Math.round((cov.count/total)*100):0;
                    return <div style={{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:4}}>
                      {r.workOrderId && <button className="btn small" onClick={()=>navigate(`/orders?openOrder=${r.workOrderId}`)}>Legacy WO</button>}
                      {total>0 && <div style={{fontSize:11,color:'#555'}}>{cov.count}/{total} items ({pct}%)</div>}
                      {total>0 && cov.count<total && r.status==='Approved' && <button className="btn small" onClick={()=>bulkGenerateWorkOrders(r)}>Generate missing</button>}
                    </div>;
                  })()}
                </td>
                <td>
                  {r.invoiceId ? (
                    <button className="btn small" onClick={()=>navigate(`/invoices?openInvoice=${r.invoiceId}`)}>Invoice</button>
                  ) : '—'}
                </td>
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

              <div className="items-list">
                {form.items.map((it, i) => {
                  const canCreateWO = !!edit?.id && !ordersCache.some(o=> o.type==='Work Order' && o.status!=='Closed' && String(o.estimateId)===String(edit.id) && Number(o.itemIndex)===i);
                  return (
                    <div key={it.id||i} style={{position:'relative'}}>
                      <ItemRowWithAutoPricing
                        it={it}
                        i={i}
                        products={products}
                        onUpdate={(val)=>updateItem(i, val)}
                        onRemove={()=>removeItem(i)}
                        onAddBlank={addBlankItemAtIndex}
                        onClear={clearItem}
                        active={selectedItem===i}
                        onSelect={()=>setSelectedItem(i)}
                      />
                      {canCreateWO && form.status==='Approved' && (
                        <div style={{position:'absolute',top:6,right:6}}>
                          <button className="btn small" style={{background:'#2563eb'}} onClick={()=>createWorkOrderForItem(edit, i)}>Create WO</button>
                        </div>
                      )}
                      {!canCreateWO && edit?.id && ordersCache.some(o=> o.type==='Work Order' && String(o.estimateId)===String(edit.id) && Number(o.itemIndex)===i) && (
                        <div style={{position:'absolute',top:6,right:6}}>
                          <span style={{background:'#065f46',color:'#fff',padding:'2px 6px',borderRadius:4,fontSize:11}}>WO exists</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={{marginTop:8}}>
                <button type="button" className="btn" onClick={()=>addItem('custom')}>+ Add Item</button>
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
              {/* end modal-body */}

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
  {toasts.length>0 && (
        <div style={{position:'fixed',bottom:16,right:16,zIndex:4000,display:'flex',flexDirection:'column',gap:8,maxWidth:320}}>
          {toasts.map(t=> (
            <div key={t.id} style={{background:t.error?'#fee2e2':'#1f2937',color:t.error?'#991b1b':'#fff',padding:'10px 14px',borderRadius:8,fontSize:13,boxShadow:'0 4px 12px rgba(0,0,0,0.25)'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>
                <span>{t.msg}</span>
                <button className="btn small" style={{background:'transparent',color:'inherit',border:'none',padding:0}} onClick={()=>removeToast(t.id)}>×</button>
              </div>
              {typeof t.total==='number' && t.total>0 && (
                <div style={{marginTop:6,background:'#374151',height:6,borderRadius:4,overflow:'hidden'}}>
                  <div style={{height:'100%',width:`${(t.progress/t.total)*100}%`,background:'#10b981',transition:'width .25s'}}></div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
