export default function EstimateModal({ open, onClose, ...props }) {
  if (!open) return null;

  // Estado para productos y selección
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [items, setItems] = useState(props.items || []);
  const [totals, setTotals] = useState(props.totals || {
    subtotal: 1500,
    discount: 0,
    shipping: 0,
    tax: 0,
    total: 1500,
    deposit: 0,
    balance: 1500,
  });

  useEffect(() => {
    api.products().then(setProducts);
  }, []);

  // Actualizar items si cambian las props
  useEffect(() => {
    setItems(props.items || []);
  }, [props.items]);

  // Función para agregar producto seleccionado
  function addProduct() {
    const prod = products.find(p => String(p.id) === String(selectedProductId));
    if (!prod) return;
    setItems([...items, {
      name: prod.name,
      description: prod.description,
      price: prod.price || 0,
      qty: 1,
      imageUrl: prod.imageUrl || "",
      specsSnapshot: prod.specs || {},
    }]);
    setSelectedProductId("");
  }

  return (
    <div className="modal-backdrop">
      <div className="modal modal-wide">
        <div className="modal-head">
          <h2 className="title">New Estimate</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="modal-body">
          {/* Selector de productos */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontWeight: 600 }}>Agregar producto:</label>
            <div style={{ display: "flex", gap: 8 }}>
              <select
                className="input"
                value={selectedProductId}
                onChange={e => setSelectedProductId(e.target.value)}
                style={{ minWidth: 200 }}
              >
                <option value="">Selecciona un producto…</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <button className="btn" onClick={addProduct} disabled={!selectedProductId}>Agregar</button>
            </div>
          </div>

          {/* Items Table */}
          <div className="items-table-wrap">
            <table className="table items-table">
              <thead>
                <tr>
                    <th>Photo</th>
                    <th>Description</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Subtotal</th>
                    <th>Material</th>
                    <th>Finish</th>
                    <th>Voltage</th>
                    <th>Wattage</th>
                    <th>Socket Type</th>
                    <th>Sockets Qty</th>
                    <th>Width</th>
                    <th>Height</th>
                    <th>Depth</th>
                    <th>Unit</th>
                    <th>Category</th>
                    <th>Rated</th>
                    <th>UL Listed</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                      <td colSpan={18} style={{ textAlign: "center", color: "#999" }}>No items</td>
                  </tr>
                ) : (
                  items.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt="" className="thumb" />
                        ) : (
                          <div className="thumb" style={{ background: "#f3f3f3", color: "#aaa", textAlign: "center" }}>No image</div>
                        )}
                      </td>
                      <td>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: "0.95em", color: "#555" }}>{item.description}</div>
                      </td>
                        <td>{item.qty}</td>
                        <td>${item.price?.toFixed(2)}</td>
                        <td>${(item.qty * item.price).toFixed(2)}</td>
                        <td>{item.specsSnapshot?.material || ""}</td>
                        <td>{item.specsSnapshot?.finish || ""}</td>
                        <td>{item.specsSnapshot?.voltage || ""}</td>
                        <td>{item.specsSnapshot?.wattage || ""}</td>
                        <td>{item.specsSnapshot?.socket || ""}</td>
                        <td>{item.specsSnapshot?.sockets || ""}</td>
                        <td>{item.specsSnapshot?.dimensions?.w || ""}</td>
                        <td>{item.specsSnapshot?.dimensions?.h || ""}</td>
                        <td>{item.specsSnapshot?.dimensions?.d || ""}</td>
                        <td>{item.specsSnapshot?.dimensions?.unit || ""}</td>
                        <td>{item.specsSnapshot?.categoria || ""}</td>
                        <td>{item.specsSnapshot?.rated || ""}</td>
                        <td>{item.specsSnapshot?.ulListed || ""}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Totals Box */}
          <div className="summarybox">
            <div className="summarynumbers">
              <div><span>Subtotal</span> <span style={{ float: "right" }}>${totals.subtotal.toFixed(2)}</span></div>
              <div><span>Discount</span> <span style={{ float: "right" }}>-${totals.discount.toFixed(2)}</span></div>
              <div><span>Shipping</span> <span style={{ float: "right" }}>${totals.shipping.toFixed(2)}</span></div>
              <div><span>Tax</span> <span style={{ float: "right" }}>${totals.tax.toFixed(2)}</span></div>
              <div style={{ borderTop: "1px dashed #e5e7eb", borderBottom: "1px dashed #e5e7eb", margin: "8px 0", padding: "6px 0" }}>
                <span><strong>Total</strong></span> <span style={{ float: "right", fontWeight: "bold" }}>${totals.total.toFixed(2)}</span>
              </div>
              <div><span>Deposit</span> <span style={{ float: "right" }}>-${totals.deposit.toFixed(2)}</span></div>
              <div><span>Balance</span> <span style={{ float: "right" }}>${totals.balance.toFixed(2)}</span></div>
            </div>
          </div>

          {/* Terms & Notes */}
          <div style={{ marginTop: 24 }}>
            <label style={{ fontWeight: 600, fontSize: "1em" }}>Terms & conditions</label>
            <textarea className="input" rows={2} placeholder="Payment methods, terms, etc." style={{ width: "100%", marginTop: 4 }} />
          </div>
          <div style={{ marginTop: 16 }}>
            <label style={{ fontWeight: 600, fontSize: "1em" }}>Internal notes</label>
            <textarea className="input" rows={1} placeholder="Notes" style={{ width: "100%", marginTop: 4 }} />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn">Preview HTML</button>
          <button className="btn primary">PDF</button>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary">Save</button>
        </div>
      </div>
    </div>
  );
}