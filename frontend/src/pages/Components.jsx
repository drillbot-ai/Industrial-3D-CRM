import React, { useEffect, useMemo, useState } from "react";
import { api, toFileUrl, uploadFile } from "../api";

// -----------------------------
// Catálogo de categorías + campos técnicos
// -----------------------------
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
  crossbar: {
    label: "Crossbar",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["width", "Width (in)"],
      ["height", "Height (in)"],
      ["holes", "Holes"],
    ],
  },
  screw: {
    label: "Screw / Fastener",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["size", "Size"],
      ["length", "Length (in)"],
    ],
  },
  wire: {
    label: "Wire / Cord",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["color", "Color"],
      ["gauge", "Gauge (AWG)"],
      ["length", "Length (ft)"],
    ],
  },
  other: {
    label: "Other",
    fields: [
      ["sku", "SKU"],
      ["material", "Material"],
      ["finish", "Finish"],
      ["notes", "Notes"],
    ],
  },
};

const CATEGORY_OPTIONS = Object.entries(FIELDS_CATALOG).map(([value, def]) => ({
  value,
  label: def.label,
}));

// Type = forma de abastecimiento (lo que me pediste: comprado vs fabricado)
const PROCUREMENT_OPTIONS = [
  { value: "Purchased", label: "Purchased" },
  { value: "Fabricated", label: "Fabricated" },
];

