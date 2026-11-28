-- =====================================================================
-- Carina Owicki Nails — estrutura do sistema de agendamento próprio
-- Fonte oficial das reservas. Sem integração com sistemas externos.
-- =====================================================================

-- ---------- Configurações (linha única) ----------
create table if not exists settings (
  id                  smallint primary key default 1 check (id = 1),
  business_name       text        not null default 'Carina Owicki Nail Designer',
  timezone            text        not null default 'America/Sao_Paulo',
  slot_interval_min   integer     not null default 30  check (slot_interval_min between 5 and 120),
  min_notice_min      integer     not null default 120 check (min_notice_min between 0 and 10080),
  buffer_min          integer     not null default 0   check (buffer_min between 0 and 120),
  booking_window_days integer     not null default 60  check (booking_window_days between 1 and 365),
  cancel_notice_hours integer     not null default 24  check (cancel_notice_hours between 0 and 720),
  allow_client_cancel boolean     not null default true,
  allow_client_reschedule boolean not null default true,
  cancellation_policy text        not null default '',
  booking_enabled     boolean     not null default false,  -- agenda pública só abre após migração do sistema antigo
  hours_confirmed     boolean     not null default false,  -- jornada inicial precisa ser confirmada pela administradora
  updated_at          timestamptz not null default now()
);
insert into settings (id) values (1) on conflict do nothing;

-- ---------- Profissionais ----------
create table if not exists professionals (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 2 and 80),
  photo_url   text,
  bio         text not null default '',
  active      boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- Serviços ----------
create table if not exists services (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(trim(name)) between 2 and 80),
  description  text not null default '',
  category     text not null default 'Mãos',
  price_cents  integer not null check (price_cents >= 0),
  duration_min integer not null check (duration_min between 5 and 600 and duration_min % 5 = 0),
  active       boolean not null default true,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists services_name_uq on services (lower(name));

-- ---------- Profissional x Serviço ----------
create table if not exists professional_services (
  professional_id uuid not null references professionals(id) on delete cascade,
  service_id      uuid not null references services(id) on delete cascade,
  primary key (professional_id, service_id)
);
create index if not exists professional_services_service_idx on professional_services (service_id);

-- ---------- Jornada semanal (com intervalo opcional) ----------
create table if not exists weekly_hours (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  weekday         smallint not null check (weekday between 0 and 6), -- 0 = domingo
  start_time      time not null,
  end_time        time not null,
  break_start     time,
  break_end       time,
  unique (professional_id, weekday),
  check (start_time < end_time),
  check ((break_start is null) = (break_end is null)),
  check (break_start is null or (break_start > start_time and break_end < end_time and break_start < break_end))
);

-- ---------- Exceções por data (folga ou horário especial) ----------
create table if not exists schedule_exceptions (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  date            date not null,
  closed          boolean not null default true,
  start_time      time,
  end_time        time,
  break_start     time,
  break_end       time,
  note            text not null default '',
  unique (professional_id, date),
  check (closed or (start_time is not null and end_time is not null and start_time < end_time)),
  check ((break_start is null) = (break_end is null))
);

-- ---------- Bloqueios de horário ----------
create table if not exists time_blocks (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid references professionals(id) on delete cascade, -- null = todas as profissionais
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  reason          text not null default '',
  created_by      text not null default 'admin',
  created_at      timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists time_blocks_range_idx on time_blocks using gist (tstzrange(starts_at, ends_at, '[)'));

-- ---------- Clientes ----------
create table if not exists customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 2 and 120),
  phone      text not null unique check (phone ~ '^55[1-9][0-9]9[0-9]{8}$'), -- celular BR normalizado
  email      text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Agendamentos ----------
create table if not exists bookings (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,
  customer_id       uuid not null references customers(id) on delete restrict,
  contact_name      text not null,
  contact_phone     text not null,
  contact_email     text,
  status            text not null default 'confirmed'
                    check (status in ('confirmed', 'cancelled', 'completed', 'no_show')),
  total_cents       integer not null check (total_cents >= 0),
  customer_notes    text not null default '',
  source            text not null default 'site' check (source in ('site', 'admin', 'import')),
  idempotency_key   text unique,
  manage_token_hash text unique,
  cancel_reason     text,
  cancelled_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists bookings_customer_idx on bookings (customer_id);
create index if not exists bookings_created_idx on bookings (created_at desc);

-- ---------- Itens do agendamento ----------
create table if not exists booking_items (
  id              uuid primary key default gen_random_uuid(),
  booking_id      uuid not null references bookings(id) on delete cascade,
  service_id      uuid not null references services(id) on delete restrict,
  professional_id uuid not null references professionals(id) on delete restrict,
  service_name    text not null,      -- registro histórico
  duration_min    integer not null,   -- registro histórico
  price_cents     integer not null check (price_cents >= 0), -- valor registrado (não muda com o catálogo)
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  blocked_until   timestamptz not null, -- fim + intervalo entre atendimentos
  position        smallint not null default 0,
  active          boolean not null default true, -- false quando o agendamento é cancelado
  check (ends_at > starts_at),
  check (blocked_until >= ends_at),
  -- Garantia final contra reservas sobrepostas, inclusive em requisições simultâneas:
  constraint booking_items_no_overlap exclude using gist (
    professional_id with =,
    tstzrange(starts_at, blocked_until, '[)') with &&
  ) where (active)
);
create index if not exists booking_items_booking_idx on booking_items (booking_id);
create index if not exists booking_items_start_idx on booking_items (starts_at);

-- ---------- Histórico de alterações ----------
create table if not exists booking_events (
  id         bigserial primary key,
  booking_id uuid not null references bookings(id) on delete cascade,
  at         timestamptz not null default now(),
  actor      text not null,
  action     text not null,
  details    jsonb not null default '{}'::jsonb
);
create index if not exists booking_events_booking_idx on booking_events (booking_id, at);

-- ---------- Administradoras ----------
create table if not exists admin_users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  name          text not null default '',
  auth_user_id  uuid unique,  -- id do usuário no Supabase Auth (produção)
  password_hash text,         -- somente para o modo local sem Supabase
  created_at    timestamptz not null default now()
);

-- ---------- Códigos de verificação (Meus agendamentos) ----------
create table if not exists otp_codes (
  id          uuid primary key default gen_random_uuid(),
  phone       text not null,
  code_hash   text not null,
  expires_at  timestamptz not null,
  attempts    integer not null default 0,
  consumed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists otp_codes_phone_idx on otp_codes (phone, created_at desc);

-- ---------- Limitação de tentativas ----------
create table if not exists rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (key, window_start)
);
