// GET    /api/intakes[?trash=1]               -> قائمة السجلات أو سلة المحذوفات
// DELETE /api/intakes?id=UUID                 -> نقل سجل لسلة المحذوفات
// POST   /api/intakes?action=restore&id=UUID  -> استرجاع سجل من السلة
// DELETE /api/intakes?id=UUID&permanent=1     -> حذف نهائي (لسجل في السلة فقط)
// DELETE /api/intakes?empty=1                 -> إفراغ السلة
// POST   /api/intakes?action=status&id=UUID&value=new|contacted|done  -> تغيير حالة الاستمارة
// POST   /api/intakes?action=note&id=UUID   body {note}                -> ملاحظة داخلية للدكتورة
// كله للدكتورة فقط (جلسة الدخول: كوكي + هيدر x-req للتعديل)
const L = require("./_lib");
const STATUS = ["new", "contacted", "done"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "DELETE", "POST"].includes(req.method)) {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!L.requireAuth(req, res)) return;

  const base = process.env.SUPABASE_URL + "/rest/v1/intakes";
  const key = process.env.SUPABASE_SERVICE_KEY;
  const headers = { apikey: key, Authorization: "Bearer " + key };
  const q = req.query || {};
  const done = (r, msg) => (r.ok ? res.status(200).json({ ok: true }) : res.status(500).json({ error: msg }));
  // بصمة دائمة للحالات اللي وصلت "تمت المتابعة": بتتسجل مرة واحدة، ومش بتتمسح لو السجل اتحذف
  const markFollowup = (id) =>
    fetch(process.env.SUPABASE_URL + "/rest/v1/followup_marks?on_conflict=intake_id", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" }, headers),
      body: JSON.stringify([{ intake_id: id }]),
    }).catch(() => null);
  const patch = (id, body) =>
    fetch(base + "?id=eq." + id, {
      method: "PATCH",
      headers: Object.assign({ "Content-Type": "application/json", Prefer: "return=minimal" }, headers),
      body: JSON.stringify(body),
    });

  try {
    if (req.method === "GET") {
      const filter = q.trash
        ? "deleted_at=not.is.null&order=deleted_at.desc"
        : "deleted_at=is.null&order=created_at.desc";
      let r = await fetch(base + "?select=id,created_at,deleted_at,status,admin_note,data&" + filter + "&limit=500", { headers });
      // لو أعمدة الحالة/الملاحظة لسه متضافتش في قاعدة البيانات (SQL الترقية) نرجع للشكل القديم
      if (!r.ok) r = await fetch(base + "?select=id,created_at,deleted_at,data&" + filter + "&limit=500", { headers });
      if (!r.ok) return res.status(500).json({ error: "تعذر جلب البيانات" });
      return res.status(200).json(await r.json());
    }

    if (req.method === "DELETE" && q.empty) {
      const r = await fetch(base + "?deleted_at=not.is.null", { method: "DELETE", headers: Object.assign({ Prefer: "return=minimal" }, headers) });
      return done(r, "تعذر إفراغ السلة");
    }

    const id = String(q.id || "");
    if (!UUID.test(id)) return res.status(400).json({ error: "معرّف غير صالح" });

    if (req.method === "POST") {
      if (q.action === "status") {
        const v = String(q.value);
        if (STATUS.indexOf(v) < 0) return res.status(400).json({ error: "حالة غير صالحة" });
        const r = await patch(id, { status: v });
        // الـ trigger في قاعدة البيانات هو المصدر الأساسي للبصمة (ذرّي مع تغيير الحالة). النداء ده احتياطي لو الـ trigger لسه ما اتشغلش.
        if (r.ok && v === "done") await markFollowup(id);
        return done(r, "تعذر تغيير الحالة (شغّلي SQL الترقية أولًا)");
      }
      if (q.action === "note") {
        let b = req.body;
        if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = null; } }
        const note = String((b && b.note) || "").slice(0, 2000);
        return done(await patch(id, { admin_note: note }), "تعذر حفظ الملاحظة (شغّلي SQL الترقية أولًا)");
      }
      if (q.action !== "restore") return res.status(400).json({ error: "طلب غير صالح" });
      return done(await patch(id, { deleted_at: null }), "تعذر الاسترجاع");
    }

    if (q.permanent) {
      const r = await fetch(base + "?id=eq." + id + "&deleted_at=not.is.null", { method: "DELETE", headers: Object.assign({ Prefer: "return=minimal" }, headers) });
      return done(r, "تعذر الحذف النهائي");
    }
    return done(await patch(id, { deleted_at: new Date().toISOString() }), "تعذر الحذف");
  } catch (e) {
    return res.status(500).json({ error: "حصل خطأ في السيرفر" });
  }
};
