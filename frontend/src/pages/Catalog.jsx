import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { api, toFileUrl, uploadFile } from "../api";
import "./estimates.css"; // reutilizamos estilos base/tabla/modal

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

// === COMPONENTS CONFIGURATION ===
const FIELDS_CATALOG = {
  backplate: {
    label: "Backplate / Canopy",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["diameter", "Diameter (in)"],
      ["height", "Height (in)"],
      ["centerHole", "Center hole (in)"],
      ["mountingType", "Mounting type"],
    ],
  },
  socket: {
    label: "Socket",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["base", "Base (E12/E26/…)"],
      ["thread", "Thread"],
      ["rating", "Rating (W/V)"],
    ],
  },
  shade: {
    label: "Shade / Diffuser",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["diameter", "Diameter (in)"],
      ["fitterHole", "Fitter/Hole (in)"],
      ["thickness", "Thickness (in)"],
    ],
  },
  armback: {
    label: "Armback / Tee",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["diameter", "Diameter (in)"],
      ["height", "Height (in)"],
      ["thread", "Thread"],
      ["holes", "Holes"],
    ],
  },
};

// === PRODUCTS CONFIGURATION ===
const VOLTAGES = ["12", "24", "120", "240"];
const WATTAGES = ["15", "25", "40", "60", "75", "100"];
const SOCKETS = ["E12", "E14", "E26", "E27", "GU10", "GU24", "G4", "G9"];
const FINISHES = ["Satin Brass", "Unfinished Brass", "Black", "White", "Chrome", "Nickel", "Bronze", "Other"];

// === HELPER FUNCTIONS ===
function blankComponent() {
  return {
    name: "",
    sku: "",
    category: "",
    price: "",
    stock: "",
    image: "",
    specs: {},
  };
}

function blankProduct() {
  return {
    name: "",
    sku: "",
    price: "",
    image: "",
    specs: {
      voltage: "120",
      wattage: "60",
      socket: "E26",
      finish: "Satin Brass",
      dimensions: { width: "", height: "", depth: "" },
    },
    bom: [],
  };
}

function blankSample() {
  return {
    title: "",
    code: "",
    notes: "",
    imageUrl: "",
    attrs: { material: "", finish: "", color: "", size: "", ref: "" },
  };
}

// === THUMB COMPONENT ===
function Thumb({ src, size = 40 }) {
  // Handle both 'image' and 'imageUrl' field names
  const imageSrc = src?.image || src?.imageUrl || src;
  
  if (!imageSrc) {
    return (
      <div style={{ 
        width: size, 
        height: size, 
        borderRadius: 6, 
        background: "#f1f1f1",
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size > 40 ? 12 : 10,
        color: '#999',
        border: '1px solid #e5e7eb'
      }}>
        📦
      </div>
    );
  }
  
  return (
    <img
      className="thumb"
      alt=""
      src={toFileUrl(imageSrc)}
      style={{
        width: size,
        height: size,
        objectFit: "cover",
        borderRadius: 6,
        display: "block",
        border: '1px solid #e5e7eb'
      }}
      onError={(e) => {
        // If image fails to load, replace with placeholder
        e.target.style.display = 'none';
        const placeholder = document.createElement('div');
        placeholder.style.cssText = `
          width: ${size}px; 
          height: ${size}px; 
          border-radius: 6px; 
          background: #f1f1f1;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: ${size > 40 ? 12 : 10}px;
          color: #999;
          border: 1px solid #e5e7eb;
        `;
        placeholder.textContent = '📦';
        e.target.parentNode.appendChild(placeholder);
      }}
    />
  );
}

