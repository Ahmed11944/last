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

-- جدول لإدارة إعدادات الموقع
create table if not exists site_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table site_settings enable row level security;
