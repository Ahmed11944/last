// GET    /api/settings                      -> كل إعدادات الموقع (عام، بيقراه الموقع)
// POST   /api/settings  {key,value}         -> حفظ إعداد واحد            (الدكتورة فقط)
// POST   /api/settings  {items:[{key,value}]} -> حفظ مجموعة إعدادات مرة واحدة
//                                              (value فاضي = حذف الإعداد ورجوع النص الأصلي)
// DELETE /api/settings?key=xxx              -> حذف إعداد                  (الدكتورة فقط)
const L = require("./_lib");
const KEY_RE = /^[A-Za-z0-9._-]{1,80}$/;

// المفاتيح اللي يحق للزائر قراءتها من غير تسجيل دخول (الصفحة الرئيسية بتستخدمها)
const PUBLIC_PREFIX = ["theme.", "nav.", "hero.", "about.", "tools.", "intake.", "faq.", "reviews.", "contact.", "footer.", "myths.", "sections.", "stats.", "booking.", "form.", "seo.", "results."];
const PUBLIC_KEYS = ["photo", "habits", "myths", "faqs", "reviews"];
const publicKey = (k) => PUBLIC_KEYS.indexOf(k) >= 0 || PUBLIC_PREFIX.some((p) => String(k).indexOf(p) === 0);
// القائمة المسموحة للكتابة (whitelist): نفس مفاتيح الموقع العامة بس. أي مفتاح تاني بيترفض.
// صور قبل/بعد تقيلة: مش بترجع مع الإعدادات العادية، الصفحة بتطلبها لوحدها (?imgs=1) لما القسم يقرّب
const isImg = (k) => /^results\.\d+\.(before|after)$/.test(String(k));
const writable = (k) => publicKey(k);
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
      const rows = await r.json();
      // لوحة التحكم (بجلسة) بتشوف كل المفاتيح، والزائر بيشوف المفاتيح العامة بس
      if (L.verifySession(L.getCookie(req, "sid"))) return res.status(200).json(rows);
      if (String((req.query && req.query.imgs) || "") === "1") {
        // الصور بترجع بس للخانات اللي الدكتورة أكدت فيها موافقة المريض (results.N.ok = show)
        const okSlots = new Set(rows.filter((x) => /^results\.\d+\.ok$/.test(x.key) && x.value === "show").map((x) => x.key.split(".")[1]));
        return res.status(200).json(rows.filter((x) => isImg(x.key) && okSlots.has(x.key.split(".")[1])));
      }
      return res.status(200).json(rows.filter((x) => publicKey(x.key) && !isImg(x.key)));
    }

    // أي كتابة أو حذف = جلسة الدكتورة (كوكي + هيدر x-req)
    if (!L.requireAuth(req, res)) return;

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
      if (!writable(it.key)) return res.status(400).json({ error: "مفتاح غير مسموح: " + String(it.key).slice(0, 40) });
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
