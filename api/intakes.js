// كله محمي بجلسة الدكتورة (كوكي)
// GET    /api/intakes[?trash=1]               -> السجلات أو سلة المحذوفات
// GET    /api/intakes?log=1                   -> سجل النشاط
// DELETE /api/intakes?id=UUID                 -> نقل لسلة المحذوفات
// POST   /api/intakes?action=restore&id=UUID  -> استرجاع
// DELETE /api/intakes?id=UUID&permanent=1     -> حذف نهائي (من السلة فقط)
// DELETE /api/intakes?empty=1                 -> إفراغ السلة
// POST   /api/intakes?action=log_export       -> تسجيل عملية تصدير
const L = require("./_lib");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "DELETE", "POST"].includes(req.method)) return res.status(405).json({ error: "Method not allowed" });
  if (!L.requireAuth(req, res)) return;

  const q = req.query || {}, ip = L.ipHash(req);
  const JSONH = { "Content-Type": "application/json", Prefer: "return=minimal" };
  const done = (r, msg) => (r.ok ? res.status(200).json({ ok: true }) : res.status(500).json({ error: msg }));

  try {
    if (req.method === "GET") {
      if (q.log) {
        const r = await L.sb("audit_log?select=created_at,action,detail&order=created_at.desc&limit=200");
        return r.ok ? res.status(200).json(await r.json()) : res.status(500).json({ error: "تعذر جلب السجل" });
      }
      const filter = q.trash ? "deleted_at=not.is.null&order=deleted_at.desc" : "deleted_at=is.null&order=created_at.desc";
      const r = await L.sb("intakes?select=id,created_at,deleted_at,data&" + filter + "&limit=500");
      if (!r.ok) return res.status(500).json({ error: "تعذر جلب البيانات" });
      const rows = await r.json();
      rows.forEach((x) => { x.data = L.decObj(x.data); });
      return res.status(200).json(rows);
    }

    if (req.method === "POST" && q.action === "log_export") {
      await L.audit("export", null, ip);
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE" && q.empty) {
      const r = await L.sb("intakes?deleted_at=not.is.null", { method: "DELETE", headers: { Prefer: "return=minimal" } });
      if (r.ok) await L.audit("empty", null, ip);
      return done(r, "تعذر إفراغ السلة");
    }

    const id = String(q.id || "");
    if (!UUID.test(id)) return res.status(400).json({ error: "معرّف غير صالح" });
    const patch = (body) => L.sb("intakes?id=eq." + id, { method: "PATCH", headers: JSONH, body: JSON.stringify(body) });

    if (req.method === "POST") {
      if (q.action !== "restore") return res.status(400).json({ error: "طلب غير صالح" });
      const r = await patch({ deleted_at: null });
      if (r.ok) await L.audit("restore", id, ip);
      return done(r, "تعذر الاسترجاع");
    }

    if (q.permanent) {
      const r = await L.sb("intakes?id=eq." + id + "&deleted_at=not.is.null", { method: "DELETE", headers: { Prefer: "return=minimal" } });
      if (r.ok) await L.audit("perm", id, ip);
      return done(r, "تعذر الحذف النهائي");
    }
    const r = await patch({ deleted_at: new Date().toISOString() });
    if (r.ok) await L.audit("delete", id, ip);
    return done(r, "تعذر الحذف");
  } catch (e) {
    return res.status(500).json({ error: "حصل خطأ في السيرفر" });
  }
};
