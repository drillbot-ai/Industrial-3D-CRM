// backend/src/routes/receivedpickup.js
import { Router } from 'express';
import path from 'path';
import { readJson, writeJson, nextId } from '../util/db.js';

/* Record shape (received & pickup log):
   {
     id, type: 'received'|'pickup', date, reference, // reference = PO, WO, INV, etc.
     fromTo, // supplier (for received) or customer/carrier (for pickup)
     contact, // person name
     location, // warehouse / dock
     items: [ { id, name, sku, qty, condition, notes, imageUrl } ],
     photos: [ { url, caption } ],
     notes, internalNotes,
     createdAt, updatedAt
   }
*/

export default function receivedPickupRouter(arg){
  const DATA = arg?.get ? arg.get('DATA_DIR') : arg.DATA_DIR;
  const FILE = path.join(DATA, 'receivedpickup.json');
  const r = Router();

  async function load(){ return await readJson(FILE, []); }
  async function save(list){ await writeJson(FILE, list); }

  r.get('/', async (_req,res)=> res.json(await load()));

  r.post('/', async (req,res)=> {
    const list = await load();
    const now = new Date().toISOString();
    const rec = {
      id: nextId(list),
      type: req.body.type === 'pickup' ? 'pickup':'received',
      date: req.body.date || now.slice(0,10),
      reference: (req.body.reference||'').trim(),
      fromTo: (req.body.fromTo||'').trim(),
      contact: (req.body.contact||'').trim(),
      location: (req.body.location||'').trim(),
      items: Array.isArray(req.body.items)? req.body.items.map(it=> ({
        id: it.id || Math.random().toString(36).slice(2,10),
        name: (it.name||'').trim(),
        sku: (it.sku||'').trim(),
        qty: Number(it.qty)||0,
        condition: (it.condition||'').trim(),
        notes: (it.notes||'').trim(),
        imageUrl: it.imageUrl || ''
      })) : [],
      photos: Array.isArray(req.body.photos)? req.body.photos.map(p=> ({ url:p.url||p.path||'', caption:(p.caption||'').trim() })) : [],
      notes: (req.body.notes||'').trim(),
      internalNotes: (req.body.internalNotes||'').trim(),
      createdAt: now,
      updatedAt: now
    };
    list.push(rec); await save(list); res.json(rec);
  });

  r.put('/:id', async (req,res)=> {
    const list = await load();
    const i = list.findIndex(x=> String(x.id) === String(req.params.id));
    if(i<0) return res.status(404).json({error:'Not found'});
    const prev = list[i];
    const now = new Date().toISOString();
    const upd = {
      ...prev,
      type: req.body.type === 'pickup' ? 'pickup': (req.body.type === 'received' ? 'received' : prev.type),
      date: req.body.date || prev.date,
      reference: (req.body.reference ?? prev.reference).trim(),
      fromTo: (req.body.fromTo ?? prev.fromTo).trim(),
      contact: (req.body.contact ?? prev.contact).trim(),
      location: (req.body.location ?? prev.location).trim(),
      items: Array.isArray(req.body.items)? req.body.items.map(it=> ({
        id: it.id || Math.random().toString(36).slice(2,10),
        name: (it.name||'').trim(),
        sku: (it.sku||'').trim(),
        qty: Number(it.qty)||0,
        condition: (it.condition||'').trim(),
        notes: (it.notes||'').trim(),
        imageUrl: it.imageUrl || ''
      })) : prev.items,
      photos: Array.isArray(req.body.photos)? req.body.photos.map(p=> ({ url:p.url||p.path||'', caption:(p.caption||'').trim() })) : prev.photos,
      notes: (req.body.notes ?? prev.notes).trim(),
      internalNotes: (req.body.internalNotes ?? prev.internalNotes).trim(),
      updatedAt: now
    };
    list[i]=upd; await save(list); res.json(upd);
  });

  r.delete('/:id', async (req,res)=> {
    const list = await load();
    const next = list.filter(x=> String(x.id) !== String(req.params.id));
    await save(next); res.json({ ok:true });
  });

  return r;
}
