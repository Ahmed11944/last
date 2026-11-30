// POST /api/login {password, code?, persist?} -> تسجيل دخول الدكتورة (كوكي جلسة HttpOnly)
// حماية: حد محاولات + قفل مؤقت لكل شبكة (IP) عن طريق جدول login_attempts
// التحقق بخطوتين (TOTP) اختياري: بيتفعّل فقط لو TOTP_SECRET متظبط في البيئة
const L = require("./_lib");

const WINDOW_MIN = 15; // نافذة المحاولات بالدقائق
const MAX_FAILS = 5;   // أقصى عدد محاولات غلط في النافذة قبل القفل

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.ADMIN_PASSWORD) return res.status(500).json({ error: "السيرفر غير مُعدّ" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "بيانات غير صالحة" });

  const ip = L.ipHash(req);
  const since = encodeURIComponent(new Date(Date.now() - WINDOW_MIN * 60000).toISOString());

  // القفل المؤقت: 5 محاولات غلط في آخر 15 دقيقة = استنى
  // (لو الجدول مش موجود لسه، الفحص بيتخطى وتسجيل الدخول يفضل شغال)
  try {
    const c = await L.sb("login_attempts?select=id&ip_hash=eq." + ip + "&ok=eq.false&created_at=gte." + since + "&limit=" + MAX_FAILS);
    if (c.ok && (await c.json()).length >= MAX_FAILS) {
      await L.audit("login_locked", null, ip);
      return res.status(429).json({ error: "محاولات كتير غلط. حاول بعد 15 دقيقة" });
    }
  } catch (e) {}

  const record = (ok) =>
    L.sb("login_attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ ip_hash: ip, ok: ok }),
    }).catch(() => {});
  const fail = async (msg) => {
    await record(false);
    await new Promise((r) => setTimeout(r, 800));
    return res.status(401).json({ error: msg });
  };

  if (!L.safeEq(String(body.password || ""), process.env.ADMIN_PASSWORD)) {
    return fail("كلمة السر غير صحيحة. حاول مرة أخرى.");
  }

  // TOTP اختياري
  if (process.env.TOTP_SECRET) {
    const code = String(body.code || "").replace(/\s/g, "");
    if (!code) return res.status(401).json({ error: "totp_required" });
    if (!L.verifyTotp(process.env.TOTP_SECRET, code)) return fail("كود التحقق غير صحيح. حاول مرة أخرى.");
  }

  // نجاح: امسح محاولات الشبكة دي وحط كوكي الجلسة
  try { await L.sb("login_attempts?ip_hash=eq." + ip, { method: "DELETE", headers: { Prefer: "return=minimal" } }); } catch (e) {}
  const ttl = body.persist ? 30 * 24 * 3600 : 12 * 3600; // 30 يوم أو 12 ساعة
  L.setSession(res, ttl, !!body.persist);
  await L.audit("login_ok", null, ip);
  return res.status(200).json({ ok: true });
};
