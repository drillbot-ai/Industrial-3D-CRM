import { Router } from 'express';
import { db } from '../db.js';

const r = Router();

function one(sql, def=0){ try{ const row = db.prepare(sql).get(); return (row && Object.values(row)[0]) || def }catch{ return def } }
function rows(sql){ try{ return db.prepare(sql).all() }catch{ return [] } }

r.get('/', (_req,res)=>{
  const revenuePaid = one(`SELECT IFNULL(SUM(total),0) AS total FROM invoices WHERE status='paid'`, 0);
  const clients = one(`SELECT COUNT(*) AS c FROM clients`, 0);
  const estimates = one(`SELECT COUNT(*) AS c FROM estimates`, 0);
  const invoices = one(`SELECT COUNT(*) AS c FROM invoices`, 0);

  const last5Estimates = rows(`SELECT id, number, created_at FROM estimates ORDER BY id DESC LIMIT 5`);
  const last5Invoices  = rows(`SELECT id, number, total, status, created_at FROM invoices ORDER BY id DESC LIMIT 5`);

  const monthSales = rows(`
    SELECT strftime('%Y-%m', created_at) AS ym, IFNULL(SUM(total),0) AS total
    FROM invoices WHERE status='paid'
    GROUP BY ym ORDER BY ym DESC LIMIT 12
  `).reverse();

  res.json({ revenuePaid, counts:{clients,estimates,invoices}, last5Estimates, last5Invoices, monthSales });
});

export default r;
