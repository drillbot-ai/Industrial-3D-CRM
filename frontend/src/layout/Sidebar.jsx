import React from 'react'
import { NavLink } from 'react-router-dom'

export default function Sidebar(){
  const [brand, setBrand] = React.useState("");
  React.useEffect(() => {
    import("../api").then(({ api }) => {
      api.getSettings().then(s => setBrand(s?.company || "LUNVYR"));
    });
    const h = () => {
      import("../api").then(({ api }) => api.getSettings().then(s => setBrand(s?.company || "LUNVYR")));
    };
    window.addEventListener('settings:changed', h);
    return () => window.removeEventListener('settings:changed', h);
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
  <Item to="/">Dashboard</Item>
  <Item to="/clients">Clients</Item>
  <Item to="/contacts">Contacts</Item>
  <Item to="/estimates">Estimates</Item>
  <Item to="/orders">Orders</Item>
  <Item to="/invoices">Invoices</Item>
  <Item to="/accounting">Accounting</Item>
  <Item to="/inventory">Inventory</Item>
  <Item to="/components">Components</Item>
  <Item to="/products">Products</Item>
  <Item to="/projects">Projects</Item>
  <Item to="/ulservice">UL Service</Item>
  <Item to="/files">Files</Item>
  <Item to="/settings">Settings</Item>
      </nav>
    </aside>
  );
}
