// Shared numbering helper
// generateNextNumber(list, cfg, typeFilterFn?)
// cfg: { prefix, year, pad, startAt }
// list: existing entities (array) with .number
// typeFilterFn(item) optional to filter relevant numbers
export function generateNextNumber(list, cfg, typeFilterFn){
  cfg = cfg || { prefix:'', year:false, pad:3, startAt:1 };
  const year = new Date().getFullYear();
  const pad = Number(cfg.pad||3);
  const startAt = Number(cfg.startAt||1);
  const prefix = (cfg.prefix||'').toString();
  // Build base pattern beginning
  let basePref;
  if(!prefix && cfg.year) basePref = `${year}-`;
  else if(prefix && !cfg.year) basePref = `${prefix}-`;
  else if(prefix && cfg.year) basePref = `${prefix}-${year}-`;
  else basePref = ''; // no prefix, no year
  const relevant = list.filter(it => {
    if(typeFilterFn && !typeFilterFn(it)) return false;
    if(!basePref) {
      // When no prefix/year we just consider pure numeric numbers
      return /^\d+$/.test(String(it.number||''));
    }
    return String(it.number||'').startsWith(basePref);
  });
  const seqs = relevant.map(it => {
    const parts = String(it.number||'').split('-');
    const last = parts.pop();
    const n = Number(last);
    return Number.isFinite(n)? n : NaN;
  }).filter(n=> Number.isFinite(n));
  let nextSeq = (seqs.length? Math.max(...seqs)+1 : startAt);
  if(nextSeq < startAt) nextSeq = startAt;
  const body = String(nextSeq).padStart(pad,'0');
  if(!prefix && !cfg.year) return body;
  if(!prefix && cfg.year) return `${year}-${body}`;
  if(prefix && !cfg.year) return `${prefix}-${body}`;
  return `${prefix}-${year}-${body}`;
}
