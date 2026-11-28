-- =====================================================================
-- Regras de disponibilidade e operações transacionais de agendamento.
-- Toda reserva passa por estas funções; o frontend nunca decide sozinho.
-- =====================================================================

create or replace function app_tz() returns text
language sql stable as $$ select timezone from settings where id = 1 $$;

-- Converte data + hora local do estúdio em timestamptz
create or replace function local_ts(p_date date, p_time time) returns timestamptz
language sql stable as $$ select (p_date + p_time) at time zone app_tz() $$;

-- Janelas de atendimento de uma profissional em um dia (jornada − intervalo, ou exceção da data)
create or replace function pro_day_windows(p_pro uuid, p_date date)
returns table (win_start timestamptz, win_end timestamptz)
language plpgsql stable as $$
declare
  ex  schedule_exceptions%rowtype;
  wh  weekly_hours%rowtype;
  s time; e time; bs time; be time;
begin
  if not exists (select 1 from professionals where id = p_pro and active) then
    return;
  end if;
  select * into ex from schedule_exceptions where professional_id = p_pro and date = p_date;
  if found then
    if ex.closed then return; end if;
    s := ex.start_time; e := ex.end_time; bs := ex.break_start; be := ex.break_end;
  else
    select * into wh from weekly_hours
      where professional_id = p_pro and weekday = extract(dow from p_date)::int;
    if not found then return; end if;
    s := wh.start_time; e := wh.end_time; bs := wh.break_start; be := wh.break_end;
  end if;

  if bs is null then
    win_start := local_ts(p_date, s); win_end := local_ts(p_date, e); return next;
  else
    win_start := local_ts(p_date, s);  win_end := local_ts(p_date, bs); return next;
    win_start := local_ts(p_date, be); win_end := local_ts(p_date, e);  return next;
  end if;
end $$;

-- Verifica se um intervalo está livre para a profissional
create or replace function is_slot_free(
  p_pro uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_blocked_until timestamptz,
  p_check_hours boolean default true,
  p_ignore_booking uuid default null
) returns boolean
language plpgsql stable as $$
declare
  d date;
begin
  if p_check_hours then
    d := (p_start at time zone app_tz())::date;
    if not exists (
      select 1 from pro_day_windows(p_pro, d) w
      where p_start >= w.win_start and p_end <= w.win_end
    ) then
      return false;
    end if;
  end if;

  if exists (
    select 1 from time_blocks tb
    where (tb.professional_id is null or tb.professional_id = p_pro)
      and tstzrange(tb.starts_at, tb.ends_at, '[)') && tstzrange(p_start, p_end, '[)')
  ) then
    return false;
  end if;

  if exists (
    select 1 from booking_items bi
    where bi.active
      and bi.professional_id = p_pro
      and (p_ignore_booking is null or bi.booking_id <> p_ignore_booking)
      and tstzrange(bi.starts_at, bi.blocked_until, '[)') && tstzrange(p_start, p_blocked_until, '[)')
  ) then
    return false;
  end if;

  return true;
end $$;

-- Resolve uma sequência de serviços: duração oficial, deslocamento e intervalo de cada item
create or replace function resolve_chain(p_items jsonb)
returns table (
  pos int, service_id uuid, professional_id uuid, service_name text,
  duration_min int, price_cents int, offset_min int, buffer_min int
)
language plpgsql stable as $$
declare
  st settings%rowtype;
  n int := coalesce(jsonb_array_length(p_items), 0);
  i int;
  it jsonb;
  a_sid uuid[] := '{}'; a_pid uuid[] := '{}'; a_name text[] := '{}';
  a_dur int[] := '{}'; a_price int[] := '{}';
  v_svc services%rowtype;
  acc int := 0;
