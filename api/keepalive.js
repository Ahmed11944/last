// بيتنادي أسبوعيًا من Vercel Cron عشان Supabase المجاني ميوقفش المشروع من قلة النشاط
module.exports = async (req, res) => {
  const sec = process.env.CRON_SECRET;
  if (sec && req.headers.authorization !== "Bearer " + sec) return res.status(401).json({ error: "unauthorized" });
  const key = process.env.SUPABASE_SERVICE_KEY;
  try {
    const r = await fetch(process.env.SUPABASE_URL + "/rest/v1/intakes?select=id&limit=1", {
      headers: { apikey: key, Authorization: "Bearer " + key },
    });
    return res.status(r.ok ? 200 : 500).json({ ok: r.ok });
  } catch (e) {
    return res.status(500).json({ ok: false });
  }
};
