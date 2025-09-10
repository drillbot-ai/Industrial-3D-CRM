import React, { useEffect, useRef, useState } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { uploadFile, toFileUrl } from '../api';

export default function ItemImageAdvanced({ value, onChange, active=false, size=160, title }){
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const cropperRef = useRef(null);
  const [cropModal, setCropModal] = useState(null); // { src }

  useEffect(() => {
    const box = boxRef.current; if(!box) return;
    const onPaste = (e) => {
      try {
        const dt = e.clipboardData; if(!dt) return;
        const items = Array.from(dt.items||[]);
        const direct = items.find(i=> i.type && i.type.startsWith('image/'));
        if(direct){ const blob = direct.getAsFile(); if(blob){ e.preventDefault(); openCropperWithBlob(blob); return; } }
        const fileImage = Array.from(dt.files||[]).find(f=> f.type.startsWith('image/'));
        if(fileImage){ e.preventDefault(); openCropperWithBlob(fileImage); return; }
        const html = dt.getData('text/html');
        if(html && html.includes('data:image')){
          const m = html.match(/src=["'](data:image\/(?:png|jpe?g|gif);base64,[^"']+)["']/i);
          if(m){ e.preventDefault(); dataUrlToBlob(m[1]); return; }
        }
        const txt = dt.getData('text/plain');
        if(txt && /^data:image\//.test(txt)){ e.preventDefault(); dataUrlToBlob(txt); return; }
      } catch(err){ console.warn('[ItemImageAdvanced] paste error', err); }
    };
    const onDragOver = (e)=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; };
    const onDrop = (e)=>{ e.preventDefault(); const f=e.dataTransfer.files?.[0]; if(f && f.type.startsWith('image/')) openCropperWithBlob(f); };
    box.addEventListener('paste', onPaste);
    box.addEventListener('dragover', onDragOver);
    box.addEventListener('drop', onDrop);
    let attached=false;
    if(active){ window.addEventListener('paste', onPaste, true); attached=true; }
    return ()=>{
      box.removeEventListener('paste', onPaste);
      box.removeEventListener('dragover', onDragOver);
      box.removeEventListener('drop', onDrop);
      if(attached) window.removeEventListener('paste', onPaste, true);
    };
  }, [active]);

  function onPick(e){ const f=e.target.files?.[0]; if(f) openCropperWithBlob(f); }
  function dataUrlToBlob(dataUrl){ try { const comma=dataUrl.indexOf(','); const meta=dataUrl.slice(0,comma); const b64=dataUrl.slice(comma+1); const mime=/data:(.*?);/.exec(meta)?.[1]||'image/png'; const bin=atob(b64); const arr=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i); openCropperWithBlob(new Blob([arr],{type:mime})); } catch(e){ console.warn('dataURL->blob fail', e);} }
  function openCropperWithBlob(blob){ const r=new FileReader(); r.onload=()=> setCropModal({ src:r.result, blob }); r.readAsDataURL(blob); }
  async function recropExisting(){ if(!value) return; try { const res=await fetch(toFileUrl(value)); const b=await res.blob(); openCropperWithBlob(b);} catch(e){ alert('Failed to load image for recrop'); } }
  function initCropper(){ if(!cropperRef.current) return; if(cropperRef.current._instance) cropperRef.current._instance.destroy(); cropperRef.current._instance=new Cropper(cropperRef.current,{ viewMode:1, autoCropArea:1, movable:true, zoomable:true, rotatable:true, scalable:true }); }
  function applyCrop(){ const inst=cropperRef.current?._instance; if(!inst) return; const canvas=inst.getCroppedCanvas({ maxWidth:1600, maxHeight:1600, imageSmoothingQuality:'high'}); if(!canvas) return; canvas.toBlob(async blob=>{ if(!blob) return; try { const file=new File([blob],`img-${Date.now()}.png`,{type:'image/png'}); const up=await uploadFile(file); onChange(up.url||up.path); } catch(e){ alert('Upload failed: '+e.message);} finally { setCropModal(null);} },'image/png',0.92); }

  return <>
    <div
      className="imgbox"
      ref={boxRef}
      tabIndex={0}
      title={title||'Click / Enter, Paste (Ctrl+V), Drag or Drop image'}
      style={{ width:size, height:size, border:'1px solid var(--app-border,#e5e7eb)', borderRadius:12, background:'var(--app-card)', position:'relative', overflow:'hidden', display:'flex', alignItems:'center', justifyContent:'center' }}
      onClick={()=>{ if(!value) inputRef.current?.click(); }}
      onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); if(value) recropExisting(); else inputRef.current?.click(); } }}
    >
      {value? <img src={toFileUrl(value)} alt="" style={{width:'100%',height:'100%',objectFit:'contain',objectPosition:'center'}} /> : <div className="ph" style={{fontSize:12,color:'#9ca3af'}}>Drop / Paste / Click</div>}
      <div className="imgtools">
        {!value && <button className="imgtool" type="button" title="Upload" onClick={()=>inputRef.current?.click()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><polyline points="7 9 12 4 17 9"/><line x1="12" y1="4" x2="12" y2="16"/></svg></button>}
        {value && <button className="imgtool" type="button" title="Recrop" onClick={recropExisting}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg></button>}
        {value && <button className="imgtool" type="button" title="Remove" onClick={()=>onChange('')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>}
        {value && <button className="imgtool" type="button" title="Replace" onClick={()=>inputRef.current?.click()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg></button>}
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
            <div style={{fontSize:12,color:'#6b7280'}}>Adjust crop & press Apply</div>
            <div className="row" style={{gap:8}}>
              <button className="btn" onClick={()=>setCropModal(null)}>Cancel</button>
              <button className="btn primary" onClick={applyCrop}>Apply</button>
            </div>
          </div>
        </div>
      </div>
    )}
  </>;
}