begin
  if n = 0 or n > 8 then raise exception 'INVALID_ITEMS'; end if;
  select * into st from settings where id = 1;

  for i in 0..n-1 loop
    it := p_items->i;
    select * into v_svc from services s where s.id = (it->>'service_id')::uuid and s.active;
    if not found then raise exception 'SERVICE_UNAVAILABLE'; end if;
    if not exists (
      select 1 from professional_services ps join professionals p on p.id = ps.professional_id
      where ps.service_id = v_svc.id and ps.professional_id = (it->>'professional_id')::uuid and p.active
    ) then
      raise exception 'PROFESSIONAL_NOT_ENABLED';
    end if;
    a_sid := a_sid || v_svc.id;
    a_pid := a_pid || (it->>'professional_id')::uuid;
    a_name := a_name || v_svc.name;
    a_dur := a_dur || v_svc.duration_min;
    a_price := a_price || v_svc.price_cents;
  end loop;

  for i in 1..n loop
    pos := i - 1;
    service_id := a_sid[i];
    professional_id := a_pid[i];
    service_name := a_name[i];
    duration_min := a_dur[i];
    price_cents := a_price[i];
    offset_min := acc;
    -- intervalo só entra quando a mesma profissional não segue direto para o próximo item
    buffer_min := case when i < n and a_pid[i + 1] = a_pid[i] then 0 else st.buffer_min end;
    acc := acc + a_dur[i];
    return next;
  end loop;
end $$;

-- Horários iniciais disponíveis em uma data para uma sequência de serviços consecutivos
create or replace function available_slots(p_date date, p_items jsonb, p_ignore_booking uuid default null)
returns setof timestamptz
language plpgsql stable as $$
declare
  st settings%rowtype;
  a_pro uuid[]; a_dur int[]; a_off int[]; a_buf int[];
  n int; i int;
  w record;
  t timestamptz; s timestamptz; e timestamptz;
  ok boolean;
  earliest timestamptz;
  today date;
begin
  select * into st from settings where id = 1;
  select array_agg(c.professional_id order by c.pos), array_agg(c.duration_min order by c.pos),
         array_agg(c.offset_min order by c.pos),      array_agg(c.buffer_min order by c.pos)
    into a_pro, a_dur, a_off, a_buf
  from resolve_chain(p_items) c;
  n := array_length(a_pro, 1);

  earliest := now() + make_interval(mins => st.min_notice_min);
  today := (now() at time zone st.timezone)::date;
  if p_date < today or p_date > today + st.booking_window_days then return; end if;

  for w in select * from pro_day_windows(a_pro[1], p_date) order by 1 loop
    t := w.win_start;
    while t + make_interval(mins => a_dur[1]) <= w.win_end loop
      if t >= earliest then
        ok := true;
        for i in 1..n loop
          s := t + make_interval(mins => a_off[i]);
          e := s + make_interval(mins => a_dur[i]);
          if not is_slot_free(a_pro[i], s, e, e + make_interval(mins => a_buf[i]), true, p_ignore_booking) then
            ok := false; exit;
          end if;
        end loop;
        if ok then return next t; end if;
      end if;
      t := t + make_interval(mins => st.slot_interval_min);
    end loop;
  end loop;
end $$;

-- Dias com pelo menos um horário livre
create or replace function available_days(p_from date, p_to date, p_items jsonb, p_ignore_booking uuid default null)
returns setof date
language plpgsql stable as $$
declare
  d date;
begin
  if p_to - p_from > 62 then raise exception 'RANGE_TOO_LARGE'; end if;
  d := p_from;
  while d <= p_to loop
    if exists (select 1 from available_slots(d, p_items, p_ignore_booking)) then
      return next d;
    end if;
    d := d + 1;
  end loop;
end $$;

-- Gera código curto e legível do agendamento
create or replace function new_booking_code() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from bookings where code = c);
  end loop;
  return c;
end $$;

-- Trava por profissional (ordem fixa evita deadlock) para serializar reservas concorrentes
create or replace function lock_professionals(p_ids uuid[]) returns void
language plpgsql volatile as $$
declare
  v uuid;
