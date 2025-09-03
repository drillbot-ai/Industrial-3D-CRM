// frontend/src/pages/Orders.jsx
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, toFileUrl, uploadFile } from '../api';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import './estimates.css';

// Helpers
const money = (n)=> `$${Number(n||0).toFixed(2)}`;
const uid = ()=> crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// ---- Auto pricing configuration (same as Estimates) ----
const AUTO_PRICE = {
  tableLamp: { UL:{1:500,2:550,3:600}, nonUL:{1:400,2:450,3:500} },
  floorLamp: { UL:{1:550,2:600,3:625}, nonUL:{1:500,2:525,3:570} },
  sconce: { UL:775, nonUL:{ min:650, max:700, default:675 }},
  chandelier: { perArm:175 },
  pendant: 975,
  lampshade: {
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
function computeLampshadeLargest(sp){ const nums=[]; if(!sp) return null; const cand=['lsDimDiameter','lsDimHeight','lsDimTop','lsDimBottom','lsDimSide1Top','lsDimSide2Top','lsDimSide1Bottom','lsDimSide2Bottom','lsDimSideA','lsDimSideB']; for(const k of cand){ const v=parseFloat(sp[k]); if(!isNaN(v)) nums.push(v);} if(sp.lsDimCustom){ const matches=String(sp.lsDimCustom).match(/\d+(?:\.\d+)?/g); if(matches) matches.forEach(m=>{ const v=parseFloat(m); if(!isNaN(v)) nums.push(v);}); } if(!nums.length) return null; return Math.max(...nums); }
function autoPriceForItem(it){
  const cat=(it.specsSnapshot?.categoria||'').toLowerCase();
  const sockets= Number(it.specsSnapshot?.sockets||1)||1;
  const ul= (it.specsSnapshot?.ulListed||'').toUpperCase()==='YES';
  if(cat.includes('table lamp')){ const table = ul? AUTO_PRICE.tableLamp.UL : AUTO_PRICE.tableLamp.nonUL; return table[sockets] || table[1]; }
  if(cat.includes('floor lamp')){ const table = ul? AUTO_PRICE.floorLamp.UL : AUTO_PRICE.floorLamp.nonUL; return table[sockets] || table[1]; }
  if(cat.includes('sconce')) return AUTO_PRICE.sconce.UL;
  if(cat.includes('chandelier')) return sockets * AUTO_PRICE.chandelier.perArm;
  if(cat.includes('pendant')) return AUTO_PRICE.pendant;
  if(it.type==='lampshade'){
    const sp=it.specsSnapshot||{}; const largest=computeLampshadeLargest(sp); if(!largest) return 0; const b=AUTO_PRICE.lampshade.buckets.find(b=> largest>=b.min && largest<=b.max); if(!b) return 0; const material= sp.lsMaterial || 'Paper'; const base= midpoint(b.base[material]||b.base.Paper); let total=base; if(sp.lsDiffuser) total+= midpoint(b.diffuser); if(sp.lsTrim) total+= midpoint(b.trim); return total; }
  return 0;
}

// Cropping ItemImage (same as Estimates)
function ItemImage({ value, onChange }) {
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const cropperRef = useRef(null);
  const [cropModal, setCropModal] = useState(null);
  const pendingFileRef = useRef(null);
  useEffect(()=>{ const box=boxRef.current; if(!box) return; const onPaste=(e)=>{ const it=Array.from(e.clipboardData?.items||[]).find(i=>i.type?.startsWith('image/')); if(!it) return; const blob=it.getAsFile(); if(blob) openCropperWithBlob(blob); }; const onDragOver=e=>{e.preventDefault(); e.dataTransfer.dropEffect='copy';}; const onDrop=e=>{e.preventDefault(); const f=e.dataTransfer.files?.[0]; if(f && f.type.startsWith('image/')) openCropperWithBlob(f);}; box.addEventListener('paste',onPaste); box.addEventListener('dragover',onDragOver); box.addEventListener('drop',onDrop); return ()=>{ box.removeEventListener('paste',onPaste); box.removeEventListener('dragover',onDragOver); box.removeEventListener('drop',onDrop); }; },[]);
  function onPick(e){ const f=e.target.files?.[0]; if(f) openCropperWithBlob(f); }
  function openCropperWithBlob(blob){ const r=new FileReader(); r.onload=()=>{ setCropModal({ src:r.result }); pendingFileRef.current=blob; }; r.readAsDataURL(blob); }
  async function recropExisting(){ if(!value) return; try { const url=toFileUrl(value); const res=await fetch(url); openCropperWithBlob(await res.blob()); } catch{ alert('Failed to load image'); } }
  function initCropper(){ if(!cropperRef.current) return; if(cropperRef.current._instance) cropperRef.current._instance.destroy(); cropperRef.current._instance=new Cropper(cropperRef.current,{ viewMode:1, autoCropArea:1 }); }
  function applyCrop(){ const inst=cropperRef.current?._instance; if(!inst) return; const canvas=inst.getCroppedCanvas({ maxWidth:1600, maxHeight:1600, imageSmoothingQuality:'high'}); if(!canvas) return; canvas.toBlob(async (blob)=>{ if(!blob) return; try { const file=new File([blob],`cropped-${Date.now()}.png`,{type:'image/png'}); const res=await uploadFile(file); onChange(res.url||res.path); } catch(e){ alert('Upload failed: '+e.message);} finally { setCropModal(null);} },'image/png',0.92); }
  return (<>
    <div className="imgbox" tabIndex={0} ref={boxRef} title="Click / Paste / Drop image" onClick={()=>{ if(value) recropExisting(); else inputRef.current?.click(); }} onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); if(value) recropExisting(); else inputRef.current?.click(); }}}>
      {value? <img src={toFileUrl(value)} alt="" style={{cursor:'pointer'}} onClick={recropExisting} /> : <div className="ph">Drop / Paste / Click</div>}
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
          <div className="modal-body" style={{maxHeight:'70vh',overflow:'auto'}}>
            <img ref={cropperRef} src={cropModal.src} onLoad={initCropper} alt="crop" style={{maxWidth:'100%'}} />
          </div>
          <div className="modal-foot" style={{display:'flex',justifyContent:'space-between'}}>
            <div style={{fontSize:12,color:'#6b7280'}}>Adjust crop & apply</div>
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

