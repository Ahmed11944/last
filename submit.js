// POST /api/submit  -> يحفظ استمارة المريض في Supabase
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });

  const name = String(body.name || "").trim().slice(0, 200);
  const phone = String(body.phone || "").trim().slice(0, 50);
  if (!name || !phone) return res.status(400).json({ error: "الاسم ورقم التليفون مطلوبين" });
  if (JSON.stringify(body).length > 50000) return res.status(413).json({ error: "البيانات كبيرة جدًا" });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return res.status(500).json({ error: "السيرفر غير مُعدّ" });

  try {
    const r = await fetch(url + "/rest/v1/intakes", {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ name, phone, data: body }),
    });
    if (!r.ok) {
      console.error("Supabase error", r.status, await r.text());
      return res.status(500).json({ error: "تعذر حفظ البيانات" });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "تعذر حفظ البيانات" });
  }
};
