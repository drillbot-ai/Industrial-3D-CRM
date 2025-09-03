// frontend/src/pages/ULService.jsx
import React, { useEffect, useState } from "react";
import { toFileUrl } from "../api";
import { api } from "../api";

// Added Client column after Image
const COLUMNS = [
  { key: "id", label: "ID" },
  { key: "imageUrl", label: "Image" },
  { key: "client", label: "Client" },
  { key: "name", label: "Name" },
  { key: "categoria", label: "Category" },
  { key: "socket", label: "Socket base" },
  { key: "qty", label: "Qty" },
  { key: "wattage", label: "Wattage each" },
  { key: "rated", label: "Dry/Damp/Wet" },
];

function ULServiceTable({ items, estimates, clients, onEdit, onDelete }) {
  return (
    <table className="table">
      <thead>
        <tr>
          {COLUMNS.map(col => <th key={col.key}>{col.label}</th>)}
          <th></th>
        </tr>
      </thead>
      <tbody>
        {items.map(item => (
          <tr key={item.id}>
            <td>{item.id}</td>
            <td>{item.imageUrl ? <img className="thumb" src={toFileUrl(item.imageUrl)} alt="" style={{width:48, height:48, objectFit:"contain", borderRadius:6, border:'1px solid #eee', background:'#fafafa'}} /> : "—"}</td>
            <td>{(() => { 
              const est = estimates.find(e=>String(e.id)===String(item.estimateId));
              if (!est) return '—';
              // Prefer clientName already enriched on estimate; fallback to clients list by clientId
              const name = est.clientName || clients.find(c=>String(c.id)===String(est.clientId))?.name;
              return name || '—';
            })()}</td>
            <td>{item.name}</td>
            <td>{item.categoria}</td>
            <td>{item.socket}</td>
            <td>{item.qty}</td>
            <td>{item.wattage}</td>
            <td>{item.rated}</td>
            <td style={{display:'flex',gap:4}}>
              <button className="btn small" title="Edit" onClick={()=>onEdit(item)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
              </button>
              <button className="btn small danger" title="Delete" onClick={()=>onDelete(item.id)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
              </button>
            </td>
          </tr>
        ))}
        {!items.length && <tr><td colSpan={COLUMNS.length+1} style={{textAlign:"center",padding:20}}>No UL items</td></tr>}
      </tbody>
    </table>
  );
}

const DEFAULT_ITEM = {
  imageUrl: "",
  name: "",
  categoria: "",
  socket: "",
  qty: 1,
  wattage: "",
  rated: "Dry",
  ulListed: "YES",
  estimateId: "",
  ulItemId: ""
};

export default function ULService() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(DEFAULT_ITEM);
  const [editId, setEditId] = useState(null);
  const [estimates, setEstimates] = useState([]);
  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);
  const [selectedEstimate, setSelectedEstimate] = useState("");
  const [ulItems, setUlItems] = useState([]);
  const [selectedUlItem, setSelectedUlItem] = useState("");
  const [nextNumber,setNextNumber] = useState('');

  async function reload() {
    setItems(await api.ulservice());
  }
  useEffect(()=>{ reload(); },[]);
  useEffect(()=>{
    async function fetchData() {
      const [estimatesData, ordersData, clientsData] = await Promise.all([
        api.estimates(),
        api.orders(),
        api.clients()
      ]);
      setEstimates(estimatesData);
      setOrders(ordersData);
      setClients(clientsData);
    }
    fetchData();
  },[]);
  // Fetch next number preview (non-reserved) when modal opens in create mode
  useEffect(()=> {
    if(open && !editId){
      let cancelled = false;
      (async () => {
        try {
          const r = await api.nextNumber?.('ul');
          if(!cancelled && r && r.next) setNextNumber(r.next);
        } catch(_){}
      })();
      return () => { cancelled = true; };
    }
  },[open,editId]);

  function openNew() {
    setForm(DEFAULT_ITEM);
    setEditId(null);
    setSelectedEstimate("");
    setUlItems([]);
    setSelectedUlItem("");
    setNextNumber('');
    setOpen(true);
  }
  function openEdit(item) {
    // Find the latest saved data for this item in UL service
    const saved = items.find(i => i.id === item.id);
    if (saved) {
      setForm({
        imageUrl: saved.imageUrl || "",
        name: saved.name || "",
        categoria: saved.categoria || "",
        socket: saved.socket || "",
        qty: saved.qty || 1,
        wattage: saved.wattage || "",
        rated: saved.rated || "Dry",
        ulListed: saved.ulListed || "YES",
        estimateId: saved.estimateId || "",
        ulItemId: saved.ulItemId || ""
      });
      setSelectedEstimate(saved.estimateId || "");
      setSelectedUlItem(saved.ulItemId || "");
      // Preload ulItems for the selected estimate
      const est = estimates.find(e=>String(e.id)===String(saved.estimateId));
      const ulItemsList = est?.items?.filter(i=>i.specsSnapshot?.ulListed==="YES")||[];
      setUlItems(ulItemsList);
    } else {
      setForm(item);
      setSelectedEstimate("");
      setUlItems([]);
      setSelectedUlItem("");
    }
    setEditId(item.id);
  setNextNumber('');
  setOpen(true);
  }
  async function onSave() {
    try {
      const payload = {
        ...form,
        estimateId: selectedEstimate,
        ulItemId: selectedUlItem,
        id: editId || (items.length ? Math.max(...items.map(i=>i.id))+1 : 7225)
      };
      if (editId) await api.updULService(editId, payload);
      else await api.addULService(payload);
      setOpen(false);
      reload();
    } catch (e) {
      alert("Error saving UL item: " + (e.message || e));
    }
  }
  async function onDelete(id) {
    if (!window.confirm("Delete this UL item?")) return;
    await api.delULService(id);
    reload();
  }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{flex:1}}>UL Service</h2>
        <button className="btn primary" onClick={openNew}>+ Add UL Item</button>
      </div>
  <ULServiceTable items={items} estimates={estimates} clients={clients} onEdit={openEdit} onDelete={onDelete} />
      {open && (
        <div className="modal-backdrop" onClick={()=>setOpen(false)}>
          <div className="modal modal-wide" onClick={e=>e.stopPropagation()}>
            <div className="modal-head">
              <strong>{editId ? "Edit UL Item" : "New UL Item"}</strong>
              <button className="btn" onClick={()=>setOpen(false)}>Close</button>
            </div>
            <div className="modal-body">
              {/* Removed separate next-number preview per new requirement (no explicit number field here) */}
              {/* Always show estimate and UL item selection in modal */}
              <>
                {/* Step 1: Select estimate with Work Order */}
                <label>
                  <div>Estimate with Work Order</div>
                  <select className="input" value={selectedEstimate} onChange={e=>{
                    const estId = e.target.value;
                    setSelectedEstimate(estId);
                    // Find UL YES items
                    const est = estimates.find(e=>String(e.id)===estId);
                    const ulItemsList = est?.items?.filter(i=>i.specsSnapshot?.ulListed==="YES")||[];
                    setUlItems(ulItemsList);
                    setSelectedUlItem("");
                  }}>
                    <option value="">Select…</option>
                    {orders.filter(o=>o.type==="Work Order").map(o=>{
                      const est = estimates.find(e=>String(e.id)===String(o.estimateId));
                      return est ? <option key={est.id} value={est.id}>{est.number} - {est.clientName}</option> : null;
                    })}
                  </select>
                </label>
                {/* Step 2: Select UL item */}
                {selectedEstimate && (
                  <label>
                    <div>UL Item</div>
                    <select className="input" value={selectedUlItem} onChange={e=>{
                      setSelectedUlItem(e.target.value);
                      const item = ulItems.find(i=>i.id===e.target.value);
                      if(item){
                        setForm(f=>({
                          ...f,
                          imageUrl: item.imageUrl||"",
                          name: item.description||"",
                          categoria: item.specsSnapshot?.categoria||"",
                          socket: item.specsSnapshot?.socket||"",
                          qty: item.qty||1,
                          wattage: item.specsSnapshot?.wattage||"",
                          rated: item.specsSnapshot?.rated||"Dry",
                          ulListed: item.specsSnapshot?.ulListed||"YES"
                        }));
                      }
                    }}>
                      <option value="">Select…</option>
                      {ulItems.map(i=><option key={i.id} value={i.id}>{i.description}</option>)}
                    </select>
                  </label>
                )}
              </>
              {/* Step 3: Electrical form */}
              {(selectedUlItem || editId) && (
                <div style={{display:'flex',gap:32}}>
                  <div style={{width:180,minWidth:180,display:'flex',alignItems:'center',justifyContent:'center'}}>
                    {form.imageUrl ? (
                      <img className="thumb" src={toFileUrl(form.imageUrl)} alt="" style={{width:160,height:160,objectFit:'contain',borderRadius:12,border:'1px solid #eee',background:'#fafafa'}} />
                    ) : (
                      <span style={{color:'#888'}}>No image</span>
                    )}
                  </div>
                  <div style={{flex:1}}>
                    <div className="grid-2">
                      <label>
                        <div>Name</div>
                        <input className="input" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} />
                      </label>
                      <label>
                        <div>Category</div>
                        <select className="input" value={form.categoria} onChange={e=>setForm(f=>({...f,categoria:e.target.value}))}>
                          <option value="">—</option>
                          <option value="Wall sconce">Wall sconce</option>
                          <option value="Pendant">Pendant</option>
                          <option value="Flush Mount">Flush Mount</option>
                          <option value="Chandelier">Chandelier</option>
                          <option value="Table Lamp">Table Lamp</option>
                          <option value="Floor Lamp">Floor Lamp</option>
                        </select>
                      </label>
                      <label>
                        <div>Socket base</div>
                        <input className="input" value={form.socket} onChange={e=>setForm(f=>({...f,socket:e.target.value}))} />
                      </label>
                      <label>
                        <div>Qty</div>
                        <input className="input" type="number" value={form.qty} onChange={e=>setForm(f=>({...f,qty:e.target.value}))} />
                      </label>
                      <label>
                        <div>Wattage each</div>
                        <input className="input" value={form.wattage} onChange={e=>setForm(f=>({...f,wattage:e.target.value}))} />
                      </label>
                      <label>
                        <div>Dry/Damp/Wet</div>
                        <select className="input" value={form.rated} onChange={e=>setForm(f=>({...f,rated:e.target.value}))}>
                          <option value="Dry">Dry</option>
                          <option value="Damp">Damp</option>
                          <option value="Wet">Wet</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={()=>setOpen(false)}>Cancel</button>
              <button className="btn primary" onClick={onSave} disabled={!(selectedEstimate&&selectedUlItem&&form.name&&form.imageUrl)}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
