// POST /api/submit -> يحفظ استمارة المريض في Supabase (مع حماية من الإرسال الوهمي)
const crypto = require("crypto");

// إشعار إيميل اختياري (Resend). بنبعت الاسم والتليفون بس، من غير أي بيانات صحية.
async function notify(name, phone) {
  const k = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!k || !to) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + k, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Clinic <onboarding@resend.dev>",
        to: [to],
        subject: "استمارة جديدة من " + name,
        text: "وصلت استمارة جديدة.\nالاسم: " + name + "\nالتليفون: " + phone + "\n\nافتح لوحة الدكتورة (/admin) لعرض التفاصيل.",
      }),
    });
  } catch (e) {}
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });

  // فخ للبوتات: خانة مخفية، والبشر مبيملوهاش. وإرسال أسرع من 4 ثواني = بوت.
  if (body.hp_x) return res.status(200).json({ ok: true });
  const took = Number(body._t);
  if (took && took < 4000) return res.status(200).json({ ok: true });
  delete body.hp_x; delete body._t;

  if (body.consent !== true) return res.status(400).json({ error: "لازم توافق على استخدام بياناتك الأول" });

  const name = String(body.name || "").trim().slice(0, 200);
  const phone = String(body.phone || "").trim().slice(0, 50);
  if (!name || !phone) return res.status(400).json({ error: "الاسم ورقم التليفون مطلوبين" });
  if (JSON.stringify(body).length > 50000) return res.status(413).json({ error: "البيانات كبيرة جدًا" });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return res.status(500).json({ error: "السيرفر غير مُعدّ" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || String((req.socket && req.socket.remoteAddress) || "");
  const ipHash = crypto.createHash("sha256").update(ip + (process.env.IP_SALT || process.env.ADMIN_PASSWORD || "")).digest("hex").slice(0, 32);
  const H = { apikey: key, Authorization: "Bearer " + key };

  try {
    // حد الإرسال: 10 استمارات في الساعة من نفس الشبكة
    try {
      const since = encodeURIComponent(new Date(Date.now() - 3600000).toISOString());
      const c = await fetch(url + "/rest/v1/intakes?select=id&ip_hash=eq." + ipHash + "&created_at=gte." + since + "&limit=10", { headers: H });
      if (c.ok && (await c.json()).length >= 10) return res.status(429).json({ error: "محاولات كتير، حاول بعد شوية" });
    } catch (e) {}

    const insert = (row) => fetch(url + "/rest/v1/intakes", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", Prefer: "return=minimal" }, H),
      body: JSON.stringify(row),
    });
    let r = await insert({ name, phone, data: body, ip_hash: ipHash });
    if (r.status === 400) r = await insert({ name, phone, data: body }); // لو عمود ip_hash لسه متضافش
    if (!r.ok) {
      console.error("Supabase error", r.status, await r.text());
      return res.status(500).json({ error: "تعذر حفظ البيانات" });
    }
    await notify(name, phone);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "تعذر حفظ البيانات" });
  }
};
