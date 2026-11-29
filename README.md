# موقع د/ علا خالد - Life Style Not Diet Style

## الصفحات
index.html (الرئيسية) · form.html (/form) · privacy.html · admin.html (/admin)

## لوحة الدكتورة (/admin)
السجلات · سلة المحذوفات · سجل النشاط · الحجوزات · تعديل الموقع (نصوص، خدمات، أسئلة، آراء، صورة، معرض، تواصل، إعدادات الحجز)

## API (فولدر api)
submit  استقبال الاستمارات      login/logout  دخول الدكتورة (2FA + قفل)
intakes السجلات والسلة والسجل    content       محتوى الموقع (قراءة عامة، حفظ محمي)
upload  رفع الصور (محمي)         book          حجز المواعيد (عام، محمي من البوتات)
bookings إدارة الحجوزات (محمي)   keepalive     Cron أسبوعي
_lib    مكتبة الحماية (تشفير، جلسات، تنظيف المحتوى)

## متغيرات البيئة (Vercel)
SUPABASE_URL, SUPABASE_SERVICE_KEY, ADMIN_PASSWORD, TOTP_SECRET, ENCRYPTION_KEY, SESSION_SECRET
(اختياري) RESEND_API_KEY + NOTIFY_EMAIL ، CRON_SECRET

## ترتيب التركيب
1. Supabase > SQL Editor: شغّل supabase.sql كامل (آمن تشغيله أكتر من مرة)
2. generate-keys.html على جهازك لتوليد المفاتيح -> Vercel
3. ارفع الملفات (مع فولدر api) على GitHub ثم Redeploy
