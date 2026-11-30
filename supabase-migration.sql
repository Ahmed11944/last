-- ترقية قاعدة البيانات لنظام تسجيل الدخول الجديد
-- شغّله في Supabase > SQL Editor مرة واحدة. آمن تشغيله أكتر من مرة ومش بيمسح بيانات.

-- 1) محاولات تسجيل الدخول (للحد والقفل المؤقت)
create table if not exists login_attempts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ip_hash text not null,
  ok boolean not null default false
);
create index if not exists login_attempts_ip_idx on login_attempts (ip_hash, created_at);
alter table login_attempts enable row level security;

-- 2) سجل المراجعة (audit) — كان ناقص من الملف الأصلي وبتستخدمه دوال الحماية
create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  action text not null,
  detail text,
  ip_hash text
);
alter table audit_log enable row level security;

-- 3) محتوى الموقع — كان ناقص من الملف الأصلي وبتستخدمه api/content.js
create table if not exists site_content (
  key text primary key,
  value jsonb,
  prev jsonb,
  updated_at timestamptz not null default now()
);
alter table site_content enable row level security;

-- 4) حالة الاستمارة وملاحظات الدكتورة (للوحة التحكم الجديدة)
alter table intakes add column if not exists status text not null default 'new';
alter table intakes add column if not exists admin_note text;
