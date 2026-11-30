// GET /api/public-stats -> عدّاد عام للصفحة الرئيسية (أرقام مجمّعة بس، من غير أي بيانات مرضى)
// followups = عدد الحالات اللي وصلت "تمت المتابعة" مرة واحدة على الأقل (تراكمي).
// البصمات في جدول followup_marks، فحذف السجل أو تغيير حالته بعد كده مبيقللش الرقم ومبيكررش العد.
const L = require("./_lib");

async function countRows(table, col, filter) {
  const r = await L.sb(table + "?select=" + col + (filter || "") + "&limit=1", {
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
    // الأساس: بصمات المتابعة التراكمية
    const marks = await countRows("followup_marks", "intake_id");
    if (marks !== null) return res.status(200).json({ ok: true, followups: marks, cumulative: true });
    // لو جدول البصمات لسه مش موجود (SQL الترقية متشغلش): نحسب الحالات الحالية بدل ما الصفحة تبوظ
    const done = await countRows("intakes", "id", "&deleted_at=is.null&status=eq.done");
    if (done !== null) return res.status(200).json({ ok: true, followups: done, cumulative: false });
    return res.status(200).json({ ok: false });
  } catch (e) {
    return res.status(200).json({ ok: false });
  }
};