function SpecsSection({ title, children, when=true }){ const [open,setOpen]=useState(true); if(!when) return null; return (<div className="specs-section"><div className="specs-section-head" onClick={()=>setOpen(o=>!o)}><strong>{title}</strong><span style={{fontSize:11,opacity:.7}}>{open?'–':'+'}</span></div>{open && <div className="specs-section-body">{children}</div>}</div>); }

function ItemRow({ it, products, onUpdate, onRemove, onAddBlank, onClear }) {
  const set=(k,v)=> onUpdate({...it,[k]:v});
  const isProduct = it.type==='product';
  const [showSpecs,setShowSpecs]=useState(true);
  function pickProduct(e){ const p=products.find(x=> String(x.id)===String(e.target.value)); if(!p){ set('productId',''); return; } const specs=p.specs||{}; const dims=specs.dimensions||specs.dims||{}; onUpdate({ ...it, type:'product', productId:p.id, description:p.name||p.title||p.description||'', price:Number(p.price||0), imageUrl:p.imageUrl||p.image||it.imageUrl||'', specsSnapshot:{ ...(it.specsSnapshot||{}), material:specs.material||'', finish:specs.finish||'', voltage:specs.voltage||'', wattage:specs.wattage||'', socket:specs.socket||specs.sockets?.type||'', sockets:specs.sockets?.qty||'', categoria: specs.categoria || specs.category || '', rated: specs.rated || '', ulListed: specs.ulListed || specs.ul || '', dimensions:{ w:dims.w||'', h:dims.h||'', d:dims.d||'', unit:dims.unit||dims.u||'in' }, fabrication:"", rewiredAmerican:"" } }); }
  return <div className="item-block"><div className="item-head"><div className="img-col"><ItemImage value={it.imageUrl} onChange={v=>set('imageUrl', v)} /></div><div style={{flex:1}}><div className="row"><select className="input" value={it.type} onChange={e=>{ const val=e.target.value; if(val==='lampshade' && !it.specsSnapshot?.lsShape){ onUpdate({ ...it, type:val, specsSnapshot:{ ...(it.specsSnapshot||{}), lsShape:'drum'} }); } else set('type', val); }}><option value="product">product</option><option value="custom">custom</option><option value="lampshade">lampshade</option></select>{isProduct? (<select className="input" value={it.productId||''} onChange={pickProduct}><option value="">— select product —</option>{products.map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}</select>):(<input className="input" placeholder="Description" value={it.description||''} onChange={e=>set('description', e.target.value)} />)}<input className="input" style={{width:72}} placeholder="Qty" value={it.qty} onChange={e=>set('qty', e.target.value)} /><div style={{display:'flex',alignItems:'center',gap:4}}><input className="input" style={{width:110}} placeholder="Price" value={it.price} onChange={e=> onUpdate({ ...it, price:e.target.value, autoPrice:false })} /><label style={{fontSize:10,display:'flex',alignItems:'center',gap:2}} title="Auto actualizar precio"><input type="checkbox" checked={it.autoPrice!==false} onChange={e=>onUpdate({ ...it, autoPrice:e.target.checked })} />Auto</label></div><div style={{minWidth:90,textAlign:'right'}}>{money((Number(it.qty)||0)*(Number(it.price)||0))}</div>{onAddBlank && <button className="btn small" onClick={()=>onAddBlank()}>New</button>}{onClear && <button className="btn small ghost" onClick={()=>onClear()}>Clear</button>}<button className="btn danger small" onClick={onRemove}>Remove</button></div><div className="row"><button className="btn small ghost" onClick={()=>setShowSpecs(s=>!s)}>{showSpecs? 'Hide':'Show'} specs</button><textarea className="input" style={{minHeight:50, resize:'vertical'}} placeholder="Notes" value={it.notes||''} onChange={e=>set('notes', e.target.value)} /></div>{showSpecs && it.type!=='lampshade' && (<div className="specs-sections"><SpecsSection title="Basics"><label><span>Category</span><select className="input" value={it.specsSnapshot?.categoria||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,categoria:e.target.value}})}><option value="">—</option><option value="Wall sconce">Wall sconce</option><option value="Pendant">Pendant</option><option value="Flush Mount">Flush Mount</option><option value="Chandelier">Chandelier</option><option value="Table Lamp">Table Lamp</option><option value="Floor Lamp">Floor Lamp</option><option value="Lantern">Lantern</option></select></label><label><span>UL Listed</span><select className="input" value={it.specsSnapshot?.ulListed||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,ulListed:e.target.value}})}><option value="">—</option><option value="YES">YES</option><option value="NO">NO</option></select></label><label><span>Sockets qty</span><input className="input" value={it.specsSnapshot?.sockets||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,sockets:e.target.value}})} /></label><label><span>Socket type</span><input className="input" value={it.specsSnapshot?.socket||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,socket:e.target.value}})} /></label></SpecsSection><SpecsSection title="Electrical"><label><span>Voltage</span><input className="input" value={it.specsSnapshot?.voltage||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,voltage:e.target.value}})} /></label><label><span>Wattage</span><input className="input" value={it.specsSnapshot?.wattage||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,wattage:e.target.value}})} /></label></SpecsSection><SpecsSection title="Construction"><label><span>Material</span><input className="input" value={it.specsSnapshot?.material||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,material:e.target.value}})} /></label><label><span>Finish</span><input className="input" value={it.specsSnapshot?.finish||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finish:e.target.value}})} /></label><label><span>Finish Code</span><input className="input" value={it.specsSnapshot?.finishCode||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finishCode:e.target.value}})} /></label></SpecsSection><SpecsSection title="Finish Flags"><label><span>With Lacquer</span><input type="checkbox" checked={it.specsSnapshot?.finishWithLacquer==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finishWithLacquer:e.target.checked?'yes':''}})} /></label><label><span>No Lacquer</span><input type="checkbox" checked={it.specsSnapshot?.finishNoLacquer==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,finishNoLacquer:e.target.checked?'yes':''}})} /></label><label><span>Match Color Body</span><input type="checkbox" checked={it.specsSnapshot?.matchColorBody==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,matchColorBody:e.target.checked?'yes':''}})} /></label></SpecsSection><SpecsSection title="Adjustments"><label><span>Keep Overall H.</span><input type="checkbox" checked={it.specsSnapshot?.keepOverallHeight==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,keepOverallHeight:e.target.checked?'yes':''}})} /></label>{(/table lamp/i.test(it.specsSnapshot?.categoria||'')|| /floor lamp/i.test(it.specsSnapshot?.categoria||'')) && (<><label><span>Switch Distance</span><input className="input" value={it.specsSnapshot?.switchDistance||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,switchDistance:e.target.value}})} /></label><label><span>Adj Center Rod</span><input type="checkbox" checked={it.specsSnapshot?.adjustableCenterRod==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,adjustableCenterRod:e.target.checked?'yes':''}})} /></label><label><span>Cord Type</span><input className="input" value={it.specsSnapshot?.cordType||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,cordType:e.target.value}})} /></label></>)}</SpecsSection><SpecsSection title="Mounting / Chain" when={/chandelier|pendant|lantern|flush mount/i.test(it.specsSnapshot?.categoria||'')}><label><span>Chain Length</span><input className="input" value={it.specsSnapshot?.chainLength||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,chainLength:e.target.value}})} /></label><label><span>Chain Type</span><input className="input" value={it.specsSnapshot?.chainType||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,chainType:e.target.value}})} /></label><label><span>Canopy Action</span><select className="input" value={it.specsSnapshot?.canopyAction||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,canopyAction:e.target.value}})}><option value="">—</option><option value="provide">Provide</option><option value="replace">Replace</option></select></label><label><span>Canopy Style</span><input className="input" value={it.specsSnapshot?.canopyStyle||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,canopyStyle:e.target.value}})} /></label></SpecsSection><SpecsSection title="Candle Sleeves" when={/sconce|chandelier|pendant|flush mount|lantern/i.test(it.specsSnapshot?.categoria||'')}><label><span>Sleeve Mat.</span><input className="input" value={it.specsSnapshot?.candleSleeveMaterial||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,candleSleeveMaterial:e.target.value}})} /></label><label><span>Sleeve Height</span><input className="input" value={it.specsSnapshot?.candleSleeveHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,candleSleeveHeight:e.target.value}})} /></label></SpecsSection><SpecsSection title="Dynamic Flags"><label><span>Fabrication</span><input type="checkbox" checked={it.specsSnapshot?.fabrication==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,fabrication:e.target.checked?'yes':''}})} /></label><label><span>Rewire USA</span><input type="checkbox" checked={it.specsSnapshot?.rewireAmerican==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,rewireAmerican:e.target.checked?'yes':''}})} /></label><label><span>Retrofit Mtg.</span><input type="checkbox" checked={it.specsSnapshot?.retrofitMounting==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,retrofitMounting:e.target.checked?'yes':''}})} /></label></SpecsSection></div>)}{showSpecs && it.type==='lampshade' && (<div className="specs-sections"><SpecsSection title="Basics"><label><span>Shape</span><select className="input" value={it.specsSnapshot?.lsShape||'drum'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsShape:e.target.value}})}><option value="drum">Drum</option><option value="taper">Taper</option><option value="oval">Oval</option><option value="square">Square</option><option value="rectangular">Rectangular</option><option value="custom">Custom</option></select></label><label><span>Material</span><select className="input" value={it.specsSnapshot?.lsMaterial||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsMaterial:e.target.value}})}><option value="">—</option><option value="Paper">Paper</option><option value="Linen">Linen</option><option value="Silk">Silk</option></select></label></SpecsSection><SpecsSection title="Dimensions">{(()=>{ const sp=it.specsSnapshot||{}; const sh=sp.lsShape||'drum'; if(sh==='drum') return (<><label><span>Diameter</span><input className="input" value={sp.lsDimDiameter||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimDiameter:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='taper') return (<><label><span>Top</span><input className="input" value={sp.lsDimTop||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimTop:e.target.value}})} /></label><label><span>Bottom</span><input className="input" value={sp.lsDimBottom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimBottom:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='oval') return (<><label><span>Side1 Top</span><input className="input" value={sp.lsDimSide1Top||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide1Top:e.target.value}})} /></label><label><span>Side2 Top</span><input className="input" value={sp.lsDimSide2Top||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide2Top:e.target.value}})} /></label><label><span>Side1 Bot</span><input className="input" value={sp.lsDimSide1Bottom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide1Bottom:e.target.value}})} /></label><label><span>Side2 Bot</span><input className="input" value={sp.lsDimSide2Bottom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSide2Bottom:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='square'||sh==='rectangular') return (<><label><span>Side A</span><input className="input" value={sp.lsDimSideA||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSideA:e.target.value}})} /></label><label><span>Side B</span><input className="input" value={sp.lsDimSideB||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimSideB:e.target.value}})} /></label><label><span>Height</span><input className="input" value={sp.lsDimHeight||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimHeight:e.target.value}})} /></label></>); if(sh==='custom') return <label><span>Custom dims</span><input className="input" value={sp.lsDimCustom||''} onChange={e=>onUpdate({...it,specsSnapshot:{...sp,lsDimCustom:e.target.value}})} /></label>; return null; })()}</SpecsSection><SpecsSection title="Extras"><label><span>Trim</span><input className="input" value={it.specsSnapshot?.lsTrim||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsTrim:e.target.value}})} /></label><label><span>Diffuser</span><input className="input" value={it.specsSnapshot?.lsDiffuser||''} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,lsDiffuser:e.target.value}})} /></label><label><span>Show Pricing Table</span><input type="checkbox" checked={it.specsSnapshot?.showShadePricing==='yes'} onChange={e=>onUpdate({...it,specsSnapshot:{...it.specsSnapshot,showShadePricing:e.target.checked?'yes':''}})} /></label></SpecsSection><div style={{gridColumn:'1 / -1',fontSize:11,color:'#6b7280',marginTop:-4}}>Auto price: mayor dimensión → bucket → material (+diffuser/trim).</div></div>)}</div></div></div>;
}

