// --- PATCH: extra endpoints for restock & deduct product qty ---
export function extendInventoryRoutes(router){
  router.post('/components/:id/restock', (req,res)=>{
    const id = Number(req.params.id); const qty = Number(req.body?.qty||0);
    if(!qty) return res.status(400).json({error:'qty required'});
    db.prepare(`UPDATE components SET stock = stock + ?, last_purchase_qty = ? WHERE id=?`).run(qty, qty, id);
    db.prepare(`INSERT INTO stock_movements(component_id, change, reason) VALUES(?,?,?)`).run(id, qty, 'manual_restock');
    res.json({ ok:true });
  });

  router.post('/products/:id/deduct', (req,res)=>{
    const pid = Number(req.params.id); const qty = Number(req.body?.qty||0);
    if(!qty) return res.status(400).json({error:'qty required'});
    const items = db.prepare(`SELECT component_id, qty FROM product_components WHERE product_id=?`).all(pid);
    items.forEach(b=>{
      const dec = qty * (Number(b.qty)||1);
      db.prepare(`UPDATE components SET stock = stock - ?, used_qty = used_qty + ? WHERE id=?`).run(dec, dec, b.component_id);
      db.prepare(`INSERT INTO stock_movements(component_id, change, reason) VALUES(?,?,?)`).run(b.component_id, -dec, 'manual_deduct');
    });
    res.json({ ok:true });
  });
}
