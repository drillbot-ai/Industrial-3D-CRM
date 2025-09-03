// Script para actualizar los números de estimados al formato clásico EST-2025-XXX
const fs = require('fs');

// Ruta relativa genérica (ajusta si es diferente en tu entorno)
const FILE = './backend/data/estimates.json';
const YEAR = new Date().getFullYear();

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let seq = 1;

function formatNumber(seq) {
  return `EST-${YEAR}-${String(seq).padStart(3, '0')}`;
}

for (const est of data) {
  est.number = formatNumber(seq);
  est.seq = seq;
  seq++;
}

fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
console.log('Números de estimados actualizados al formato clásico.');