// === COMPONENT MODAL ===
function ComponentModal({ open, onClose, initial, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(blankComponent());

  useEffect(() => {
    setForm(initial || blankComponent());
  }, [initial]);

  async function save() {
    setSaving(true);
    try {
      if (initial?.id) {
        await api.updComponent(initial.id, form);
      } else {
        await api.addComponent(form);
      }
      onSaved?.();
      onClose();
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function chooseImage(file) {
    if (!file) return;
    try {
      const { path } = await uploadFile(file);
      setForm(s => ({ ...s, image: path }));
    } catch (e) {
      alert("Upload failed: " + e.message);
    }
  }

  if (!open) return null;

  const catInfo = FIELDS_CATALOG[form.category] || { label: "General", fields: [] };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{initial?.id ? "Edit Component" : "New Component"}</h3>
          <button className="btn ghost" onClick={onClose} style={{ padding: 4 }}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="grid-2">
            <div>
              <label>Name</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm(s => ({ ...s, name: e.target.value }))}
                placeholder="Component name"
              />
            </div>
            <div>
              <label>SKU</label>
              <input
                className="input"
                value={form.sku}
                onChange={(e) => setForm(s => ({ ...s, sku: e.target.value }))}
                placeholder="SKU code"
              />
            </div>
            <div>
              <label>Category</label>
              <select
                className="input"
                value={form.category}
                onChange={(e) => setForm(s => ({ ...s, category: e.target.value }))}
              >
                <option value="">— Select Category —</option>
                {Object.entries(FIELDS_CATALOG).map(([key, cat]) => (
                  <option key={key} value={key}>{cat.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Price</label>
              <input
                className="input"
                type="number"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm(s => ({ ...s, price: e.target.value }))}
                placeholder="0.00"
              />
            </div>
            <div>
              <label>Stock</label>
              <input
                className="input"
                type="number"
                value={form.stock}
                onChange={(e) => setForm(s => ({ ...s, stock: e.target.value }))}
                placeholder="0"
              />
            </div>
          </div>
          
          {/* Image Upload Section */}
          <div style={{ marginTop: 16 }}>
            <label>Image</label>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', marginTop: 8 }}>
              <div style={{ 
                width: 80, 
                height: 80, 
                border: '2px dashed #ccc', 
                borderRadius: 8, 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                background: '#f9f9f9',
                overflow: 'hidden'
              }}>
                {form.image ? (
                  <img 
                    src={toFileUrl(form.image)} 
                    alt="Preview" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span style={{ fontSize: 12, color: '#999', textAlign: 'center' }}>
                    No image
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => chooseImage(e.target.files?.[0])}
                  style={{ fontSize: 14 }}
                />
                {form.image && (
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => setForm(s => ({ ...s, image: '' }))}
                  >
                    Remove Image
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {/* Dynamic fields based on category */}
          {catInfo.fields.length > 0 && (
            <>
              <h4 style={{ marginTop: 20, marginBottom: 12 }}>Specifications</h4>
              <div className="grid-2">
                {catInfo.fields.map(([key, label]) => (
                  <div key={key}>
                    <label>{label}</label>
                    <input
                      className="input"
                      value={form.specs?.[key] || ""}
                      onChange={(e) => setForm(s => ({
                        ...s,
                        specs: { ...s.specs, [key]: e.target.value }
                      }))}
                      placeholder={label}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// === PRODUCT MODAL ===
function ProductModal({ open, onClose, initial, components, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(blankProduct());
  const [selComp, setSelComp] = useState("");
  const [selQty, setSelQty] = useState("1");

  useEffect(() => {
    setForm(initial || blankProduct());
  }, [initial]);

  async function save() {
    setSaving(true);
    try {
      if (initial?.id) {
        await api.updProduct(initial.id, form);
      } else {
        await api.addProduct(form);
      }
      onSaved?.();
      onClose();
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function chooseImage(file) {
    if (!file) return;
    try {
      const { path } = await uploadFile(file);
      setForm(s => ({ ...s, image: path }));
    } catch (e) {
      alert("Upload failed: " + e.message);
    }
  }

  function addToBom() {
    if (!selComp) return;
    const qty = parseInt(selQty) || 1;
    const existing = form.bom.find(b => b.componentId === selComp);
    if (existing) {
      existing.qty += qty;
    } else {
      form.bom.push({ componentId: selComp, qty });
    }
    setForm({ ...form });
    setSelComp("");
    setSelQty("1");
  }

  function removeBomItem(componentId) {
    setForm(s => ({
      ...s,
      bom: s.bom.filter(b => b.componentId !== componentId)
    }));
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{initial?.id ? "Edit Product" : "New Product"}</h3>
          <button className="btn ghost" onClick={onClose} style={{ padding: 4 }}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="grid-2">
            <div>
              <label>Name</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm(s => ({ ...s, name: e.target.value }))}
                placeholder="Product name"
              />
            </div>
            <div>
              <label>SKU</label>
              <input
                className="input"
                value={form.sku}
                onChange={(e) => setForm(s => ({ ...s, sku: e.target.value }))}
                placeholder="SKU code"
              />
            </div>
            <div>
              <label>Price</label>
              <input
                className="input"
                type="number"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm(s => ({ ...s, price: e.target.value }))}
                placeholder="0.00"
              />
            </div>
            <div>
              <label>Voltage</label>
              <select
                className="input"
                value={form.specs?.voltage || "120"}
                onChange={(e) => setForm(s => ({
                  ...s,
                  specs: { ...s.specs, voltage: e.target.value }
                }))}
              >
                {VOLTAGES.map(v => <option key={v} value={v}>{v}V</option>)}
              </select>
            </div>
            <div>
              <label>Wattage</label>
              <select
                className="input"
                value={form.specs?.wattage || "60"}
                onChange={(e) => setForm(s => ({
                  ...s,
                  specs: { ...s.specs, wattage: e.target.value }
                }))}
              >
                {WATTAGES.map(w => <option key={w} value={w}>{w}W</option>)}
              </select>
            </div>
            <div>
              <label>Socket</label>
              <select
                className="input"
                value={form.specs?.socket || "E26"}
                onChange={(e) => setForm(s => ({
                  ...s,
                  specs: { ...s.specs, socket: e.target.value }
                }))}
              >
                {SOCKETS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label>Finish</label>
              <select
                className="input"
                value={form.specs?.finish || "Satin Brass"}
                onChange={(e) => setForm(s => ({
                  ...s,
                  specs: { ...s.specs, finish: e.target.value }
                }))}
              >
                {FINISHES.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          </div>
          
          {/* Image Upload Section */}
          <div style={{ marginTop: 16 }}>
            <label>Image</label>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', marginTop: 8 }}>
              <div style={{ 
                width: 80, 
                height: 80, 
                border: '2px dashed #ccc', 
                borderRadius: 8, 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                background: '#f9f9f9',
                overflow: 'hidden'
              }}>
                {form.image ? (
                  <img 
                    src={toFileUrl(form.image)} 
                    alt="Preview" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span style={{ fontSize: 12, color: '#999', textAlign: 'center' }}>
                    No image
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => chooseImage(e.target.files?.[0])}
                  style={{ fontSize: 14 }}
                />
                {form.image && (
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => setForm(s => ({ ...s, image: '' }))}
                  >
                    Remove Image
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {/* BOM Section */}
          <h4 style={{ marginTop: 20, marginBottom: 12 }}>Bill of Materials</h4>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <select
              className="input"
              value={selComp}
              onChange={(e) => setSelComp(e.target.value)}
              style={{ flex: 1 }}
            >
              <option value="">— Add Component —</option>
              {components.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.sku})</option>
              ))}
            </select>
            <input
              className="input"
              type="number"
              min="1"
              value={selQty}
              onChange={(e) => setSelQty(e.target.value)}
              style={{ width: 80 }}
              placeholder="Qty"
            />
            <button type="button" className="btn" onClick={addToBom}>
              Add
            </button>
          </div>
          
          {form.bom.length > 0 && (
            <div style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 8 }}>
              {form.bom.map(item => {
                const comp = components.find(c => c.id === item.componentId);
                return (
                  <div key={item.componentId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 4 }}>
                    <span>{comp?.name || "Unknown"} × {item.qty}</span>
                    <button
                      type="button"
                      className="btn small danger"
                      onClick={() => removeBomItem(item.componentId)}
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// === SAMPLE MODAL ===
function SampleModal({ open, onClose, initial, categoryId, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(blankSample());

  useEffect(() => {
    setForm(initial || blankSample());
  }, [initial]);

  async function save() {
    setSaving(true);
    try {
      const base = (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
      const url = initial?.id 
        ? `${base}/samples/items/${initial.id}`
        : `${base}/samples/items`;
      const method = initial?.id ? 'PUT' : 'POST';
      
      await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, categoryId })
      });
      
      onSaved?.();
      onClose();
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function chooseImage(file) {
    if (!file) return;
    try {
      const { path } = await uploadFile(file);
      setForm(s => ({ ...s, imageUrl: path }));
    } catch (e) {
      alert("Upload failed: " + e.message);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{initial?.id ? "Edit Sample" : "New Sample"}</h3>
          <button className="btn ghost" onClick={onClose} style={{ padding: 4 }}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
            {/* Image Upload Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label>Image</label>
              <div style={{ 
                width: 120, 
                height: 120, 
                border: '2px dashed #ccc', 
                borderRadius: 8, 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                background: '#f9f9f9',
                overflow: 'hidden'
              }}>
                {form.imageUrl ? (
                  <img 
                    src={toFileUrl(form.imageUrl)} 
                    alt="Preview" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span style={{ fontSize: 12, color: '#999', textAlign: 'center' }}>
                    No image
                  </span>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => chooseImage(e.target.files?.[0])}
                style={{ fontSize: 12 }}
              />
              {form.imageUrl && (
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => setForm(s => ({ ...s, imageUrl: '' }))}
                >
                  Remove
                </button>
              )}
            </div>
            
            {/* Form Fields */}
            <div style={{ flex: 1 }}>
              <div className="grid-2">
                <div>
                  <label>Title</label>
                  <input
                    className="input"
                    value={form.title}
                    onChange={(e) => setForm(s => ({ ...s, title: e.target.value }))}
                    placeholder="Sample title"
                  />
                </div>
                <div>
                  <label>Code</label>
                  <input
                    className="input"
                    value={form.code}
                    onChange={(e) => setForm(s => ({ ...s, code: e.target.value }))}
                    placeholder="Sample code"
                  />
                </div>
                <div>
                  <label>Material</label>
                  <input
                    className="input"
                    value={form.attrs?.material || ""}
                    onChange={(e) => setForm(s => ({
                      ...s,
                      attrs: { ...s.attrs, material: e.target.value }
                    }))}
                    placeholder="Material"
                  />
                </div>
                <div>
                  <label>Finish</label>
                  <input
                    className="input"
                    value={form.attrs?.finish || ""}
                    onChange={(e) => setForm(s => ({
                      ...s,
                      attrs: { ...s.attrs, finish: e.target.value }
                    }))}
                    placeholder="Finish"
                  />
                </div>
                <div>
                  <label>Color</label>
                  <input
                    className="input"
                    value={form.attrs?.color || ""}
                    onChange={(e) => setForm(s => ({
                      ...s,
                      attrs: { ...s.attrs, color: e.target.value }
                    }))}
                    placeholder="Color"
                  />
                </div>
                <div>
                  <label>Size</label>
                  <input
                    className="input"
                    value={form.attrs?.size || ""}
                    onChange={(e) => setForm(s => ({
                      ...s,
                      attrs: { ...s.attrs, size: e.target.value }
                    }))}
                    placeholder="Size"
                  />
                </div>
              </div>
            </div>
          </div>
          
          <div>
            <label>Notes</label>
            <textarea
              className="input"
              value={form.notes}
              onChange={(e) => setForm(s => ({ ...s, notes: e.target.value }))}
              rows={3}
              placeholder="Additional notes..."
            />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// === MAIN COMPONENT ===
export default function Catalog() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Extract tab from URL hash or default to 'components'
  const currentTab = location.hash.replace('#', '') || 'components';
  
  // Data states
  const [components, setComponents] = useState([]);
  const [products, setProducts] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [sampleCategories, setSampleCategories] = useState([]);
  const [sampleItems, setSampleItems] = useState([]);
  const [loading, setLoading] = useState(false); // Start as false for lazy loading
  
  // UI states
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [modalType, setModalType] = useState('component');
  const [selectedCategory, setSelectedCategory] = useState(null);

  // Load all data
  // Lazy loading flags to avoid loading all data at once
  const [loadedTabs, setLoadedTabs] = useState(new Set());

  async function loadTabData(tabName) {
    if (loadedTabs.has(tabName)) return; // Already loaded
    
    setLoading(true);
    try {
      const base = (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
      
      switch (tabName) {
        case 'components':
          if (!loadedTabs.has('components')) {
            const componentsData = await api.components().catch(() => []);
            setComponents(componentsData || []);
          }
          break;
        case 'products':
          if (!loadedTabs.has('products')) {
            const productsData = await api.products().catch(() => []);
            setProducts(productsData || []);
          }
          break;
        case 'inventory':
          // Inventory needs both products and components
          if (!loadedTabs.has('products')) {
            const productsData = await api.products().catch(() => []);
            setProducts(productsData || []);
          }
          if (!loadedTabs.has('components')) {
            const componentsData = await api.components().catch(() => []);
            setComponents(componentsData || []);
          }
          break;
        case 'samples':
          if (!loadedTabs.has('samples')) {
            const [categoriesData, itemsData] = await Promise.all([
              fetch(`${base}/samples/categories`).then(r => r.json()).catch(() => []),
              fetch(`${base}/samples/items`).then(r => r.json()).catch(() => [])
            ]);
            setSampleCategories(categoriesData || []);
            setSampleItems(itemsData || []);
          }
          break;
      }
      
      // Mark tabs as loaded
      if (tabName === 'inventory') {
        setLoadedTabs(prev => new Set([...prev, 'inventory', 'products', 'components']));
      } else {
        setLoadedTabs(prev => new Set([...prev, tabName]));
      }
    } catch (e) {
      console.error(`Error loading ${tabName} data:`, e);
    } finally {
      setLoading(false);
    }
  }

  // Load initial tab data
  useEffect(() => {
    loadTabData(currentTab);
  }, [currentTab]);

  // Helper function to refresh current tab data
  async function refreshCurrentTab() {
    setLoadedTabs(prev => {
      const newSet = new Set(prev);
      newSet.delete(currentTab);
      return newSet;
    });
    await loadTabData(currentTab);
  }

  // Category management for samples
  async function addSampleCategory() {
    const name = prompt("Enter category name:");
    if (!name) return;
    
    try {
      const base = (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
      await fetch(`${base}/samples/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      // Refresh samples data
      setLoadedTabs(prev => {
        const newSet = new Set(prev);
        newSet.delete('samples');
        return newSet;
      });
      await loadTabData('samples');
    } catch (e) {
      alert("Error creating category: " + e.message);
    }
  }

  async function deleteSampleCategory(id) {
    if (!confirm('Delete category and all its samples?')) return;
    
    try {
      const base = (import.meta?.env?.VITE_API_BASE) || 'http://localhost:4000/api';
      await fetch(`${base}/samples/categories/${id}`, { method: 'DELETE' });
      // Refresh samples data
      setLoadedTabs(prev => {
        const newSet = new Set(prev);
        newSet.delete('samples');
        return newSet;
      });
      await loadTabData('samples');
    } catch (e) {
      alert("Error deleting category: " + e.message);
    }
  }

  // Tab navigation
  function setTab(tab) {
    navigate(`#${tab}`, { replace: true });
  }

  // Get current data based on active tab
  const getCurrentData = () => {
    switch (currentTab) {
      case 'products': return products;
      case 'inventory': return [...products, ...components];
      case 'samples': return sampleItems;
      default: return components;
    }
  };

  // Get counts for tabs
  const getCounts = () => ({
    components: components.length,
    products: products.length,
    inventory: products.length + components.length,
    samples: sampleItems.length
  });

  // Filter and sort logic
  const filteredData = useMemo(() => {
    const data = getCurrentData();
    const q = query.trim().toLowerCase();
    if (!q) return data;
    
    return data.filter(item => {
      if (currentTab === 'samples') {
        return [item.title, item.code].some(
          field => String(field || '').toLowerCase().includes(q)
        );
      } else {
        return [item.name, item.sku].some(
          field => String(field || '').toLowerCase().includes(q)
        );
      }
    });
  }, [currentTab, query, components, products, sampleItems]);

  const sortedData = useMemo(() => {
    const arr = [...filteredData];
    const { key, dir } = sort;
    const mul = dir === 'asc' ? 1 : -1;
    
    arr.sort((a, b) => {
      const av = a[key] ?? '';
      const bv = b[key] ?? '';
      return String(av).localeCompare(String(bv)) * mul;
    });
    
    return arr;
  }, [filteredData, sort]);

  function toggleSort(key) {
    setSort(s => s.key === key ? 
      { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : 
      { key, dir: 'asc' }
    );
  }

  const getSortIndicator = (key) => sort.key === key ? (sort.dir === 'asc' ? '▲' : '▼') : '';

  // Modal handlers
  function openModal(type, item = null, categoryId = null) {
    setModalType(type);
    setEditItem(item);
    setSelectedCategory(categoryId);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditItem(null);
    setSelectedCategory(null);
  }

  async function handleSaved() {
    await refreshCurrentTab();
    closeModal();
  }

  // Delete handlers
  async function deleteComponent(id) {
    if (!confirm('Delete this component?')) return;
    try {
      await api.delComponent(id);
      await refreshCurrentTab();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }

  async function deleteProduct(id) {
    if (!confirm('Delete this product?')) return;
    try {
      await api.delProduct(id);
      await refreshCurrentTab();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }

  async function updateStock(item, newStock) {
    try {
      if (item.category) { // It's a component
        await api.updComponent(item.id, { ...item, stock: newStock });
      } else { // It's a product
        await api.updProduct(item.id, { ...item, stock: newStock });
      }
      await refreshCurrentTab();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }

  // Render table headers based on current tab
  const renderTableHeaders = () => {
    if (currentTab === 'inventory') {
      return (
        <tr>
          <th></th>
          <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>
            Name {getSortIndicator('name')}
          </th>
          <th onClick={() => toggleSort('sku')} style={{ cursor: 'pointer' }}>
            SKU {getSortIndicator('sku')}
          </th>
          <th>Type</th>
          <th onClick={() => toggleSort('price')} style={{ cursor: 'pointer' }}>
            Price {getSortIndicator('price')}
          </th>
          <th onClick={() => toggleSort('stock')} style={{ cursor: 'pointer' }}>
            Stock {getSortIndicator('stock')}
          </th>
          <th>Actions</th>
        </tr>
      );
    } else if (currentTab === 'samples') {
      return (
        <tr>
          <th></th>
          <th onClick={() => toggleSort('title')} style={{ cursor: 'pointer' }}>
            Title {getSortIndicator('title')}
          </th>
          <th onClick={() => toggleSort('code')} style={{ cursor: 'pointer' }}>
            Code {getSortIndicator('code')}
          </th>
          <th>Material</th>
          <th>Finish</th>
          <th>Actions</th>
        </tr>
      );
    } else {
      return (
        <tr>
          <th></th>
          <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>
            Name {getSortIndicator('name')}
          </th>
          <th onClick={() => toggleSort('sku')} style={{ cursor: 'pointer' }}>
            SKU {getSortIndicator('sku')}
          </th>
          <th onClick={() => toggleSort('price')} style={{ cursor: 'pointer' }}>
            Price {getSortIndicator('price')}
          </th>
          <th>Stock</th>
          <th>Actions</th>
        </tr>
      );
    }
  };

  // Render table rows based on current tab
  const renderTableRows = () => {
    return sortedData.map(item => {
      if (currentTab === 'inventory') {
        const isComponent = item.category !== undefined;
        return (
          <tr key={`${isComponent ? 'comp' : 'prod'}-${item.id}`}>
            <td><Thumb src={item} /></td>
            <td>{item.name || '—'}</td>
            <td>{item.sku || '—'}</td>
            <td>{isComponent ? 'Component' : 'Product'}</td>
            <td>{money(item.price)}</td>
            <td>
              <input
                type="number"
                value={item.stock || 0}
                onChange={(e) => updateStock(item, e.target.value)}
                style={{ width: 80, padding: 4, border: '1px solid #ccc', borderRadius: 4 }}
              />
            </td>
            <td className="nowrap">
              <button 
                className="btn small" 
                onClick={() => openModal(isComponent ? 'component' : 'product', item)}
                title="Edit"
              >
                ✏️
              </button>
              <button 
                className="btn small danger" 
                onClick={() => isComponent ? deleteComponent(item.id) : deleteProduct(item.id)}
                title="Delete"
              >
                🗑️
              </button>
            </td>
          </tr>
        );
      } else if (currentTab === 'samples') {
        return (
          <tr key={item.id}>
            <td><Thumb src={item} /></td>
            <td>{item.title || '—'}</td>
            <td>{item.code || '—'}</td>
            <td>{item.attrs?.material || '—'}</td>
            <td>{item.attrs?.finish || '—'}</td>
            <td className="nowrap">
              <button 
                className="btn small" 
                onClick={() => openModal('sample', item, item.categoryId)}
                title="Edit"
              >
                ✏️
              </button>
            </td>
          </tr>
        );
      } else if (currentTab === 'products') {
        return (
          <tr key={item.id} onClick={() => openModal('product', item)} style={{ cursor: 'pointer' }}>
            <td><Thumb src={item} /></td>
            <td>{item.name || '—'}</td>
            <td>{item.sku || '—'}</td>
            <td>{money(item.price)}</td>
            <td>{item.stock || 0}</td>
            <td className="nowrap" onClick={(e) => e.stopPropagation()}>
              <button className="btn small" onClick={() => openModal('product', item)} title="Edit">
                ✏️
              </button>
              <button className="btn small danger" onClick={() => deleteProduct(item.id)} title="Delete">
                🗑️
              </button>
            </td>
          </tr>
        );
      } else { // components
        return (
          <tr key={item.id} onClick={() => openModal('component', item)} style={{ cursor: 'pointer' }}>
            <td><Thumb src={item} /></td>
            <td>{item.name || '—'}</td>
            <td>{item.sku || '—'}</td>
            <td>{money(item.price)}</td>
            <td>{item.stock || 0}</td>
            <td className="nowrap" onClick={(e) => e.stopPropagation()}>
              <button className="btn small" onClick={() => openModal('component', item)} title="Edit">
                ✏️
              </button>
              <button className="btn small danger" onClick={() => deleteComponent(item.id)} title="Delete">
                🗑️
              </button>
            </td>
          </tr>
        );
      }
    });
  };

  if (loading) {
    return (
      <div className="page">
        <div className="page-header">
          <h1>📦 Catalog</h1>
          <p style={{ margin: 0, opacity: 0.7, fontSize: 14 }}>
            Manage components, products, inventory, and samples
          </p>
        </div>
        <div style={{ padding: 24, textAlign: 'center' }}>
          <div style={{ fontSize: 16, marginBottom: 8 }}>Loading {currentTab}...</div>
          <div style={{ fontSize: 14, opacity: 0.7 }}>Please wait while we fetch the data</div>
        </div>
      </div>
    );
  }

  const counts = getCounts();

  return (
    <div className="page">
      <div className="page-header">
        <h1>📦 Catalog</h1>
      </div>

      {/* Tab Navigation with New Button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div className="tab-nav" style={{ marginBottom: 0 }}>
          {[
            { key: 'components', label: 'Components', count: counts.components },
            { key: 'products', label: 'Products', count: counts.products },
            { key: 'inventory', label: 'Inventory', count: counts.inventory },
            { key: 'samples', label: 'Samples', count: counts.samples }
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setTab(tab.key)}
              className={`tab-button ${currentTab === tab.key ? 'active' : ''}`}
            >
              {tab.label} <span className="tab-count">({tab.count})</span>
            </button>
          ))}
        </div>
        
        <div style={{ display: 'flex', gap: 8 }}>
          {currentTab === 'samples' && (
            <button
              className="btn secondary"
              onClick={addSampleCategory}
              style={{ flexShrink: 0 }}
            >
              + Category
            </button>
          )}
          
          <button
            className="btn primary"
            onClick={() => {
              if (currentTab === 'inventory') return; // No "new" for inventory view
              if (currentTab === 'samples' && sampleCategories.length === 0) {
                alert('Please create a category first');
                return;
              }
              openModal(currentTab === 'products' ? 'product' : currentTab === 'samples' ? 'sample' : 'component');
            }}
            style={{ flexShrink: 0 }}
            disabled={currentTab === 'inventory'}
          >
            + New {currentTab === 'products' ? 'Product' : currentTab === 'samples' ? 'Sample' : 'Component'}
          </button>
        </div>
      </div>

      {/* Search Bar - Always show for non-sample tabs */}
      {currentTab !== 'samples' && (
        <div style={{ marginBottom: 16 }}>
          <input
            className="input"
            placeholder={`Search ${currentTab}...`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ maxWidth: 400 }}
          />
        </div>
      )}

      {/* Content Area */}
      {currentTab === 'samples' ? (
        // Board view for Samples (Trello-style)
        <div>
          {/* Search bar for samples */}
          <div style={{ marginBottom: 16 }}>
            <input
              className="input"
              placeholder="Filter samples..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ maxWidth: 400 }}
            />
          </div>
          
          {/* Kanban Board */}
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', overflowX: 'auto', paddingBottom: 8 }}>
            {sampleCategories.map(category => {
              const categoryItems = sampleItems.filter(item => 
                String(item.categoryId) === String(category.id) && 
                (!query || item.title?.toLowerCase().includes(query.toLowerCase()) || 
                          item.code?.toLowerCase().includes(query.toLowerCase()))
              );
              
              return (
                <div key={category.id} style={{ 
                  minWidth: 280, 
                  background: '#f9fafb', 
                  border: '1px solid #e5e7eb', 
                  borderRadius: 12, 
                  padding: 12, 
                  display: 'flex', 
                  flexDirection: 'column', 
                  gap: 12 
                }}>
                  {/* Category Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>{category.name}</strong>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button 
                        className="btn primary small" 
                        onClick={() => openModal('sample', null, category.id)}
                        style={{ padding: '4px 8px', fontSize: 12 }}
                      >
                        + Sample
                      </button>
                      <button 
                        className="btn danger small" 
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSampleCategory(category.id);
                        }}
                        style={{ padding: '4px 6px', fontSize: 12 }}
                        title="Delete category"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  
                  {/* Sample Cards */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {categoryItems.map(item => (
                      <div key={item.id} style={{ 
                        background: '#fff', 
                        border: '1px solid #e5e7eb', 
                        borderRadius: 10, 
                        padding: 8, 
                        display: 'flex', 
                        gap: 10, 
                        alignItems: 'flex-start',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        ':hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }
                      }} onClick={() => openModal('sample', item, category.id)}>
                        {/* Image */}
                        <div style={{ 
                          width: 60, 
                          height: 60, 
                          borderRadius: 8, 
                          overflow: 'hidden', 
                          background: '#f3f4f6', 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Thumb src={item} size={60} />
                        </div>
                        
                        {/* Content */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ 
                            fontSize: 13, 
                            fontWeight: 600, 
                            whiteSpace: 'nowrap', 
                            textOverflow: 'ellipsis', 
                            overflow: 'hidden',
                            marginBottom: 2
                          }}>
                            {item.title || 'Untitled'}
                          </div>
                          {item.code && (
                            <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>
                              {item.code}
                            </div>
                          )}
                          <div style={{ fontSize: 10, opacity: 0.6 }}>
                            {[item.attrs?.material, item.attrs?.finish, item.attrs?.color]
                              .filter(Boolean)
                              .join(' • ') || 'No details'}
                          </div>
                        </div>
                      </div>
                    ))}
                    
                    {categoryItems.length === 0 && (
                      <div style={{ 
                        fontSize: 12, 
                        opacity: 0.6, 
                        textAlign: 'center', 
                        padding: 16,
                        fontStyle: 'italic'
                      }}>
                        No samples
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            
            {sampleCategories.length === 0 && (
              <div style={{ 
                opacity: 0.7, 
                textAlign: 'center', 
                padding: 40,
                width: '100%'
              }}>
                No sample categories yet.
              </div>
            )}
          </div>
        </div>
      ) : (
        // Table view for Components, Products, and Inventory
        <div className="table-container">
          <table className="table">
            <thead>
              {renderTableHeaders()}
            </thead>
            <tbody>
              {renderTableRows()}
            </tbody>
          </table>
        </div>
      )}

      {currentTab !== 'samples' && sortedData.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}>
          {query ? `No ${currentTab} match your search.` : `No ${currentTab} found.`}
        </div>
      )}

      {/* Modals */}
      <ComponentModal
        open={showModal && modalType === 'component'}
        onClose={closeModal}
        initial={editItem}
        onSaved={handleSaved}
      />
      
      <ProductModal
        open={showModal && modalType === 'product'}
        onClose={closeModal}
        components={components}
        initial={editItem}
        onSaved={handleSaved}
      />
      
      <SampleModal
        open={showModal && modalType === 'sample'}
        onClose={closeModal}
        initial={editItem}
        categoryId={selectedCategory}
        onSaved={handleSaved}
      />
    </div>
  );
}