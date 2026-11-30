// مكتبة مشتركة للحماية (الملفات اللي بتبدأ بـ _ مش بتتحول لروابط API في Vercel)
const crypto = require("crypto");

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

// ---------- Supabase ----------
const sb = (path, opt = {}) =>
  fetch(process.env.SUPABASE_URL + "/rest/v1/" + path, Object.assign({}, opt, {
    headers: Object.assign({ apikey: process.env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_KEY }, opt.headers || {}),
  }));

function ipHash(req) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || String((req.socket && req.socket.remoteAddress) || "");
  return crypto.createHash("sha256").update(ip + (process.env.IP_SALT || process.env.ADMIN_PASSWORD || "")).digest("hex").slice(0, 32);
}

async function audit(action, detail, ip) {
  try {
    await sb("audit_log", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ action, detail: detail || null, ip_hash: ip || null }),
    });
  } catch (e) {}
}

// ---------- الجلسة (كوكي HttpOnly موقّع) ----------
// تغيير SESSION_SECRET أو TOTP_SECRET بيلغي كل الجلسات القديمة تلقائيًا
// (لو SESSION_SECRET مش متظبط بنرجع لـ ADMIN_PASSWORD عشان الموقع ميوقفش، بس الأفضل تظبطه)
const sessKey = () => sha("sess|" + (process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "") + "|" + (process.env.TOTP_SECRET || ""));

function signSession(ttlSec) {
  const p = Buffer.from(JSON.stringify({ exp: Date.now() + ttlSec * 1000 })).toString("base64url");
  return p + "." + crypto.createHmac("sha256", sessKey()).update(p).digest("base64url");
}
function verifySession(tok) {
  if (!tok || tok.indexOf(".") < 0) return false;
  const [p, m] = tok.split(".");
  const e = crypto.createHmac("sha256", sessKey()).update(p).digest("base64url");
  if (!m || m.length !== e.length || !crypto.timingSafeEqual(Buffer.from(m), Buffer.from(e))) return false;
  try { return JSON.parse(Buffer.from(p, "base64url").toString()).exp > Date.now(); } catch (x) { return false; }
}
function getCookie(req, name) {
  for (const c of String(req.headers.cookie || "").split(";")) {
    const t = c.trim();
    if (t.startsWith(name + "=")) return t.slice(name.length + 1);
  }
  return "";
}
function setSession(res, ttlSec, persist) {
  res.setHeader("Set-Cookie", "sid=" + signSession(ttlSec) + "; HttpOnly; Secure; SameSite=Strict; Path=/" + (persist ? "; Max-Age=" + ttlSec : ""));
}
function clearSession(res) {
  res.setHeader("Set-Cookie", "sid=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
}
// أي طلب غير GET لازم يبعت هيدر x-req (حماية إضافية ضد CSRF)
function requireAuth(req, res) {
  if (!process.env.ADMIN_PASSWORD) { res.status(500).json({ error: "السيرفر غير مُعدّ" }); return false; }
  if (!verifySession(getCookie(req, "sid")) || (req.method !== "GET" && req.headers["x-req"] !== "1")) {
    res.status(401).json({ error: "unauthorized" });
    return false;
  }
  return true;
}

// ---------- التحقق بخطوتين TOTP (RFC 6238) ----------
function b32dec(s) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of String(s).replace(/[=\s]/g, "").toUpperCase()) {
    const v = A.indexOf(ch);
    if (v >= 0) bits += v.toString(2).padStart(5, "0");
  }
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totp(secret, t) {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac("sha1", b32dec(secret)).update(c).digest();
  const o = h[19] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, "0");
}
function verifyTotp(secret, code) {
  code = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return false;
  const now = Date.now();
  let ok = false;
  for (const d of [-30000, 0, 30000]) if (safeEq(totp(secret, now + d), code)) ok = true;
  return ok;
}

// ---------- تشفير البيانات AES-256-GCM (لو ENCRYPTION_KEY موجود) ----------
const encKey = () => {
  const k = process.env.ENCRYPTION_KEY;
  if (!k) return null;
  const b = Buffer.from(k, "base64");
  return b.length === 32 ? b : null;
};
function encStr(s) {
  const k = encKey();
  if (!k) return s;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const ct = Buffer.concat([c.update(String(s), "utf8"), c.final()]);
  return "enc1:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
function decStr(s) {
  if (typeof s !== "string" || !s.startsWith("enc1:")) return s;
  const k = encKey();
  if (!k) throw new Error("no key");
  const b = Buffer.from(s.slice(5), "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", k, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
const encObj = (o) => (encKey() ? { enc: encStr(JSON.stringify(o)) } : o);
function decObj(d) {
  if (d && typeof d === "object" && typeof d.enc === "string") {
    try { return JSON.parse(decStr(d.enc)); } catch (e) { return { name: "(تعذر فك التشفير: راجع ENCRYPTION_KEY)", phone: "" }; }
  }
  return d || {};
}

// ---------- إيميل إشعار اختياري (Resend) ----------
async function mail(subject, text) {
  const k = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!k || !to) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + k, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "Clinic <onboarding@resend.dev>", to: [to], subject, text }),
    });
  } catch (e) {}
}


