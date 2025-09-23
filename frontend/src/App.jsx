import React, { Suspense } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { NavLink, Routes, Route, Navigate } from "react-router-dom";

// Safely discover what pages exist in ./pages
const modules = import.meta.glob("./pages/**/*.jsx");

// Elegant stub when a page does not exist
function ComingSoon({ title = "Page" }) {
  return (
    <div style={{ padding: 24 }}>
      <h2 style={{ marginBottom: 8 }}>{title}</h2>
      <p>
  This section is not yet available in this project (no file in <code>src/pages/</code>).
      </p>
    </div>
  );
}

// Devuelve un componente lazy si el archivo existe, si no, un stub
function lazyPage(filename, title) {
  const key = `./pages/${filename}`;
  const loader = modules[key];
  if (!loader) {
    return React.lazy(async () => ({ default: () => <ComingSoon title={title} /> }));
  }
  return React.lazy(loader);
}

// Mapea nombre → archivo esperado dentro de src/pages
const PAGES = {
  Dashboard: lazyPage("Dashboard.jsx", "Dashboard"),
  ThirdParty: lazyPage("ThirdParty.jsx", "Third Party"),
  Catalog: lazyPage("Catalog.jsx", "Catalog"),
  Business: lazyPage("Business.jsx", "Business"),
  Clients: lazyPage("Clients.jsx", "Clients"),
  Contacts: lazyPage("Contacts.jsx", "Contacts"),
  Components: lazyPage("Components.jsx", "Components"),
  Products: lazyPage("Products.jsx", "Products"),
  Inventory: lazyPage("Inventory.jsx", "Inventory"),
  Estimates: lazyPage("Estimates.jsx", "Estimates"),
  Orders: lazyPage("Orders.jsx", "Orders"),
  Invoices: lazyPage("Invoices.jsx", "Invoices"),
  Projects: lazyPage("Projects.jsx", "Projects"),
  ExternalQuotes: lazyPage("ExternalQuotes.jsx", "External Quotes"),
  Purchases: lazyPage("Purchases.jsx", "Purchases"),
  PurchaseOrders: lazyPage("PurchaseOrders.jsx", "Purchase Orders"),
  Vendors: lazyPage("Vendors.jsx", "Vendors"),
  Accounting: lazyPage("Accounting.jsx", "Accounting"),
  Settings: lazyPage("Settings.jsx", "Settings"),
  ULService: lazyPage("ULService.jsx", "UL Service"),
  ReceivedPickup: lazyPage("ReceivedPickup.jsx", "Received / Pickup"),
  Samples: lazyPage("Samples.jsx", "Samples"),
};

// Item del sidebar
const NavItem = ({ to, children }) => (
  <NavLink
    to={to}
    className={({ isActive }) => `navitem${isActive ? " active" : ""}`}
    style={{ textDecoration: "none", color: "inherit" }}
  >
    {children}
  </NavLink>
);

