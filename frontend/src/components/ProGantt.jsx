import React from "react";
import "../pro-gantt.css";

export default function ProGantt({
  tasks = [],
  onChangeTask,
  onClickTask, // optional callback when clicking a task bar
  colorMode = "status",
  zoom = 1,
  className = ""
}) {
  const [local, setLocal] = React.useState(tasks);
  const [drag, setDrag] = React.useState(null);
  const wrapRef = React.useRef(null);
  const [maxW, setMaxW] = React.useState(null); // ancho disponible del contenedor
  React.useEffect(()=>{
    if(!wrapRef.current) return;
    const ro = new ResizeObserver(()=>{
      const cw = wrapRef.current.clientWidth;
      setMaxW(cw);
    });
    ro.observe(wrapRef.current);
    return ()=> ro.disconnect();
  },[]);
  React.useEffect(() => setLocal(tasks), [tasks]);

  const dayMs = 86400000;
  const pxPerDay = 20 * zoom;
  const leftCol = 280;

  const minDate = React.useMemo(() => {
    if (!local.length) return new Date();
    const m = Math.min(
      ...local.map((t) => +new Date(t.startDate || Date.now()))
    );
    return new Date(m - 4 * dayMs);
  }, [local]);
  const maxDate = React.useMemo(() => {
    if (!local.length) return new Date(Date.now() + 30 * dayMs);
    const m = Math.max(...local.map((t) => +new Date(t.endDate || Date.now())));
    return new Date(m + 14 * dayMs);
  }, [local]);

  const totalDays = Math.max(1, Math.ceil((+maxDate - +minDate) / dayMs));
  const naturalWidth = Math.round(totalDays * pxPerDay) + leftCol + 40;
  const width = naturalWidth; // mantenemos svg ancho natural; el scroller se encarga
  const rowH = 36,
    laneGap = 8;
  const height = local.length * (rowH + laneGap) + 72;

  const dateToX = (d) =>
    leftCol + ((+new Date(d) - +minDate) / dayMs) * pxPerDay;
  const xToDate = (x) =>
    new Date(+minDate + Math.round((x - leftCol) / pxPerDay) * dayMs);
  const todayX = dateToX(new Date());

  const colorByStatus = (s) => {
    switch (s) {
      case "Pending":
        return "#9CA3AF";
      case "In Progress":
        return "#2563EB";
      case "On Hold":
        return "#D97706";
      case "Blocked":
        return "#DC2626";
      case "Done":
        return "#059669";
      default:
        return "#6B7280";
    }
  };
  const colorByClient = (c) => {
    const s = String(c || "X");
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return `hsl(${h % 360} 60% 50%)`;
  };
  const barColor = (t) =>
    colorMode === "client" ? colorByClient(t.client) : colorByStatus(t.status);

  const startDrag = (e, id, mode) => {
    e.preventDefault();
    const svg = e.currentTarget.ownerSVGElement || e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const { x } = pt.matrixTransform(svg.getScreenCTM().inverse());
    setDrag({ id, mode, originX: x });
    window.addEventListener("mousemove", onDrag);
    window.addEventListener("mouseup", endDrag);
  };

  const onDrag = (e) => {
    if (!drag) return;
    const svg = document.getElementById("pro-gantt-svg");
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const { x } = pt.matrixTransform(svg.getScreenCTM().inverse());

    const step = e.shiftKey ? 7 : 1;
    const daysDelta = Math.round((x - drag.originX) / pxPerDay / step) * step;

    setLocal((prev) =>
      prev.map((t) => {
        if (t.id !== drag.id) return t;
        const s = new Date(t.startDate),
          en = new Date(t.endDate);
        if (drag.mode === "move") {
          return {
            ...t,
            startDate: new Date(+s + daysDelta * dayMs),
            endDate: new Date(+en + daysDelta * dayMs),
          };
        } else if (drag.mode === "start") {
          const ns = new Date(+s + daysDelta * dayMs);
          if (ns >= en) return t;
          return { ...t, startDate: ns };
        } else if (drag.mode === "end") {
          const ne = new Date(+en + daysDelta * dayMs);
          if (ne <= s) return t;
          return { ...t, endDate: ne };
        } else if (drag.mode === "progress") {
          const totalPx = Math.max(1, dateToX(en) - dateToX(s));
            const insideX = Math.max(dateToX(s), Math.min(x, dateToX(en)));
            const rel = (insideX - dateToX(s)) / totalPx;
            return { ...t, progress: Math.round(rel * 100) };
        }
        return t;
      })
    );
  };

  const endDrag = async () => {
    const d = drag;
    setDrag(null);
    window.removeEventListener("mousemove", onDrag);
    window.removeEventListener("mouseup", endDrag);
    if (!d) return;
    const changed = local.find((t) => t.id === d.id);
    if (changed && typeof onChangeTask === "function") {
      await onChangeTask({
        id: changed.id,
        startDate: changed.startDate,
        endDate: changed.endDate,
        progress: changed.progress,
      }).catch(() => {});
    }
  };

  const days = Array.from(
    { length: totalDays + 1 },
    (_, i) => new Date(+minDate + i * dayMs)
  );
  const months = [];
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (d.getDate() === 1 || i === 0)
      months.push({
        x: dateToX(d),
        label: d.toLocaleString("en", { month: "short" }),
        year: d.getFullYear(),
      });
  }

  return (
    <div ref={wrapRef} className={`gantt-pro ${className}`.trim()}>
      <div className="gantt-pro-scroller" style={{maxWidth:'100%', overflowX:'auto'}}>
        <svg id="pro-gantt-svg" width={width} height={height} style={{display:'block'}}>
          <rect x="0" y="0" width={leftCol} height={height} fill="#fff" />
          <line x1={leftCol} y1="0" x2={leftCol} y2={height} stroke="#e5e7eb" />
          <g transform="translate(0,8)">
            {months.map((m, i) => (
              <text key={i} x={m.x + 8} y={12} className="g-month">
                {m.label} {m.year}
              </text>
            ))}
          </g>
          <g transform="translate(0,28)">
            {days.map((d, i) => (
              <g key={i}>
                <line
                  x1={dateToX(d)}
                  y1={0}
                  x2={dateToX(d)}
                  y2={height}
                  className="g-dayline"
                />
                {d.getDay() === 1 && (
                  <text x={dateToX(d) + 3} y={10} className="g-day">
                    {d.getDate()}
                  </text>
                )}
              </g>
            ))}
          </g>
          <line
            x1={dateToX(new Date())}
            y1={24}
            x2={dateToX(new Date())}
            y2={height}
            stroke="#111827"
            strokeDasharray="3 4"
            opacity="0.3"
          />
          {local.map((t, idx) => {
            const y = 56 + idx * (36 + 8);
            const x1 = dateToX(t.startDate),
              x2 = dateToX(t.endDate);
            const w = Math.max(10, x2 - x1);
            const color = barColor(t);
            const progW = Math.round(
              w * Math.max(0, Math.min(1, (t.progress || 0) / 100))
            );
            return (
              <g key={t.id}>
                <text x={12} y={y + 6} className="g-meta g-num">
                  {t.number || `WO-${t.id}`}
                </text>
                <text x={12} y={y + 22} className="g-meta g-title">
                  {t.title || ""}
                </text>
                <text x={140} y={y + 6} className="g-meta g-client">
                  {t.client || ""}
                </text>
                <rect
                  x={leftCol}
                  y={y - 12}
                  width={width - leftCol}
                  height={36}
                  fill="#fbfbfc"
                />
                <rect
                  x={x1}
                  y={y}
                  width={w}
                  height={16}
                  rx={8}
                  ry={8}
                  fill={color}
                  opacity="0.9"
                  style={{ cursor: 'grab' }}
                  onMouseDown={(e) => startDrag(e, t.id, "move")}
                  onClick={() => {
                    if (typeof onClickTask === 'function') onClickTask(t);
                  }}
                />
                <rect
                  x={x1}
                  y={y}
                  width={progW}
                  height={16}
                  rx={8}
                  ry={8}
                  fill="#000"
                  opacity="0.18"
                  onMouseDown={(e) => startDrag(e, t.id, "progress")}
                />
                <rect
                  x={x1 + progW - 5}
                  y={y - 2}
                  width={10}
                  height={20}
                  fill="#111827"
                  opacity="0.25"
                  cursor="ew-resize"
                  onMouseDown={(e) => startDrag(e, t.id, "progress")}
                />
                <rect
                  x={x1 - 4}
                  y={y - 2}
                  width={6}
                  height={20}
                  fill="#10B981"
                  opacity="0.6"
                  cursor="ew-resize"
                  onMouseDown={(e) => startDrag(e, t.id, "start")}
                />
                <rect
                  x={x2 - 2}
                  y={y - 2}
                  width={6}
                  height={20}
                  fill="#10B981"
                  opacity="0.6"
                  cursor="ew-resize"
                  onMouseDown={(e) => startDrag(e, t.id, "end")}
                />
                <text x={x1} y={y - 6} className="g-tip">
                  {fmt(t.startDate)} → {fmt(t.endDate)} · {t.progress || 0}% · {" "}
                  {t.status}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
function fmt(d) {
  return new Date(d).toISOString().slice(0, 10);
}
