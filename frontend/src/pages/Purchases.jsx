import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./estimates.css"; // reutilizamos estilos base

// Import all the individual components
import Vendors from "./Vendors.jsx";
import PurchaseOrders from "./PurchaseOrders.jsx";
import ExternalQuotes from "./ExternalQuotes.jsx";
import PurchasesOld from "./PurchasesOld.jsx";

export default function Purchases() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Extract tab from URL hash or default to 'vendors'
  const currentTab = location.hash.replace('#', '') || 'vendors';
  
  // Tab navigation
  function setTab(tab) {
    navigate(`#${tab}`, { replace: true });
  }

  // Get tab configurations
  const tabs = [
    { key: 'vendors', label: 'Vendors', component: Vendors },
    { key: 'purchaseorders', label: 'Purchase Orders', component: PurchaseOrders },
    { key: 'externalquotes', label: 'External Quotes', component: ExternalQuotes },
    { key: 'invoices', label: 'Purchase Invoices', component: PurchasesOld }
  ];

  const currentTabConfig = tabs.find(tab => tab.key === currentTab) || tabs[0];
  const TabComponent = currentTabConfig.component;

  return (
    <div className="page">
      <div className="page-header">
        <h1>🛒 Purchases</h1>
        <p style={{ margin: 0, opacity: 0.7, fontSize: 14 }}>
          Manage vendors, purchase orders, external quotes, and purchase invoices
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
        className="purchases-tab-content"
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