// Layout (usa las clases que ya estilaste en index.css)
function Layout({ children }) {
  const [brand, setBrand] = React.useState("");
  const [modulesEnabled, setModulesEnabled] = React.useState({});
  React.useEffect(() => {
    const load = () => import("./api").then(({ api }) => api.getSettings().then(s => {
  setBrand(s?.company || "");
      setModulesEnabled(s.modules || {});
      window.__APP_SETTINGS = { ...(window.__APP_SETTINGS||{}), ...s };
    }));
    load();
    const h = (ev) => {
      const st = ev?.detail?.settings;
      if (st) {
        if (st.company) setBrand(st.company);
        if (st.modules) setModulesEnabled(st.modules);
      } else {
        load();
      }
    };
    window.addEventListener('settings:changed', h);
    return () => window.removeEventListener('settings:changed', h);
  }, []);
  const enabled = (k) => (modulesEnabled[k] !== false); // default true
  return (
    <div className="app-layout" style={{ display: "grid", gridTemplateColumns: "240px 1fr", minHeight: "100vh" }}>
      <aside>
        <div className="brand">{brand} CRM</div>
        <nav className="nav" style={{ display: "grid", gap: 4 }}>
          {enabled('dashboard') && <NavItem to="/dashboard">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>
            </svg>
            Dashboard
          </NavItem>}
          {(enabled('clients') || enabled('contacts') || enabled('vendors')) && <NavItem to="/thirdparty">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M16 4c0-1.11.89-2 2-2s2 .89 2 2-.89 2-2 2-2-.89-2-2zm4 18v-6h2.5l-2.54-7.63A3.004 3.004 0 0 0 17.06 6H16.94c-1.25 0-2.32.81-2.85 2.01L12 15.02L9.91 8.01C9.38 6.81 8.31 6 7.06 6H6.94c-1.25 0-2.32.81-2.85 2.01L1.55 16H4v6h2v-6h2.5l2.9-8.26L12 13l.5-1.48L15.1 16H18v6h2zM8 4c0-1.11.89-2 2-2s2 .89 2 2-.89 2-2 2-2-.89-2-2z"/>
            </svg>
            Third Party
          </NavItem>}
          {(enabled('components') || enabled('products') || enabled('inventory') || enabled('samples')) && <NavItem to="/catalog">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M20 6h-2c0-2.21-1.79-4-4-4S10 3.79 10 6H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm6 16H8V8h2v2c0 .55.45 1 1 1s1-.45 1-1V8h4v2c0 .55.45 1 1 1s1-.45 1-1V8h2v12z"/>
            </svg>
            Catalog
          </NavItem>}
          {(enabled('estimates') || enabled('orders') || enabled('invoices') || enabled('projects')) && <NavItem to="/business">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/>
            </svg>
            Business
          </NavItem>}
          {enabled('ulservice') && <NavItem to="/ulservice">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M12 2C13.1 2 14 2.9 14 4C14 5.1 13.1 6 12 6C10.9 6 10 5.1 10 4C10 2.9 10.9 2 12 2ZM21 9V7L15 1H5C3.89 1 3 1.89 3 3V21C3 22.11 3.89 23 5 23H11V21H5V3H13V9H21ZM20.5 18.5L19.09 17.09L15.5 20.68L13.91 19.09L12.5 20.5L15.5 23.5L20.5 18.5Z"/>
            </svg>
            UL Service
          </NavItem>}
          {(enabled('vendors') || enabled('purchaseorders') || enabled('externalquotes') || enabled('purchases')) && <NavItem to="/purchases">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M7 18c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12L8.1 13h7.45c.75 0 1.41-.41 1.75-1.03L21.7 4H5.21l-.94-2H1zm16 16c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
            </svg>
            Purchases
          </NavItem>}
          {enabled('accounting') && <NavItem to="/accounting">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"/>
            </svg>
            Accounting
          </NavItem>}
          {enabled('receivedpickup') && <NavItem to="/receivedpickup">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
            </svg>
            Received/Pickup
          </NavItem>}
          {enabled('settings') && <NavItem to="/settings">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 8, verticalAlign: 'middle' }}>
              <path d="M19.14,12.94c0.04-0.3,0.06-0.61,0.06-0.94c0-0.32-0.02-0.64-0.07-0.94l2.03-1.58c0.18-0.14,0.23-0.41,0.12-0.61 l-1.92-3.32c-0.12-0.22-0.37-0.29-0.59-0.22l-2.39,0.96c-0.5-0.38-1.03-0.7-1.62-0.94L14.4,2.81c-0.04-0.24-0.24-0.41-0.48-0.41 h-3.84c-0.24,0-0.43,0.17-0.47,0.41L9.25,5.35C8.66,5.59,8.12,5.92,7.63,6.29L5.24,5.33c-0.22-0.08-0.47,0-0.59,0.22L2.74,8.87 C2.62,9.08,2.66,9.34,2.86,9.48l2.03,1.58C4.84,11.36,4.8,11.69,4.8,12s0.02,0.64,0.07,0.94l-2.03,1.58 c-0.18,0.14-0.23,0.41-0.12,0.61l1.92,3.32c0.12,0.22,0.37,0.29,0.59,0.22l2.39-0.96c0.5,0.38,1.03,0.7,1.62,0.94l0.36,2.54 c0.05,0.24,0.24,0.41,0.48,0.41h3.84c0.24,0,0.44-0.17,0.47-0.41l0.36-2.54c0.59-0.24,1.13-0.56,1.62-0.94l2.39,0.96 c0.22,0.08,0.47,0,0.59-0.22l1.92-3.32c0.12-0.22,0.07-0.47-0.12-0.61L19.14,12.94z M12,15.6c-1.98,0-3.6-1.62-3.6-3.6 s1.62-3.6,3.6-3.6s3.6,1.62,3.6,3.6S13.98,15.6,12,15.6z"/>
            </svg>
            Settings
          </NavItem>}
        </nav>
      </aside>
      <main style={{ padding: 16 }}>{children}</main>
    </div>
  );
}

