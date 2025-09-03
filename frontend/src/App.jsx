import React, { Suspense } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { NavLink, Routes, Route, Navigate } from "react-router-dom";

// Descubre de forma segura qué páginas existen en ./pages
const modules = import.meta.glob("./pages/**/*.jsx");

// Stub elegante cuando una página no existe
function ComingSoon({ title = "Page" }) {
  return (
    <div style={{ padding: 24 }}>
      <h2 style={{ marginBottom: 8 }}>{title}</h2>
      <p>
        Esta sección aún no está disponible en este proyecto (no hay archivo en <code>src/pages/</code>).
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
          {enabled('dashboard') && <NavItem to="/dashboard">Dashboard</NavItem>}
          {enabled('clients') && <NavItem to="/clients">Clients</NavItem>}
          {enabled('contacts') && <NavItem to="/contacts">Contacts</NavItem>}
          {enabled('vendors') && <NavItem to="/vendors">Vendors</NavItem>}
          {enabled('components') && <NavItem to="/components">Components</NavItem>}
            {enabled('products') && <NavItem to="/products">Products</NavItem>}
          {enabled('inventory') && <NavItem to="/inventory">Inventory</NavItem>}
          {enabled('estimates') && <NavItem to="/estimates">Estimates</NavItem>}
          {enabled('orders') && <NavItem to="/orders">Orders</NavItem>}
          {enabled('purchaseorders') && <NavItem to="/purchaseorders">Purchase Orders</NavItem>}
          {enabled('invoices') && <NavItem to="/invoices">Invoices</NavItem>}
          {enabled('ulservice') && <NavItem to="/ulservice">UL Service</NavItem>}
          {enabled('projects') && <NavItem to="/projects">Projects</NavItem>}
          {enabled('externalquotes') && <NavItem to="/externalquotes">External Quotes</NavItem>}
          {enabled('purchases') && <NavItem to="/purchases">Purchases</NavItem>}
          {enabled('accounting') && <NavItem to="/accounting">Accounting</NavItem>}
          {enabled('receivedpickup') && <NavItem to="/receivedpickup">Received/Pickup</NavItem>}
          {enabled('samples') && <NavItem to="/samples">Samples</NavItem>}
          {enabled('settings') && <NavItem to="/settings">Settings</NavItem>}
        </nav>
      </aside>
      <main style={{ padding: 16 }}>{children}</main>
    </div>
  );
}

export default function App() {
  // IMPORTANTÍSIMO: aquí NO metemos otro <BrowserRouter>. Ya lo hace main.jsx.
  return (
    <Layout>
      <ErrorBoundary>
        <Suspense fallback={<div style={{ padding: 24 }}>Cargando…</div>}>
          <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Guard mod="dashboard" comp={<PAGES.Dashboard />} />} />
          <Route path="/clients/*" element={<Guard mod="clients" comp={<PAGES.Clients />} />} />
          <Route path="/contacts" element={<Guard mod="contacts" comp={<PAGES.Contacts />} />} />
          <Route path="/components" element={<Guard mod="components" comp={<PAGES.Components />} />} />
          <Route path="/products" element={<Guard mod="products" comp={<PAGES.Products />} />} />
          <Route path="/inventory" element={<Guard mod="inventory" comp={<PAGES.Inventory />} />} />
          <Route path="/estimates" element={<Guard mod="estimates" comp={<PAGES.Estimates />} />} />
          <Route path="/orders" element={<Guard mod="orders" comp={<PAGES.Orders />} />} />
          <Route path="/invoices" element={<Guard mod="invoices" comp={<PAGES.Invoices />} />} />
          <Route path="/projects" element={<Guard mod="projects" comp={<PAGES.Projects />} />} />
          <Route path="/externalquotes" element={<Guard mod="externalquotes" comp={<PAGES.ExternalQuotes />} />} />
          <Route path="/purchases" element={<Guard mod="purchases" comp={<PAGES.Purchases />} />} />
          <Route path="/purchaseorders" element={<Guard mod="purchaseorders" comp={<PAGES.PurchaseOrders />} />} />
          <Route path="/vendors" element={<Guard mod="vendors" comp={<PAGES.Vendors />} />} />
          <Route path="/accounting" element={<Guard mod="accounting" comp={<PAGES.Accounting />} />} />
          <Route path="/settings" element={<Guard mod="settings" comp={<PAGES.Settings />} />} />
          <Route path="/samples" element={<Guard mod="samples" comp={<PAGES.Samples />} />} />
          <Route path="/ulservice" element={<Guard mod="ulservice" comp={<PAGES.ULService />} />} />
          <Route path="/receivedpickup" element={<Guard mod="receivedpickup" comp={<PAGES.ReceivedPickup />} />} />
          <Route path="/clientdashboard/:id" element={<Guard mod="clients" comp={React.createElement(lazyPage("ClientDashboard.jsx", "Client Dashboard"))} />} />
          <Route path="*" element={<div style={{ padding: 24 }}>Página no encontrada</div>} />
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
