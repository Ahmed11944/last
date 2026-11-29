// للدكتورة فقط:
// GET  /api/bookings                          -> كل الحجوزات
// POST /api/bookings?id=UUID&status=confirmed -> تغيير الحالة (new/confirmed/done/cancelled)
const L = require("./_lib");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ST = ["new", "confirmed", "done", "cancelled"];

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!L.requireAuth(req, res)) return;
  const q = req.query || {};
  try {
    if (req.method === "GET") {
      const r = await L.sb("bookings?select=id,created_at,status,slot_date,slot_time,data&order=slot_date.asc,slot_time.asc&limit=500");
      if (!r.ok) return res.status(500).json({ error: "تعذر جلب الحجوزات" });
      const rows = await r.json();
      rows.forEach((x) => { x.data = L.decObj(x.data); });
      return res.status(200).json(rows);
    }
    const id = String(q.id || ""), st = String(q.status || "");
    if (!UUID.test(id) || !ST.includes(st)) return res.status(400).json({ error: "طلب غير صالح" });
    const r = await L.sb("bookings?id=eq." + id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ status: st }),
    });
    if (!r.ok) return res.status(500).json({ error: "تعذر التحديث" });
    await L.audit("booking_" + st, id, L.ipHash(req));
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "حصل خطأ في السيرفر" });
  }
};
