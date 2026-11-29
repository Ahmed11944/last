// GET  /api/content               -> محتوى الموقع (عام)
// POST /api/content               -> حفظ التعديلات (للدكتورة فقط)
// POST /api/content?action=undo   -> رجوع للنسخة السابقة
const L = require("./_lib");

module.exports = async (req, res) => {
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    try {
      const r = await L.sb("site_content?key=eq.main&select=value");
      const rows = r.ok ? await r.json() : [];
      return res.status(200).json((rows[0] && rows[0].value) || {});
    } catch (e) { return res.status(200).json({}); }
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!L.requireAuth(req, res)) return;

  const ip = L.ipHash(req), q = req.query || {};
  const save = (value, prev) => L.sb("site_content", {
    method: "POST",
    headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key: "main", value, prev: prev || null, updated_at: new Date().toISOString() }),
  });
  try {
    const cur = await L.sb("site_content?key=eq.main&select=value,prev");
    const row = cur.ok ? (await cur.json())[0] : null;

    if (q.action === "undo") {
      if (!row || !row.prev) return res.status(400).json({ error: "مفيش نسخة سابقة" });
      const r = await save(row.prev, row.value);
      if (!r.ok) return res.status(500).json({ error: "تعذر الرجوع" });
      await L.audit("content_undo", null, ip);
      return res.status(200).json({ ok: true });
    }

    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
    if (!body || typeof body !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });
    const r = await save(L.sanitizeContent(body), row && row.value);
    if (!r.ok) return res.status(500).json({ error: "تعذر الحفظ" });
    await L.audit("content_save", null, ip);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "حصل خطأ في السيرفر" });
  }
};
