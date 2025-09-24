// frontend/src/pages/Orders.jsx
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { formatDate } from '../util/formatDate';
import { useSearchParams } from 'react-router-dom';
import { api, toFileUrl } from '../api';
import './estimates.css';
import ItemImageAdvanced from '../components/ItemImageAdvanced.jsx';

// Helpers
const money = (n)=> `$${Number(n||0).toFixed(2)}`;
const uid = ()=> crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const DEFAULT_TAX = 0.08875;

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
  if(category.includes('prototype')) return AUTO_PRICE['prototype (sla)'];
  return 0;
}

const DEFAULT_LEAD_TIME = 'Production timeline: 10 business days after approval';
const DEFAULT_PICKUP_LEAD_TIME = 'Preferred pickup window: 9:00 – 11:00 a.m.';
const DEFAULT_WORK_NOTES = 'Task list for CAD refinement, high-resolution rendering, and SLA production runs.';
const DEFAULT_PICKUP_NOTES = 'Final SLA prototypes packaged with QA reports attached.';
const DEFAULT_WORK_TERMS = 'Work begins with a 40% deposit. Remaining balance is due before shipment or pickup.';
const DEFAULT_PICKUP_TERMS = 'Confirm pickup appointment 24 hours in advance. Inspect crates prior to departure.';
const DEFAULT_SIDEMARK = 'Gear Housing Prototype';

function createBlankWorkItem(){
  return {
    id: uid(),
    type: 'service',
    description: '',
    qty: 1,
    price: 0,
    productId: null,
    imageUrl: '',
    autoPrice: true,
    specsSnapshot: {
      dimensions:{ w:'', h:'', d:'', unit:'in' },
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
      turnaroundTime:'',
    },
    notes: ''
  };
}

function createBlankPickupItem(){
  return {
    id: uid(),
    type: 'service',
    description: '',
    qty: 1,
    price: 0,
    productId: null,
    imageUrl: '',
    notes: '',
    pickup: {
      readyQty: '',
      packaging: '',
      location: '',
      weight: '',
      condition: '',
      dimensions: '',
      notes: ''
    }
  };
}

function createDefaultWorkItems(){
  return [
    {
      ...createBlankWorkItem(),
      type: 'service',
      description: 'Conceptual 3D Modeling Package',
      price: 1850,
      specsSnapshot: {
        ...createBlankWorkItem().specsSnapshot,
        categoria: '3D Modeling',
        serviceType: 'Design & Engineering',
        deliverables: 'Native CAD + STEP + STL + glTF',
        material: 'Digital asset',
        softwareUsed: 'SolidWorks + KeyShot',
        qualityLevel: 'High'
      },
      notes: 'Includes two design review sessions and revision cycle.'
    }
  ].map(item => ({ ...item, id: uid() }));
}

function createDefaultPickupItems(){
  return [
    {
      ...createBlankPickupItem(),
      type: 'service',
      description: 'Prototype Set A – Gear Housing',
      pickup: {
        readyQty: '1',
        packaging: 'Foam lined crate',
        location: 'Print Lab – Rack B1',
        weight: '18 lb',
        condition: 'QA Passed',
        dimensions: '16 x 12 x 10 in',
        notes: 'Includes inspection sheet and assembly guide.'
      }
    }
  ].map(item => ({ ...item, id: uid() }));
}

// Legacy ItemImage removed; using shared ItemImageAdvanced.

function SpecsSection({ title, children, when=true }){ const [open,setOpen]=useState(true); if(!when) return null; return (<div className="specs-section"><div className="specs-section-head" onClick={()=>setOpen(o=>!o)}><strong>{title}</strong><span style={{fontSize:11,opacity:.7}}>{open?'–':'+'}</span></div>{open && <div className="specs-section-body">{children}</div>}</div>); }

function ItemRow({ it, products, onUpdate, onRemove, onAddBlank, onClear, active, onSelect }) {
  const set=(k,v)=> onUpdate({...it,[k]:v});
  const isProduct = it.type==='product';
  const [showSpecs,setShowSpecs]=useState(true);
  function pickProduct(e){
    const p=products.find(x=> String(x.id)===String(e.target.value));
    if(!p){ set('productId',''); return; }
    const specs=p.specs||{}; const dims=specs.dimensions||specs.dims||{};
    onUpdate({
      ...it,
      type:'product', productId:p.id,
      description:p.name||p.title||p.description||'',
      price:Number(p.price||0),
      imageUrl:p.imageUrl||p.image||it.imageUrl||'',
      specsSnapshot:{
        ...(it.specsSnapshot||{}),
        material:specs.material||'', finish:specs.finish||'', voltage:specs.voltage||'', wattage:specs.wattage||'',
        socket:specs.socket||specs.sockets?.type||'', sockets:specs.sockets?.qty||'',
        categoria: specs.categoria || specs.category || '', rated: specs.rated || '', ulListed: specs.ulListed || specs.ul || '',
        dimensions:{ w:dims.w||'', h:dims.h||'', d:dims.d||'', unit:dims.unit||dims.u||'in' }
      }
    });
  }
  return (
    <div className={"item-block" + (active? ' item-block-active':'')} onClick={onSelect}>
      <div className="item-head">
        <div className="img-col"><ItemImageAdvanced value={it.imageUrl} onChange={v=>set('imageUrl', v)} active={active} /></div>
        <div style={{flex:1}}>
          <div className="row">
            <select className="input" value={it.type} onChange={e=>{ const val=e.target.value; set('type', val); }}>
              <option value="product">product</option><option value="service">service</option>
            </select>
            {isProduct ? (
              <select className="input" value={it.productId||''} onChange={pickProduct}>
                <option value="">— select product —</option>
                {products.map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            ) : (
              <input className="input" placeholder="Description" value={it.description||''} onChange={e=>set('description', e.target.value)} />
            )}
            <input className="input" style={{width:72}} placeholder="Qty" value={it.qty} onChange={e=>set('qty', e.target.value)} />
            <div style={{display:'flex',alignItems:'center',gap:4}}>
              <input className="input" style={{width:110}} placeholder="Price" value={it.price} onChange={e=> onUpdate({ ...it, price:e.target.value, autoPrice:false })} />
              <label style={{fontSize:10,display:'flex',alignItems:'center',gap:2}} title="Auto actualizar precio">
                <input type="checkbox" checked={it.autoPrice!==false} onChange={e=>onUpdate({ ...it, autoPrice:e.target.checked })} />Auto
              </label>
            </div>
            <div style={{minWidth:90,textAlign:'right'}}>{money((Number(it.qty)||0)*(Number(it.price)||0))}</div>
            {onAddBlank && <button className="btn small" onClick={()=>onAddBlank()}>New</button>}
            {onClear && <button className="btn small ghost" onClick={()=>onClear()}>Clear</button>}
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
                      specsSnapshot:{...it.specsSnapshot,categoria:newCategory}
                    });
                  }}>
                    <option value="">—</option>
                    {SERVICE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </label>
                <label><span>Material</span>
                  <input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,material:e.target.value}})} />
                </label>
                <label><span>Finish</span>
                  <input className="input" value={it.specsSnapshot?.finish||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finish:e.target.value}})} />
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

