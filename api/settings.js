// GET    /api/settings                      -> كل إعدادات الموقع (عام، بيقراه الموقع)
// POST   /api/settings  {key,value}         -> حفظ إعداد واحد            (الدكتورة فقط)
// POST   /api/settings  {items:[{key,value}]} -> حفظ مجموعة إعدادات مرة واحدة
//                                              (value فاضي = حذف الإعداد ورجوع النص الأصلي)
// DELETE /api/settings?key=xxx              -> حذف إعداد                  (الدكتورة فقط)
const crypto = require("crypto");
const h = (s) => crypto.createHash("sha256").update(String(s)).digest();
const KEY_RE = /^[A-Za-z0-9._-]{1,80}$/;
const MAX_VALUE = 400000;   // يكفي صورة مصغّرة محفوظة كنص
const MAX_ITEMS = 100;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.SUPABASE_URL;
  const skey = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !skey) return res.status(500).json({ error: "السيرفر غير مُعدّ" });
  const base = url + "/rest/v1/site_settings";
  const H = { apikey: skey, Authorization: "Bearer " + skey };

  try {
    // قراءة عامة (الصفحة الرئيسية)
    if (req.method === "GET") {
      const r = await fetch(base + "?select=key,value&order=key.asc", { headers: H });
      if (!r.ok) return res.status(500).json({ error: "تعذر جلب البيانات" });
      return res.status(200).json(await r.json());
    }

    // أي كتابة أو حذف = كلمة سر الدكتورة
    const admin = process.env.ADMIN_PASSWORD;
    const pw = req.headers["x-admin-password"] || "";
    if (!admin || !crypto.timingSafeEqual(h(pw), h(admin))) {
      await new Promise((r) => setTimeout(r, 800));
      return res.status(401).json({ error: "unauthorized" });
    }

    const del = (keys) =>
      fetch(base + "?key=in.(" + keys.map(encodeURIComponent).join(",") + ")", {
        method: "DELETE",
        headers: Object.assign({ Prefer: "return=minimal" }, H),
      });

    if (req.method === "DELETE") {
      const k = String((req.query && req.query.key) || "");
      if (!KEY_RE.test(k)) return res.status(400).json({ error: "مفتاح غير صالح" });
      const r = await del([k]);
      if (!r.ok) return res.status(500).json({ error: "تعذر حذف البيانات" });
      return res.status(200).json({ ok: true });
    }

    // POST
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
    if (!body || typeof body !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });

    const items = Array.isArray(body.items) ? body.items : [{ key: body.key, value: body.value }];
    if (!items.length || items.length > MAX_ITEMS) return res.status(400).json({ error: "عدد العناصر غير صالح" });

    const save = [], remove = [];
    for (const it of items) {
      if (!it || !KEY_RE.test(String(it.key || ""))) return res.status(400).json({ error: "مفتاح غير صالح" });
      if (it.value === undefined || it.value === null) return res.status(400).json({ error: "مفتاح وقيمة مطلوبة" });
      const v = String(it.value);
      if (v.length > MAX_VALUE) return res.status(413).json({ error: "القيمة كبيرة جدًا" });
      if (v === "") remove.push(it.key);
      else save.push({ key: it.key, value: v, updated_at: new Date().toISOString() });
    }

    if (save.length) {
      // on_conflict=key ضروري، من غيره التحديث بيفشل لو الإعداد موجود
      const r = await fetch(base + "?on_conflict=key", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, H),
        body: JSON.stringify(save),
      });
      if (!r.ok) { console.error("settings save", r.status, await r.text()); return res.status(500).json({ error: "تعذر حفظ البيانات" }); }
    }
    if (remove.length) {
      const r = await del(remove);
      if (!r.ok) return res.status(500).json({ error: "تعذر حفظ البيانات" });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "حصل خطأ في السيرفر" });
  }
};
