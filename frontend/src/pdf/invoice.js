import { jsPDF } from "jspdf";

export function invoicePDF(inv, settings = {}) {
  const brand = settings.brand?.name || "LUNVYR Lighting";
  const color = settings.brand?.color || "#B2956D";
  const taxPct = settings.tax || 0.08875;

  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = 612, M = 40;
  const line = (y) => doc.line(M, y, W - M, y);

  doc.setFillColor(color); doc.rect(0, 0, W, 70, "F");
  doc.setTextColor("#fff"); doc.setFont("helvetica", "bold"); doc.setFontSize(22);
  doc.text(brand, M, 45);
  doc.setTextColor("#000"); doc.setFontSize(18); doc.text("INVOICE", W - M - 120, 45);

  let y = 100;
  doc.setFontSize(12); doc.setFont("helvetica", "bold");
  doc.text(`Invoice: ${inv.number || "-"}`, M, y); y += 16;
  doc.setFont("helvetica", "normal");
  doc.text(`Date: ${inv.date || "-"}`, M, y); y += 16;
  doc.text(`Client: ${inv.clientName || "-"}`, M, y); y += 24;

  doc.setFont("helvetica", "bold"); doc.text("Items", M, y); y += 10; line(y); y += 12;

  const row = (desc, qty, price, total) => {
    doc.text(String(desc || "-").slice(0, 80), M, y);
    doc.text(String(qty || 0), W - M - 220, y, { align: "right" });
    doc.text("$" + Number(price || 0).toFixed(2), W - M - 150, y, { align: "right" });
    doc.text("$" + Number(total || 0).toFixed(2), W - M - 40, y, { align: "right" });
    y += 22; if (y > 700) { doc.addPage(); y = 80; }
  };

  (inv.items || []).forEach(it => {
    const t = Number(it.qty || 0) * Number(it.price || 0);
    // Build description with all attributes
    const sp = it.specsSnapshot || {};
    const dims = sp.dimensions || {};
    let desc = it.description || "";
    const tech = [];
    if (sp.material) tech.push(`Material: ${sp.material}`);
    if (sp.finish) tech.push(`Finish: ${sp.finish}`);
    if (sp.voltage) tech.push(`Voltage: ${sp.voltage}`);
    if (sp.wattage) tech.push(`Wattage: ${sp.wattage}`);
    if (sp.socket) tech.push(`Socket type: ${sp.socket}`);
    if (sp.sockets) tech.push(`Sockets qty: ${sp.sockets}`);
    if (dims.width) tech.push(`Width: ${dims.width}`);
    if (dims.height) tech.push(`Height: ${dims.height}`);
    if (dims.depth) tech.push(`Depth: ${dims.depth}`);
    if (dims.unit) tech.push(`Unit: ${dims.unit}`);
    if (sp.categoria) tech.push(`Category: ${sp.categoria}`);
    if (sp.rated) tech.push(`Rated: ${sp.rated}`);
    if (sp.ulListed) tech.push(`UL Listed: ${sp.ulListed}`);
    if (sp.ulConsecutiveNumber) tech.push(`UL Consecutive Number: ${sp.ulConsecutiveNumber}`);
    if (tech.length) desc += "\n" + tech.join(" · ");
    row(desc, it.qty, it.price, t);
  });

  y += 6; line(y); y += 16;

  const sub = (inv.items || []).reduce((s, i) => s + Number(i.qty || 0) * Number(i.price || 0), 0);
  const tax = (inv.tax ? taxPct : 0) * sub;
  const total = sub + tax;

  const rightText = (label, val) => {
    doc.text(label, W - M - 150, y);
    doc.text("$" + val.toFixed(2), W - M - 40, y, { align: "right" });
    y += 18;
  };

  doc.setFont("helvetica", "bold");
  rightText("Subtotal", sub);
  if (inv.tax) rightText("Tax", tax);
  doc.setFont("helvetica", "bold"); doc.setFontSize(14);
  doc.text("TOTAL", W - M - 150, y);
  doc.text("$" + total.toFixed(2), W - M - 40, y, { align: "right" }); y += 26;

  doc.setFontSize(10); doc.setTextColor("#444");
  doc.text("Terms: Net 15. Please make checks payable to LUNVYR.", M, y); y += 14;
  doc.text("Thank you for your business.", M, y);

  doc.output("dataurlnewwindow");
}
