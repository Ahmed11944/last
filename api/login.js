// GET  /api/login -> هل التحقق بخطوتين مفعّل؟
// POST /api/login -> دخول الدكتورة (كلمة سر + كود 2FA) وبيحط كوكي جلسة آمن
const L = require("./_lib");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ totp: !!process.env.TOTP_SECRET });
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return res.status(500).json({ error: "السيرفر غير مُعدّ" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== "object") return res.status(400).json({ error: "طلب غير صالح" });

  const ip = L.ipHash(req);

  // قفل: 5 محاولات غلط من نفس الشبكة = إيقاف 15 دقيقة
  try {
    const since = encodeURIComponent(new Date(Date.now() - 15 * 60000).toISOString());
    const a = await L.sb("admin_attempts?select=id&ok=eq.false&ip_hash=eq." + ip + "&created_at=gte." + since + "&limit=5");
    if (a.ok && (await a.json()).length >= 5) {
      return res.status(429).json({ error: "محاولات غلط كتير. استنى 15 دقيقة وحاول تاني." });
    }
  } catch (e) {}

  const okPw = L.safeEq(String(b.password || ""), pw);
  const okCode = process.env.TOTP_SECRET ? L.verifyTotp(process.env.TOTP_SECRET, b.code) : true;
  const ok = okPw && okCode;

  try {
    await L.sb("admin_attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ ip_hash: ip, ok }),
    });
  } catch (e) {}

  if (!ok) {
    await L.audit("login_fail", null, ip);
    await wait(1000);
    return res.status(401).json({ error: "بيانات الدخول غير صحيحة" });
  }

  const remember = !!b.remember;
  L.setSession(res, remember ? 7 * 86400 : 8 * 3600, remember);
  await L.audit("login_ok", null, ip);
  return res.status(200).json({ ok: true });
};
