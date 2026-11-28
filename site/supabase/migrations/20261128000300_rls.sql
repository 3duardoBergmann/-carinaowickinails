-- =====================================================================
-- Row Level Security
-- O servidor Next.js acessa o banco por conexão de servidor (DATABASE_URL),
-- nunca exposta ao navegador. As políticas abaixo protegem os dados caso a
-- chave pública (anon) do Supabase seja usada diretamente pela API REST.
-- =====================================================================

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where auth_user_id = auth.uid())
$$;

alter table settings              enable row level security;
alter table professionals         enable row level security;
alter table services              enable row level security;
alter table professional_services enable row level security;
alter table weekly_hours          enable row level security;
alter table schedule_exceptions   enable row level security;
alter table time_blocks           enable row level security;
alter table customers             enable row level security;
alter table bookings              enable row level security;
alter table booking_items         enable row level security;
alter table booking_events        enable row level security;
alter table admin_users           enable row level security;
alter table otp_codes             enable row level security;
alter table rate_limits           enable row level security;

-- Catálogo público: somente leitura do que está ativo
drop policy if exists services_public_read on services;
create policy services_public_read on services for select to anon, authenticated using (active);

drop policy if exists professionals_public_read on professionals;
create policy professionals_public_read on professionals for select to anon, authenticated using (active);

drop policy if exists professional_services_public_read on professional_services;
create policy professional_services_public_read on professional_services for select to anon, authenticated using (true);

-- Administradoras autenticadas: acesso completo às tabelas operacionais
do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'professionals', 'services', 'professional_services', 'weekly_hours',
    'schedule_exceptions', 'time_blocks', 'customers', 'bookings', 'booking_items', 'booking_events'
  ] loop
    execute format('drop policy if exists %I on %I', t || '_admin_all', t);
    execute format(
      'create policy %I on %I for all to authenticated using (is_admin()) with check (is_admin())',
      t || '_admin_all', t
    );
  end loop;
end $$;

drop policy if exists admin_users_self_read on admin_users;
create policy admin_users_self_read on admin_users for select to authenticated using (auth_user_id = auth.uid());

-- Nenhum acesso público a dados pessoais, códigos e limites
revoke all on customers, bookings, booking_items, booking_events, admin_users, otp_codes, rate_limits from anon;
revoke all on otp_codes, rate_limits from authenticated;

-- Funções de escrita só podem ser chamadas pelo servidor
revoke execute on function create_booking(jsonb) from public;
revoke execute on function cancel_booking(uuid, text, text) from public;
revoke execute on function reschedule_booking(uuid, timestamptz, text, boolean, boolean) from public;
revoke execute on function update_booking_item(uuid, timestamptz, uuid, text, boolean) from public;
revoke execute on function set_booking_status(uuid, text, text) from public;
revoke execute on function hit_rate_limit(text, int, int) from public;
