# موقع د/ علا خالد - Life Style Not Diet Style

## الملفات (الترتيب ده لازم يفضل في GitHub)
index.html  form.html  privacy.html  admin.html  vercel.json  robots.txt  supabase.sql
api/submit.js     استقبال الاستمارات (موافقة + حماية بوتات + حد إرسال + إشعار)
api/intakes.js    لوحة الدكتورة (عرض / سلة محذوفات / استرجاع / حذف نهائي)
api/keepalive.js  بيمنع Supabase المجاني من الإيقاف (Cron أسبوعي)

## متغيرات البيئة في Vercel
SUPABASE_URL          https://xxxx.supabase.co  (بدون /rest/v1/)
SUPABASE_SERVICE_KEY  المفتاح السري من Supabase
ADMIN_PASSWORD        كلمة سر /admin
(اختياري) RESEND_API_KEY + NOTIFY_EMAIL   إشعار إيميل لما استمارة تجي
(اختياري) CRON_SECRET                      حماية رابط keepalive

## تعديلات الموقع
- الصورة / العنوان / المواعيد / الخريطة / الآراء: أول السكريبت في index.html (const CFG)
- الرقم وفيسبوك: index.html
- أسئلة الاستمارة: form.html

## بعد أي رفع: Vercel بينشر لوحده بعد دقيقة، واعمل Ctrl+Shift+R
