import { Router } from "express";
import { loadDB, saveDB } from "../db.js";
import { ok } from "../util.js";
import { nanoid } from "nanoid";
const r = Router();

r.get("/", async (_req,res)=> ok(res,(await loadDB()).inventory));

/* fields: name, stock, alert, lastPurchasedQty, lastUsedQty */
r.post("/", async (req,res)=>{
  const db=await loadDB();
  const rec={ id:nanoid(), stock:0, alert:0, lastPurchasedQty:0, lastUsedQty:0, ...req.body };
  db.inventory.push(rec); await saveDB(db); ok(res,rec);
});

r.put("/:id", async (req,res)=>{
  const db=await loadDB();
  const i=db.inventory.findIndex(x=>x.id===req.params.id);
  if(i<0) return res.status(404).end();
  db.inventory[i]={...db.inventory[i],...req.body}; await saveDB(db);
  ok(res,db.inventory[i]);
});

r.delete("/:id", async (req,res)=>{
  const db=await loadDB();
  db.inventory=db.inventory.filter(x=>x.id!==req.params.id);
  await saveDB(db); ok(res,true);
});

/* === NEW: check availability for a set of component uses ===
   body: { uses: [{componentId, qty, length_ft}] }
   returns: [{componentId, name, need, available, shortage}]
*/
r.post("/check", async (req,res)=>{
  const { uses=[] } = req.body||{};
  const db = await loadDB();
  const out = uses.map(u=>{
    const c = db.components.find(x=>x.id===u.componentId)||{};
    const inv = db.inventory.find(i=>i.id===u.componentId || i.componentId===u.componentId) // allow linking either way
            || db.inventory.find(i=>i.name?.toLowerCase()===c.name?.toLowerCase());
    const available = Number(inv?.stock||0);
    const need = c.by_foot ? Number(u.length_ft||0) : Number(u.qty||0);
    const shortage = Math.max(0, need - available);
    return { componentId: u.componentId, name: c.name||"-", type: c.by_foot?"ft":"unit", need, available, shortage };
  });
  ok(res,out);
});

export default r;
