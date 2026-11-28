# نظام حماية الموقع الطبي - د/ علا خالد

## نظرة عامة
نظام حماية متعدد الطبقات يحمي بيانات المرضى ولوحة التحكم الخاصة بالدكتورة من الهجمات الشائعة على الويب.

## الطبقات المطبقة

### 1. Content Security Policy (CSP)
في `vercel.cnf` — يمنع تحميل أي سكريبت أو أسلوب أو صورة من مصادر غير موثوقة، ويمنع تضمين الموقع داخل iframe (frame-ancestors 'none').

### 2. HTTP Security Headers
- `X-Content-Type-Options: nosniff` — prevents MIME sniffing
- `X-Frame-Options: DENY` — prevents clickjacking
- `X-XSS-Protection: 1; mode=block` — XSS filter
- `Strict-Transport-Security` — forces HTTPS
- `Referrer-Policy: strict-origin-when-cross-origin` — hides referrer info
- `Permissions-Policy` — disables camera, microphone, geolocation

### 3. CSRF Protection (Cross-Site Request Forgery)
- كل طلب تعديل (إرسال استمارة، حذف، استرجاع) يتطلب رمز CSRF صالح
- الرمز يُجلب من `/api/csrf` ويُرفق مع كل طلب
- الرمز صالح لدقيقة واحدة ويُعاد تجديده تلقائياً
- بدون الرمز الصحيح، السيرفر يرفض الطلب (403)

### 4. Bot & Spam Protection (`/api/submit`)
- **Honeypot field** (`hp_x`): حقل مخفي لا يراه البشر، البوتات تمليه → الطلب يُرفض
- **Time-based check**: الإرسال أسرع من 4 ثواني يُعتبر بوت → يُرفض
- **Rate limiting**: أقصى 10 استمارات في الساعة من نفس عنوان IP (يتم تجزئة IP قبل التخزين)
- **Input validation**: التحقق من الاسم والهاتف كحد أدنى، وحجم البياناتmaximum 50KB

### 5. لوحة التحكم (`/admin`) — حماية متعددة
- **كلمة مرور مطلوبة** لكل طلب (تُرسل في رأس `x-admin-password`)
- **تجزئة كلمة المرور** côté السيرفر باستخدام SHA-256 مع timing-safe comparison
- **تأخير 800毫秒** عند فشل تسجيل الدخول لتبطئ هجمات brute force
- **إغلاق مؤقت**: بعد 5 محاولات فاشلة، تُغلق اللوحة لمدة 15 دقيقة
- **تجلسة تنتهي تلقائياً** بعد 30 دقيقة من عدم النشاط
- **CSRF protection** على جميع عمليات التعديل (حذف، استرجاع، إفراغ سلة)
- **تخزين كلمة المرور في sessionStorage/localStorage** فقط (لا تُرسل إلا في رؤوس الطلبات)

### 6. حماية من استيراد بيانات خبيثة (CSV Injection)
في `admin.html`، دالة `exportCsv` تضيف علامة اقتباس أمام القيم التي تبدأ بـ `=`, `@`, `\t`, `\r`, `+`, `-` لمنع حقن الصيغ الضارة في برامج الجداول.

### 7. XSS Protection
كل المحتوى الذي يُعرض من قاعدة بيانات يتم تمريره عبر دالة `esc()` التي تحرف الرموز الخاصة (`<`, `>`, `"`, `'`, `&`) لمنع تشغيل سكريبتات خبيثة.

## متطلبات البيئة (Vercel Environment Variables)
يجب ضبط هذه المتغيرات في لوحة تحكم Vercel:

| المتغير | الوصف |
|--------|-------|
| `SUPABASE_URL` | رابط مشروع Supabase (بدون `/rest/v1/`) |
| `SUPABASE_SERVICE_KEY` | مفتاح الخدمة السري من Supabase |
| `ADMIN_PASSWORD` | كلمة سر لوحة التحكم (تُستخدم أيضاً كسر CSRF) |
| `RESEND_API_KEY` | (اختياري) لإرسال إشعارات إيميل عند وصول استمارة |
| `NOTIFY_EMAIL` | (اختياري) الإيميل الذي تصله الإشعارات |
| `CRON_SECRET` | (اختياري) حماية رابط keepalive |

## ملفات النظام المحدثة
- `vercel.cnf` — رؤوس الأمان وإعادة التوجيه
- `api/submit.js` — استلام الاستمارات مع CSRF، rate limiting، وحماية البوتات
- `api/csrf.js` — توفير رموز CSRF للصفحة الأمامية
- `api/intakes.js` — لوحة الدكتورة مع CSRF وحماية من التعديل غير المصرح
- `api/keepalive.js` — إبقاء Supabase نشطاً (مع حماية CRON_SECRET)
- `form.html` — استمارة المريض مع جلب رمز CSRF تلقائياً
- `admin.html` — لوحة التحكم مع session timeout، brute force protection، وتأمين XSS
- `supabase.sql` — قاعدة البيانات (يُرفع مرة واحدة في Supabase)

## خطوات النشر
1. ارفع جميع الملفات على GitHub
2. Verbind Vercel مع المستودع
3. أضف متغيرات البيئة في إعدادات Vercel
4. شغّل `supabase.sql` في محرر SQL في Supabase لإنشاء الجدول `intakes`
5. نشر الموقع وتجربة الاستمارة ولوحة التحكم

## ملاحظات هامة
- لا تشارك `ADMIN_PASSWORD` أو `SUPABASE_SERVICE_KEY` مع أي أحد
- غير كلمة سر الأدمن دورياً
- راجع سجلات Vercel دورياً للكشف عن أي محاولات اختراق
- نظام الحماية يقلل المخاطر ولكن لا يلغيها بالكامل — حافظ على تحديث系统 دائماً
