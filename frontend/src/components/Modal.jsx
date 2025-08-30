import React from 'react'

export default function Modal({ open, title, width=800, onClose, children }){
  if(!open) return null
  return (
    <div style={{
      position:'fixed', inset:0, background:'rgba(0,0,0,.35)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:2000
    }} onClick={onClose}>
      <div className="card" style={{width, maxWidth:'92vw', maxHeight:'90vh', overflow:'auto', boxShadow:'0 12px 32px rgba(0,0,0,.2)'}} onClick={e=>e.stopPropagation()}>
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10}}>
          <div style={{fontSize:18, fontWeight:800}}>{title}</div>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  )
}
