// backend/src/routes/samples.js
import { Router } from 'express';
import path from 'path';
import { readJson, writeJson, nextId } from '../util/db.js';

/* Data model (JSON file based)
   samples_categories.json: [ { id, name, slug, color, sort, createdAt } ]
   samples_items.json: [ { id, categoryId, title, code, imageUrl, attrs:{ key:value }, notes, sort, createdAt, updatedAt } ]
*/

export default function samplesRouter(arg){
  const DATA = arg?.get ? arg.get('DATA_DIR') : arg.DATA_DIR;
  const FILE_CAT = path.join(DATA, 'samples_categories.json');
  const FILE_ITEM = path.join(DATA, 'samples_items.json');
  const r = Router();

  async function loadCats(){ return readJson(FILE_CAT, []); }
  async function loadItems(){ return readJson(FILE_ITEM, []); }
  async function saveCats(list){ await writeJson(FILE_CAT, list); }
  async function saveItems(list){ await writeJson(FILE_ITEM, list); }

  // ---- Categories ----
  r.get('/categories', async (_req,res)=> res.json(await loadCats()));
  r.post('/categories', async (req,res)=> {
    const list = await loadCats();
    const id = nextId(list);
    const cat = { id, name:req.body.name||'Untitled', slug:(req.body.slug||req.body.name||'untitled').toLowerCase().replace(/[^a-z0-9_-]+/g,'-'), color:req.body.color||null, sort:list.length, createdAt: new Date().toISOString() };
    list.push(cat);
    await saveCats(list);
    res.json(cat);
  });
  r.put('/categories/:id', async (req,res)=> {
    const list = await loadCats();
    const pid = req.params.id;
    const i = list.findIndex(c=> String(c.id) === String(pid));
    if(i===-1) return res.status(404).end();
    list[i] = { ...list[i], ...req.body, id:list[i].id };
    await saveCats(list);
    res.json(list[i]);
  });
  r.delete('/categories/:id', async (req,res)=> {
    const list = await loadCats();
    const items = await loadItems();
    const id = req.params.id;
    await saveCats(list.filter(c=> String(c.id) !== String(id)));
    await saveItems(items.filter(it=> String(it.categoryId) !== String(id)));
    res.json({ ok:true });
  });
  r.post('/categories/reorder', async (req,res)=> {
    const order = req.body.order||[]; // array of ids in new order
    const list = await loadCats();
    const map = new Map(order.map((id,i)=> [id,i]));
    list.forEach(c=> { c.sort = map.has(c.id)? map.get(c.id): c.sort; });
    list.sort((a,b)=> (a.sort??0)-(b.sort??0));
    await saveCats(list);
    res.json({ ok:true });
  });

  // ---- Items ----
  r.get('/items', async (req,res)=> {
    const items = await loadItems();
    const { categoryId } = req.query;
    if(categoryId) return res.json(items.filter(it=> String(it.categoryId) === String(categoryId)));
    res.json(items);
  });
  r.post('/items', async (req,res)=> {
    const list = await loadItems();
    const id = nextId(list);
    const now = new Date().toISOString();
    const item = { id, categoryId:req.body.categoryId, title:req.body.title||'Sample', code:req.body.code||'', imageUrl:req.body.imageUrl||'', attrs:req.body.attrs||{}, notes:req.body.notes||'', sort:list.length, createdAt: now, updatedAt: now };
    list.push(item);
    await saveItems(list);
    res.json(item);
  });
  r.put('/items/:id', async (req,res)=> {
    const list = await loadItems();
    const pid = req.params.id;
    const i = list.findIndex(it=> String(it.id) === String(pid));
    if(i===-1) return res.status(404).end();
    list[i] = { ...list[i], ...req.body, id:list[i].id, updatedAt: new Date().toISOString() };
    await saveItems(list);
    res.json(list[i]);
  });
  r.delete('/items/:id', async (req,res)=> {
    const list = await loadItems();
    const id = req.params.id;
    await saveItems(list.filter(it=> String(it.id) !== String(id)));
    res.json({ ok:true });
  });
  r.post('/items/reorder', async (req,res)=> {
    const { categoryId, order } = req.body; // order: array of item ids in new order
    const list = await loadItems();
    const filtered = categoryId ? list.filter(it=> String(it.categoryId) === String(categoryId)) : list;
    const map = new Map((order||[]).map((id,i)=> [id,i]));
    list.forEach(it=> { if(!categoryId || String(it.categoryId) === String(categoryId)) it.sort = map.has(it.id)? map.get(it.id): it.sort; });
    filtered.sort((a,b)=> (a.sort??0)-(b.sort??0));
    await saveItems(list);
    res.json({ ok:true });
  });

  return r;
}
