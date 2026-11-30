// POST /api/notify-test -> يبعت رسالة تجربة للإشعارات (الدكتورة فقط) ويرجّع حالة كل قناة
const L = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!L.requireAuth(req, res)) return;
  const r = await L.notifyTest();
  return res.status(200).json({ ok: true, telegram: r.telegram, email: r.email });
};
