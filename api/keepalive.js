// Cron أسبوعي: بيمنع إيقاف Supabase المجاني + بينضّف محاولات الدخول القديمة
const L = require("./_lib");
module.exports = async (req, res) => {
  const sec = process.env.CRON_SECRET;
  if (sec && req.headers.authorization !== "Bearer " + sec) return res.status(401).json({ error: "unauthorized" });
  try {
    const r = await L.sb("intakes?select=id&limit=1");
    const old = encodeURIComponent(new Date(Date.now() - 7 * 86400000).toISOString());
    await L.sb("admin_attempts?created_at=lt." + old, { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => {});
    return res.status(r.ok ? 200 : 500).json({ ok: r.ok });
  } catch (e) {
    return res.status(500).json({ ok: false });
  }
};
