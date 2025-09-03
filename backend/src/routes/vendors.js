// backend/src/routes/vendors.js
import { Router } from 'express';
import path from 'path';
import { readJson, writeJson, nextId } from '../util/db.js';

export default function vendorsRouter({ DATA_DIR }) {
  const r = Router();
  const FILE = path.join(DATA_DIR, 'vendors.json');

  async function list(){ return await readJson(FILE, []); }
  async function save(list){ await writeJson(FILE, list); }

  r.get('/', async (_req,res)=> { res.json(await list()); });
  r.post('/', async (req,res)=> {
    const payload = req.body||{};
    const vendors = await list();
    const v = {
      id: nextId(vendors),
      name: payload.name || 'Vendor',
      contact: payload.contact || '',
      email: payload.email || '',
      phone: payload.phone || '',
      address: payload.address || '',
      city: payload.city || '',
      state: payload.state || '',
      zip: payload.zip || '',
      website: payload.website || '',
      notes: payload.notes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    vendors.push(v); await save(vendors); res.json(v);
  });
  r.put('/:id', async (req,res)=> {
    const id = Number(req.params.id);
    const vendors = await list();
    const i = vendors.findIndex(v=> Number(v.id)===id);
    if(i===-1) return res.status(404).end();
    const patch = req.body||{};
    vendors[i] = {
      ...vendors[i],
      name: patch.name !== undefined ? patch.name : vendors[i].name,
      contact: patch.contact !== undefined ? patch.contact : vendors[i].contact,
      email: patch.email !== undefined ? patch.email : vendors[i].email,
      phone: patch.phone !== undefined ? patch.phone : vendors[i].phone,
      address: patch.address !== undefined ? patch.address : vendors[i].address,
      city: patch.city !== undefined ? patch.city : (vendors[i].city||''),
      state: patch.state !== undefined ? patch.state : (vendors[i].state||''),
      zip: patch.zip !== undefined ? patch.zip : (vendors[i].zip||''),
      website: patch.website !== undefined ? patch.website : (vendors[i].website||''),
      notes: patch.notes !== undefined ? patch.notes : vendors[i].notes,
      id: vendors[i].id,
      updatedAt: new Date().toISOString(),
    };
    await save(vendors); res.json(vendors[i]);
  });
  r.delete('/:id', async (req,res)=> {
    const id = Number(req.params.id);
    const vendors = await list();
    const next = vendors.filter(v=> Number(v.id)!==id);
    if(next.length===vendors.length) return res.status(404).end();
    await save(next); res.json({ ok:true });
  });

  return r;
}
