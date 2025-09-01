// backend/src/routes/externalquotes.js
// CRUD para cotizaciones externas (manufactura externa)
// Estructura del item:
// {
//   id, partName, partCode, supplier, supplierContact, status,
//   requestedAt, receivedAt, currency, unitPrice, moldCost, minimumQty, leadTimeDays,
//   material, color, finish, dimensions:{ length,width,height,diameter,thickness },
//   drawingUrl, notes, tags:[], version, createdAt, updatedAt
// }
import { Router } from 'express';
import path from 'path';
import { readJson, writeJson, nextId } from '../util/db.js';

export default function externalQuotesRouter(app){
  const DATA = app.get('DATA_DIR');
  const FILE = path.join(DATA, 'externalquotes.json');
  const r = Router();

  async function load(){ return await readJson(FILE, []); }
  async function save(list){ await writeJson(FILE, list); }

  r.get('/', async (_req,res)=>{
    res.json(await load());
  });

  r.post('/', async (req,res)=>{
    const list = await load();
    const now = new Date().toISOString();
    const body = req.body||{};
  const drawingFile = body.drawingFile || body.drawingUrl || '';
  const item = {
      id: nextId(list),
      partName: body.partName||'',
      partCode: body.partCode||'',
      supplier: body.supplier||'',
      supplierContact: body.supplierContact||'',
      status: body.status||'Requested',
      requestedAt: body.requestedAt||now,
      receivedAt: body.receivedAt||'',
      currency: body.currency||'USD',
      unitPrice: Number(body.unitPrice)||0,
      moldCost: Number(body.moldCost)||0,
      minimumQty: Number(body.minimumQty)||0,
      leadTimeDays: Number(body.leadTimeDays)||0,
      material: body.material||'',
      color: body.color||'',
      finish: body.finish||'',
      dimensions: {
        length: body.dimensions?.length?Number(body.dimensions.length):0,
        width: body.dimensions?.width?Number(body.dimensions.width):0,
        height: body.dimensions?.height?Number(body.dimensions.height):0,
        diameter: body.dimensions?.diameter?Number(body.dimensions.diameter):0,
        thickness: body.dimensions?.thickness?Number(body.dimensions.thickness):0,
      },
  drawingFile,
  drawingUrl: drawingFile, // legacy alias
      notes: body.notes||'',
      tags: Array.isArray(body.tags)? body.tags.map(t=>String(t)) : [],
      version: 1,
      createdAt: now,
      updatedAt: now
    };
    list.push(item); await save(list); res.json(item);
  });

  r.put('/:id', async (req,res)=>{
    const id = Number(req.params.id);
    const list = await load();
    const i = list.findIndex(x=>x.id===id);
    if(i===-1) return res.status(404).json({error:'Not found'});
    const body = req.body||{}; const now = new Date().toISOString();
    const prev = list[i];
  const drawingFile = body.drawingFile || body.drawingUrl || prev.drawingFile || prev.drawingUrl || '';
  const updated = {
      ...prev,
      ...body,
      unitPrice: body.unitPrice!==undefined? Number(body.unitPrice): prev.unitPrice,
      moldCost: body.moldCost!==undefined? Number(body.moldCost): prev.moldCost,
      minimumQty: body.minimumQty!==undefined? Number(body.minimumQty): prev.minimumQty,
      leadTimeDays: body.leadTimeDays!==undefined? Number(body.leadTimeDays): prev.leadTimeDays,
      dimensions: {
        length: body.dimensions?.length!==undefined? Number(body.dimensions.length): prev.dimensions.length,
        width: body.dimensions?.width!==undefined? Number(body.dimensions.width): prev.dimensions.width,
        height: body.dimensions?.height!==undefined? Number(body.dimensions.height): prev.dimensions.height,
        diameter: body.dimensions?.diameter!==undefined? Number(body.dimensions.diameter): prev.dimensions.diameter,
        thickness: body.dimensions?.thickness!==undefined? Number(body.dimensions.thickness): prev.dimensions.thickness,
      },
  drawingFile,
  drawingUrl: drawingFile,
  version: prev.version+1,
      updatedAt: now
    };
    list[i]=updated; await save(list); res.json(updated);
  });

  r.delete('/:id', async (req,res)=>{
    const id = Number(req.params.id);
    const list = await load();
    const next = list.filter(x=>x.id!==id);
    if(next.length===list.length) return res.status(404).json({error:'Not found'});
    await save(next); res.json({ok:true});
  });

  return r;
}
