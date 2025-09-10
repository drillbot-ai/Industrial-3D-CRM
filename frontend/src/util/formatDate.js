// Centralized date formatting based on settings.localization.dateFormat
// Supported: YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY
export function formatDate(value){
  if(!value) return '';
  try {
    const raw = value instanceof Date? value : new Date(String(value).length<=10? String(value)+'T00:00:00': String(value));
    if(isNaN(raw.getTime())) return String(value).slice(0,10);
    const settings = (typeof window!=='undefined' && window.__APP_SETTINGS) ? window.__APP_SETTINGS : {};
    const fmt = settings?.localization?.dateFormat || 'YYYY-MM-DD';
    const pad = n=> String(n).padStart(2,'0');
    const Y=raw.getFullYear(); const M=pad(raw.getMonth()+1); const D=pad(raw.getDate());
    switch(fmt){
      case 'DD/MM/YYYY': return `${D}/${M}/${Y}`;
      case 'MM/DD/YYYY': return `${M}/${D}/${Y}`;
      default: return `${Y}-${M}-${D}`;
    }
  } catch { return String(value).slice(0,10); }
}

// Hook to trigger rerenders on settings change if component calls formatDate during render
import { useEffect, useState } from 'react';
export function useDateFormatTick(){
  const [,setTick]=useState(0);
  useEffect(()=>{ const h=()=> setTick(t=>t+1); window.addEventListener('settings:changed',h); return ()=> window.removeEventListener('settings:changed',h);},[]);
}
