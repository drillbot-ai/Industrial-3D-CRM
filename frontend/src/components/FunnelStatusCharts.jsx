import React from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts';

/* FunnelStatusCharts.jsx
 * Nuevas versiones re-hechas desde cero para evitar problemas de animación/estilos.
 * - FunnelChart: muestra cada paso con barra horizontal (gráfico de barras vertical rotado con layout='vertical').
 * - EstimateStatusChart: distribución de estados en barras horizontales.
 * Ambas usan Recharts para animación confiable y tooltips, con tamaños auto.
 */

const palette = ['#B2956D','#8B7351','#6B5B3E','#374151','#9CA3AF'];

export function FunnelChart({ data }) {
  const steps = [
    { key:'estimates', label:'Estimates' },
    { key:'approved', label:'Approved' },
    { key:'orders', label:'Orders' },
    { key:'invoices', label:'Invoices' },
    { key:'paid', label:'Paid' },
  ];
  const rows = steps.map((s,i)=> ({ name: s.label, value: Number(data?.[s.key])||0, index:i }));
  const max = Math.max(...rows.map(r=>r.value), 1);
  return (
    <div style={{width:'100%', height:200}}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart layout="vertical" data={rows} margin={{top:4,right:8,left:8,bottom:4}}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" hide domain={[0,max]} />
            <YAxis type="category" dataKey="name" width={80} tick={{fontSize:11}} />
          <Tooltip formatter={(v)=>[v,'Count']} />
          <Bar dataKey="value" radius={[0,4,4,0]} isAnimationActive>
            {rows.map(r=> <Cell key={r.name} fill={palette[r.index % palette.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function EstimateStatusChart({ data }) {
  const entries = Object.entries(data||{}).map(([k,v])=> ({ name:k, value:Number(v)||0 })).sort((a,b)=> b.value - a.value);
  if(!entries.length) return <div style={{fontSize:12,color:'var(--muted,#6B7280)'}}>No data</div>;
  const max = Math.max(...entries.map(e=>e.value),1);
  return (
    <div style={{width:'100%', height: Math.max(120, entries.length*32) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart layout="vertical" data={entries} margin={{top:4,right:8,left:8,bottom:4}}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" hide domain={[0,max]} />
          <YAxis type="category" dataKey="name" width={90} tick={{fontSize:11}} />
          <Tooltip formatter={(v)=>[v,'Count']} />
          <Bar dataKey="value" fill="#374151" radius={[0,4,4,0]} isAnimationActive />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PurchasesBarMini({ data }) {
  // data: [{label,value}] (6 meses) -> estilo similar A/R Aging (barras simples con grid)
  const rows = (data||[]).map(d=> ({ month: d.label, amount: Number(d.value)||0 }));
  return (
    <div style={{width:'100%', height:160}}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{top:4,right:8,left:8,bottom:4}}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" tick={{fontSize:11}} />
          <YAxis tick={{fontSize:11}} />
          <Tooltip formatter={(v)=>[`$${Number(v).toFixed(0)}`,'Purchases']} />
          <Bar dataKey="amount" name="Purchases" fill="#B2956D" radius={[4,4,0,0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RevenueBarMini({ data }) {
  const rows = (data||[]).map(d=> ({ month: d.label, amount: Number(d.value)||0 }));
  return (
    <div style={{width:'100%', height:160}}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{top:4,right:8,left:8,bottom:4}}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" tick={{fontSize:11}} />
          <YAxis tick={{fontSize:11}} />
          <Tooltip formatter={(v)=>[`$${Number(v).toFixed(0)}`,'Revenue']} />
          <Bar dataKey="amount" name="Revenue" fill="#4B5563" radius={[4,4,0,0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default { FunnelChart, EstimateStatusChart, PurchasesBarMini, RevenueBarMini };
