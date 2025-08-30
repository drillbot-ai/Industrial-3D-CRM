import React, { useEffect, useMemo, useState } from "react";
import { api, toFileUrl } from "../api";
import "./estimates.css";

function money(n) {
  const x = Number(n || 0);
  return `$${x.toFixed(2)}`;
}

function Thumb({ src }) {
  if (!src) return <div style={{ width: 40, height: 40, borderRadius: 6, background: "#f1f1f1" }} />;
  return (
    <img
      className="thumb"
      alt=""
      src={toFileUrl(src)}
      style={{
        width: 40,
        height: 40,
        objectFit: "cover",
        borderRadius: 6,
        display: "block",
      }}
    />
  );
}

export default function Inventory() {
  const [products, setProducts] = useState([]);
  const [components, setComponents] = useState([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  async function reload() {
    const [ps, cs] = await Promise.all([api.products(), api.components()]);
    setProducts(ps || []);
    setComponents(cs || []);
  }

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (v = "") => String(v).toLowerCase().includes(q);
    return {
      products: !q
        ? products
        : products.filter((p) => [p.name, p.sku].filter(Boolean).some(match)),
      components: !q
        ? components
        : components.filter((c) => [c.name, c.sku].filter(Boolean).some(match)),
    };
  }, [products, components, query]);

  async function saveProductStock(id, stock) {
    try {
      setSaving(true);
      await api.updProduct(id, { stock: Number(stock || 0) });
      await reload();
    } catch (e) {
      alert("Error saving product stock: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveComponentStock(id, stock) {
    try {
      setSaving(true);
      await api.updComponent(id, { stock: Number(stock || 0) });
      await reload();
    } catch (e) {
      alert("Error saving component stock: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ margin: 0, flex: 1 }}>Inventory</h2>
        <input
          className="input"
          placeholder="Search products/components..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 300 }}
        />
      </div>

      <div style={{ marginTop: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Products</div>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 52 }}>Photo</th>
              <th>Name</th>
              <th style={{ width: 160 }}>SKU</th>
              <th style={{ width: 120, textAlign: "right" }}>Price</th>
              <th style={{ width: 120, textAlign: "right" }}>Stock</th>
            </tr>
          </thead>
          <tbody>
            {filtered.products.map((p) => (
              <tr key={p.id}>
                <td className="col-thumb">
                  <Thumb src={p.image} />
                </td>
                <td>{p.name || "—"}</td>
                <td>{p.sku || "—"}</td>
                <td style={{ textAlign: "right" }}>{money(p.price)}</td>
                <td style={{ textAlign: "right" }}>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    defaultValue={Number(p.stock || 0)}
                    disabled={saving}
                    onBlur={(e) => {
                      const v = Math.max(0, Number(e.target.value || 0));
                      if (v !== Number(p.stock || 0)) saveProductStock(p.id, v);
                    }}
                    style={{ maxWidth: 90, textAlign: "right" }}
                  />
                </td>
              </tr>
            ))}
            {!filtered.products.length && (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: 16 }}>
                  No products
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 18 }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Components</div>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 52 }}>Photo</th>
              <th>Name</th>
              <th style={{ width: 160 }}>SKU</th>
              <th style={{ width: 120, textAlign: "right" }}>Stock</th>
            </tr>
          </thead>
          <tbody>
            {filtered.components.map((c) => (
              <tr key={c.id}>
                <td className="col-thumb">
                  <Thumb src={c.image} />
                </td>
                <td>{c.name || "—"}</td>
                <td>{c.sku || "—"}</td>
                <td style={{ textAlign: "right" }}>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    defaultValue={Number(c.stock || 0)}
                    disabled={saving}
                    onBlur={(e) => {
                      const v = Math.max(0, Number(e.target.value || 0));
                      if (v !== Number(c.stock || 0)) saveComponentStock(c.id, v);
                    }}
                    style={{ maxWidth: 90, textAlign: "right" }}
                  />
                </td>
              </tr>
            ))}
            {!filtered.components.length && (
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: 16 }}>
                  No components
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
