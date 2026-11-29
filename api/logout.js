const L = require("./_lib");
module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  L.clearSession(res);
  return res.status(200).json({ ok: true });
};