begin
  for v in select distinct x from unnest(p_ids) x order by x loop
    perform pg_advisory_xact_lock(hashtextextended('pro:' || v::text, 0));
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Cria um agendamento completo de forma transacional
-- p = {
--   idempotency_key, manage_token_hash, source, actor, admin, skip_hours, notes,
--   customer: {name, phone, email},
--   items: [{service_id, professional_id, starts_at}]
-- }
-- ---------------------------------------------------------------------
create or replace function create_booking(p jsonb) returns jsonb
language plpgsql volatile as $$
declare
  st settings%rowtype;
  v_admin boolean := coalesce((p->>'admin')::boolean, false);
  v_check_hours boolean;
  v_key text := nullif(p->>'idempotency_key', '');
  v_existing bookings%rowtype;
  v_name text := trim(coalesce(p->'customer'->>'name', ''));
  v_phone text := coalesce(p->'customer'->>'phone', '');
  v_email text := nullif(lower(trim(coalesce(p->'customer'->>'email', ''))), '');
  v_items jsonb := p->'items';
  v_actor text := coalesce(nullif(p->>'actor', ''), 'cliente');
  n int; i int; it jsonb;
  v_customer uuid; v_booking uuid; v_code text; v_total int := 0;
  v_svc services%rowtype; v_pro professionals%rowtype;
  v_start timestamptz; v_end timestamptz; v_bu timestamptz; v_buf int;
  v_next jsonb;
  v_pro_ids uuid[];
  v_earliest timestamptz; v_today date;
  v_local time;
begin
  select * into st from settings where id = 1;
  v_check_hours := not (v_admin and coalesce((p->>'skip_hours')::boolean, false));

  if v_key is not null then
    select * into v_existing from bookings where idempotency_key = v_key;
    if found then
      return jsonb_build_object('id', v_existing.id, 'code', v_existing.code, 'duplicate', true);
    end if;
  end if;

  if not v_admin and not st.booking_enabled then raise exception 'BOOKING_DISABLED'; end if;

  n := coalesce(jsonb_array_length(v_items), 0);
  if n = 0 or n > 8 then raise exception 'INVALID_ITEMS'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'INVALID_NAME'; end if;
  if v_phone !~ '^55[1-9][0-9]9[0-9]{8}$' then raise exception 'INVALID_PHONE'; end if;

  select array_agg((x->>'professional_id')::uuid) into v_pro_ids from jsonb_array_elements(v_items) x;
  perform lock_professionals(v_pro_ids);

  -- após a trava, uma tentativa repetida e simultânea encontra a primeira já gravada
  if v_key is not null then
    select * into v_existing from bookings where idempotency_key = v_key;
    if found then
      return jsonb_build_object('id', v_existing.id, 'code', v_existing.code, 'duplicate', true);
    end if;
  end if;

  v_earliest := now() + make_interval(mins => st.min_notice_min);
  v_today := (now() at time zone st.timezone)::date;

  insert into customers (name, phone, email) values (v_name, v_phone, v_email)
  on conflict (phone) do update set
    email = coalesce(customers.email, excluded.email),
    name = case when v_admin then excluded.name else customers.name end,
    updated_at = now()
  returning id into v_customer;

  v_code := new_booking_code();
  insert into bookings (code, customer_id, contact_name, contact_phone, contact_email, total_cents,
                        customer_notes, source, idempotency_key, manage_token_hash)
  values (v_code, v_customer, v_name, v_phone, v_email, 0,
          left(coalesce(p->>'notes', ''), 1000),
          coalesce(nullif(p->>'source', ''), case when v_admin then 'admin' else 'site' end),
          v_key, nullif(p->>'manage_token_hash', ''))
  returning id into v_booking;

  for i in 0..n-1 loop
    it := v_items->i;
    select * into v_svc from services where id = (it->>'service_id')::uuid;
    if not found or (not v_svc.active and not v_admin) then raise exception 'SERVICE_UNAVAILABLE'; end if;
    select * into v_pro from professionals where id = (it->>'professional_id')::uuid;
    if not found or (not v_pro.active and not v_admin) then raise exception 'PROFESSIONAL_UNAVAILABLE'; end if;
    if not v_admin and not exists (
      select 1 from professional_services ps where ps.professional_id = v_pro.id and ps.service_id = v_svc.id
    ) then
      raise exception 'PROFESSIONAL_NOT_ENABLED';
    end if;

    v_start := (it->>'starts_at')::timestamptz;
    v_end := v_start + make_interval(mins => v_svc.duration_min);

    if not v_admin then
      if v_start < v_earliest then raise exception 'TOO_SOON'; end if;
      if (v_start at time zone st.timezone)::date > v_today + st.booking_window_days then raise exception 'TOO_FAR'; end if;
      v_local := (v_start at time zone st.timezone)::time;
      if i = 0 and (extract(hour from v_local) * 60 + extract(minute from v_local))::int % st.slot_interval_min <> 0 then
        raise exception 'SLOT_UNAVAILABLE';
      end if;
    end if;

    v_buf := st.buffer_min;
    if i < n - 1 then
      v_next := v_items->(i + 1);
      if (v_next->>'professional_id')::uuid = v_pro.id and (v_next->>'starts_at')::timestamptz = v_end then
        v_buf := 0;
      end if;
    end if;
    v_bu := v_end + make_interval(mins => v_buf);

    if not is_slot_free(v_pro.id, v_start, v_end, v_bu, v_check_hours, null) then
      raise exception 'SLOT_UNAVAILABLE';
    end if;

    insert into booking_items (booking_id, service_id, professional_id, service_name, duration_min,
                               price_cents, starts_at, ends_at, blocked_until, position)
    values (v_booking, v_svc.id, v_pro.id, v_svc.name, v_svc.duration_min,
            v_svc.price_cents, v_start, v_end, v_bu, i);
    v_total := v_total + v_svc.price_cents;
  end loop;

  update bookings set total_cents = v_total where id = v_booking;

  insert into booking_events (booking_id, actor, action, details)
  values (v_booking, v_actor, 'created',
          jsonb_build_object('source', coalesce(nullif(p->>'source', ''), case when v_admin then 'admin' else 'site' end),
                             'items', n, 'skip_hours', not v_check_hours));

  return jsonb_build_object('id', v_booking, 'code', v_code, 'duplicate', false);
