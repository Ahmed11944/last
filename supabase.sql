create table if not exists intakes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  data jsonb not null
);

-- سلة المحذوفات: السجل المحذوف بيتحط له تاريخ هنا بدل ما يتمسح
alter table intakes add column if not exists deleted_at timestamptz;
create index if not exists intakes_deleted_at_idx on intakes (deleted_at);

alter table intakes enable row level security;
