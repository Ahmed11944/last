// GET  /api/book?date=YYYY-MM-DD -> المواعيد المحجوزة في اليوم ده (عام)
// POST /api/book                 -> حجز ميعاد (عام، مع حماية)
const L = require("./_lib");
const TYPES = ["كشف جديد", "متابعة"];
const nowEg = () => new Date(Date.now() + 2 * 3600e3);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    const d = String((req.query || {}).date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return res.status(400).json({ error: "تاريخ غير صالح" });
    try {
      const r = await L.sb("bookings?select=slot_time&slot_date=eq." + d + "&status=neq.cancelled");
      const rows = r.ok ? await r.json() : [];
      return res.status(200).json({ taken: rows.map((x) => x.slot_time) });
    } catch (e) { return res.status(200).json({ taken: [] }); }
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });

  if (b.hp_x) return res.status(200).json({ ok: true });                    // فخ البوتات
  const took = Number(b._t);
  if (took && took < 3000) return res.status(200).json({ ok: true });
  if (b.consent !== true) return res.status(400).json({ error: "لازم توافق على استخدام بياناتك الأول" });

  const name = L.S(b.name, 120), phone = L.S(b.phone, 30), notes = L.S(b.notes, 500);
  const type = TYPES.includes(b.type) ? b.type : TYPES[0];
  const date = String(b.date || ""), time = String(b.time || "");
  if (!name || phone.replace(/\D/g, "").length < 8) return res.status(400).json({ error: "اكتب الاسم ورقم تليفون صحيح" });

  const d = new Date(date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(d) || d.toISOString().slice(0, 10) !== date) return res.status(400).json({ error: "تاريخ غير صالح" });
  const now = nowEg(), today = now.toISOString().slice(0, 10);
  const max = new Date(now.getTime() + 60 * 86400000).toISOString().slice(0, 10);
  if (date < today || date > max) return res.status(400).json({ error: "التاريخ ده مش متاح للحجز" });

  try {
    const cr = await L.sb("site_content?key=eq.main&select=value");
    const bk = ((cr.ok ? await cr.json() : [])[0] || { value: {} }).value.booking || {};
    if (!bk.enabled) return res.status(400).json({ error: "الحجز مش متاح دلوقتي" });
    if (!(bk.days || []).includes(d.getUTCDay())) return res.status(400).json({ error: "مفيش مواعيد في اليوم ده" });
    if (!(bk.slots || []).includes(time)) return res.status(400).json({ error: "الميعاد ده مش متاح" });
    if (date === today && time <= now.toISOString().slice(11, 16)) return res.status(400).json({ error: "الميعاد ده عدّى، اختار ميعاد تاني" });

    const ip = L.ipHash(req);
    const since = encodeURIComponent(new Date(Date.now() - 3600000).toISOString());
    const rl = await L.sb("bookings?select=id&ip_hash=eq." + ip + "&created_at=gte." + since + "&limit=5");
    if (rl.ok && (await rl.json()).length >= 5) return res.status(429).json({ error: "محاولات كتير، حاول بعد شوية" });

    const r = await L.sb("bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ slot_date: date, slot_time: time, data: L.encObj({ name, phone, type, notes }), ip_hash: ip }),
    });
    if (r.status === 409) return res.status(409).json({ error: "الميعاد ده اتحجز، اختار ميعاد تاني" });
    if (!r.ok) return res.status(500).json({ error: "تعذر الحجز" });
    await L.mail("حجز جديد من " + name, "حجز جديد.\nالاسم: " + name + "\nالتليفون: " + phone + "\nالميعاد: " + date + " الساعة " + time + "\n\nافتح /admin ← الحجوزات.");
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "تعذر الحجز" });
  }
};
