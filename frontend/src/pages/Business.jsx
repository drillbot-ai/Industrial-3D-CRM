import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./estimates.css"; // reutilizamos estilos base

// Import all the individual components
import Estimates from "./Estimates.jsx";
import Orders from "./Orders.jsx";
import Invoices from "./Invoices.jsx";
import Projects from "./Projects.jsx";

export default function Business() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Extract tab from URL hash or default to 'estimates'
  const currentTab = location.hash.replace('#', '') || 'estimates';
  
  // Tab navigation
  function setTab(tab) {
    navigate(`#${tab}`, { replace: true });
  }

  // Get tab configurations
  const tabs = [
    { key: 'estimates', label: 'Estimates', component: Estimates },
    { key: 'orders', label: 'Orders', component: Orders },
    { key: 'invoices', label: 'Invoices', component: Invoices },
    { key: 'projects', label: 'Projects', component: Projects }
  ];

  const currentTabConfig = tabs.find(tab => tab.key === currentTab) || tabs[0];
  const TabComponent = currentTabConfig.component;

  return (
    <div className="page">
      <div className="page-header">
        <h1>💼 Business</h1>
        <p style={{ margin: 0, opacity: 0.7, fontSize: 14 }}>
          Manage estimates, orders, invoices, and projects
        </p>
      </div>

      {/* Tab Navigation */}
      <div style={{ marginBottom: 24 }}>
        <div className="tab-nav">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setTab(tab.key)}
              className={`tab-button ${currentTab === tab.key ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Area - Render the selected tab component with custom styling */}
      <div 
        className="business-tab-content"
        style={{
          // Hide the nested page headers to avoid duplication
          '& .page-header': { display: 'none' },
          '& .page': { padding: 0 }
        }}
      >
        <TabComponent />
      </div>
    </div>
  );
}