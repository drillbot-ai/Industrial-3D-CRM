function ok(res, data) {
  return res.json({ ok: true, data });
}

function err(res, msg, code = 400) {
  return res.status(code).json({ ok: false, error: msg });
}

function parseQuery(q = {}) {
  const s = (q.s || "").toLowerCase();
  const sort = q.sort || "name";
  const dir = (q.dir || "asc").toLowerCase() === "desc" ? -1 : 1;
  return { s, sort, dir };
}

function money(n) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n || 0));
}

function ensureArray(a) {
  return Array.isArray(a) ? a : [];
}

function toFileUrl(p) {
  if (!p) return "";
  if (/^https?:\/\//i.test(p)) return p;
  const base = process.env.API_ORIGIN || "http://localhost:4000";
  if (p.startsWith("/api/files/")) return base + p.replace(/^\/api/, "");
  if (p.startsWith("/files/")) return base + p;
  return base + "/files/" + p.replace(/^\/+/, "");
}

module.exports = { ok, err, parseQuery, money, ensureArray, toFileUrl };
