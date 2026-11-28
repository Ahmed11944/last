# موقع د/ علا خالد - Life Style Not Diet Style

## الملفات (لازم تفضل بالترتيب ده في GitHub)
```
index.html        الصفحة الرئيسية (التصميم + الأدوات + التواصل)
form.html         الاستمارة التفصيلية  (/form)
admin.html        لوحة الدكتورة        (/admin)
vercel.json       إعدادات (cleanUrls)
supabase.sql      جدول قاعدة البيانات (للتشغيل في Supabase مرة واحدة)
api/submit.js     استقبال الاستمارات وحفظها
api/intakes.js    لوحة الدكتورة: عرض / حذف / سلة المحذوفات / استرجاع
```

## متغيرات البيئة في Vercel (Settings > Environment Variables)
SUPABASE_URL          https://xxxx.supabase.co  (بدون /rest/v1/)
SUPABASE_SERVICE_KEY  المفتاح السري (secret) من Supabase
ADMIN_PASSWORD        كلمة سر لوحة الدكتورة

## تحديث الموقع
1. عدّل الملف على GitHub (القلم) أو ارفع النسخة الجديدة (Upload files).
2. Commit changes.
3. Vercel بينشر لوحده بعد دقيقة. اعمل Ctrl+Shift+R.
أي تغيير في متغيرات البيئة يحتاج Redeploy.

## مكان التعديلات الشائعة
- رقم التليفون / فيسبوك: index.html (ابحث عن 01110912456 و drolakhaled36)
- نصوص الموقع والخدمات: index.html
- أسئلة الاستمارة: form.html
