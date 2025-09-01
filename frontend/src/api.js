// frontend/src/api.js
// Base del backend (incluye /api). Puedes sobrescribir con VITE_API_BASE.
export const API_BASE = import.meta.env?.VITE_API_BASE || "http://localhost:4000/api";

/* =========================
   Helper HTTP
   ========================= */
async function http(method, path, body, isForm = false) {
  const url = `${API_BASE}${path}`;
  const opts = { method, headers: {} };

  if (isForm) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(url, opts);
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const t = await res.text();
      if (t) msg += ` | ${t}`;
    } catch {}
    throw new Error(`${method} ${path} -> ${msg}`);
  }
  const ct = res.headers.get("content-type") || "";
  return ct.includes("application/json") ? res.json() : null;
}

/* =========================
   Files (subidas y URLs)
   ========================= */
export function toFileUrl(p) {
  if (!p) return "";
  if (/^(https?:)?\/\//i.test(p) || p.startsWith("data:")) return p;
  const normalized = p.startsWith("/") ? p : `/${p}`; // soporta /uploads/...
  return `${API_BASE}${normalized}`;
}

export async function uploadFile(file) {
  // Intenta la ruta canónica /files; si falla prueba /upload (legacy).
  const fd = new FormData();
  fd.append("file", file);

  try {
    return await http("POST", "/files", fd, true); // { url, path, filename }
  } catch (_e) {
    // fallback legacy
    return await http("POST", "/upload", fd, true);
  }
}

/* =========================
   URLs auxiliares Estimates
   ========================= */
export const estimatePdfUrl = (id, mode) =>
  `${API_BASE}/estimates/${id}/pdf${mode ? `?mode=${encodeURIComponent(mode)}` : ""}`;

export const estimateHtmlUrl = (id, mode) =>
  `${API_BASE}/estimates/${id}/html${mode ? `?mode=${encodeURIComponent(mode)}` : ""}`;

/* =========================
   API
   ========================= */
export const api = {
  /* ---- File Upload helper (proxy) ---- */
  uploadFile: (file) => uploadFile(file),
  /* ---- Settings ---- */
  settings: () => http("GET", "/settings"),
  getSettings: () => http("GET", "/settings"), // alias legacy usado en algunos módulos
  saveSettings: (data) => http("PUT", "/settings", data),
  /* ---- Security Users (stored inside settings.security.users) convenience (fetch/save entire settings) ---- */
  securityUsers: async () => (await http("GET","/settings")).security?.users || [],
  addSecurityUser: async (user) => {
    const s = await http("GET","/settings");
    const list = Array.isArray(s.security?.users) ? s.security.users : [];
    const id = user.id || user.name?.toLowerCase().replace(/[^a-z0-9]+/g,'_').slice(0,40) || Date.now().toString(36);
    const next = { ...s, security:{ users: [...list, { id, name:user.name||id, role:user.role||'' }] } };
    await http("PUT","/settings", next);
    return next.security.users;
  },
  updSecurityUser: async (id, patch) => {
    const s = await http("GET","/settings");
    const list = Array.isArray(s.security?.users) ? s.security.users : [];
    const nextList = list.map(u=> String(u.id)===String(id)? { ...u, ...patch, id:u.id }: u);
    const next = { ...s, security:{ users: nextList } };
    await http("PUT","/settings", next); return next.security.users;
  },
  delSecurityUser: async (id) => {
    const s = await http("GET","/settings");
    const list = Array.isArray(s.security?.users) ? s.security.users : [];
    const next = { ...s, security:{ users: list.filter(u=> String(u.id)!==String(id)) } };
    await http("PUT","/settings", next); return next.security.users;
  },

  /* ---- Clients ---- */
  clients: () => http("GET", "/clients"),
  addClient: (d) => http("POST", "/clients", d),
  updClient: (id, d) => http("PUT", `/clients/${id}`, d),
  delClient: (id) => http("DELETE", `/clients/${id}`),

  /* ---- Contacts ---- */
  contacts: () => http("GET", "/contacts"),
  addContact: (d) => http("POST", "/contacts", d),
  updContact: (id, d) => http("PUT", `/contacts/${id}`, d),
  delContact: (id) => http("DELETE", `/contacts/${id}`),

  /* ---- Components ---- */
  components: () => http("GET", "/components"),
  addComponent: (d) => http("POST", "/components", d),
  updComponent: (id, d) => http("PUT", `/components/${id}`, d),
  delComponent: (id) => http("DELETE", `/components/${id}`),

  /* ---- Products ---- */
  products: () => http("GET", "/products"),
  addProduct: (d) => http("POST", "/products", d),
  updProduct: (id, d) => http("PUT", `/products/${id}`, d),
  delProduct: (id) => http("DELETE", `/products/${id}`),

  /* ---- Estimates ---- */
  estimates: () => http("GET", "/estimates"),
  addEstimate: (d) => http("POST", "/estimates", d),
  updEstimate: (id, d) => http("PUT", `/estimates/${id}`, d),
  delEstimate: (id) => http("DELETE", `/estimates/${id}`),
  
    // Estimates por cliente
    estimatesByClient: (clientId) => http("GET", `/estimates?clientId=${clientId}`),

  estimatePdfUrl: (id, mode) => estimatePdfUrl(id, mode),
  estimateHtmlUrl: (id, mode) => estimateHtmlUrl(id, mode),

  // preview HTML directo (sin guardar)
  previewEstimateHtml: (payload, mode = "client") =>
    http("POST", `/estimates/preview/html?mode=${encodeURIComponent(mode)}`, payload),

  /* ---- Orders ---- */
  orders: () => http("GET", "/orders"),
  addOrder: (d) => http("POST", "/orders", d),
  updOrder: (id, d) => http("PUT", `/orders/${id}`, d),
  delOrder: (id) => http("DELETE", `/orders/${id}`),
  
    // Orders por cliente
    ordersByClient: (clientId) => http("GET", `/orders?clientId=${clientId}`),

  /* ---- Invoices ---- */
  invoices: () => http("GET", "/invoices"),
  addInvoice: (d) => http("POST", "/invoices", d),
  updInvoice: (id, d) => http("PUT", `/invoices/${id}`, d),
  delInvoice: (id) => http("DELETE", `/invoices/${id}`),
  
    // Invoices por cliente
    invoicesByClient: (clientId) => http("GET", `/invoices?clientId=${clientId}`),

  /* ---- Projects ---- */
  projects: () => http("GET", "/projects"),
  addProject: (d) => http("POST", "/projects", d),
  updProject: (id, d) => http("PUT", `/projects/${id}`, d),
  delProject: (id) => http("DELETE", `/projects/${id}`),
  
    // Work Orders por cliente
    workOrdersByClient: (clientId) => http("GET", `/workorders?clientId=${clientId}`),
  
    // Pickup Orders por cliente
    pickupOrdersByClient: (clientId) => http("GET", `/pickuporders?clientId=${clientId}`),

    /* ---- Generic render ---- */
    renderHtml: (html, title='Document') => http('POST', '/render/html', { html, title }),
    renderPdf:  (html, title='Document') => fetch(`${API_BASE}/render/pdf`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ html, title })}).then(r=>{ if(!r.ok) throw new Error('PDF render failed'); return r.blob(); }),

  /* ---- UL Service ---- */
  ulservice: () => http("GET", "/ulservice"),
  addULService: (d) => http("POST", "/ulservice", d),
  updULService: (id, d) => http("PUT", `/ulservice/${id}`, d),
  delULService: (id) => http("DELETE", `/ulservice/${id}`),
  /* ---- Purchases ---- */
  purchases: () => http("GET", "/purchases"),
  addPurchase: (d) => http("POST", "/purchases", d),
  updPurchase: (id, d) => http("PUT", `/purchases/${id}`, d),
  delPurchase: (id) => http("DELETE", `/purchases/${id}`),

  /* ---- Received / Pickup Log ---- */
  receivedPickup: () => http("GET", "/receivedpickup"),
  addReceivedPickup: (d) => http("POST", "/receivedpickup", d),
  updReceivedPickup: (id, d) => http("PUT", `/receivedpickup/${id}`, d),
  delReceivedPickup: (id) => http("DELETE", `/receivedpickup/${id}`),

  /* ---- Dashboard & Accounting ---- */
  dashboard: () => http("GET", "/dashboard"),
  accounting: () => http("GET", "/accounting"),

  /* ---- Admin (backups/reset) ---- */
  adminBackups: () => http('GET','/admin/backups'),
  adminBackupNow: () => http('POST','/admin/backup-now'),
  adminRestore: (folder) => http('POST','/admin/restore', { folder }),
  adminDeleteBackup: (folder) => http('DELETE', `/admin/backups/${folder}`),
  adminReset: () => http('POST','/admin/reset'),
};

export default api;
