-- شغّله في Supabase > SQL Editor. آمن تشغيله أكتر من مرة ومش بيمسح بيانات.
create table if not exists intakes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  data jsonb not null
);
alter table intakes add column if not exists deleted_at timestamptz;  -- سلة المحذوفات
alter table intakes add column if not exists ip_hash text;            -- حماية من الإرسال الوهمي
create index if not exists intakes_deleted_at_idx on intakes (deleted_at);
create index if not exists intakes_ip_hash_idx on intakes (ip_hash, created_at);
alter table intakes enable row level security;

-- محاولات دخول لوحة الدكتورة (للقفل بعد المحاولات الغلط)
create table if not exists admin_attempts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  ip_hash text not null,
  ok boolean not null
);
create index if not exists admin_attempts_idx on admin_attempts (ip_hash, created_at);
alter table admin_attempts enable row level security;

-- سجل النشاط (دخول، حذف، استرجاع، تصدير)
create table if not exists audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  action text not null,
  detail text,
  ip_hash text
);
alter table audit_log enable row level security;

-- ===== تعديل الموقع من اللوحة =====
create table if not exists site_content (
  key text primary key,
  value jsonb not null,
  prev jsonb,                                  -- النسخة السابقة (للرجوع)
  updated_at timestamptz not null default now()
);
alter table site_content enable row level security;

-- ===== الحجوزات =====
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'new',          -- new / confirmed / done / cancelled
  slot_date date not null,
  slot_time text not null,
  data jsonb not null,                         -- الاسم والتليفون والملاحظات (مشفّرة لو ENCRYPTION_KEY موجود)
  ip_hash text
);
-- ميعاد واحد = حجز واحد (الملغي بيفضّي الميعاد)
create unique index if not exists bookings_slot_uq on bookings (slot_date, slot_time) where status <> 'cancelled';
create index if not exists bookings_ip_idx on bookings (ip_hash, created_at);
alter table bookings enable row level security;

-- ===== مخزن صور الموقع (عام للقراءة، الرفع من السيرفر فقط) =====
insert into storage.buckets (id, name, public) values ('site-images', 'site-images', true) on conflict (id) do nothing;
