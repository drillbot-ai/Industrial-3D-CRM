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

const SERVICE_CATEGORIES = [
  '3D Modeling',
  'Rendering',
  'Prototype (SLA)',
  'Prototype (FDM)',
  'Simulation Asset',
  'VR/AR Module',
  'Consulting',
  'Training Materials'
];

// Mapeo de categorías a descripciones por defecto
const CATEGORY_DESCRIPTIONS = {
  '3D Modeling': 'Conceptual 3D Modeling Package',
  'Rendering': 'Photorealistic Rendering Suite',
  'Prototype (SLA)': 'Functional Prototype – SLA Resin',
  'Prototype (FDM)': 'Functional Prototype – FDM Plastic',
  'Simulation Asset': 'Simulation Asset Development',
  'VR/AR Module': 'VR/AR Module Development',
  'Consulting': 'Engineering Consulting Services',
  'Training Materials': 'Training Materials Development'
};

const AUTO_PRICE = {
  '3d modeling': 1850,
  rendering: 720,
  'prototype (sla)': 285,
  'prototype (fdm)': 240,
  'simulation asset': 950,
  'vr/ar module': 2200,
  consulting: 185,
  'training materials': 450,
};

// Función de cálculo de precios avanzada
function calculateAdvancedPrice(item, pricingConfig) {
  const category = item.specsSnapshot?.categoria || item.category;
  if (!category || !pricingConfig || !pricingConfig[category]) return 0;

  const config = pricingConfig[category];
  let price = 0;

  switch (config.type) {
    case 'volume_time': // Para Prototype (SLA/FDM)
      const weight = parseFloat(item.specsSnapshot?.weight || item.weight || 50); // gramos
      const printTime = parseFloat(item.specsSnapshot?.printTime || item.printTime || 3); // horas
      const complexity = item.specsSnapshot?.complexity || 'medium';
      
      const materialCost = weight * (config.materialCost || 0);
      const timeCost = printTime * (config.timeCost || 0);
      const postProcessing = config.postProcessing || 0;
      const complexityMult = config.complexityMultiplier?.[complexity] || 1.0;
      
      price = (materialCost + timeCost + postProcessing) * complexityMult;
      price = Math.max(price, config.minimumCharge || 0);
      break;

    case 'hourly': // Para 3D Modeling, Simulation, Consulting
      const hours = parseFloat(item.specsSnapshot?.estimatedHours || item.estimatedHours || 4);
      const complexityLevel = item.specsSnapshot?.complexity || 'medium';
      const expertiseLevel = item.specsSnapshot?.expertise || 'general';
      
      const hourlyRate = config.baseRate || 0;
      const compMult = config.complexityMultiplier?.[complexityLevel] || config.expertiseMultiplier?.[expertiseLevel] || 1.0;
      const setupFee = config.setupFee || config.licenseFee || 0;
      const minHours = config.minimumHours || 1;
      
      price = (Math.max(hours, minHours) * hourlyRate * compMult) + setupFee;
      break;

    case 'per_image': // Para Rendering
      const imageCount = parseInt(item.specsSnapshot?.imageCount || item.imageCount || 1);
      const animationSeconds = parseFloat(item.specsSnapshot?.animationSeconds || item.animationSeconds || 0);
      const quality = item.specsSnapshot?.quality || 'standard';
      
      const imagePrice = imageCount * (config.baseRate || 0) * (config.qualityMultiplier?.[quality] || 1.0);
      const animationPrice = animationSeconds * (config.animationRate || 0);
      const renderSetup = config.setupFee || 0;
      
      price = imagePrice + animationPrice + renderSetup;
      break;

    case 'project': // Para VR/AR Module
      const interactivity = item.specsSnapshot?.interactivity || 'basic';
      const platform = item.specsSnapshot?.platform || 'web';
      const devHours = parseFloat(item.specsSnapshot?.developmentHours || item.developmentHours || 0);
      
      const baseProject = config.baseRate || 0;
      const interactivityMult = config.interactivityMultiplier?.[interactivity] || 1.0;
      const platformFee = config.platformFee?.[platform] || 0;
      const developmentCost = devHours * (config.developmentRate || 0);
      
      price = (baseProject * interactivityMult) + platformFee + developmentCost;
      break;

    case 'content': // Para Training Materials
      const contentHours = parseFloat(item.specsSnapshot?.contentHours || item.contentHours || 4);
      const format = item.specsSnapshot?.format || 'document';
      const revisionHours = parseFloat(item.specsSnapshot?.revisionHours || item.revisionHours || 0);
      
      const contentRate = config.baseRate || 0;
      const formatMult = config.formatMultiplier?.[format] || 1.0;
      const minContentHours = config.minimumHours || 1;
      const revisionCost = revisionHours * (config.revisionRate || 0);
      
      price = (Math.max(contentHours, minContentHours) * contentRate * formatMult) + revisionCost;
      break;

    default:
      // Fallback al precio base
      price = config.baseRate || 0;
  }

  return Math.round(price * 100) / 100; // Redondear a 2 decimales
}

