import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api, { toFileUrl, uploadFile } from "../api";
import "./estimates.css"; // reutilizamos estilos base/tabla/modal

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

// === CLIENT MODAL ===
function ClientModal({ open, onClose, initial, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState(
    initial || {
      name: "",
      company: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      state: "",
      zip: "",
      website: "",
      resale: { taxExempt: false, certificateUrl: "" },
      notes: "",
    }
  );

  useEffect(() => {
    setF(
      initial || {
        name: "",
        company: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        state: "",
        zip: "",
        website: "",
        resale: { taxExempt: false, certificateUrl: "" },
        notes: "",
      }
    );
  }, [initial]);

  function setField(k, v) {
    setF((s) => ({ ...s, [k]: v }));
  }

  async function onPickCert(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const url = await uploadFile(file);
      setField("resale", { ...f.resale, certificateUrl: url });
    } catch (e) {
      alert("Upload failed: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      if (initial?.id) {
        await api.updClient(initial.id, f);
      } else {
        await api.addClient(f);
      }
      onSaved?.();
      onClose();
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{initial?.id ? "Edit Client" : "New Client"}</h3>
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
                value={f.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="Client name"
              />
            </div>
            <div>
              <label>Company</label>
              <input
                className="input"
                value={f.company}
                onChange={(e) => setField("company", e.target.value)}
                placeholder="Company name"
              />
            </div>
            <div>
              <label>Email</label>
              <input
                className="input"
                type="email"
                value={f.email}
                onChange={(e) => setField("email", e.target.value)}
                placeholder="email@example.com"
              />
            </div>
            <div>
              <label>Phone</label>
              <input
                className="input"
                value={f.phone}
                onChange={(e) => setField("phone", e.target.value)}
                placeholder="Phone number"
              />
            </div>
            <div>
              <label>Address</label>
              <input
                className="input"
                value={f.address}
                onChange={(e) => setField("address", e.target.value)}
                placeholder="Street address"
              />
            </div>
            <div>
              <label>City</label>
              <input
                className="input"
                value={f.city}
                onChange={(e) => setField("city", e.target.value)}
                placeholder="City"
              />
            </div>
            <div>
              <label>State</label>
              <input
                className="input"
                value={f.state}
                onChange={(e) => setField("state", e.target.value)}
                placeholder="State"
              />
            </div>
            <div>
              <label>ZIP</label>
              <input
                className="input"
                value={f.zip}
                onChange={(e) => setField("zip", e.target.value)}
                placeholder="ZIP code"
              />
            </div>
            <div>
              <label>Website</label>
              <input
                className="input"
                value={f.website}
                onChange={(e) => setField("website", e.target.value)}
                placeholder="https://example.com"
              />
            </div>
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={f.resale?.taxExempt || false}
                  onChange={(e) =>
                    setField("resale", { ...f.resale, taxExempt: e.target.checked })
                  }
                />
                Tax Exempt
              </label>
              {f.resale?.taxExempt && (
                <>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={onPickCert}
                    style={{ marginTop: 8 }}
                  />
                  {f.resale?.certificateUrl && (
                    <a
                      href={toFileUrl(f.resale.certificateUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: "block", marginTop: 4, fontSize: 12 }}
                    >
                      View Certificate
                    </a>
                  )}
                </>
              )}
            </div>
          </div>
          <div>
            <label>Notes</label>
            <textarea
              className="input"
              value={f.notes}
              onChange={(e) => setField("notes", e.target.value)}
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

// === CONTACT MODAL ===
function ContactModal({ open, onClose, clients, initial, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    role: "",
    email: "",
    phone: "",
    clientId: "",
    notes: "",
  });

  useEffect(() => {
    setForm(
      initial || {
        name: "",
        role: "",
        email: "",
        phone: "",
        clientId: "",
        notes: "",
      }
    );
  }, [initial]);

  async function save() {
    setSaving(true);
    try {
      if (initial?.id) {
        await api.updContact(initial.id, form);
      } else {
        await api.addContact(form);
      }
      onSaved?.();
      onClose();
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{initial?.id ? "Edit Contact" : "New Contact"}</h3>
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
                onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="Contact name"
              />
            </div>
            <div>
              <label>Role</label>
              <input
                className="input"
                value={form.role}
                onChange={(e) => setForm((s) => ({ ...s, role: e.target.value }))}
                placeholder="Job title or role"
              />
            </div>
            <div>
              <label>Email</label>
              <input
                className="input"
                type="email"
                value={form.email}
                onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                placeholder="email@example.com"
              />
            </div>
            <div>
              <label>Phone</label>
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                placeholder="Phone number"
              />
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label>Client</label>
              <select
                className="input"
                value={form.clientId}
                onChange={(e) => setForm((s) => ({ ...s, clientId: e.target.value }))}
              >
                <option value="">— Select Client —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company || c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label>Notes</label>
            <textarea
              className="input"
              value={form.notes}
              onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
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

// === VENDOR MODAL ===
function VendorModal({ open, onClose, initial, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    contact: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    zip: "",
    website: "",
    notes: "",
  });

  useEffect(() => {
    setForm(
      initial || {
        name: "",
        contact: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        state: "",
        zip: "",
        website: "",
        notes: "",
      }
    );
  }, [initial]);

  async function save() {
    setSaving(true);
    try {
      if (initial?.id) {
        await api.updVendor(initial.id, form);
      } else {
        await api.addVendor(form);
      }
      onSaved?.();
      onClose();
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{initial?.id ? "Edit Vendor" : "New Vendor"}</h3>
          <button className="btn ghost" onClick={onClose} style={{ padding: 4 }}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="grid-2">
            <div>
              <label>Company Name</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="Vendor company name"
              />
            </div>
            <div>
              <label>Contact Person</label>
              <input
                className="input"
                value={form.contact}
                onChange={(e) => setForm((s) => ({ ...s, contact: e.target.value }))}
                placeholder="Contact person name"
              />
            </div>
            <div>
              <label>Email</label>
              <input
                className="input"
                type="email"
                value={form.email}
                onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                placeholder="email@example.com"
              />
            </div>
            <div>
              <label>Phone</label>
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                placeholder="Phone number"
              />
            </div>
            <div>
              <label>Address</label>
              <input
                className="input"
                value={form.address}
                onChange={(e) => setForm((s) => ({ ...s, address: e.target.value }))}
                placeholder="Street address"
              />
            </div>
            <div>
              <label>City</label>
              <input
                className="input"
                value={form.city}
                onChange={(e) => setForm((s) => ({ ...s, city: e.target.value }))}
                placeholder="City"
              />
            </div>
            <div>
              <label>State</label>
              <input
                className="input"
                value={form.state}
                onChange={(e) => setForm((s) => ({ ...s, state: e.target.value }))}
                placeholder="State"
              />
            </div>
            <div>
              <label>ZIP</label>
              <input
                className="input"
                value={form.zip}
                onChange={(e) => setForm((s) => ({ ...s, zip: e.target.value }))}
                placeholder="ZIP code"
              />
            </div>
            <div>
              <label>Website</label>
              <input
                className="input"
                value={form.website}
                onChange={(e) => setForm((s) => ({ ...s, website: e.target.value }))}
                placeholder="https://example.com"
              />
            </div>
          </div>
          <div>
            <label>Notes</label>
            <textarea
              className="input"
              value={form.notes}
              onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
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
export default function ThirdParty() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Extract tab from URL hash or default to 'clients'
  const currentTab = location.hash.replace('#', '') || 'clients';
  
  // Data states
  const [clients, setClients] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // UI states
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [modalType, setModalType] = useState('client'); // 'client', 'contact'

  // Load all data
  async function loadData() {
    setLoading(true);
    try {
      const [clientsData, contactsData] = await Promise.all([
        api.clients().catch(() => []),
        api.contacts().catch(() => [])
      ]);
      setClients(clientsData || []);
      setContacts(contactsData || []);
    } catch (e) {
      console.error("Error loading data:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Tab navigation
  function setTab(tab) {
    navigate(`#${tab}`, { replace: true });
  }

  // Get current data based on active tab
  const getCurrentData = () => {
    switch (currentTab) {
      case 'contacts': return contacts;
      default: return clients;
    }
  };

  // Filter and sort logic
  const filteredData = useMemo(() => {
    const data = getCurrentData();
    const q = query.trim().toLowerCase();
    if (!q) return data;
    
    return data.filter(item => {
      if (currentTab === 'clients') {
        return [item.name, item.company, item.email, item.phone].some(
          field => String(field || '').toLowerCase().includes(q)
        );
      } else { // contacts
        return [item.name, item.role, item.email, item.phone].some(
          field => String(field || '').toLowerCase().includes(q)
        );
      }
    });
  }, [currentTab, query, clients, contacts]);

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
  function openModal(type, item = null) {
    setModalType(type);
    setEditItem(item);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditItem(null);
  }

  async function handleSaved() {
    await loadData();
    closeModal();
  }

  // Delete handlers
  async function deleteClient(id) {
    if (!confirm('Delete this client?')) return;
    try {
      await api.delClient(id);
      await loadData();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }

  async function deleteContact(id) {
    if (!confirm('Delete this contact?')) return;
    try {
      await api.delContact(id);
      await loadData();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }

  async function deleteVendor(id) {
    if (!confirm('Delete this vendor?')) return;
    try {
      await api.delVendor(id);
      await loadData();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }

  // Render table headers based on current tab
  const renderTableHeaders = () => {
    if (currentTab === 'clients') {
      return (
        <tr>
          <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>
            Name {getSortIndicator('name')}
          </th>
          <th onClick={() => toggleSort('company')} style={{ cursor: 'pointer' }}>
            Company {getSortIndicator('company')}
          </th>
          <th onClick={() => toggleSort('email')} style={{ cursor: 'pointer' }}>
            Email {getSortIndicator('email')}
          </th>
          <th onClick={() => toggleSort('phone')} style={{ cursor: 'pointer' }}>
            Phone {getSortIndicator('phone')}
          </th>
          <th>Actions</th>
        </tr>
      );
    } else if (currentTab === 'contacts') {
      return (
        <tr>
          <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>
            Name {getSortIndicator('name')}
          </th>
          <th onClick={() => toggleSort('role')} style={{ cursor: 'pointer' }}>
            Role {getSortIndicator('role')}
          </th>
          <th onClick={() => toggleSort('email')} style={{ cursor: 'pointer' }}>
            Email {getSortIndicator('email')}
          </th>
          <th>Client</th>
          <th>Actions</th>
        </tr>
      );
    } else { // vendors
      return (
        <tr>
          <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>
            Company {getSortIndicator('name')}
          </th>
          <th onClick={() => toggleSort('contact')} style={{ cursor: 'pointer' }}>
            Contact {getSortIndicator('contact')}
          </th>
          <th onClick={() => toggleSort('email')} style={{ cursor: 'pointer' }}>
            Email {getSortIndicator('email')}
          </th>
          <th onClick={() => toggleSort('phone')} style={{ cursor: 'pointer' }}>
            Phone {getSortIndicator('phone')}
          </th>
          <th>Actions</th>
        </tr>
      );
    }
  };

  // Render table rows based on current tab
  const renderTableRows = () => {
    return sortedData.map(item => {
      if (currentTab === 'clients') {
        return (
          <tr key={item.id} onClick={() => openModal('client', item)} style={{ cursor: 'pointer' }}>
            <td>{item.name || '—'}</td>
            <td>{item.company || '—'}</td>
            <td>{item.email || '—'}</td>
            <td>{item.phone || '—'}</td>
            <td className="nowrap" onClick={(e) => e.stopPropagation()}>
              <button className="btn small" onClick={() => openModal('client', item)} title="Edit">
                ✏️
              </button>
              <button className="btn small danger" onClick={() => deleteClient(item.id)} title="Delete">
                🗑️
              </button>
            </td>
          </tr>
        );
      } else if (currentTab === 'contacts') {
        const client = clients.find(c => String(c.id) === String(item.clientId));
        return (
          <tr key={item.id} onClick={() => openModal('contact', item)} style={{ cursor: 'pointer' }}>
            <td>{item.name || '—'}</td>
            <td>{item.role || '—'}</td>
            <td>{item.email || '—'}</td>
            <td>{client?.company || client?.name || '—'}</td>
            <td className="nowrap" onClick={(e) => e.stopPropagation()}>
              <button className="btn small" onClick={() => openModal('contact', item)} title="Edit">
                ✏️
              </button>
              <button className="btn small danger" onClick={() => deleteContact(item.id)} title="Delete">
                🗑️
              </button>
            </td>
          </tr>
        );
      } else { // vendors
        return (
          <tr key={item.id} onClick={() => openModal('vendor', item)} style={{ cursor: 'pointer' }}>
            <td>{item.name || '—'}</td>
            <td>{item.contact || '—'}</td>
            <td>{item.email || '—'}</td>
            <td>{item.phone || '—'}</td>
            <td className="nowrap" onClick={(e) => e.stopPropagation()}>
              <button className="btn small" onClick={() => openModal('vendor', item)} title="Edit">
                ✏️
              </button>
              <button className="btn small danger" onClick={() => deleteVendor(item.id)} title="Delete">
                🗑️
              </button>
            </td>
          </tr>
        );
      }
    });
  };

  if (loading) {
    return <div style={{ padding: 24 }}>Loading...</div>;
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1>🏢 Third Party</h1>
      </div>

      {/* Tab Navigation with New Button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div className="tab-nav" style={{ marginBottom: 0 }}>
          {[
            { key: 'clients', label: 'Clients', count: clients.length },
            { key: 'contacts', label: 'Contacts', count: contacts.length }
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
        
        <button
          className="btn primary"
          onClick={() => openModal(currentTab === 'contacts' ? 'contact' : 'client')}
          style={{ flexShrink: 0 }}
        >
          + New {currentTab === 'contacts' ? 'Contact' : 'Client'}
        </button>
      </div>

      {/* Search Bar */}
      <div style={{ marginBottom: 16 }}>
        <input
          className="input"
          placeholder={`Search ${currentTab}...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 400 }}
        />
      </div>

      {/* Table */}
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

      {sortedData.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}>
          {query ? `No ${currentTab} match your search.` : `No ${currentTab} found.`}
        </div>
      )}

      {/* Modals */}
      <ClientModal
        open={showModal && modalType === 'client'}
        onClose={closeModal}
        initial={editItem}
        onSaved={handleSaved}
      />
      
      <ContactModal
        open={showModal && modalType === 'contact'}
        onClose={closeModal}
        clients={clients}
        initial={editItem}
        onSaved={handleSaved}
      />
      
      <VendorModal
        open={showModal && modalType === 'vendor'}
        onClose={closeModal}
        initial={editItem}
        onSaved={handleSaved}
      />
    </div>
  );
}