import React from 'react'
import { NavLink } from 'react-router-dom'

export default function Sidebar(){
  const [brand, setBrand] = React.useState(()=> (window.__APP_SETTINGS?.company) || "");
  React.useEffect(() => {
  // Expose imperative setter so other modules (Settings) can force update immediately
  window.__forceSidebarBrand = (name) => setBrand(name || "LUNVYR");
    // If global cached settings present use immediately else fetch
    if (window.__APP_SETTINGS?.company) {
      setBrand(window.__APP_SETTINGS.company || "LUNVYR");
    } else {
      import("../api").then(({ api }) => {
        api.getSettings().then(s => { window.__APP_SETTINGS = s; setBrand(s?.company || "LUNVYR"); });
      });
    }
    const h = (ev) => {
      const settings = ev?.detail?.settings;
      if (settings) {
        setBrand(settings.company || settings.legalName || "LUNVYR");
      } else {
        import("../api").then(({ api }) => api.getSettings().then(s => setBrand(s?.company || "LUNVYR")));
      }
    };
    window.addEventListener('settings:changed', h);
  const tick = () => { if(window.__APP_SETTINGS?.company) setBrand(window.__APP_SETTINGS.company); };
  window.addEventListener('settings:changed:tick', tick);
    // Polling fallback (in case events are lost due to module boundary) - very light
    const poll = setInterval(() => {
      const current = window.__APP_SETTINGS?.company;
      if (current && current !== brand) setBrand(current);
    }, 1000);
    return () => { window.removeEventListener('settings:changed', h); window.removeEventListener('settings:changed:tick', tick); clearInterval(poll); };
  }, []);
  const Item = ({to,children})=>(
    <NavLink to={to} className={({isActive})=> 'navitem'+(isActive?' active':'')}>
      {children}
    </NavLink>
  );
  return (
    <aside className="sidebar">
      <div className="brand">{brand} <span style={{fontSize:12,opacity:.8}}>CRM</span></div>
      <nav className="nav" style={{display:'grid',gap:4}}>
  {(() => { const m=(window.__APP_SETTINGS?.modules)||{}; return [
    m.dashboard && <Item key="dash" to="/">Dashboard</Item>,
    m.clients && <Item key="clients" to="/clients">Clients</Item>,
    m.contacts && <Item key="contacts" to="/contacts">Contacts</Item>,
    m.components && <Item key="components" to="/components">Components</Item>,
    m.products && <Item key="products" to="/products">Products</Item>,
    m.inventory && <Item key="inventory" to="/inventory">Inventory</Item>,
    m.estimates && <Item key="estimates" to="/estimates">Estimates</Item>,
    m.orders && <Item key="orders" to="/orders">Orders</Item>,
    m.invoices && <Item key="invoices" to="/invoices">Invoices</Item>,
    m.projects && <Item key="projects" to="/projects">Projects</Item>,
    m.purchases && <Item key="purchases" to="/purchases">Purchases</Item>,
    m.ulservice && <Item key="ulservice" to="/ulservice">UL Service</Item>,
    m.accounting && <Item key="accounting" to="/accounting">Accounting</Item>,
  m.receivedpickup && <Item key="receivedpickup" to="/receivedpickup">Received/Pickup</Item>,
    m.files && <Item key="files" to="/files">Files</Item>,
    m.settings !== false && <Item key="settings" to="/settings">Settings</Item>
  ].filter(Boolean); })()}
      </nav>
    </aside>
  );
}