function autoPriceForItem(it, pricingConfig){
  // Primero intentar con la nueva calculadora avanzada
  if (pricingConfig) {
    const advancedPrice = calculateAdvancedPrice(it, pricingConfig);
    if (advancedPrice > 0) return advancedPrice;
  }

  // Fallback al sistema antiguo
  const category = (it.specsSnapshot?.categoria || '').toLowerCase();
  if(AUTO_PRICE[category]) return AUTO_PRICE[category];
  if(!category) return 0;
  if(category.includes('prototype')){
    return AUTO_PRICE['prototype (sla)'];
  }
  return 0;
}

const DEFAULT_LEAD_TIME = 'Production timeline: 10 business days after approval';
const DEFAULT_ESTIMATE_NOTES = 'Scope covers concept development, visualization, and two functional SLA prototypes. Deliverables include STEP, STL, and glTF files.';
const DEFAULT_ESTIMATE_TERMS = 'This estimate is valid for 30 days. Work begins with a 40% deposit and remaining balance is due upon delivery of approved assets.';

function createDefaultEstimateItems(){
  return [
    {
      id: uid(),
      type: 'service',
      description: 'Conceptual 3D Modeling Package',
      qty: 1,
      price: 1850,
      productId: null,
      imageUrl: '',
      specsSnapshot: {
        categoria: '3D Modeling',
        serviceType: 'Design & Engineering',
        deliverables: 'Native CAD + STEP + STL + glTF',
        material: 'Digital asset',
        softwareUsed: 'SolidWorks + KeyShot',
        qualityLevel: 'High'
      },
      notes: 'Includes two design review sessions and revision cycle.'
    }
  ];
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
            <select className="input" value={it.type} onChange={e=>{ const val=e.target.value; set('type', val); }}>
              <option value="product">product</option>
              <option value="service">service</option>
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
          {showSpecs && it.type!=='service' && (
            <div className="specs-sections">
              <SpecsSection title="Basics">
                <label><span>Category</span>
                  <select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=>{
                    const newCategory = e.target.value;
                    const newDescription = CATEGORY_DESCRIPTIONS[newCategory] || it.description;
                    onUpdate({
                      ...it,
                      description: newDescription,
                      specsSnapshot:{...it.specsSnapshot, categoria:newCategory}
                    });
                  }}>
                    <option value="">—</option>
                    {SERVICE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </label>
                <label><span>Material</span>
                  <input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, material:e.target.value}})} />
                </label>
                <label><span>Finish</span>
                  <input className="input" value={it.specsSnapshot?.finish||''} onChange={e=>onUpdate({...it, specsSnapshot:{...it.specsSnapshot, finish:e.target.value}})} />
                </label>
              </SpecsSection>
              <SpecsSection title="Dimensions">
                <label><span>Width</span>
                  <input className="input" value={it.specsSnapshot?.dimensions?.w||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,w:e.target.value}}})} />
                </label>
                <label><span>Height</span>
                  <input className="input" value={it.specsSnapshot?.dimensions?.h||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,h:e.target.value}}})} />
                </label>
                <label><span>Depth</span>
                  <input className="input" value={it.specsSnapshot?.dimensions?.d||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,d:e.target.value}}})} />
                </label>
                <label><span>Unit</span>
                  <select className="input" value={it.specsSnapshot?.dimensions?.unit||'in'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,unit:e.target.value}}})}>
                    <option value="in">inches</option>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </label>
              </SpecsSection>
            </div>
          )}
          {showSpecs && it.type==='service' && (
            <div className="specs-sections">
              <SpecsSection title="Service Details">
                <label><span>Category</span>
                  <select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=>{
                    const newCategory = e.target.value;
                    const newDescription = CATEGORY_DESCRIPTIONS[newCategory] || it.description;
                    onUpdate({
                      ...it,
                      description: newDescription,
                      specsSnapshot:{...it.specsSnapshot,categoria:newCategory}
                    });
                  }}>
                    <option value="">—</option>
                    {SERVICE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </label>
                <label><span>Service Type</span>
                  <input className="input" value={it.specsSnapshot?.serviceType||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,serviceType:e.target.value}})} placeholder="e.g., Design & Engineering" />
                </label>
                <label><span>Deliverables</span>
                  <input className="input" value={it.specsSnapshot?.deliverables||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,deliverables:e.target.value}})} placeholder="e.g., STEP + STL + glTF" />
                </label>
              </SpecsSection>
              
              <SpecsSection title="Technical Specs" when={/3d modeling|rendering|prototype/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Material</span>
                  <input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,material:e.target.value}})} placeholder="e.g., Grey Pro Resin" />
                </label>
                <label><span>Layer Height</span>
                  <input className="input" value={it.specsSnapshot?.layerHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,layerHeight:e.target.value}})} placeholder="e.g., 50 microns" />
                </label>
                <label><span>Software Used</span>
                  <input className="input" value={it.specsSnapshot?.softwareUsed||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,softwareUsed:e.target.value}})} placeholder="e.g., SolidWorks, KeyShot" />
                </label>
              </SpecsSection>

              <SpecsSection title="Simulation & VR/AR" when={/simulation|vr\/ar|training/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Platform</span>
                  <input className="input" value={it.specsSnapshot?.simulationPlatform||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,simulationPlatform:e.target.value}})} placeholder="e.g., Unity, Unreal Engine" />
                </label>
                <label><span>File Formats</span>
                  <input className="input" value={it.specsSnapshot?.fileFormats||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,fileFormats:e.target.value}})} placeholder="e.g., FBX, glTF, OBJ" />
                </label>
              </SpecsSection>

              <SpecsSection title="Project Parameters">
                <label><span>Quality Level</span>
                  <select className="input" value={it.specsSnapshot?.qualityLevel||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,qualityLevel:e.target.value}})}>
                    <option value="">—</option>
                    <option value="Draft">Draft</option>
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                    <option value="Premium">Premium</option>
                  </select>
                </label>
                <label><span>Turnaround</span>
                  <input className="input" value={it.specsSnapshot?.turnaroundTime||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,turnaroundTime:e.target.value}})} placeholder="e.g., 5-7 business days" />
                </label>
              </SpecsSection>

              <SpecsSection title="Dimensions" when={/prototype/i.test(it.specsSnapshot?.categoria||'')}>
                <label><span>Width</span>
                  <input className="input" value={it.specsSnapshot?.dimensions?.w||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,w:e.target.value}}})} />
                </label>
                <label><span>Height</span>
                  <input className="input" value={it.specsSnapshot?.dimensions?.h||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,h:e.target.value}}})} />
                </label>
                <label><span>Depth</span>
                  <input className="input" value={it.specsSnapshot?.dimensions?.d||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,d:e.target.value}}})} />
                </label>
                <label><span>Unit</span>
                  <select className="input" value={it.specsSnapshot?.dimensions?.unit||'in'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,dimensions:{...it.specsSnapshot?.dimensions,unit:e.target.value}}})}>
                    <option value="in">inches</option>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </label>
              </SpecsSection>
              
              {/* Sección de Parámetros de Pricing */}
              <SpecsSection title="Pricing Parameters" when={it.type==='service'}>
                {/* Campos para Prototyping (SLA/FDM) */}
                {(/prototype/i.test(it.specsSnapshot?.categoria||'')) && (
                  <>
                    <label><span>Weight (grams)</span>
                      <input className="input" type="number" min="0" step="1" value={it.specsSnapshot?.weight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,weight:e.target.value}})} placeholder="50" />
                    </label>
                    <label><span>Print Time (hours)</span>
                      <input className="input" type="number" min="0" step="0.5" value={it.specsSnapshot?.printTime||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,printTime:e.target.value}})} placeholder="3" />
                    </label>
                    <label><span>Complexity</span>
                      <select className="input" value={it.specsSnapshot?.complexity||'medium'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,complexity:e.target.value}})}>
                        <option value="simple">Simple</option>
                        <option value="medium">Medium</option>
                        <option value="complex">Complex</option>
                      </select>
                    </label>
                  </>
                )}

                {/* Campos para servicios por horas (3D Modeling, Simulation, Consulting) */}
                {(/3d modeling|simulation|consulting/i.test(it.specsSnapshot?.categoria||'')) && (
                  <>
                    <label><span>Estimated Hours</span>
                      <input className="input" type="number" min="0" step="0.5" value={it.specsSnapshot?.estimatedHours||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,estimatedHours:e.target.value}})} placeholder="4" />
                    </label>
                    <label><span>Complexity</span>
                      <select className="input" value={it.specsSnapshot?.complexity||'medium'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,complexity:e.target.value}})}>
                        <option value="simple">Simple</option>
                        <option value="medium">Medium</option>
                        <option value="complex">Complex</option>
                        {(/3d modeling|simulation/i.test(it.specsSnapshot?.categoria||'')) && <option value="extreme">Extreme</option>}
                      </select>
                    </label>
                    {(/consulting/i.test(it.specsSnapshot?.categoria||'')) && (
                      <label><span>Expertise Level</span>
                        <select className="input" value={it.specsSnapshot?.expertise||'general'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,expertise:e.target.value}})}>
                          <option value="general">General</option>
                          <option value="specialist">Specialist</option>
                          <option value="expert">Expert</option>
                        </select>
                      </label>
                    )}
                  </>
                )}

                {/* Campos para Rendering */}
                {(/rendering/i.test(it.specsSnapshot?.categoria||'')) && (
                  <>
                    <label><span>Image Count</span>
                      <input className="input" type="number" min="1" value={it.specsSnapshot?.imageCount||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,imageCount:e.target.value}})} placeholder="1" />
                    </label>
                    <label><span>Animation (seconds)</span>
                      <input className="input" type="number" min="0" step="1" value={it.specsSnapshot?.animationSeconds||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,animationSeconds:e.target.value}})} placeholder="0" />
                    </label>
                    <label><span>Quality Level</span>
                      <select className="input" value={it.specsSnapshot?.quality||'standard'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,quality:e.target.value}})}>
                        <option value="standard">Standard</option>
                        <option value="high">High</option>
                        <option value="ultra">Ultra</option>
                      </select>
                    </label>
                  </>
                )}

                {/* Campos para VR/AR Module */}
                {(/vr\/ar/i.test(it.specsSnapshot?.categoria||'')) && (
                  <>
                    <label><span>Platform</span>
                      <select className="input" value={it.specsSnapshot?.platform||'web'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,platform:e.target.value}})}>
                        <option value="web">Web</option>
                        <option value="mobile">Mobile</option>
                        <option value="desktop">Desktop</option>
                      </select>
                    </label>
                    <label><span>Interactivity</span>
                      <select className="input" value={it.specsSnapshot?.interactivity||'basic'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,interactivity:e.target.value}})}>
                        <option value="basic">Basic</option>
                        <option value="advanced">Advanced</option>
                        <option value="expert">Expert</option>
                      </select>
                    </label>
                    <label><span>Development Hours</span>
                      <input className="input" type="number" min="0" step="1" value={it.specsSnapshot?.developmentHours||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,developmentHours:e.target.value}})} placeholder="0" />
                    </label>
                  </>
                )}

                {/* Campos para Training Materials */}
                {(/training/i.test(it.specsSnapshot?.categoria||'')) && (
                  <>
                    <label><span>Content Hours</span>
                      <input className="input" type="number" min="0" step="0.5" value={it.specsSnapshot?.contentHours||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,contentHours:e.target.value}})} placeholder="4" />
                    </label>
                    <label><span>Format</span>
                      <select className="input" value={it.specsSnapshot?.format||'document'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,format:e.target.value}})}>
                        <option value="document">Document</option>
                        <option value="video">Video</option>
                        <option value="interactive">Interactive</option>
                      </select>
                    </label>
                    <label><span>Revision Hours</span>
                      <input className="input" type="number" min="0" step="0.5" value={it.specsSnapshot?.revisionHours||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,revisionHours:e.target.value}})} placeholder="0" />
                    </label>
                  </>
                )}
              </SpecsSection>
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
  const [pricingConfig, setPricingConfig] = React.useState(null);
  
  // Cargar configuración de pricing al montar el componente
  React.useEffect(() => {
    if (window.__APP_SETTINGS?.pricingConfig) {
      setPricingConfig(window.__APP_SETTINGS.pricingConfig);
    } else {
      api.getSettings().then(settings => {
        setPricingConfig(settings?.pricingConfig || null);
      });
    }
  }, []);
  
  React.useEffect(()=>{
    if(it.autoPrice===false) return; // manual override
    if(it.type==='product') return; // skip products
    const price = autoPriceForItem(it, pricingConfig);
    if(price && Number(it.price)!==price){ onUpdate({ ...it, price, autoPrice:true }); }
  // dependencies: relevant spec fields
  }, [it.type, it.specsSnapshot?.categoria, it.description, it.autoPrice, it.specsSnapshot, pricingConfig]);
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

  function makeBlankEstimate(overrides = {}) {
    const sourceItems = Array.isArray(overrides.items) && overrides.items.length
      ? overrides.items
      : createDefaultEstimateItems();
    const items = sourceItems.map(x => ({ ...x, id: x.id || uid() }));
    const base = {
      number: '(auto)',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: '',
      contactId: '',
      contactName: '',
      status: 'Draft',
      applyTaxes: true,
      taxRate: DEFAULT_TAX,
      discount: { type:'percent', value:0 },
      shipping: 0,
      deposit: { type:'percent', value:0 },
      leadTime: DEFAULT_LEAD_TIME,
      validityWeeks: 4,
      terms: DEFAULT_ESTIMATE_TERMS,
      notes: DEFAULT_ESTIMATE_NOTES,
      sidemark: 'Gear Housing Prototype',
      po: '',
      createdBy: '',
      items,
    };
    const merged = { ...base, ...overrides };
    merged.items = items;
    return merged;
  }

  function pushToast(t){ const id=uid(); const toast={ id, progress:0, total:t.total, ...t }; setToasts(ts=>[...ts, toast]); if(t.total){ let p=0; const int=setInterval(()=>{ p++; setToasts(ts=> ts.map(x=> x.id===id? { ...x, progress:p }: x)); if(p>=t.total) clearInterval(int); },250);} setTimeout(()=> removeToast(id), 4000); }
  function removeToast(id){ setToasts(ts=> ts.filter(t=> t.id!==id)); }
  const securityUsers = useMemo(()=> Array.isArray(settings?.security?.users)? settings.security.users: [], [settings]);
  const [form, setForm] = useState(() => makeBlankEstimate());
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
    setForm(makeBlankEstimate());
    setOpen(true);
  }

  function openEdit(r) {
    setEdit(r);
    setForm(makeBlankEstimate({
      number: r.number || '(auto)',
      date: r.date || new Date().toISOString().slice(0,10),
      clientId: r.clientId || '',
      clientName: r.clientName || '',
      contactId: r.contactId || '',
      contactName: r.contactName || '',
      workOrderId: r.workOrderId || null,
      invoiceId: r.invoiceId || null,
      status: r.status || 'Draft',
      sidemark: r.sidemark || 'Gear Housing Prototype',
      po: r.po || '',
      createdBy: r.createdBy || '',
      applyTaxes: !!r.applyTaxes,
      taxRate: r.taxRate ?? DEFAULT_TAX,
      discount: r.discount || { type:'percent', value:5 },
      shipping: r.shipping ?? 85,
      deposit: r.deposit || { type:'percent', value:40 },
      leadTime: r.leadTime || DEFAULT_LEAD_TIME,
      validityWeeks: r.validityWeeks ?? 4,
      terms: r.terms || DEFAULT_ESTIMATE_TERMS,
      notes: r.notes || DEFAULT_ESTIMATE_NOTES,
      items: (r.items || []).map(x => ({ ...x }))
    }));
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
          setForm(makeBlankEstimate({
            number: newEstimate.number || '(auto)',
            date: newEstimate.date || new Date().toISOString().slice(0,10),
            clientId: newEstimate.clientId || '',
            clientName: newEstimate.clientName || '',
            contactId: newEstimate.contactId || '',
            contactName: newEstimate.contactName || '',
            applyTaxes: !!newEstimate.applyTaxes,
            taxRate: newEstimate.taxRate ?? DEFAULT_TAX,
            discount: newEstimate.discount || { type:'percent', value:5 },
            shipping: newEstimate.shipping ?? 85,
            deposit: newEstimate.deposit || { type:'percent', value:40 },
            leadTime: newEstimate.leadTime || DEFAULT_LEAD_TIME,
            validityWeeks: newEstimate.validityWeeks ?? 4,
            terms: newEstimate.terms || DEFAULT_ESTIMATE_TERMS,
            notes: newEstimate.notes || DEFAULT_ESTIMATE_NOTES,
            sidemark: newEstimate.sidemark || 'Gear Housing Prototype',
            po: newEstimate.po || '',
            createdBy: newEstimate.createdBy || '',
            items: (newEstimate.items || []).map(x => ({ ...x }))
          }));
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
  discount: est.discount || { type:'percent', value:5 },
  shipping: est.shipping ?? 85,
  deposit: est.deposit || { type:'percent', value:40 },
  validityWeeks: est.validityWeeks || 0,
  leadTime: est.leadTime || DEFAULT_LEAD_TIME,
  sidemark: est.sidemark || 'Gear Housing Prototype',
  po: est.po || '',
  createdBy: est.createdBy || '',
  terms: est.terms || DEFAULT_ESTIMATE_TERMS,
  notes: est.notes || DEFAULT_ESTIMATE_NOTES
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
          discount: est.discount || { type:'percent', value:5 },
          shipping: est.shipping ?? 85,
          deposit: est.deposit || { type:'percent', value:40 },
          validityWeeks: est.validityWeeks || 0,
          leadTime: est.leadTime || DEFAULT_LEAD_TIME,
          sidemark: est.sidemark || 'Gear Housing Prototype',
          po: est.po || '',
          createdBy: est.createdBy || '',
          terms: est.terms || DEFAULT_ESTIMATE_TERMS,
          notes: est.notes || DEFAULT_ESTIMATE_NOTES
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
          discount: est.discount || { type:'percent', value:5 },
          shipping: est.shipping ?? 85,
          deposit: est.deposit || { type:'percent', value:40 },
          validityWeeks: est.validityWeeks || 0,
          leadTime: est.leadTime || DEFAULT_LEAD_TIME,
          sidemark: est.sidemark || 'Gear Housing Prototype',
          po: est.po || '',
          createdBy: est.createdBy || '',
          terms: est.terms || DEFAULT_ESTIMATE_TERMS,
          notes: est.notes || DEFAULT_ESTIMATE_NOTES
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
      type: 'service',
      description: '',
      qty: 1,
      price: 0,
      productId: null,
      imageUrl: '',
      specsSnapshot: { 
        dimensions:{w:'',h:'',d:'',unit:'in'}, 
        material:'', 
        finish:'', 
        categoria:'', 
        serviceType:'',
        deliverables:'',
        layerHeight:'',
        simulationPlatform:'',
        softwareUsed:'',
        fileFormats:'',
        qualityLevel:'',
        turnaroundTime:''
      },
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
                <button type="button" className="btn" onClick={()=>addItem('service')}>+ Add Service</button>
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
