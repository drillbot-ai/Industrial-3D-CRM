import React, { useMemo, useRef, useState } from "react";

/**
 * Props:
 *  - tasks: [{ id, number, client, title, startDate: Date, endDate: Date, progress: 0..100 }]
 *  - onChangeTask: async (patch: { id, startDate?, endDate?, progress? }) => void
 */
export default function WorkOrdersGantt({ tasks = [], onChangeTask }) {
  const [zoom, setZoom] = useState(1); // 1 = base (~18 px/día)
  const [local, setLocal] = useState(tasks);
  const [drag, setDrag] = useState(null); // { type: 'start'|'end'|'progress', id, anchorX }
  const wrapRef = useRef(null);

  // Normaliza fechas (si vienen como string) y sincroniza al cambiar "tasks"
  React.useEffect(() => {
    const norm = (tasks||[]).map(t=>{
      const toDate = (d, fallback) => {
        if(!d) return fallback;
        const dt = d instanceof Date ? d : new Date(d);
        return isNaN(dt) ? fallback : dt;
      };
      const start = toDate(t.startDate, new Date());
      const end = toDate(t.endDate, new Date(+start + 7*86400000));
      return { ...t, startDate:start, endDate:end };
    });
    setLocal(norm);
  }, [tasks]);

  // Rango de fechas
  const { minDate, maxDate } = useMemo(() => {
    if (!local.length) {
      const now = new Date();
      return { minDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7),
               maxDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 35) };
    }
    const validStarts = local.map(t=> +t.startDate).filter(v=> !isNaN(v));
    const validEnds = local.map(t=> +t.endDate).filter(v=> !isNaN(v));
    if(!validStarts.length || !validEnds.length){
      const now = new Date();
      return { minDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()-7),
               maxDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()+35)};
    }
    const min = new Date(Math.min(...validStarts));
    const max = new Date(Math.max(...validEnds));
    return {
      minDate: new Date(min.getFullYear(), min.getMonth(), min.getDate() - 4),
      maxDate: new Date(max.getFullYear(), max.getMonth(), max.getDate() + 7)
    };
  }, [local]);

  // escala tiempo <-> x
  const dayMs = 86400000;
  const basePxPerDay = 18;
  const pxPerDay = basePxPerDay * zoom;
  const totalDays = Math.max(1, Math.ceil((+maxDate - +minDate) / dayMs));
  const width = Math.max(800, Math.round(totalDays * pxPerDay));
  const rowH = 36;
  const laneGap = 10;
  const height = local.length * (rowH + laneGap) + 60;

  const xFromDate = (d) => ((+d - +minDate) / dayMs) * pxPerDay;
  const dateFromX = (x) => new Date(+minDate + (x / pxPerDay) * dayMs);

  // color hash
  const colorFor = (key) => {
    const s = String(key || "");
    let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    const hue = h % 360;
    return `hsl(${hue}deg 55% 52%)`;
  };

  const onMouseDownHandle = (e, id, type) => {
    e.stopPropagation();
    const svg = e.currentTarget.ownerSVGElement;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    const { x } = pt.matrixTransform(ctm.inverse());
    setDrag({ type, id, anchorX: x });
  };

  const onMouseMove = (e) => {
    if (!drag) return;
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    const { x } = pt.matrixTransform(ctm.inverse());
    const deltaX = x - drag.anchorX;

    setLocal(prev => prev.map(t => {
      if (t.id !== drag.id) return t;
      if (drag.type === "progress") {
        const totalPx = Math.max(1, xFromDate(t.endDate) - xFromDate(t.startDate));
        const rel = Math.max(0, Math.min(1, (x - xFromDate(t.startDate)) / totalPx));
        return { ...t, progress: Math.round(rel * 100) };
      }
      const deltaDays = Math.round(deltaX / pxPerDay);
      if (deltaDays === 0) return t;
      if (drag.type === "start") {
        const newStart = new Date(+t.startDate + deltaDays * dayMs);
        if (newStart >= t.endDate) return t;
        return { ...t, startDate: newStart };
      } else {
        const newEnd = new Date(+t.endDate + deltaDays * dayMs);
        if (newEnd <= t.startDate) return t;
        return { ...t, endDate: newEnd };
      }
    }));
    setDrag(d => ({ ...d, anchorX: x }));
  };

  const onMouseUp = async () => {
    if (!drag) return;
    const changed = local.find(t => t.id === drag.id);
    setDrag(null);
    if (!changed) return;
    if (typeof onChangeTask === "function") {
      try {
        await onChangeTask({
          id: changed.id,
          startDate: changed.startDate,
          endDate: changed.endDate,
          progress: changed.progress
        });
      } catch { /* noop */ }
    }
  };

  const dayTicks = Array.from({ length: totalDays + 1 }, (_, i) => new Date(+minDate + i * dayMs));
  const monthLabels = [];
  for (let i = 0; i < dayTicks.length; i++) {
    const dt = dayTicks[i];
    if (dt.getDate() === 1 || i === 0) monthLabels.push({ x: xFromDate(dt), label: dt.toLocaleString("en", { month: "short" }), year: dt.getFullYear() });
  }

  return (
    <div className="gantt-wrap" ref={wrapRef}>
      <div className="gantt-toolbar">
        <div className="gantt-legend">
          <span className="legend-box" style={{ background: 'var(--accent,#111827)', border:'1px solid #e5e7eb' }} /> Progress
          <span className="legend-box" style={{ background:'#A7F3D0', border:'1px solid #059669' }} /> Drag edges to resize
          <span className="legend-box" style={{ background:'#D1FAE5', border:'1px solid #6ee7b7' }} /> Drag inside to set %
        </div>
        <div className="gantt-controls">
          <label>Zoom</label>
          <input type="range" min={0.6} max={2.2} step={0.1} value={zoom} onChange={e => setZoom(Number(e.target.value))} />
        </div>
      </div>

      <div className="gantt-scroller">
        <svg
          width={width}
          height={height}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
        >
          {/* Cabecera meses */}
          <g transform="translate(160,0)">
            {monthLabels.map((m, i) => (
              <g key={i}>
                <text x={m.x + 8} y={16} className="gantt-month">{m.label} {m.year}</text>
              </g>
            ))}
          </g>

          {/* Columnas de días */}
          <g transform="translate(160,24)">
            {dayTicks.map((d, i) => (
              <g key={i}>
                <line x1={xFromDate(d)} y1={0} x2={xFromDate(d)} y2={height} className="gantt-dayline" />
                {(d.getDay() === 1) && <text x={xFromDate(d) + 4} y={12} className="gantt-daylabel">{d.getDate()}</text>}
              </g>
            ))}
          </g>

          {/* Lanes + labels */}
          {local.map((t, idx) => {
            try {
            const y = 40 + idx * (rowH + laneGap);
            const x = 160 + xFromDate(t.startDate);
            const w = Math.max(8, xFromDate(t.endDate) - xFromDate(t.startDate));
            const barColor = colorFor(t.number || t.client || t.id);
            const progressW = Math.round(w * Math.max(0, Math.min(1, (t.progress || 0) / 100)));

            return (
              <g key={t.id}>
                {/* label */}
                <text x={8} y={y + 20} className="gantt-label">
                  {t.number ? `${t.number}` : `WO-${t.id}`} · {t.client || t.title || ""}
                </text>

                {/* lane bg */}
                <rect x={160} y={y - 8} width={width - 160} height={rowH} className="gantt-lane" />

                {/* bar */}
                <rect x={x} y={y} rx={6} ry={6} width={w} height={16} fill={barColor} opacity="0.9" />

                {/* progress fill */}
                <rect x={x} y={y} rx={6} ry={6} width={progressW} height={16} className="gantt-progress" />

                {/* progress draggable thumb */}
                <rect
                  x={x + progressW - 5} y={y - 2}
                  width={10} height={20}
                  className="gantt-progress-thumb"
                  onMouseDown={(e) => onMouseDownHandle(e, t.id, "progress")}
                />

                {/* start handle */}
                <rect
                  x={x - 4} y={y - 2}
                  width={6} height={20}
                  className="gantt-handle"
                  onMouseDown={(e) => onMouseDownHandle(e, t.id, "start")}
                />

                {/* end handle */}
                <rect
                  x={x + w - 2} y={y - 2}
                  width={6} height={20}
                  className="gantt-handle"
                  onMouseDown={(e) => onMouseDownHandle(e, t.id, "end")}
                />

                {/* tooltip simple */}
                <text x={x} y={y - 6} className="gantt-tip">
                  {fmt(t.startDate)} → {fmt(t.endDate)} · {t.progress || 0}%
                </text>
              </g>
            );
            } catch(err){
              return <text key={t.id||idx} x={4} y={40 + idx * (rowH + laneGap)} fill="#dc2626" fontSize={10}>Task error</text>;
            }
          })}
        </svg>
      </div>
    </div>
  );
}

function fmt(d) { try { return new Date(d).toISOString().slice(0, 10); } catch { return ""; } }
