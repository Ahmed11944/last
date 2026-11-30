// GET /api/public-stats -> أرقام مجمّعة للصفحة الرئيسية (عدد بس، من غير أي بيانات مرضى)
// بيرجّع: all (كل الاستمارات) و started (بدأت متابعة) و done (تمت متابعتها)
// الصفحة الرئيسية بتختار الرقم حسب إعداد stats.2.rule وتضيف عليه stats.2.base
const L = require("./_lib");

async function countRows(filter) {
  const r = await L.sb("intakes?select=id&deleted_at=is.null" + filter + "&limit=1", {
    headers: { Prefer: "count=exact", Range: "0-0" },
  });
  if (!r.ok) return null;
  const cr = r.headers.get("content-range") || "";
  const n = parseInt(cr.split("/")[1], 10);
  return Number.isFinite(n) ? n : null;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) return res.status(200).json({ ok: false });
  try {
    const [all, started, done] = await Promise.all([
      countRows(""),
      countRows("&status=in.(contacted,done)"),
      countRows("&status=eq.done"),
    ]);
    if (all === null || started === null || done === null) return res.status(200).json({ ok: false });
    return res.status(200).json({ ok: true, all, started, done });
  } catch (e) {
    return res.status(200).json({ ok: false });
  }
};