// ---------- إشعار الاستمارة الجديدة: تليجرام (الأساسي) + إيميل (اختياري) ----------
// بنبعت الاسم والتليفون بس، من غير أي بيانات صحية. أي فشل هنا مبيأثرش على حفظ الاستمارة.
// المتغيرات: TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID (تليجرام)، و RESEND_API_KEY و NOTIFY_EMAIL (إيميل اختياري)، و SITE_URL اختياري
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const siteUrl = () => String(process.env.SITE_URL || "https://life-style-not-diet-style.vercel.app").replace(/\/$/, "");
async function tgSend(text) {
  const t = process.env.TELEGRAM_BOT_TOKEN, c = process.env.TELEGRAM_CHAT_ID;
  if (!t || !c) return "not_configured";
  try {
    const r = await fetch("https://api.telegram.org/bot" + encodeURIComponent(t) + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: String(c).trim(), text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) return "ok";
    let d = ""; try { d = (await r.json()).description || ""; } catch (e) {}
    return "error: " + r.status + " " + clean(d, 120);
  } catch (e) { return "error: " + clean(e && e.name, 40); }
}
async function mailSend(subject, text) {
  const k = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!k || !to) return "not_configured";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + k, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "Clinic <onboarding@resend.dev>", to: [to], subject, text }),
      signal: AbortSignal.timeout(4000),
    });
    return r.ok ? "ok" : "error: " + r.status;
  } catch (e) { return "error: " + clean(e && e.name, 40); }
}
async function notifyNew(name, phone) {
  const n = clean(name, 60), p = clean(phone, 30), link = siteUrl() + "/admin";
  const [telegram, email] = await Promise.all([
    tgSend("استمارة جديدة وصلت\nالاسم: " + n + "\nالتليفون: " + p + "\n\nلوحة التحكم: " + link),
    mailSend("استمارة جديدة من " + n, "وصلت استمارة جديدة.\nالاسم: " + n + "\nالتليفون: " + p + "\n\nافتحي لوحة التحكم لعرض التفاصيل: " + link),
  ]).catch(() => ["error", "error"]);
  return { telegram, email };
}
async function notifyTest() {
  const [telegram, email] = await Promise.all([
    tgSend("رسالة تجربة من موقع العيادة: الإشعارات شغالة."),
    mailSend("تجربة إشعار الموقع", "رسالة تجربة: الإشعارات شغالة."),
  ]).catch(() => ["error", "error"]);
  return { telegram, email };
}

// ---------- تنظيف محتوى الموقع (whitelist) ----------
const S = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);
const imgOk = (u) => {
  u = String(u || "");
  const h = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  return !!((h && u.startsWith(h + "/storage/v1/object/public/site-images/") && /^[\w.\-\/:]+$/.test(u)) || /^\/images\/[\w.\/-]+$/.test(u));
};
const urlOk = (u) => /^https:\/\/[^\s"'<>]{4,300}$/.test(String(u || ""));
function sanitizeContent(c) {
  c = c && typeof c === "object" ? c : {};
  const arr = (a, max) => (Array.isArray(a) ? a.slice(0, max) : []);
  const k = c.contact || {}, b = c.booking || {};
  return {
    hero: { badge: S(c.hero && c.hero.badge, 80), text: S(c.hero && c.hero.text, 400) },
    about: { title: S(c.about && c.about.title, 100), text: S(c.about && c.about.text, 800) },
    services: arr(c.services, 12).map((x) => ({ icon: S(x && x.icon, 8), title: S(x && x.title, 80), text: S(x && x.text, 300) })).filter((x) => x.title),
    faq: arr(c.faq, 20).map((x) => ({ q: S(x && x.q, 200), a: S(x && x.a, 800) })).filter((x) => x.q && x.a),
    reviews: arr(c.reviews, 20).map((x) => ({ name: S(x && x.name, 60), text: S(x && x.text, 500) })).filter((x) => x.name && x.text),
    photo: imgOk(c.photo) ? String(c.photo) : "",
    gallery: arr(c.gallery, 24).filter((x) => x && imgOk(x.url)).map((x) => ({ url: String(x.url), caption: S(x.caption, 120) })),
    contact: {
      phone: S(k.phone, 20).replace(/[^\d+\s-]/g, ""),
      whatsapp: S(k.whatsapp, 20).replace(/[^\d+\s-]/g, ""),
      address: S(k.address, 200),
      hours: S(k.hours, 200),
      map: urlOk(k.map) ? String(k.map) : "",
      facebook: urlOk(k.facebook) ? String(k.facebook) : "",
    },
    booking: {
      enabled: !!b.enabled,
      days: [...new Set(arr(b.days, 7).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))],
      slots: [...new Set(arr(b.slots, 48).map(String).filter((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)))].sort(),
      note: S(b.note, 200),
    },
  };
}

module.exports = { notifyNew, notifyTest, mail, sanitizeContent, S, sha, safeEq, sb, ipHash, audit, signSession, verifySession, setSession, clearSession, getCookie, requireAuth, totp, verifyTotp, encStr, decStr, encObj, decObj };