export default function App() {
  // IMPORTANT: don't mount another <BrowserRouter> here. main.jsx already does it.
  return (
    <Layout>
      <ErrorBoundary>
        <Suspense fallback={<div style={{ padding: 24 }}>Cargando…</div>}>
          <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Guard mod="dashboard" comp={<PAGES.Dashboard />} />} />
          <Route path="/thirdparty" element={<ThirdPartyGuard comp={<PAGES.ThirdParty />} />} />
          <Route path="/catalog" element={<CatalogGuard comp={<PAGES.Catalog />} />} />
          <Route path="/business" element={<BusinessGuard comp={<PAGES.Business />} />} />
          <Route path="/clients/*" element={<Guard mod="clients" comp={<PAGES.Clients />} />} />
          <Route path="/contacts" element={<Guard mod="contacts" comp={<PAGES.Contacts />} />} />
          <Route path="/components" element={<Guard mod="components" comp={<PAGES.Components />} />} />
          <Route path="/products" element={<Guard mod="products" comp={<PAGES.Products />} />} />
          <Route path="/inventory" element={<Guard mod="inventory" comp={<PAGES.Inventory />} />} />
          <Route path="/samples" element={<Guard mod="samples" comp={<PAGES.Samples />} />} />
          <Route path="/estimates" element={<Guard mod="estimates" comp={<PAGES.Estimates />} />} />
          <Route path="/orders" element={<Guard mod="orders" comp={<PAGES.Orders />} />} />
          <Route path="/invoices" element={<Guard mod="invoices" comp={<PAGES.Invoices />} />} />
          <Route path="/projects" element={<Guard mod="projects" comp={<PAGES.Projects />} />} />
          <Route path="/externalquotes" element={<Guard mod="externalquotes" comp={<PAGES.ExternalQuotes />} />} />
          <Route path="/purchases" element={<PurchasesGuard comp={<PAGES.Purchases />} />} />
          <Route path="/purchaseorders" element={<Guard mod="purchaseorders" comp={<PAGES.PurchaseOrders />} />} />
          <Route path="/vendors" element={<Guard mod="vendors" comp={<PAGES.Vendors />} />} />
          <Route path="/accounting" element={<Guard mod="accounting" comp={<PAGES.Accounting />} />} />
          <Route path="/settings" element={<Guard mod="settings" comp={<PAGES.Settings />} />} />
          <Route path="/ulservice" element={<Guard mod="ulservice" comp={<PAGES.ULService />} />} />
          <Route path="/receivedpickup" element={<Guard mod="receivedpickup" comp={<PAGES.ReceivedPickup />} />} />
          <Route path="/clientdashboard/:id" element={<Guard mod="clients" comp={React.createElement(lazyPage("ClientDashboard.jsx", "Client Dashboard"))} />} />
          <Route path="*" element={<div style={{ padding: 24 }}>Page not found</div>} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
}

// Guard component to block disabled modules
function Guard({ mod, comp }) {
  const enabled = (window.__APP_SETTINGS?.modules||{})[mod];
  if (enabled === false) return <Navigate to="/dashboard" replace />;
  return comp;
}

// Special guard for Third Party module (needs at least one of clients/contacts/vendors enabled)
function ThirdPartyGuard({ comp }) {
  const modules = window.__APP_SETTINGS?.modules || {};
  const hasAnyEnabled = modules.clients !== false || modules.contacts !== false || modules.vendors !== false;
  if (!hasAnyEnabled) return <Navigate to="/dashboard" replace />;
  return comp;
}

// Special guard for Catalog module (needs at least one of components/products/inventory/samples enabled)
function CatalogGuard({ comp }) {
  const modules = window.__APP_SETTINGS?.modules || {};
  const hasAnyEnabled = modules.components !== false || modules.products !== false || modules.inventory !== false || modules.samples !== false;
  if (!hasAnyEnabled) return <Navigate to="/dashboard" replace />;
  return comp;
}

// Special guard for Business module (needs at least one of estimates/orders/invoices/projects enabled)
function BusinessGuard({ comp }) {
  const modules = window.__APP_SETTINGS?.modules || {};
  const hasAnyEnabled = modules.estimates !== false || modules.orders !== false || modules.invoices !== false || modules.projects !== false;
  if (!hasAnyEnabled) return <Navigate to="/dashboard" replace />;
  return comp;
}

// Special guard for Purchases module (needs at least one of vendors/purchaseorders/externalquotes/purchases enabled)
function PurchasesGuard({ comp }) {
  const modules = window.__APP_SETTINGS?.modules || {};
  const hasAnyEnabled = modules.vendors !== false || modules.purchaseorders !== false || modules.externalquotes !== false || modules.purchases !== false;
  if (!hasAnyEnabled) return <Navigate to="/dashboard" replace />;
  return comp;
}
