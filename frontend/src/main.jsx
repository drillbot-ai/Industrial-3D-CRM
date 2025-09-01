import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css"; // estilos
import "./dashboard-global.css"; // estilos críticos de Dashboard/Gantt globales
import "./hoverPreview.js"; // hover image preview global
import "./clickPreview.js"; // click enlarge preview global
import "./applyTheme.js"; // dynamic theme application

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
