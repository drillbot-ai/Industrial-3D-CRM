// backend/src/util/db.js
import fse from "fs-extra";

export async function readJson(file, defVal) {
  try { return await fse.readJSON(file); }
  catch {
    await fse.outputJSON(file, defVal ?? {}, { spaces: 2 });
    return defVal ?? {};
  }
}

export async function writeJson(file, data) {
  await fse.outputJSON(file, data, { spaces: 2 });
}

export function nextId(list) {
  const ids = (list || []).map(x => x.id || 0);
  return ids.length ? Math.max(...ids) + 1 : 1;
}

// Estimate # helper: EST-YYYY-001
export function nextEstimateNumber(estimates = []) {
  const y = new Date().getFullYear();
  const prefix = `EST-${y}-`;
  const seqs = estimates
    .filter(e => String(e.number || "").startsWith(prefix))
    .map(e => Number(String(e.number).split("-").pop()))
    .filter(n => Number.isFinite(n));
  const next = (seqs.length ? Math.max(...seqs) + 1 : 1).toString().padStart(3, "0");
  return `${prefix}${next}`;
}


