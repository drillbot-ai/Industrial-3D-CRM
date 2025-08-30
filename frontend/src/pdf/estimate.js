// frontend/src/pdf/estimate.js
import { jsPDF } from "jspdf";

// util: dibuja texto con envoltura
function wrapText(doc, text, x, y, maxWidth, lineHeight) {
  const lines = doc.splitTextToSize(text || "", maxWidth);
  lines.forEach((line, i) => doc.text(line, x, y + i * lineHeight));
  return y + (lines.length - 1) * lineHeight;
}

export async function estimatePDF(estimate, settings = {}, client = {}) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const brand = settings?.brand || { name: "LUNVYR", color: "#111827" };

  // Header
  doc.setFontSize(18);
  doc.setTextColor(17, 24, 39);
  doc.text(brand.name || "LUNVYR", 40, 50);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Estimate # ${estimate.number}`, 40, 70);
  doc.text(`Date: ${estimate.date}`, 40, 85);

  const lt = estimate.leadTime?.window;
  if (lt?.start && lt?.end) {
    doc.text(`Lead time (est): ${lt.start} – ${lt.end}`, 40, 100);
  } else {
    doc.text(`Lead time: 6–8 weeks`, 40, 100);
  }

  // Bill To
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text("Bill To", 360, 50);
  doc.setFontSize(10);
  doc.setTextColor(60);
  const bill = [
    client?.name || client?.company || "",
    client?.email || "",
    client?.address || "",
    [client?.city, client?.state].filter(Boolean).join(", "),
    client?.zip || "",
  ].filter(Boolean).join("\n");
  wrapText(doc, bill, 360, 65, 200, 14);

  // Table header
  let y = 135;
  doc.setFillColor(245);
  doc.rect(40, y, 532, 24, "F");
  doc.setFontSize(10);
  doc.setTextColor(17, 24, 39);
  doc.text("Description", 50, y + 16);
  doc.text("Qty", 360, y + 16);
  doc.text("Price", 410, y + 16);
  doc.text("Line", 480, y + 16);

  y += 36;

  // Items
  const items = estimate.items || [];
  doc.setFontSize(10);
  doc.setTextColor(60);

  for (const it of items) {
    const descParts = [];
    descParts.push(it.description || it?.snapshot?.name || "");
    const sp = it.snapshot || {};
    const dims = sp.dimensions || {};
    // Show all attributes
    const tech = [];
    if (sp.shape) tech.push(`Shape: ${sp.shape.toUpperCase()}`);
    if (dims.diameter) tech.push(`Diameter: ${dims.diameter}`);
    if (dims.length) tech.push(`Length: ${dims.length}`);
    if (dims.width) tech.push(`Width: ${dims.width}`);
    if (dims.height) tech.push(`Height: ${dims.height}`);
    if (dims.depth) tech.push(`Depth: ${dims.depth}`);
    if (dims.unit) tech.push(`Unit: ${dims.unit}`);
    if (sp.material) tech.push(`Material: ${sp.material}`);
    if (sp.finish) tech.push(`Finish: ${sp.finish}`);
    if (sp.voltage) tech.push(`Voltage: ${sp.voltage}`);
    if (sp.wattage) tech.push(`Wattage: ${sp.wattage}`);
    if (sp.socket) tech.push(`Socket type: ${sp.socket}`);
    if (sp.sockets) tech.push(`Sockets qty: ${sp.sockets}`);
    if (sp.categoria) tech.push(`Category: ${sp.categoria}`);
    if (sp.rated) tech.push(`Rated: ${sp.rated}`);
    if (sp.ulListed) tech.push(`UL Listed: ${sp.ulListed}`);
    if (sp.ulConsecutiveNumber) tech.push(`UL Consecutive Number: ${sp.ulConsecutiveNumber}`);
    if (sp.bulbsIncluded) tech.push("Bulb included");

    if (tech.length) descParts.push(tech.join(" · "));

    y = wrapText(doc, descParts.join("\n"), 50, y, 300, 14) + 8;
    doc.text(String(it.qty ?? 0), 365, y - 8);
    doc.text((it.price ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" }), 415, y - 8, { align: "right" });
    doc.text((it.line ?? (it.qty || 0) * (it.price || 0)).toLocaleString(undefined, { style: "currency", currency: "USD" }), 560, y - 8, { align: "right" });

    // si hay imagen, intentamos dibujarla peque
    if (sp.imageUrl || it.imageUrl) {
      try {
        const url = sp.imageUrl || it.imageUrl;
        const img = await fetch(url).then(r => r.blob()).then(b => new Promise(res => {
          const reader = new FileReader();
          reader.onload = () => res(reader.result);
          reader.readAsDataURL(b);
        }));
        doc.addImage(img, "JPEG", 50, y - 52, 60, 60, undefined, "FAST");
      } catch {}
    }

    if (y > 680) { doc.addPage(); y = 60; }
  }

  // Totals
  if (y < 580) y = 580;
  doc.setFontSize(10);
  doc.setTextColor(60);
  doc.text("Subtotal", 460, y);
  doc.text((estimate.subtotal ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" }), 560, y, { align: "right" });
  y += 16;
  if (estimate.applyTaxes) {
    doc.text(`Tax (${((estimate.taxRate || 0) * 100).toFixed(3)}%)`, 460, y);
    doc.text((estimate.tax ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" }), 560, y, { align: "right" });
    y += 16;
  }
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text("TOTAL", 460, y);
  doc.text((estimate.total ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" }), 560, y, { align: "right" });

  // Footer / disclaimers
  y += 30;
  doc.setFontSize(10);
  doc.setTextColor(100);
  const notes = [
    "Lead time is estimated; production slots are limited.",
    "Any change after approval may incur additional charges.",
    "Payment: 50% deposit to start production, 50% prior to shipping.",
    "Estimate valid for 15 days.",
  ].join(" ");
  wrapText(doc, notes, 40, y, 520, 14);

  doc.save(`Estimate-${estimate.number}.pdf`);
}
