import React, { Suspense } from "react";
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
  Settings: lazyPage("Settings.jsx", "Settings"),
  ULService: lazyPage("ULService.jsx", "UL Service"),
};

// Item del sidebar
const NavItem = ({ to, children }) => (
  <NavLink
    to={to}
    className={({ isActive }) => `navitem${isActive ? " active" : ""}`}
    style={{ display: "block", padding: "10px 14px", borderRadius: 10, textDecoration: "none", color: "inherit" }}
  >
    {children}
  </NavLink>
);

// Layout (usa las clases que ya estilaste en index.css)
function Layout({ children }) {
  const [brand, setBrand] = React.useState("");
  React.useEffect(() => {
    import("./api").then(({ api }) => {
      api.getSettings().then(s => setBrand(s?.company || "LUNVYR"));
    });
  }, []);
  return (
    <div className="app-layout" style={{ display: "grid", gridTemplateColumns: "240px 1fr", minHeight: "100vh" }}>
      <aside>
        <div className="brand">{brand} CRM</div>
        <nav className="nav" style={{ display: "grid", gap: 4 }}>
          <NavItem to="/dashboard">Dashboard</NavItem>
          <NavItem to="/clients">Clients</NavItem>
          <NavItem to="/contacts">Contacts</NavItem>
          <NavItem to="/components">Components</NavItem>
          <NavItem to="/products">Products</NavItem>
          <NavItem to="/inventory">Inventory</NavItem>
          <NavItem to="/estimates">Estimates</NavItem>
          <NavItem to="/orders">Orders</NavItem>
          <NavItem to="/invoices">Invoices</NavItem>
          <NavItem to="/projects">Projects</NavItem>
          <NavItem to="/ulservice">UL Service</NavItem>
          <NavItem to="/settings">Settings</NavItem>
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
      <Suspense fallback={<div style={{ padding: 24 }}>Cargando…</div>}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<PAGES.Dashboard />} />
          <Route path="/clients/*" element={<PAGES.Clients />} />
          <Route path="/contacts" element={<PAGES.Contacts />} />
          <Route path="/components" element={<PAGES.Components />} />
          <Route path="/products" element={<PAGES.Products />} />
          <Route path="/inventory" element={<PAGES.Inventory />} />
          <Route path="/estimates" element={<PAGES.Estimates />} />
          <Route path="/orders" element={<PAGES.Orders />} />
          <Route path="/invoices" element={<PAGES.Invoices />} />
          <Route path="/projects" element={<PAGES.Projects />} />
          <Route path="/settings" element={<PAGES.Settings />} />
          <Route path="/ulservice" element={<PAGES.ULService />} />
          <Route path="/clientdashboard/:id" element={React.createElement(lazyPage("ClientDashboard.jsx", "Client Dashboard"))} />
          <Route path="*" element={<div style={{ padding: 24 }}>Página no encontrada</div>} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