const _OriginalItemRow = ItemRow;
function ItemRowWithAutoPricing(props){ const { it, onUpdate } = props; useEffect(()=>{ if(it.autoPrice===false) return; if(it.type==='product') return; const price=autoPriceForItem(it); if(price && Number(it.price)!==price) onUpdate({ ...it, price, autoPrice:true }); },[it.type,it.specsSnapshot?.categoria,it.specsSnapshot?.sockets,it.specsSnapshot?.ulListed,it.specsSnapshot?.lsShape,it.specsSnapshot?.lsMaterial,it.specsSnapshot?.lsTrim,it.specsSnapshot?.lsDiffuser,it.specsSnapshot?.lsDimDiameter,it.specsSnapshot?.lsDimHeight,it.specsSnapshot?.lsDimTop,it.specsSnapshot?.lsDimBottom,it.specsSnapshot?.lsDimSide1Top,it.specsSnapshot?.lsDimSide2Top,it.specsSnapshot?.lsDimSide1Bottom,it.specsSnapshot?.lsDimSide2Bottom,it.specsSnapshot?.lsDimSideA,it.specsSnapshot?.lsDimSideB,it.specsSnapshot?.lsDimCustom,it.autoPrice]); return <_OriginalItemRow {...props} />; }

export default function Orders(){
  const [searchParams] = useSearchParams();
  const [orders,setOrders]=useState([]);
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

  function makeForm(data={}){
    const today=new Date();
    const start=today.toISOString().slice(0,10);
    const due=new Date(today.getTime()+4*7*24*60*60*1000).toISOString().slice(0,10);
    return {
      number:'(auto)', type:'Work Order', estimateId:'', clientId:'', clientName:'', startDate:start, dueDate:due, status:'Open',
      applyTaxes:false, taxRate:0.08875, discount:{type:'amount',value:0}, shipping:0, deposit:{type:'percent',value:0}, validityWeeks:0,
      leadTime:'6–8 weeks', sidemark:'', po:'', createdBy:'', terms:'', notes:'',
  items:[{id:uid(), type:'custom', description:'', qty:1, price:0, productId:null, imageUrl:'', notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'' }}],
      ...data
    };
  }
  const [form,setForm]=useState(makeForm());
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
    const [o,e,s,c,p]=await Promise.all([api.orders(),api.estimates(),api.getSettings?.()||api.settings(),api.clients?.()||[],api.products?.()||[]]);
    setOrders(o||[]); setEstimates(e||[]); setSettings(s||null); setClients(c||[]); setProducts(p||[]);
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
    setForm(f=>({...f, estimateId:id, clientId:est?.clientId||f.clientId, clientName: est?.clientName || clients.find(c=>String(c.id)===String(est?.clientId))?.name || '', applyTaxes:!!est?.applyTaxes, taxRate: est?.taxRate ?? f.taxRate, discount: est?.discount||f.discount, shipping: est?.shipping||f.shipping, deposit: est?.deposit||f.deposit, leadTime: est?.leadTime||f.leadTime, validityWeeks: est?.validityWeeks||f.validityWeeks, sidemark: est?.sidemark||f.sidemark, po: est?.po||f.po, createdBy: est?.createdBy||f.createdBy, terms: est?.terms||f.terms, notes: est?.notes||f.notes, items: items.length?items:f.items, itemIndex: undefined }));
  }
  const clientsWithApproved=useMemo(()=>{ const ids=new Set(approvedEstimates.map(e=>String(e.clientId))); return clients.filter(c=> ids.has(String(c.id)) || String(c.id)===String(form.clientId));},[approvedEstimates,clients,form.clientId]);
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
  function openEdit(row){ setEdit(row); setForm(makeForm({...row, startDate:row.startDate?.slice(0,10)||makeForm().startDate, dueDate:row.dueDate?.slice(0,10)||makeForm().dueDate, clientId:row.clientId||'', items:Array.isArray(row.items)&&row.items.length?row.items:makeForm().items })); setOpen(true);} 

  function onClientChange(e){ const id=e.target.value; setForm(f=>{ const keep=f.estimateId && estimates.find(es=> String(es.id)===String(f.estimateId) && String(es.clientId)===String(id)); return {...f, clientId:id, clientName:clients.find(c=>String(c.id)===String(id))?.name||'', estimateId:keep?f.estimateId:''};}); }
  const onChange=e=> setForm(f=>({...f,[e.target.name]:e.target.value}));

  const totals=useMemo(()=>{ const subtotal=(form.items||[]).reduce((s,it)=> s+(Number(it.qty)||0)*(Number(it.price)||0),0); const discountVal=form.discount.type==='percent'? subtotal*((Number(form.discount.value)||0)/100): Number(form.discount.value||0); const shipping=Number(form.shipping||0); const base=Math.max(subtotal-discountVal+shipping,0); const tax=form.applyTaxes? base*Number(form.taxRate||0):0; const total=base+tax; const depositVal=form.deposit.type==='percent'? total*((Number(form.deposit.value)||0)/100): Number(form.deposit.value||0); const balance=Math.max(total-depositVal,0); return {subtotal,discount:discountVal,shipping,tax,total,deposit:depositVal,balance}; },[form.items,form.discount,form.shipping,form.applyTaxes,form.taxRate,form.deposit]);

  async function onSave(){ try{ setSaving(true); if(form.type==='Work Order'){ if(!form.estimateId){ throw new Error('Select an estimate'); } if(form.itemIndex===undefined || form.itemIndex===null || form.itemIndex===''){ throw new Error('Select an item'); } const est=estimates.find(e=>String(e.id)===String(form.estimateId)); if(!est){ throw new Error('Estimate not found'); } const taken=activeWorkItems.get(String(est.id))||new Set(); if(taken.has(Number(form.itemIndex)) && !edit){ throw new Error('That item already has an active Work Order'); } }
    const payload={ number:form.number, type:form.type, estimateId:form.estimateId||null, clientId:form.clientId||null, clientName:form.clientName, startDate:form.startDate||null, dueDate: form.type==='Work Order'? (form.dueDate||null): null, status:form.status, applyTaxes:!!form.applyTaxes, taxRate:Number(form.taxRate||0), discount:form.discount, shipping:Number(form.shipping||0), deposit:form.deposit, validityWeeks:form.validityWeeks, leadTime:form.leadTime, sidemark:form.sidemark||'', po:form.po||'', createdBy:form.createdBy||'', terms:form.terms||'', notes:form.notes||'', items:form.items, itemIndex: form.type==='Work Order'? form.itemIndex : undefined };
    if(edit?.id) await api.updOrder(edit.id,payload); else await api.addOrder(payload); await reload(); setOpen(false);} catch(e){ alert(e.message);} finally{ setSaving(false);} }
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
            <th>Sidemark</th><th>PO</th><th>Created By</th><th></th></tr></thead>
          <tbody>
            {sortedWork.map(r=>{ const items=Array.isArray(r.items)?r.items:[]; const img=items.find(i=>i.imageUrl)?.imageUrl||items[0]?.imageUrl||''; const itemLabel = (typeof r.itemIndex==='number') ? `${r.itemIndex+1}${items[0]?.description?': '+(items[0].description||items[0].name||'') : ''}` : (items.length>1? `${items.length} items` : (items[0]?.description||items[0]?.name||'—')); const imgUrl = img? (img.startsWith('http')?img:toFileUrl(img)) : ''; return <tr key={r.id} style={{cursor:'pointer'}} onClick={()=>openEdit(r)}>
              <td onClick={e=>e.stopPropagation()}>{imgUrl? <img className="thumb" src={imgUrl} alt="thumb" style={{cursor:'zoom-in'}} onClick={()=> window.open(imgUrl,'_blank')} />:'—'}</td>
              <td>{r.number}</td><td>{String(r.date||'').slice(0,10)}</td><td>{r.clientName||'—'}</td><td>{itemLabel}</td><td>{r.status}</td><td>{r.sidemark||'—'}</td><td>{r.po||'—'}</td><td>{r.createdBy||'—'}</td>
              <td className="nowrap" onClick={e=>e.stopPropagation()} style={{display:'flex',gap:4}}>
                <button className="btn small" onClick={()=>openPreview(r)}>View</button>
                <button className="btn small" onClick={()=>openEdit(r)}>Edit</button>
                <button className="btn small danger" onClick={()=>onDelete(r.id)}>Del</button>
              </td>
            </tr>; })}
            {!filteredWork.length && <tr><td colSpan={10} style={{textAlign:'center',padding:20}}>No work orders</td></tr>}
          </tbody>
        </table>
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
            <th>Sidemark</th><th>PO</th><th>Created By</th><th></th></tr></thead>
          <tbody>
            {sortedPickup.map(r=>{ const items=Array.isArray(r.items)?r.items:[]; const img=items.find(i=>i.imageUrl)?.imageUrl||items[0]?.imageUrl||''; const itemLabel = items.length>1? `${items.length} items` : (items[0]?.description||items[0]?.name||'—'); const imgUrl = img? (img.startsWith('http')?img:toFileUrl(img)) : ''; return <tr key={r.id} style={{cursor:'pointer'}} onClick={()=>openEdit(r)}>
              <td onClick={e=>e.stopPropagation()}>{imgUrl? <img className="thumb" src={imgUrl} alt="thumb" style={{cursor:'zoom-in'}} onClick={()=> window.open(imgUrl,'_blank')} />:'—'}</td>
              <td>{r.number}</td><td>{String(r.date||'').slice(0,10)}</td><td>{r.clientName||'—'}</td><td>{itemLabel}</td><td>{r.status}</td><td>{r.sidemark||'—'}</td><td>{r.po||'—'}</td><td>{r.createdBy||'—'}</td>
              <td className="nowrap" onClick={e=>e.stopPropagation()} style={{display:'flex',gap:4}}>
                <button className="btn small" onClick={()=>openPreview(r)}>View</button>
                <button className="btn small" onClick={()=>openEdit(r)}>Edit</button>
                <button className="btn small danger" onClick={()=>onDelete(r.id)}>Del</button>
              </td>
            </tr>; })}
            {!filteredPickup.length && <tr><td colSpan={10} style={{textAlign:'center',padding:20}}>No pick up orders</td></tr>}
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
            <select className="input" name="estimateId" value={form.estimateId} onChange={onEstimateChange}><option value="">— {form.clientId? 'select':'all approved'} —</option>{estimatesForClient.map(es=> <option key={es.id} value={es.id}>{es.number||es.id}</option>)}</select>
            {form.type==='Work Order' && form.estimateId && <select className="input" value={form.itemIndex??''} onChange={e=> setForm(f=>({...f, itemIndex: e.target.value===''? undefined : Number(e.target.value)}))}>
              <option value="">— select item —</option>
              {remainingItems.map(it=> <option key={it.__idx} value={it.__idx} disabled={it.taken && !(edit && edit.itemIndex===it.__idx)}>{it.description || it.name || `Item ${it.__idx+1}`} {it.taken && !(edit && edit.itemIndex===it.__idx)? ' (has WO)':''}</option>)}
            </select>}
            <input className="input" type="date" name="startDate" value={form.startDate} readOnly />
            <input className="input" type="date" name="dueDate" value={form.dueDate} disabled={form.type!=='Work Order'} onChange={onChange} />
          </div>
          <div className="items-header"><h4 style={{margin:'8px 0'}}>Items</h4><div className="row"><button className="btn primary" onClick={()=>setForm(f=>({...f, items:[...f.items,{id:uid(),type:'custom',description:'',qty:1,price:0,productId:null,imageUrl:'',notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'', fabrication:'', rewireAmerican:'', retrofitMounting:'', switchDistance:'', adjustableCenterRod:'', cordType:'', keepOverallHeight:'', chainLength:'', chainType:'', canopyAction:'', canopyStyle:'', candleSleeveMaterial:'', candleSleeveHeight:'', finishCode:'', finishWithLacquer:'', finishNoLacquer:'', matchColorBody:'', showShadePricing:'' }}]}))}>+ Add Item</button></div></div>
          <div className="items-list">{form.items.map((it,i)=> <ItemRowWithAutoPricing key={it.id||i} it={it} products={products} onUpdate={val=> setForm(f=>({...f, items:f.items.map((x,idx)=> idx===i? val:x)}))} onRemove={()=> setForm(f=>({...f, items:f.items.filter((_,idx)=> idx!==i)}))} onAddBlank={()=> setForm(f=>{ const blank={id:uid(),type:'custom',description:'',qty:1,price:0,productId:null,imageUrl:'',notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'', fabrication:'', rewireAmerican:'', retrofitMounting:'', switchDistance:'', adjustableCenterRod:'', cordType:'', keepOverallHeight:'', chainLength:'', chainType:'', canopyAction:'', canopyStyle:'', candleSleeveMaterial:'', candleSleeveHeight:'', finishCode:'', finishWithLacquer:'', finishNoLacquer:'', matchColorBody:'', showShadePricing:'' }}; const items=f.items.slice(); items.splice(i+1,0,blank); return {...f, items}; })} onClear={()=> setForm(f=>{ const items=f.items.slice(); items[i]={id:uid(),type:'custom',description:'',qty:1,price:0,productId:null,imageUrl:'',notes:'', specsSnapshot:{ dimensions:{w:'',h:'',d:'',unit:'in'}, material:'', finish:'', voltage:'', wattage:'', socket:'', sockets:'', categoria:'', rated:'', ulListed:'', fabrication:'', rewireAmerican:'', retrofitMounting:'', switchDistance:'', adjustableCenterRod:'', cordType:'', keepOverallHeight:'', chainLength:'', chainType:'', canopyAction:'', canopyStyle:'', candleSleeveMaterial:'', candleSleeveHeight:'', finishCode:'', finishWithLacquer:'', finishNoLacquer:'', matchColorBody:'', showShadePricing:'' }}; return {...f, items}; })} />)}</div>
          <div className="meta-row" style={{marginTop:12}}>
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
                <input className="input" placeholder="PO" value={form.po} onChange={e=>setForm(f=>({...f,po:e.target.value}))} />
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
          </div>
          <div className="card" style={{marginTop:12}}>
            <div style={{fontSize:12,color:'#6b7280'}}>Terms & conditions</div>
            <textarea className="input" rows={2} value={form.terms} onChange={e=>setForm(f=>({...f,terms:e.target.value}))} />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
          <button className="btn primary" disabled={saving} onClick={onSave}>{saving?'Saving…':'Save'}</button>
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