const _OriginalItemRow = ItemRow;
function ItemRowWithAutoPricing(props){ 
  const { it, onUpdate } = props;
  const [pricingConfig, setPricingConfig] = useState(null);
  
  // Cargar configuración de pricing al montar el componente
  useEffect(() => {
    if (window.__APP_SETTINGS?.pricingConfig) {
      setPricingConfig(window.__APP_SETTINGS.pricingConfig);
    } else {
      api.getSettings().then(settings => {
        setPricingConfig(settings?.pricingConfig || null);
      });
    }
  }, []);
  
  useEffect(()=>{ 
    if(it.autoPrice===false) return; 
    if(it.type==='product') return; 
    const price = autoPriceForItem(it, pricingConfig); 
    if(price && Number(it.price)!==price) onUpdate({ ...it, price, autoPrice:true }); 
  },[it.type,it.specsSnapshot?.categoria,it.description,it.autoPrice,it.specsSnapshot,pricingConfig]); 
  
  return <_OriginalItemRow {...props} />; 
}

// --- Simplified row for Pick Up Orders (packing slip style) ---
function PickupItemRow({ it, onUpdate, onRemove, onAddBlank, onClear, active, onSelect }) {
  const set=(k,v)=> onUpdate({...it,[k]:v});
  const setPickup=(k,v)=> onUpdate({ ...it, pickup:{ ...(it.pickup||{}), [k]:v }});
  return (
    <div className={'item-block pickup-block' + (active? ' item-block-active':'')} onClick={onSelect}>
      <div className="pickup-layout">
  <div className="pickup-col image"><ItemImageAdvanced size={140} value={it.imageUrl} onChange={v=>set('imageUrl', v)} active={active} /></div>
        <div className="pickup-col main">
          <label className="pickup-field">
            <span>Description</span>
            <input className="input" placeholder="Item description" value={it.description||''} onChange={e=>set('description', e.target.value)} />
          </label>
          <div className="pickup-inline">
            <label className="pickup-field small"><span>Qty</span><input className="input" value={it.qty||''} onChange={e=>set('qty', e.target.value)} /></label>
            <label className="pickup-field small"><span>Ready</span><input className="input" value={it.pickup?.readyQty||''} onChange={e=>setPickup('readyQty', e.target.value)} /></label>
            <label className="pickup-field small"><span>Packaging</span>
              <select className="input" value={it.pickup?.packaging||''} onChange={e=>setPickup('packaging', e.target.value)}>
                <option value="">—</option><option value="Box">Box</option><option value="Crate">Crate</option><option value="Pallet">Pallet</option><option value="Loose">Loose</option>
              </select>
            </label>
            <label className="pickup-field small"><span>Location</span><input className="input" value={it.pickup?.location||''} onChange={e=>setPickup('location', e.target.value)} /></label>
            <label className="pickup-field small"><span>Weight</span><input className="input" value={it.pickup?.weight||''} onChange={e=>setPickup('weight', e.target.value)} /></label>
            <label className="pickup-field small"><span>Condition</span>
              <select className="input" value={it.pickup?.condition||''} onChange={e=>setPickup('condition', e.target.value)}>
                <option value="">—</option><option value="OK">OK</option><option value="Fragile">Fragile</option><option value="Delicate">Delicate</option><option value="Damaged">Damaged</option>
              </select>
            </label>
          </div>
          <div className="pickup-inline">
            <label className="pickup-field grow"><span>Dimensions</span><input className="input" placeholder="20x10x8 in" value={it.pickup?.dimensions||''} onChange={e=>setPickup('dimensions', e.target.value)} /></label>
          </div>
          <label className="pickup-field">
            <span>Handling / Notes</span>
            <textarea className="input" rows={2} placeholder="Handling instructions, fragile notes, stacking, etc." value={it.pickup?.notes||''} onChange={e=> setPickup('notes', e.target.value)} />
          </label>
          <div className="pickup-actions">
            {onAddBlank && <button className="btn small" onClick={(e)=>{e.stopPropagation();onAddBlank();}}>Add below</button>}
            {onClear && <button className="btn small ghost" onClick={(e)=>{e.stopPropagation();onClear();}}>Reset</button>}
            <button className="btn danger small" onClick={(e)=>{e.stopPropagation();onRemove();}}>Remove</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Orders(){
  const [searchParams] = useSearchParams();
  const [orders,setOrders]=useState([]);
  const [invoices,setInvoices]=useState([]);
  const [estimates,setEstimates]=useState([]);
  const [clients,setClients]=useState([]);
  const [products,setProducts]=useState([]);
  const [settings,setSettings]=useState(null);
  const [query,setQuery]=useState('');
  const [open,setOpen]=useState(false);
  const [edit,setEdit]=useState(null);
  const [saving,setSaving]=useState(false);
  const [previewHtml,setPreviewHtml]=useState('');
  const [previewLoading,setPreviewLoading]=useState(false);
  const [previewTitle,setPreviewTitle]=useState('');
  const [selectedItem,setSelectedItem]=useState(null);
  const [creatingLinked,setCreatingLinked]=useState(false);
  const [renderError,setRenderError]=useState(null);

  function makeForm(data={}){
    const today=new Date();
    const baseStart = today.toISOString().slice(0,10);
    const baseDue = new Date(today.getTime()+4*7*24*60*60*1000).toISOString().slice(0,10);
    const type = data.type || 'Work Order';
    const startDate = data.startDate ? String(data.startDate).slice(0,10) : baseStart;
    const rawDue = data.dueDate ? String(data.dueDate).slice(0,10) : baseDue;

    const workDefaults = {
      number:'(auto)',
      type:'Work Order',
      estimateId:'',
      clientId:'',
      clientName:'',
      startDate,
      dueDate: rawDue,
      status:'Open',
      applyTaxes:true,
      taxRate:DEFAULT_TAX,
      discount:{type:'percent', value:0},
      shipping:0,
      deposit:{type:'percent', value:0},
      validityWeeks:4,
      leadTime:DEFAULT_LEAD_TIME,
      sidemark:DEFAULT_SIDEMARK,
      po:'',
      createdBy:'',
      terms:DEFAULT_WORK_TERMS,
      notes:DEFAULT_WORK_NOTES,
    };

    const pickupDefaults = {
      number:'(auto)',
      type:'Pick Up',
      estimateId:'',
      clientId:'',
      clientName:'',
      startDate,
      dueDate:null,
      status:'Open',
      applyTaxes:true,
      taxRate:DEFAULT_TAX,
      discount:{type:'percent', value:0},
      shipping:0,
      deposit:{type:'percent', value:0},
      validityWeeks:4,
      leadTime:DEFAULT_PICKUP_LEAD_TIME,
      sidemark:DEFAULT_SIDEMARK,
      po:'',
      createdBy:'',
      terms:DEFAULT_PICKUP_TERMS,
      notes:DEFAULT_PICKUP_NOTES,
    };

    const base = type==='Pick Up'? pickupDefaults : workDefaults;
    const discount = data.discount ? { ...base.discount, ...data.discount } : { ...base.discount };
    const deposit = data.deposit ? { ...base.deposit, ...data.deposit } : { ...base.deposit };
    const rawItems = Array.isArray(data.items) && data.items.length
      ? data.items
      : (type==='Pick Up'? createDefaultPickupItems(): createDefaultWorkItems());
    const items = rawItems.map(it=> ({ ...it, id: it.id || uid() }));

    const form = {
      ...base,
      ...data,
      type,
      startDate,
      discount,
      deposit,
      items,
    };

    form.clientId = form.clientId || '';
    form.clientName = form.clientName || '';
    form.estimateId = form.estimateId || '';
    form.taxRate = form.taxRate ?? base.taxRate;
    form.shipping = form.shipping ?? base.shipping;
    form.leadTime = form.leadTime || base.leadTime;
    form.sidemark = form.sidemark || base.sidemark;
    form.terms = form.terms || base.terms;
    form.notes = form.notes || base.notes;
    form.validityWeeks = form.validityWeeks ?? base.validityWeeks;
    if(type==='Work Order') form.dueDate = form.dueDate ? String(form.dueDate).slice(0,10) : rawDue;
    else form.dueDate = null;

    return form;
  }
  const [form,setForm]=useState(()=>makeForm());
  const [nextNumber,setNextNumber]=useState(''); // internal only
  useEffect(()=>{
    if(!open) return;
    if(form.number!== '(auto)') { setNextNumber(''); return; }
    let cancelled=false;
    const kind = form.type==='Pick Up'? 'pickup':'workorder';
    (async ()=>{ try { const r= await api.nextNumber(kind); if(!cancelled){ const nxt=r?.next||''; setNextNumber(nxt); if(nxt) setForm(f=> f.number==='(auto)'? {...f, number:nxt}: f); } } catch{} })();
    return ()=>{ cancelled=true; };
  },[open, form.number, form.type]);

  async function reload(){
    const [o,e,s,c,p,inv]=await Promise.all([api.orders(),api.estimates(),api.getSettings?.()||api.settings(),api.clients?.()||[],api.products?.()||[], api.invoices?.()||[]]);
    const sanitizeList = (arr)=> (Array.isArray(arr)? arr:[]).map(rec=>{
      // Defensive: force primitive friendly types for fields used in sort/render
      const normNumber = (val)=> {
        if(val==null) return '';
        if(typeof val==='string' || typeof val==='number') return val;
        try {
          if(typeof val==='object'){
            if('number' in val && (typeof val.number==='string'||typeof val.number==='number')) return val.number;
            if('value' in val) return val.value;
            if('next' in val) return val.next;
            return JSON.stringify(val);
          }
          return String(val);
        } catch { return ''; }
      };
      return { ...rec, number: normNumber(rec.number) };
    });
    const so = sanitizeList(o||[]);
    if(typeof window!=='undefined') window._ordersDebug = { raw:o, sanitized:so };
    setOrders(so); setEstimates(e||[]); setSettings(s||null); setClients(c||[]); setProducts(p||[]); setInvoices(inv||[]);
  }
  useEffect(()=>{ reload().catch(console.error); },[]);

  useEffect(()=>{ const id=searchParams.get('openOrder'); if(id&&orders.length){ const row=orders.find(r=>String(r.id)===String(id)); if(row) openEdit(row);} },[searchParams,orders]);

  const approvedEstimates=useMemo(()=> estimates.filter(es=> es.status==='Approved' || String(es.id)===String(form.estimateId)),[estimates,form.estimateId]);
  // Build a map of active work orders per estimate->itemIndex to filter remaining items
  const activeWorkItems=useMemo(()=>{
    const map=new Map();
    orders.forEach(o=>{ if(o.type==='Work Order' && o.status!=='Closed' && typeof o.itemIndex==='number' && o.estimateId){ const key=String(o.estimateId); const set=map.get(key)||new Set(); set.add(Number(o.itemIndex)); map.set(key,set);} });
    return map;
  },[orders]);
  const remainingItems=useMemo(()=>{
    if(!form.estimateId) return [];
    const est=estimates.find(e=>String(e.id)===String(form.estimateId));
    if(!est) return [];
    const taken=activeWorkItems.get(String(est.id))||new Set();
    return (est.items||[]).map((it,i)=> ({...it,__idx:i, taken:taken.has(i)}));
  },[form.estimateId,estimates,activeWorkItems]);
  function onEstimateChange(e){
    const id=e.target.value; const est=estimates.find(es=>String(es.id)===String(id)); const items=(est?.items||[]).map(it=>({...it,id:it.id||uid()}));
    setForm(f=>({
      ...f,
      estimateId:id,
      clientId:est?.clientId||f.clientId,
      clientName: est?.clientName || clients.find(c=>String(c.id)===String(est?.clientId))?.name || '',
      applyTaxes:!!est?.applyTaxes,
      taxRate: est?.taxRate ?? f.taxRate ?? DEFAULT_TAX,
      discount: est?.discount || f.discount || { type:'percent', value:5 },
      shipping: est?.shipping ?? f.shipping ?? 85,
      deposit: est?.deposit || f.deposit || { type:'percent', value:40 },
      leadTime: est?.leadTime || (f.type==='Pick Up'? DEFAULT_PICKUP_LEAD_TIME : DEFAULT_LEAD_TIME),
      validityWeeks: est?.validityWeeks ?? f.validityWeeks ?? 4,
      sidemark: est?.sidemark || f.sidemark || DEFAULT_SIDEMARK,
      po: est?.po || f.po || '',
      createdBy: est?.createdBy||f.createdBy||'',
      terms: est?.terms || f.terms || (f.type==='Pick Up'? DEFAULT_PICKUP_TERMS : DEFAULT_WORK_TERMS),
      notes: est?.notes || f.notes || (f.type==='Pick Up'? DEFAULT_PICKUP_NOTES : DEFAULT_WORK_NOTES),
      items: items.length?items:f.items,
      itemIndex: undefined
    }));
  }
  const clientsWithApproved=useMemo(()=>{ 
    // Allow all clients to be selectable, not just those with approved estimates
    return clients || [];
  },[clients]);
  const estimatesForClient=useMemo(()=>{ if(!form.clientId) return approvedEstimates; return approvedEstimates.filter(es=> String(es.clientId)===String(form.clientId)); },[form.clientId,approvedEstimates]);

  const filtered=useMemo(()=>{ const s=query.trim().toLowerCase(); if(!s) return orders; return orders.filter(r=> [r.number,r.clientName,r.type,r.status].some(x=> String(x||'').toLowerCase().includes(s))); },[orders,query]);
  const filteredWork=useMemo(()=> filtered.filter(r=>r.type==='Work Order'),[filtered]);
  const filteredPickup=useMemo(()=> filtered.filter(r=>r.type==='Pick Up'),[filtered]);

  // Unified sorting: only Number, Client, Date (like Estimates). Default: Number desc (most recent first)
  const [sortWork,setSortWork] = useState({ key:'number', dir:'desc'});
  const [sortPickup,setSortPickup] = useState({ key:'number', dir:'desc'});
  function sortArray(list, sort){
    const { key, dir } = sort; const mul = dir==='asc'?1:-1; const arr=[...list];
    arr.sort((a,b)=> {
      let av, bv;
      if(key==='number'){ av=a.number; bv=b.number; }
      else if(key==='client'){ av=a.clientName||''; bv=b.clientName||''; }
      else if(key==='date'){ av=a.date||a.startDate||''; bv=b.date||b.startDate||''; }
      else { return 0; }
      if(av==null) av=''; if(bv==null) bv='';
      const an=Number(av); const bn=Number(bv);
      if(!isNaN(an)&&!isNaN(bn) && av!=='' && bv!=='') return (an-bn)*mul;
      return String(av).localeCompare(String(bv))*mul;
    });
    return arr;
  }
  const sortedWork = useMemo(()=> sortArray(filteredWork, sortWork), [filteredWork, sortWork]);
  const sortedPickup = useMemo(()=> sortArray(filteredPickup, sortPickup), [filteredPickup, sortPickup]);
  const toggleSortWork = k => setSortWork(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'}: { key:k, dir:'asc'});
  const toggleSortPickup = k => setSortPickup(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'}: { key:k, dir:'asc'});
  const indWork = k => ['number','client','date'].includes(k)? (sortWork.key===k? (sortWork.dir==='asc'?'▲':'▼') : '↕') : '';
  const indPickup = k => ['number','client','date'].includes(k)? (sortPickup.key===k? (sortPickup.dir==='asc'?'▲':'▼') : '↕') : '';

  function openNew(){ setEdit(null); setForm(makeForm()); setOpen(true);} 
  function openEdit(row){
    setEdit(row);
    setForm(makeForm({
      ...row,
      startDate: typeof row.startDate==='string' ? row.startDate.slice(0,10) : row.startDate,
      dueDate: typeof row.dueDate==='string' ? row.dueDate.slice(0,10) : row.dueDate,
      clientId: row.clientId || '',
      items: Array.isArray(row.items) && row.items.length ? row.items : undefined,
    }));
    setOpen(true);
  }

  function onClientChange(e){ const id=e.target.value; setForm(f=>{ const keep=f.estimateId && estimates.find(es=> String(es.id)===String(f.estimateId) && String(es.clientId)===String(id)); return {...f, clientId:id, clientName:clients.find(c=>String(c.id)===String(id))?.name||'', estimateId:keep?f.estimateId:''};}); }
  const onChange=e=> {
    const { name, value } = e.target;
    if(name==='type'){
      setForm(f=>{
        if(f.type===value) return f;
        const preserved = {
          type: value,
          clientId: f.clientId,
          clientName: f.clientName,
          estimateId: f.estimateId,
          startDate: f.startDate,
          sidemark: f.sidemark,
          po: f.po,
          createdBy: f.createdBy,
        };
        return makeForm(preserved);
      });
      return;
    }
    setForm(f=>({...f,[name]:value}));
  };

  const totals=useMemo(()=>{ const subtotal=(form.items||[]).reduce((s,it)=> s+(Number(it.qty)||0)*(Number(it.price)||0),0); const discountVal=form.discount.type==='percent'? subtotal*((Number(form.discount.value)||0)/100): Number(form.discount.value||0); const shipping=Number(form.shipping||0); const base=Math.max(subtotal-discountVal+shipping,0); const tax=form.applyTaxes? base*Number(form.taxRate||0):0; const total=base+tax; const depositVal=form.deposit.type==='percent'? total*((Number(form.deposit.value)||0)/100): Number(form.deposit.value||0); const balance=Math.max(total-depositVal,0); return {subtotal,discount:discountVal,shipping,tax,total,deposit:depositVal,balance}; },[form.items,form.discount,form.shipping,form.applyTaxes,form.taxRate,form.deposit]);
  useEffect(()=>{ if(!open) setSelectedItem(null); else if(selectedItem!=null && selectedItem>=form.items.length) setSelectedItem(null); },[open, form.items.length, selectedItem]);

  async function onSave(){ 
    try{ 
      setSaving(true); 
      
      // For Work Orders, estimate is now optional but if provided, must be valid
      if(form.type==='Work Order' && form.estimateId){ 
        const est=estimates.find(e=>String(e.id)===String(form.estimateId)); 
        if(!est){ 
          throw new Error('Estimate not found'); 
        } 
        
        // Only check item index if we have an estimate
        if(form.itemIndex===undefined || form.itemIndex===null || form.itemIndex===''){ 
          throw new Error('Select an item from the estimate'); 
        } 
        
        const taken=activeWorkItems.get(String(est.id))||new Set(); 
        if(taken.has(Number(form.itemIndex)) && !edit){ 
          throw new Error('That item already has an active Work Order'); 
        }
      }
      
      // Require client selection for all orders
      if(!form.clientId && !form.clientName){
        throw new Error('Select a client');
      }
      
      const payload={ number:form.number, type:form.type, estimateId:form.estimateId||null, clientId:form.clientId||null, clientName:form.clientName, startDate:form.startDate||null, dueDate: form.type==='Work Order'? (form.dueDate||null): null, status:form.status, applyTaxes:!!form.applyTaxes, taxRate:Number(form.taxRate||0), discount:form.discount, shipping:Number(form.shipping||0), deposit:form.deposit, validityWeeks:form.validityWeeks, leadTime:form.leadTime, sidemark:form.sidemark||'', po:form.po||'', createdBy:form.createdBy||'', terms:form.terms||'', notes:form.notes||'', items:form.items, itemIndex: form.type==='Work Order'? form.itemIndex : undefined };
      if(edit?.id) await api.updOrder(edit.id,payload); else await api.addOrder(payload); await reload(); setOpen(false);
    } catch(e){ 
      alert(e.message);
    } finally{ 
      setSaving(false);
    } 
  }
  async function createLinked(kind){
    // kind: 'invoice' | 'pickup'
    if(creatingLinked) return;
    try {
      setCreatingLinked(true);
      // Ensure we have current form data; if unsaved changes, we use in-memory snapshot.
      // Decide items to carry: if Work Order has itemIndex, carry only that one; else all.
      const sourceItems = (typeof form.itemIndex==='number' && form.items[form.itemIndex]) ? [ form.items[form.itemIndex] ] : form.items;
      const clonedItems = JSON.parse(JSON.stringify(sourceItems||[]));
    if(kind==='invoice'){
        const payload = {
          number:'(auto)',
          date: new Date().toISOString().slice(0,10),
          estimateId: form.estimateId || null,
          clientId: form.clientId || null,
          clientName: form.clientName,
          status:'Draft',
          applyTaxes: !!form.applyTaxes,
          taxRate: Number(form.taxRate||0),
          discount: form.discount,
          shipping: Number(form.shipping||0),
          items: clonedItems,
          payments: [],
          sidemark: form.sidemark || '',
          po: form.po || '',
      createdBy: form.createdBy || '',
      workOrderId: edit?.id || null
        };
        let created = await api.addInvoice(payload);
        const newId = created?.id || created?.insertedId || created?.invoice?.id;
        if(newId){
          // navigate to invoices and auto-open modal
          window.location.href = `/invoices?openInvoice=${encodeURIComponent(newId)}`;
        } else {
          alert('Invoice created but no id returned');
        }
      } else if(kind==='pickup') {
        const payload = {
          number:'(auto)',
          type:'Pick Up',
          estimateId: form.estimateId || null,
          clientId: form.clientId || null,
          clientName: form.clientName,
            startDate: new Date().toISOString().slice(0,10),
            dueDate: null,
            status:'Open',
            applyTaxes: !!form.applyTaxes,
            taxRate: Number(form.taxRate||0),
            discount: form.discount,
            shipping: Number(form.shipping||0),
            deposit: form.deposit,
            validityWeeks: form.validityWeeks,
            leadTime: form.leadTime,
            sidemark: form.sidemark || '',
            po: form.po || '',
            createdBy: form.createdBy || '',
            terms: form.terms || '',
            notes: form.notes || '',
            items: clonedItems,
            fromWorkOrderId: edit?.id || null
        };
        let created = await api.addOrder(payload);
        const newId = created?.id || created?.insertedId || created?.order?.id;
        if(newId){
          window.location.href = `/orders?openOrder=${encodeURIComponent(newId)}`;
        } else {
          alert('Pick Up created but no id returned');
        }
      }
    } catch(e){
      alert(e.message||'Failed creating document');
    } finally {
      setCreatingLinked(false);
    }
  }
  async function onDelete(id){ if(!window.confirm('Delete this order?')) return; await api.delOrder(id); await reload(); }

  function buildHtmlUrl(row){ if(!row?.id) return '#'; const base= import.meta.env?.VITE_API_BASE || 'http://localhost:4000/api'; const kind=row.type==='Work Order'?'work':'pickup'; return `${base}/orders/${row.id}/${kind}/html`; }
  async function openPreview(row){ if(!row?.id) return; setPreviewLoading(true); setPreviewHtml(''); setPreviewTitle(`${row.type||'Order'} ${row.number||row.id}`); try { const res=await fetch(buildHtmlUrl(row)); setPreviewHtml(await res.text()); } catch(e){ setPreviewHtml(`<div style='padding:16px;color:#b91c1c'>${e.message}</div>`);} finally { setPreviewLoading(false);} }

  return <div className="card">
    <div className="row">
      <h2 style={{flex:1,margin:0}}>Orders</h2>
      <input className="input" placeholder="Search…" value={query} onChange={e=>setQuery(e.target.value)} style={{maxWidth:260}} />
      <button className="btn primary" onClick={openNew}>+ New order</button>
    </div>
    <div style={{marginTop:12, display:'flex', flexDirection:'column', gap:24}}>
      <section>
        <h3 style={{margin:'4px 0 8px'}}>Work Orders</h3>
        <table className="table">
          <thead><tr>
            <th>Photo</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSortWork('number')}>Number {indWork('number')}</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSortWork('date')}>Date {indWork('date')}</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSortWork('client')}>Client {indWork('client')}</th>
            <th>Item</th>
            <th>Status</th>
            <th>Links</th>
            <th>Sidemark</th><th>Created By</th><th></th></tr></thead>
          <tbody>
      {sortedWork.map(r=>{ try { const items=Array.isArray(r.items)?r.items:[]; const img=items.find(i=>i.imageUrl)?.imageUrl||items[0]?.imageUrl||''; const itemLabel = (typeof r.itemIndex==='number') ? `${r.itemIndex+1}${items[r.itemIndex]?.description?': '+(items[r.itemIndex].description||items[r.itemIndex].name||'') : ''}` : (items.length>1? `${items.length} items` : (items[0]?.description||items[0]?.name||'—')); const imgUrl = img? (img.startsWith('http')?img:toFileUrl(img)) : ''; const dynamicPickup = orders.some(o=> o.type==='Pick Up' && String(o.fromWorkOrderId||'')===String(r.id)); const dynamicInvoice = invoices.some(inv=> String(inv.workOrderId||'')===String(r.id)); const linkBadges = (<div style={{display:'flex',gap:4,flexWrap:'wrap'}}>{(r.hasPickup||dynamicPickup) && <span style={{background:'#dbeafe',color:'#1e3a8a',padding:'2px 6px',borderRadius:6,fontSize:10,fontWeight:600}}>PU</span>}{(r.hasInvoice||dynamicInvoice) && <span style={{background:'#fef3c7',color:'#92400e',padding:'2px 6px',borderRadius:6,fontSize:10,fontWeight:600}}>INV</span>}</div>); return <tr key={r.id} style={{cursor:'pointer'}} onClick={()=>openEdit(r)}>
              <td onClick={e=>e.stopPropagation()}>{imgUrl? <img className="thumb" src={imgUrl} alt="thumb" style={{cursor:'zoom-in'}} onClick={()=> window.open(imgUrl,'_blank')} />:'—'}</td>
              <td>{r.number}</td><td>{formatDate(r.date)}</td><td>{r.clientName||'—'}</td><td>{itemLabel}</td><td>{r.status}</td><td>{linkBadges}</td><td>{r.sidemark||'—'}</td><td>{r.createdBy||'—'}</td>
              <td className="nowrap" onClick={e=>e.stopPropagation()} style={{display:'flex',gap:4}}>
                <button className="btn small" onClick={()=>openPreview(r)}>View</button>
                <button className="btn small" onClick={()=>openEdit(r)}>Edit</button>
                <button className="btn small danger" onClick={()=>onDelete(r.id)}>Del</button>
              </td>
      </tr>; } catch(err){ console.error('Row render error', err, r); if(!renderError) setRenderError(err.message||String(err)); return <tr key={r.id||Math.random()}><td colSpan={10} style={{color:'#b91c1c'}}>Row error</td></tr>; } })}
            {!filteredWork.length && <tr><td colSpan={10} style={{textAlign:'center',padding:20}}>No work orders</td></tr>}
          </tbody>
        </table>
    {renderError && <div style={{marginTop:8,fontSize:12,color:'#b91c1c'}}>Render issue: {renderError} (check console for details)</div>}
      </section>
      <section>
        <h3 style={{margin:'4px 0 8px'}}>Pick Up Orders</h3>
        <table className="table">
          <thead><tr>
            <th>Photo</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSortPickup('number')}>Number {indPickup('number')}</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSortPickup('date')}>Date {indPickup('date')}</th>
            <th style={{cursor:'pointer'}} onClick={()=>toggleSortPickup('client')}>Client {indPickup('client')}</th>
            <th>Items</th>
            <th>Status</th>
            <th>Sidemark</th><th>Created By</th><th></th></tr></thead>
          <tbody>
            {sortedPickup.map(r=>{ const items=Array.isArray(r.items)?r.items:[]; const img=items.find(i=>i.imageUrl)?.imageUrl||items[0]?.imageUrl||''; const itemLabel = items.length>1? `${items.length} items` : (items[0]?.description||items[0]?.name||'—'); const imgUrl = img? (img.startsWith('http')?img:toFileUrl(img)) : ''; return <tr key={r.id} style={{cursor:'pointer'}} onClick={()=>openEdit(r)}>
              <td onClick={e=>e.stopPropagation()}>{imgUrl? <img className="thumb" src={imgUrl} alt="thumb" style={{cursor:'zoom-in'}} onClick={()=> window.open(imgUrl,'_blank')} />:'—'}</td>
              <td>{r.number}</td><td>{formatDate(r.date)}</td><td>{r.clientName||'—'}</td><td>{itemLabel}</td><td>{r.status}</td><td>{r.sidemark||'—'}</td><td>{r.createdBy||'—'}</td>
              <td className="nowrap" onClick={e=>e.stopPropagation()} style={{display:'flex',gap:4}}>
                <button className="btn small" onClick={()=>openPreview(r)}>View</button>
                <button className="btn small" onClick={()=>openEdit(r)}>Edit</button>
                <button className="btn small danger" onClick={()=>onDelete(r.id)}>Del</button>
              </td>
            </tr>; })}
            {!filteredPickup.length && <tr><td colSpan={9} style={{textAlign:'center',padding:20}}>No pick up orders</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
    {open && <div className="modal-backdrop" onClick={()=>setOpen(false)}>
      <div className="modal modal-wide estimates-modal" onClick={e=>e.stopPropagation()}>
        <div className="modal-head">
          <div className="row mid"><h3 style={{margin:0}}>{edit?`Edit order ${form.number}`:'New order'}</h3></div>
          <div className="row">{edit?.id && <button className="btn small" onClick={()=>openPreview(edit)}>Preview</button>}<button className="btn" onClick={()=>setOpen(false)}>Close</button></div>
        </div>
        <div className="modal-body">
          <div className="grid-2">
            <div style={{display:'flex',flexDirection:'column'}}>
              <div className="input" readOnly>{form.number}</div>
              {/* Preview removed; number replaces (auto) directly */}
            </div>
            <select className="input" name="type" value={form.type} onChange={onChange}><option value="Work Order">Work Order</option><option value="Pick Up">Pick Up</option></select>
            <select className="input" name="status" value={form.status} onChange={onChange}><option value="Open">Open</option><option value="Closed">Closed</option></select>
            <select className="input" name="clientId" value={form.clientId} onChange={onClientChange}><option value="">— any client —</option>{clientsWithApproved.map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select className="input" name="estimateId" value={form.estimateId} onChange={onEstimateChange}><option value="">— {form.clientId? 'select estimate (optional)':'all approved estimates (optional)'} —</option>{estimatesForClient.map(es=> <option key={es.id} value={es.id}>{es.number||es.id}</option>)}</select>
            {form.type==='Work Order' && form.estimateId && <select className="input" value={form.itemIndex??''} onChange={e=> setForm(f=>({...f, itemIndex: e.target.value===''? undefined : Number(e.target.value)}))}>
              <option value="">— select item —</option>
              {remainingItems.map(it=> <option key={it.__idx} value={it.__idx} disabled={it.taken && !(edit && edit.itemIndex===it.__idx)}>{it.description || it.name || `Item ${it.__idx+1}`} {it.taken && !(edit && edit.itemIndex===it.__idx)? ' (has WO)':''}</option>)}
            </select>}
            <input className="input" type="date" name="startDate" value={form.startDate} readOnly />
            <input className="input" type="date" name="dueDate" value={form.dueDate} disabled={form.type!=='Work Order'} onChange={onChange} />
          </div>
          <div className="items-header"><h4 style={{margin:'8px 0'}}>{form.type==='Pick Up'? 'Packing Items':'Service Items'}</h4><div className="row"><button className="btn primary" onClick={()=>setForm(f=>{
              const blank = form.type==='Pick Up' ? createBlankPickupItem() : createBlankWorkItem();
              return {...f, items:[...f.items, blank]};
            })}>+ Add Service</button></div></div>
          <div className="items-list">{form.items.map((it,i)=> {
            const onUpdate = val=> setForm(f=>({...f, items:f.items.map((x,idx)=> idx===i? val:x)}));
            const onRemove = ()=> setForm(f=>({...f, items:f.items.filter((_,idx)=> idx!==i)}));
            const onAddBlank= ()=> setForm(f=>{
              const blank = form.type==='Pick Up' ? createBlankPickupItem() : createBlankWorkItem();
              const items=f.items.slice(); items.splice(i+1,0,blank); return {...f, items};
            });
            const onClear= ()=> setForm(f=>{
              const items=f.items.slice(); items[i]= form.type==='Pick Up' ? createBlankPickupItem() : createBlankWorkItem();
              return {...f, items};
            });
            const commonProps = { key:it.id||i, it, active:selectedItem===i, onSelect:()=> setSelectedItem(i), onUpdate, onRemove, onAddBlank, onClear };
            if(form.type==='Pick Up') return <PickupItemRow {...commonProps} />;
            return <ItemRowWithAutoPricing {...commonProps} products={products} />;
          })}</div>
          {form.type!=='Pick Up' && <div className="meta-row" style={{marginTop:12}}>
            <div className="card" style={{flex:1}}>
              <div className="row">
                <div style={{width:140}}><div style={{fontSize:12,color:'#6b7280'}}>Discount</div><div className="row"><select className="input" value={form.discount.type} onChange={e=>setForm(f=>({...f, discount:{...f.discount,type:e.target.value}}))}><option value="amount">$ amount</option><option value="percent">% percent</option></select><input className="input" value={form.discount.value} onChange={e=>setForm(f=>({...f, discount:{...f.discount,value:e.target.value}}))} /></div></div>
                <div style={{width:120}}><div style={{fontSize:12,color:'#6b7280'}}>Shipping</div><input className="input" value={form.shipping} onChange={e=>setForm(f=>({...f, shipping:e.target.value}))} /></div>
                <div style={{width:220}}><div className="row mid"><label style={{fontSize:12,color:'#6b7280'}}><input type="checkbox" checked={!!form.applyTaxes} onChange={e=>setForm(f=>({...f, applyTaxes:e.target.checked}))}/> Apply taxes</label><input className="input" value={form.taxRate} onChange={e=>setForm(f=>({...f, taxRate:e.target.value}))} /></div></div>
                <div style={{width:220}}><div style={{fontSize:12,color:'#6b7280'}}>Deposit</div><div className="row"><select className="input" value={form.deposit.type} onChange={e=>setForm(f=>({...f, deposit:{...f.deposit,type:e.target.value}}))}><option value="amount">$ amount</option><option value="percent">% percent</option></select><input className="input" value={form.deposit.value} onChange={e=>setForm(f=>({...f, deposit:{...f.deposit,value:e.target.value}}))} /></div></div>
                <div style={{width:160}}><div style={{fontSize:12,color:'#6b7280'}}>Validity (weeks)</div><input className="input" value={form.validityWeeks} onChange={e=>setForm(f=>({...f, validityWeeks:e.target.value}))} /></div>
              </div>
              <div className="row" style={{marginTop:8,gap:8}}>
                <input className="input" placeholder="Sidemark" value={form.sidemark} onChange={e=>setForm(f=>({...f,sidemark:e.target.value}))} />
                <select className="input" value={form.createdBy||''} onChange={e=>setForm(f=>({...f,createdBy:e.target.value}))}><option value="">— created by —</option>{Array.isArray(settings?.security?.users)&&settings.security.users.map(u=> <option key={u.id} value={u.name}>{u.name}</option>)}{form.createdBy && !(settings?.security?.users||[]).some(u=>u.name===form.createdBy) && <option value={form.createdBy}>{form.createdBy}</option>}</select>
              </div>
              <div className="row" style={{marginTop:8,gap:8}}>
                <input className="input" value={form.leadTime} onChange={e=>setForm(f=>({...f,leadTime:e.target.value}))} />
                <input className="input" placeholder="Notes (internal)" value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} />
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
          </div>}
          {form.type!=='Pick Up' && (
            <div className="card" style={{marginTop:12}}>
              <div style={{fontSize:12,color:'#6b7280'}}>Terms & conditions</div>
              <textarea className="input" rows={2} value={form.terms} onChange={e=>setForm(f=>({...f,terms:e.target.value}))} />
            </div>
          )}
        </div>
        <div className="modal-foot">
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
            {edit?.id && form.type==='Work Order' && form.status==='Closed' && (
              <>
                <button className="btn" disabled={creatingLinked} title="Create Pick Up from this Work Order" onClick={()=>createLinked('pickup')}>{creatingLinked? 'Working…':'Create Pick Up'}</button>
                <button className="btn" disabled={creatingLinked} title="Create Invoice from this Work Order" onClick={()=>createLinked('invoice')}>{creatingLinked? 'Working…':'Create Invoice'}</button>
              </>
            )}
            <button className="btn primary" disabled={saving} onClick={onSave}>{saving?'Saving…':'Save'}</button>
          </div>
        </div>
      </div>
    </div>}
    {(previewLoading||previewHtml) && <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.55)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:1100}} onClick={()=>{setPreviewHtml('');setPreviewLoading(false);}}>
      <div style={{background:'#fff',width:'min(1000px,92vw)',maxHeight:'85vh',overflow:'hidden',borderRadius:14,boxShadow:'0 8px 30px -4px rgba(0,0,0,.15)',display:'flex',flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 20px',borderBottom:'1px solid #e5e7eb'}}>
          <h3 style={{margin:0,fontSize:18}}>{previewTitle}</h3>
          <div style={{display:'flex',gap:6}}>
            <button className="btn small" disabled={previewLoading||!previewHtml} onClick={()=>{ if(!previewHtml) return; const w=window.open('','_blank'); if(w){ w.document.write(previewHtml); w.document.close(); w.focus(); setTimeout(()=>{try{w.print();}catch{}},250);} }}>Print</button>
            <button className="btn small" onClick={()=>{setPreviewHtml('');setPreviewLoading(false);}}>Close</button>
          </div>
        </div>
        <div style={{flex:1,overflow:'auto',padding:20}}>
          {previewLoading? <div>Loading…</div>: <div dangerouslySetInnerHTML={{__html:previewHtml}} />}
        </div>
      </div>
    </div>}
  </div>;
}

