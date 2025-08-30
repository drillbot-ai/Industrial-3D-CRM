import React from 'react'

export default function SimpleChart({data=[], height=180, type='line'}){
  if(!data.length) return <div className="muted">No data</div>
  const w = 600, h = height, pad=30
  const max = Math.max(...data.map(d=>Number(d.value)||0)) || 1
  const pts = data.map((d,i)=>{
    const x = pad + (i*(w-2*pad))/(data.length-1 || 1)
    const y = h - pad - ((Number(d.value)||0)/max)*(h-2*pad)
    return {x,y,label:d.label}
  })
  const path = pts.map((p,i)=> (i?'L':'M')+p.x+','+p.y).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{width:'100%',height}}>
      <rect x="0" y="0" width={w} height={h} fill="none"/>
      {/* grid */}
      {[0,0.25,0.5,0.75,1].map((t,i)=>{
        const y = h - pad - t*(h-2*pad); return <line key={i} x1={pad} y1={y} x2={w-pad} y2={y} stroke="#eee"/>
      })}
      {type==='line' ? (
        <>
          <path d={path} fill="none" stroke="#B2956D" strokeWidth="2"/>
          {pts.map((p,i)=>(<circle key={i} cx={p.x} cy={p.y} r="3" fill="#B2956D"/>))}
        </>
      ) : (
        pts.map((p,i)=>{
          const barw = (w-2*pad)/data.length * 0.6
          const y = p.y; const hbar = h-pad - y
          return <rect key={i} x={p.x-barw/2} y={y} width={barw} height={hbar} fill="#B2956D" rx="4"/>
        })
      )}
      {/* labels */}
      {pts.map((p,i)=>(<text key={i} x={p.x} y={h-8} fontSize="10" textAnchor="middle" fill="#666">{data[i].label}</text>))}
    </svg>
  )
}