end $$;

-- Cancela um agendamento e libera os horários
create or replace function cancel_booking(p_id uuid, p_actor text, p_reason text default null)
returns void language plpgsql volatile as $$
declare
  b bookings%rowtype;
begin
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if b.status = 'cancelled' then return; end if;
  update bookings set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, updated_at = now()
   where id = p_id;
  update booking_items set active = false where booking_id = p_id;
  insert into booking_events (booking_id, actor, action, details)
  values (p_id, p_actor, 'cancelled', jsonb_build_object('reason', p_reason, 'previous_status', b.status));
end $$;

-- Move o agendamento inteiro para um novo início, mantendo a sequência dos serviços
create or replace function reschedule_booking(p_id uuid, p_new_start timestamptz, p_actor text,
                                              p_admin boolean default false, p_skip_hours boolean default false)
returns void language plpgsql volatile as $$
declare
  st settings%rowtype;
  b bookings%rowtype;
  v_first timestamptz;
  v_delta interval;
  r record;
  v_old jsonb;
  v_pro_ids uuid[];
begin
  select * into st from settings where id = 1;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if b.status <> 'confirmed' then raise exception 'INVALID_STATUS'; end if;

  select array_agg(professional_id) into v_pro_ids from booking_items where booking_id = p_id;
  perform lock_professionals(v_pro_ids);

  select min(starts_at) into v_first from booking_items where booking_id = p_id;
  v_delta := p_new_start - v_first;

  if not p_admin then
    if p_new_start < now() + make_interval(mins => st.min_notice_min) then raise exception 'TOO_SOON'; end if;
    if (p_new_start at time zone st.timezone)::date > (now() at time zone st.timezone)::date + st.booking_window_days then
      raise exception 'TOO_FAR';
    end if;
  end if;

  select jsonb_agg(jsonb_build_object('item', id, 'starts_at', starts_at) order by position) into v_old
    from booking_items where booking_id = p_id;

  for r in select * from booking_items where booking_id = p_id order by position loop
    if not is_slot_free(r.professional_id, r.starts_at + v_delta, r.ends_at + v_delta, r.blocked_until + v_delta,
                        not (p_admin and p_skip_hours), p_id) then
      raise exception 'SLOT_UNAVAILABLE';
    end if;
  end loop;

  update booking_items
     set starts_at = starts_at + v_delta, ends_at = ends_at + v_delta, blocked_until = blocked_until + v_delta
   where booking_id = p_id;
  update bookings set updated_at = now() where id = p_id;

  insert into booking_events (booking_id, actor, action, details)
  values (p_id, p_actor, 'rescheduled', jsonb_build_object('from', v_old, 'new_start', p_new_start));
