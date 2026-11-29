const crypto = require("crypto");
const h = (s) => crypto.createHash("sha256").update(String(s)).digest();

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const base = process.env.SUPABASE_URL + "/rest/v1/site_settings";
  const key = process.env.SUPABASE_SERVICE_KEY;
  const H = { apikey: key, Authorization: "Bearer " + key };

  if (req.method === "GET") {
    // قراءة عامة للجميع ( الصفحة الرئيسية )
    const r = await fetch(base + "?select=key,value&order=key.asc", { headers: H });
    if (!r.ok) return res.status(500).json({ error: "تعذر جلب البيانات" });
    return res.status(200).json(await r.json());
  }

  if (req.method === "POST") {
    // كتابة تتطلب مصادقة الأدمن
    const admin = process.env.ADMIN_PASSWORD;
    const pw = req.headers["x-admin-password"] || "";
    if (!admin || !crypto.timingSafeEqual(h(pw), h(admin))) {
      await new Promise((r) => setTimeout(r, 800));
      return res.status(401).json({ error: "unauthorized" });
    }

    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
    if (!body || typeof body !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });
    const k = body.key, value = body.value;
    if (!k || value === undefined) return res.status(400).json({ error: "مفتاح وقيمة مطلوبة" });

    const r = await fetch(base, {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" }, H),
      body: JSON.stringify({ key: k, value: String(value) })
    });
    if (!r.ok) return res.status(500).json({ error: "تعذر حفظ البيانات" });
    return res.status(200).json({ ok: true });
  }

  if (req.method === "DELETE") {
    // حذف إعدادsite - تتطلب مصادقة الأدمن
    const admin = process.env.ADMIN_PASSWORD;
    const pw = req.headers["x-admin-password"] || "";
    if (!admin || !crypto.timingSafeEqual(h(pw), h(admin))) {
      await new Promise((r) => setTimeout(r, 800));
      return res.status(401).json({ error: "unauthorized" });
    }

    // استخراج المفتاح من المعلمات أو الجسم
    let key = req.query.key;
    if (!key && req.method === "DELETE") {
      try {
        const body = req.body;
        if (typeof body === "string") {
          try { body = JSON.parse(body); } catch (e) { body = null; }
        }
        if (body && typeof body === "object" && body.key) {
          key = body.key;
        }
      } catch (e) {
        return res.status(400).json({ error: "مفتاح غير صالح" });
      }
    }

    if (!key) {
      return res.status(400).json({ error: "مفتاح غير موجود" });
    }

    const r = await fetch(base + "?key=" + encodeURIComponent(key), {
      method: "DELETE",
      headers: H
    });
    if (!r.ok) return res.status(500).json({ error: "تعذر حذف البيانات" });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: "Method not allowed" });
};
