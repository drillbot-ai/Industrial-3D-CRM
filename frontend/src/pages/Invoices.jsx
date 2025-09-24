// frontend/src/pages/Invoices.jsx
import React, { useEffect, useMemo, useState } from "react";
import { formatDate } from '../util/formatDate';
import { api, toFileUrl } from "../api";
import { useSearchParams } from 'react-router-dom';
import "./estimates.css"; // Reusa exactamente el mismo CSS que Estimates (layout compacto)
import ItemImageAdvanced from '../components/ItemImageAdvanced.jsx';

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

/* =================== Subcomponentes idénticos a Estimates =================== */
// Legacy ItemImage removed; using shared ItemImageAdvanced for unified behavior.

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

const DEFAULT_SIDEMARK = 'Gear Housing Prototype';
const DEFAULT_INVOICE_NOTES = 'Derived from 3D design & prototype estimate preview.';

function createBlankInvoiceItem(){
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
    notes: '',
  };
}

function createDefaultInvoiceItems(){
  return [
    {
      ...createBlankInvoiceItem(),
      type: 'service',
      description: 'Conceptual 3D Modeling Package',
      price: 1850,
      specsSnapshot: {
        ...createBlankInvoiceItem().specsSnapshot,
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

function SpecsSection({ title, children, when=true }){ const [open,setOpen]=useState(true); if(!when) return null; return (<div className="specs-section"><div className="specs-section-head" onClick={()=>setOpen(o=>!o)}><strong>{title}</strong><span style={{fontSize:11,opacity:.7}}>{open?'–':'+'}</span></div>{open && <div className="specs-section-body">{children}</div>}</div>); }

/* ItemRow agrupado igual que Estimates */
function ItemRow({ it, products, onUpdate, onRemove, onAddBlank, onClear, active, onSelect }) {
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
      categoria: p.specs?.categoria || p.specs?.category || '',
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
    <div className={"item-block" + (active? ' item-block-active':'')} onClick={onSelect}>
      <div className="item-head">
        <div className="img-col" style={{width:140, minWidth:140}}>
          <ItemImageAdvanced value={it.imageUrl} onChange={(v) => set("imageUrl", v)} active={active} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="row">
            <select className="input" value={it.type} onChange={(e) => set("type", e.target.value)}>
              <option value="product">product</option>
              <option value="service">service</option>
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
            <textarea className="input" style={{minHeight:40}} placeholder="Notes" value={it.notes || ""} onChange={(e) => set("notes", e.target.value)} />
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
                    {SERVICE_CATEGORIES.map(cat=> <option key={cat} value={cat}>{cat}</option>)}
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
  const [selectedItem, setSelectedItem] = useState(null);

  function makeForm(data = {}) {
    const itemsSource = Array.isArray(data.items) && data.items.length ? data.items : createDefaultInvoiceItems();
    const items = itemsSource.map(x => ({ ...x, id: x.id || uid() }));
    const payments = Array.isArray(data.payments) ? data.payments : [];
    const base = {
      number: '(auto)',
      date: new Date().toISOString().slice(0,10),
      clientId: '',
      clientName: '',
      status: 'Draft',
      applyTaxes: true,
      taxRate: DEFAULT_TAX,
      discount: { type:'percent', value:0 },
      shipping: 0,
      sidemark: DEFAULT_SIDEMARK,
      po: '',
      createdBy: '',
      notes: DEFAULT_INVOICE_NOTES,
      items,
      payments,
    };
    const form = { ...base, ...data };
    form.discount = form.discount || { type:'percent', value:0 };
    form.shipping = form.shipping ?? 0;
    form.sidemark = form.sidemark || DEFAULT_SIDEMARK;
    form.notes = form.notes || DEFAULT_INVOICE_NOTES;
    form.items = items;
    form.payments = payments;
    return form;
  }
  const [form, setForm] = useState(() => makeForm());
  const [nextNumber, setNextNumber] = useState(''); // internal only
  useEffect(()=>{
    if(!open) return; if(form.number !== '(auto)') { setNextNumber(''); return; }
    let cancelled=false;
    (async ()=>{ try { const r= await api.nextNumber('invoice'); if(!cancelled){ const nxt=r?.next||''; setNextNumber(nxt); if(nxt) setForm(f=> f.number==='(auto)'? {...f, number:nxt}: f); } } catch{} })();
    return ()=>{ cancelled=true; };
  },[open, form.number]);
  useEffect(()=>{ if(!open) setSelectedItem(null); else if(selectedItem!=null && selectedItem>=form.items.length) setSelectedItem(null); },[open, form.items.length, selectedItem]);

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
        items: Array.isArray(r.items) && r.items.length ? r.items : undefined,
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
      taxRate: Number(est?.taxRate ?? (f.taxRate ?? DEFAULT_TAX)),
      discount: est?.discount || f.discount || { type: 'percent', value: 5 },
      shipping: Number(est?.shipping ?? f.shipping ?? 85),
      sidemark: est?.sidemark || f.sidemark || DEFAULT_SIDEMARK,
      po: est?.po || f.po || '',
      createdBy: est?.createdBy || f.createdBy || '',
      notes: est?.notes || f.notes || DEFAULT_INVOICE_NOTES,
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
    // Allow all clients to be selectable, not just those with approved estimates
    return clients || [];
  }, [clients]);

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
  function blankItem(){ return createBlankInvoiceItem(); }
  function addItem(){ setForm(f=> ({ ...f, items:[...f.items, createBlankInvoiceItem()] })); }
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
      
      // Require client selection for all invoices
      if(!form.clientId && !form.clientName){
        throw new Error('Select a client');
      }
      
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
                  <td onClick={() => openEdit(r)}>{formatDate(r.date)}</td>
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
                    <option value="">— {form.clientId ? 'select estimate (optional)' : 'all approved estimates (optional)'} —</option>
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
                    <button className="btn primary" onClick={()=>addItem()}>+ Add Service</button>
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
                      active={selectedItem===i}
                      onSelect={()=> setSelectedItem(i)}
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