export default function Components() {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);

  const emptyForm = {
    name: "",
    type: "Purchased", // Purchased | Fabricated
    category: "other",
    cost: "",
    supplier: "",
    url: "",
    image: "",
    specs: {}, // dinámico por categoría
  };
  const [form, setForm] = useState(emptyForm);

  // -----------------------------
  // Carga y refresco (incluye recarga al volver de otra pestaña)
  // -----------------------------
  async function reload() {
    const list = await api.components();
    setRows(Array.isArray(list) ? list : []);
  }
  useEffect(() => {
    reload().catch(console.error);
    // refrescar cuando la ventana recupera foco (evita que "desaparezcan")
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.name, r.type, r.supplier, r.category]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(q))
    );
  }, [rows, query]);

  const sorted = useMemo(() => {
    const arr = [...filtered]; const { key, dir } = sort; const mul = dir==='asc'?1:-1;
    arr.sort((a,b)=> {
      let av = a[key]; let bv = b[key];
      if(key==='cost'){ av = Number(av)||0; bv = Number(bv)||0; return (av-bv)*mul; }
      const an = Number(av); const bn = Number(bv);
      if(!isNaN(an) && !isNaN(bn)) return (an-bn)*mul;
      return String(av||'').localeCompare(String(bv||''))*mul;
    });
    return arr;
  }, [filtered, sort]);
  function toggleSort(k){ setSort(s=> s.key===k? { key:k, dir:s.dir==='asc'?'desc':'asc'} : { key:k, dir:'asc'}); }
  const indicator = k => sort.key===k? (sort.dir==='asc'?'▲':'▼') : '';

  // -----------------------------
  // Modal helpers
  // -----------------------------
  function openNew() {
    setEdit(null);
    setForm(emptyForm);
    setOpen(true);
  }
  function openEdit(r) {
    setEdit(r);
    setForm({
      name: r.name || "",
      type: r.type || "Purchased",
      category: r.category || "other",
      cost: r.cost ?? "",
      supplier: r.supplier || "",
      url: r.url || "",
      image: r.image || "",
      specs: { ...(r.specs || {}) },
    });
    setOpen(true);
  }
  const onChange = (e) =>
    setForm((s) => ({ ...s, [e.target.name]: e.target.value }));

  const onSpecChange = (k, v) =>
    setForm((s) => ({ ...s, specs: { ...(s.specs || {}), [k]: v } }));

  async function onPickFile(file) {
    if (!file) return;
    try {
      const up = await uploadFile(file);
      setForm((s) => ({ ...s, image: up.path }));
    } catch (e) {
      alert(`Upload failed: ${e.message}`);
    }
  }

  async function onSave() {
    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        type: form.type,
        category: form.category,
        cost: Number(form.cost || 0),
        supplier: form.supplier.trim(),
        url: form.url.trim(),
        image: form.image,
        specs: form.specs || {},
      };
      if (!payload.name) {
        alert("Name is required");
        return;
      }
      if (edit?.id) await api.updComponent(edit.id, payload);
      else await api.addComponent(payload);
      await reload();
      setOpen(false);
    } catch (e) {
      alert(`Save failed: ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(row) {
    if (!confirm(`Delete component "${row.name}"?`)) return;
    await api.delComponent(row.id);
    await reload();
  }

  const categoryDef = FIELDS_CATALOG[form.category] || FIELDS_CATALOG.other;

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ margin: 0, flex: 1 }}>Components</h2>
        <input
          className="input"
          placeholder="Search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 260 }}
        />
        <button className="btn primary" onClick={openNew}>
          Add
        </button>
      </div>

      <div style={{ marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Photo</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('name')}>Name {indicator('name')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('type')}>Type {indicator('type')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('cost')}>Cost {indicator('cost')}</th>
              <th style={{cursor:'pointer'}} onClick={()=>toggleSort('supplier')}>Supplier {indicator('supplier')}</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr
                key={r.id}
                onClick={() => openEdit(r)}
                style={{ cursor: "pointer" }}
                title="Click to view / edit"
              >
                <td style={{ width: 60 }}>
                  {r.image ? (
                    <img
                      className="thumb"
                      alt=""
                      src={toFileUrl(r.image)}
                      style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6 }}
                      onClick={(e) => e.stopPropagation()} // don't open modal when clicking the photo
                    />
                  ) : (
                    "-"
                  )}
                </td>
                <td>
                  <div style={{ fontWeight: 600 }}>{r.name}</div>
                  <div style={{ color: "#666", fontSize: 12 }}>
                    {FIELDS_CATALOG[r.category]?.label || "Other"}
                  </div>
                </td>
                <td>{r.type || "-"}</td>
                <td>{typeof r.cost === "number" ? `$${r.cost.toFixed(2)}` : "-"}</td>
                <td>
                  {r.url ? (
                    <a href={r.url} target="_blank" rel="noreferrer">
                      {r.supplier || "Link"}
                    </a>
                  ) : (
                    r.supplier || "-"
                  )}
                </td>
                <td style={{display:'flex',gap:4}} onClick={(e)=> e.stopPropagation()}>
                  <button className="btn small" title="Edit" onClick={() => openEdit(r)}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
                  </button>
                  <button className="btn small danger" title="Delete" onClick={() => onDelete(r)}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>
                  </button>
                </td>
              </tr>
            ))}
            {!sorted.length && (
              <tr>
                <td colSpan="6" style={{ textAlign: "center", padding: 20 }}>
                  No components
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{edit ? "Edit component" : "New component"}</strong>
              <button className="btn" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>

            {/* Layout tipo ficha técnica: preview grande a la izquierda */}
            <div className="modal-body" style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16 }}>
              {/* Columna izquierda: preview */}
              <div>
                <div
                  style={{
                    width: 240,
                    height: 240,
                    borderRadius: 12,
                    background: "#f3f4f6",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    marginBottom: 8,
                    border: "1px solid #e5e7eb",
                  }}
                >
                  {form.image ? (
                    <img
                      className="thumb"
                      alt=""
                      src={toFileUrl(form.image)}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <span style={{ color: "#999" }}>No image</span>
                  )}
                </div>
                <label className="btn" style={{ cursor: "pointer" }}>
                  Choose image
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => onPickFile(e.target.files?.[0])}
                  />
                </label>
              </div>

              {/* Columna derecha: formulario */}
              <div>
                <div className="grid-2">
                  <label>
                    <div>Name</div>
                    <input
                      className="input"
                      name="name"
                      value={form.name}
                      onChange={onChange}
                    />
                  </label>
                  <label>
                    <div>Type</div>
                    <select
                      className="input"
                      name="type"
                      value={form.type}
                      onChange={onChange}
                    >
                      {PROCUREMENT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid-2">
                  <label>
                    <div>Cost</div>
                    <input
                      className="input"
                      name="cost"
                      value={form.cost}
                      onChange={onChange}
                      placeholder="0.00"
                    />
                  </label>
                  <label>
                    <div>Supplier</div>
                    <input
                      className="input"
                      name="supplier"
                      value={form.supplier}
                      onChange={onChange}
                      placeholder="Grandbrass / …"
                    />
                  </label>
                </div>

                <div className="grid-2">
                  <label>
                    <div>Supplier URL</div>
                    <input
                      className="input"
                      name="url"
                      value={form.url}
                      onChange={onChange}
                      placeholder="https://…"
                    />
                  </label>
                  <label>
                    <div>Category</div>
                    <select
                      className="input"
                      name="category"
                      value={form.category}
                      onChange={onChange}
                    >
                      {CATEGORY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Campos técnicos dinámicos */}
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Type details</div>
                  {categoryDef.fields.length ? (
                    <div className="grid-2">
                      {categoryDef.fields.map(([key, label]) => (
                        <label key={key}>
                          <div>{label}</div>
                          <input
                            className="input"
                            value={form.specs?.[key] ?? ""}
                            onChange={(e) => onSpecChange(key, e.target.value)}
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: "#666" }}>No fields for this type.</div>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <button className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={saving} onClick={onSave}>
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
