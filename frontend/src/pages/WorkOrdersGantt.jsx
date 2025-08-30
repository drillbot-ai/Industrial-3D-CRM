
import React, { useEffect, useRef, useState } from "react";
import { FrappeGantt } from "frappe-gantt-react";
import { api } from "../api";
import EstimateModal from "./EstimateModal";

const statusOptions = [
  "metal fabrication",
  "finishing",
  "assembly",
  "wiring",
  "packed",
  "ready to ship"
];

export default function WorkOrdersGantt() {
  const ganttRef = useRef();
  const ganttInstance = useRef();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalEstimateId, setModalEstimateId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  useEffect(() => {
    api.dashboard().then((data) => {
      // Filtrar solo work orders (excluir pick up orders)
  // El backend no envía 'type', pero sí el título y el estimateId
  // Filtrar solo los que existen en orders.json con type "Work Order"
  const workOrders = (data.tasks || []).filter(t => String(t.number || "").startsWith("WO-"));
      const ganttTasks = workOrders.map(t => ({
        id: t.id,
        name: `${t.estimate} - ${t.client}`,
        start: t.startDate?.slice(0,10),
        end: t.endDate?.slice(0,10),
        progress: t.progress ?? 0,
        custom_class: t.status?.replace(/\s/g, "-").toLowerCase(),
        status: t.status,
        estimate: t.estimate,
        client: t.client,
        link: t.link ? t.link : `/estimates/${t.estimate}`
      }));
      setTasks(ganttTasks);
      setLoading(false);
    });
  }, []);


  useEffect(() => {
    window.updateStatus = async (id, value) => {
      try {
        await api.updOrder(id, { status: value });
        setTasks(tasks => tasks.map(t => t.id === id ? { ...t, status: value } : t));
      } catch (e) {
        alert("Error al actualizar el status: " + e.message);
      }
    };
    window.updateProgress = async (id, value) => {
      try {
        const progress = Math.max(0, Math.min(100, Number(value)));
        await api.updOrder(id, { progress });
        setTasks(tasks => tasks.map(t => t.id === id ? { ...t, progress } : t));
      } catch (e) {
        alert("Error al actualizar el progreso: " + e.message);
      }
    };
    window.openEstimateModal = (estimateId) => {
      setModalEstimateId(estimateId);
      setModalOpen(true);
    };
    return () => { delete window.updateStatus; delete window.updateProgress; delete window.openEstimateModal; };
  }, [tasks]);

  if (loading) return <div className="card">Cargando Gantt…</div>;

  // Sidebar width (default 220px), dashboard padding (default 32px)
  // Subtract a bit more (e.g. 40px extra) to ensure no overflow
  const ganttMaxWidth = `calc(100vw - 420px)`;
  return (
    <div style={{ width: "100%", maxWidth: "100vw", overflowX: "hidden" }}>
      <h2>Work Orders Gantt</h2>
      {tasks.length === 0 ? (
        <div className="card" style={{ margin: "32px auto", textAlign: "center" }}>
          No hay órdenes de trabajo para mostrar.
        </div>
      ) : (
        <div style={{ width: "100%", maxWidth: ganttMaxWidth, overflowX: "auto" }}>
          <FrappeGantt
            tasks={tasks}
            viewMode="Week"
            onClick={task => {
              window.openEstimateModal(task.estimate);
            }}
            customPopupHtml={task => `
              <div style='padding:12px;'>
                <strong><a href='#' onclick='window.openEstimateModal("${task.estimate}");return false;'>${task.estimate}</a></strong><br/>
                Cliente: ${task.client}<br/>
                Status: <select onchange='window.updateStatus("${task.id}", this.value)'>
                  ${statusOptions.map(s => `<option value='${s}' ${s === task.status ? "selected" : ""}>${s}</option>`).join("")}
                </select><br/>
                Progreso: <input type='number' min='0' max='100' value='${task.progress}' style='width:60px' onchange='window.updateProgress && window.updateProgress("${task.id}", this.value)'/>%
              </div>
            `}
            style={{ width: "100%", minHeight: 400, maxWidth: ganttMaxWidth }}
          />
        </div>
      )}
      {modalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 9999, position: "fixed", top:0, left:0, width:"100vw", height:"100vh", background:"rgba(0,0,0,0.12)" }}>
          <div className="modal modal-wide" style={{ maxWidth: "950px", margin: "40px auto", background: "#fff", boxShadow: "0 8px 32px #0002" }}>
            <div className="modal-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 24px 0 24px" }}>
              <h2 className="title">Estimate Preview</h2>
              <button className="btn" onClick={() => setModalOpen(false)}>Close</button>
            </div>
            <div className="modal-body" style={{ maxHeight: "75vh", overflowY: "auto", padding: "0 24px 24px 24px" }}>
              <iframe
                title="Estimate Preview"
                src={`http://localhost:4000/api/estimates/${modalEstimateId}/html`}
                style={{ width: "900px", height: "700px", border: "none", borderRadius: "12px", background: "#fff" }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
