// POST /api/upload {data: base64} -> رفع صورة لمخزن الصور (للدكتورة فقط)
const crypto = require("crypto");
const L = require("./_lib");
const MAX = 700 * 1024;

function kind(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ["jpg", "image/jpeg"];
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ["png", "image/png"];
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return ["webp", "image/webp"];
  return null;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!L.requireAuth(req, res)) return;

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const buf = Buffer.from(String((body && body.data) || ""), "base64");
  if (!buf.length) return res.status(400).json({ error: "مفيش صورة" });
  if (buf.length > MAX) return res.status(413).json({ error: "الصورة كبيرة (الحد 700 كيلوبايت)" });
  const k = kind(buf);
  if (!k) return res.status(400).json({ error: "نوع الصورة غير مدعوم (JPG أو PNG أو WebP فقط)" });

  const name = crypto.randomBytes(12).toString("hex") + "." + k[0];
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  try {
    const r = await fetch(base + "/storage/v1/object/site-images/" + name, {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": k[1], "x-upsert": "false" },
      body: buf,
    });
    if (!r.ok) return res.status(500).json({ error: "تعذر رفع الصورة" });
    await L.audit("upload", name, L.ipHash(req));
    return res.status(200).json({ url: base + "/storage/v1/object/public/site-images/" + name });
  } catch (e) {
    return res.status(500).json({ error: "تعذر رفع الصورة" });
  }
};