end $$;

-- Altera horário e/ou profissional de um único item (uso administrativo)
create or replace function update_booking_item(p_item uuid, p_start timestamptz, p_pro uuid, p_actor text,
                                               p_skip_hours boolean default false)
returns void language plpgsql volatile as $$
declare
  st settings%rowtype;
  it booking_items%rowtype;
  b bookings%rowtype;
  v_end timestamptz;
  v_bu timestamptz;
begin
  select * into st from settings where id = 1;
  select * into it from booking_items where id = p_item for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into b from bookings where id = it.booking_id;
  if b.status <> 'confirmed' then raise exception 'INVALID_STATUS'; end if;
  if not exists (select 1 from professionals where id = p_pro) then raise exception 'PROFESSIONAL_UNAVAILABLE'; end if;

  perform lock_professionals(array[it.professional_id, p_pro]);

  v_end := p_start + make_interval(mins => it.duration_min);
  v_bu := v_end + (it.blocked_until - it.ends_at);

  -- ignora apenas o próprio item: desativa temporariamente para a checagem
  update booking_items set active = false where id = p_item;
  if not is_slot_free(p_pro, p_start, v_end, v_bu, not p_skip_hours, null) then
    raise exception 'SLOT_UNAVAILABLE';
  end if;
  update booking_items
     set starts_at = p_start, ends_at = v_end, blocked_until = v_bu, professional_id = p_pro, active = true
   where id = p_item;
  update bookings set updated_at = now() where id = it.booking_id;

  insert into booking_events (booking_id, actor, action, details)
  values (it.booking_id, p_actor, 'item_updated',
          jsonb_build_object('item', p_item, 'service', it.service_name,
                             'from', jsonb_build_object('starts_at', it.starts_at, 'professional_id', it.professional_id),
                             'to',   jsonb_build_object('starts_at', p_start, 'professional_id', p_pro)));
end $$;

-- Altera status (concluído / não compareceu / reconfirmar)
create or replace function set_booking_status(p_id uuid, p_status text, p_actor text)
returns void language plpgsql volatile as $$
declare
  b bookings%rowtype;
  v_pro_ids uuid[];
begin
  if p_status not in ('confirmed', 'completed', 'no_show') then raise exception 'INVALID_STATUS'; end if;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if b.status = p_status then return; end if;
  if b.status = 'cancelled' then
    -- reativar exige que os horários continuem livres (a restrição de exclusão garante)
    select array_agg(professional_id) into v_pro_ids from booking_items where booking_id = p_id;
    perform lock_professionals(v_pro_ids);
    update booking_items set active = true where booking_id = p_id;
    update bookings set cancelled_at = null, cancel_reason = null where id = p_id;
  end if;
  update bookings set status = p_status, updated_at = now() where id = p_id;
  insert into booking_events (booking_id, actor, action, details)
  values (p_id, p_actor, 'status', jsonb_build_object('from', b.status, 'to', p_status));
end $$;

-- Limitação de tentativas por janela fixa. Retorna true se ainda dentro do limite.
create or replace function hit_rate_limit(p_key text, p_window_sec int, p_max int)
returns boolean language plpgsql volatile as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_sec) * p_window_sec);
  c int;
begin
  insert into rate_limits (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = rate_limits.count + 1
  returning count into c;
  delete from rate_limits where window_start < now() - interval '2 days';
  return c <= p_max;
end $$;
