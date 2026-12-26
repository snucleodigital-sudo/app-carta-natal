-- Cupones: de acceso gratis (abren Pro unos días o sin fecha de fin) y de descuento (bajan el precio al contratar).
-- Se crean en cielo.nucleodigital.studio/cupones.html (solo administradores, tabla de la SQL 007).
-- Se ejecuta una vez en Supabase > SQL Editor; se puede repetir sin romper nada.

create table if not exists public.cupones (
  codigo     text primary key check (codigo ~ '^[A-Z0-9Ñ-]{4,24}$'),
  tipo       text not null check (tipo in ('gratis', 'descuento')),
  dias       integer check (dias between 1 and 3650),        -- gratis: días de Pro; null = sin fecha de fin
  porcentaje integer check (porcentaje between 5 and 80),    -- descuento: 80 % como máximo (el mensual queda en 16 MXN)
  planes     text not null default 'ambos' check (planes in ('ambos', 'mensual', 'anual')),
  max_usos   integer check (max_usos > 0),                   -- null = sin límite de personas
  vence      timestamptz,                                    -- hasta cuándo se puede usar; null = siempre
  activo     boolean not null default true,
  nota       text,                                           -- para quién es (solo lo ven los administradores)
  creado     timestamptz not null default now(),
  check ((tipo = 'descuento') = (porcentaje is not null))
);
create table if not exists public.cupones_usados (
  codigo  text not null references public.cupones(codigo) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  creado  timestamptz not null default now(),
  primary key (codigo, user_id)                              -- cada persona usa cada cupón una sola vez
);
create table if not exists public.cupones_fallos (           -- frena a quien prueba códigos al azar
  user_id uuid not null references auth.users(id) on delete cascade,
  creado  timestamptz not null default now()
);
create index if not exists cupones_fallos_idx on public.cupones_fallos (user_id, creado);

-- Sin políticas: desde la app nadie lee ni escribe estas tablas; todo pasa por las funciones de abajo.
alter table public.cupones enable row level security;
alter table public.cupones_usados enable row level security;
alter table public.cupones_fallos enable row level security;
revoke all on public.cupones, public.cupones_usados, public.cupones_fallos from anon, authenticated;
grant select, insert, update, delete on public.cupones, public.cupones_usados, public.cupones_fallos to service_role;

create or replace function public.cupon_limpio(texto text) returns text
language sql immutable set search_path = public as $$
  select upper(regexp_replace(coalesce(texto, ''), '\s', '', 'g'));
$$;

-- Motivo por el que esta persona no puede usar el cupón ('' = sí puede). Bloquea la fila para que
-- dos personas a la vez no se pasen del número de usos.
create or replace function public.cupon_motivo(uid uuid, cod text) returns text
language plpgsql security definer set search_path = public as $$
declare c public.cupones;
begin
  select * into c from cupones where codigo = cod for update;
  if not found then return 'no_existe'; end if;
  if not c.activo or (c.vence is not null and c.vence <= now()) then return 'vencido'; end if;
  if exists (select 1 from cupones_usados where codigo = cod and user_id = uid) then return 'usado'; end if;
  if c.max_usos is not null and (select count(*) from cupones_usados where codigo = cod) >= c.max_usos then return 'agotado'; end if;
  return '';
end;
$$;

-- La persona escribe su cupón. Gratis: abre Pro en el momento. Descuento: solo dice cuánto baja;
-- el uso se apunta al pagar (reservar_cupon).
create or replace function public.canjear_cupon(codigo_escrito text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  cod text := cupon_limpio(codigo_escrito);
  c public.cupones;
  motivo text;
  fin timestamptz;
begin
  if uid is null then return jsonb_build_object('ok', false, 'motivo', 'sesion'); end if;
  if (select count(*) from cupones_fallos f where f.user_id = uid and f.creado > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  motivo := cupon_motivo(uid, cod);
  if motivo = 'no_existe' then insert into cupones_fallos (user_id) values (uid); end if;
  if motivo <> '' then return jsonb_build_object('ok', false, 'motivo', motivo); end if;

  if exists (select 1 from suscripciones s where s.user_id = uid and s.estado = 'authorized') then
    return jsonb_build_object('ok', false, 'motivo', 'ya_paga');
  end if;
  select * into c from cupones where codigo = cod;
  if c.tipo = 'descuento' then
    return jsonb_build_object('ok', true, 'tipo', 'descuento', 'codigo', cod, 'porcentaje', c.porcentaje, 'planes', c.planes);
  end if;

  insert into cupones_usados (codigo, user_id) values (cod, uid);
  if c.dias is null then
    fin := '2099-12-31 12:00:00-06';
  else   -- se suma a lo que ya tenga (otro regalo o un periodo pagado)
    fin := greatest(now(),
                    (select r.hasta from regalos r where r.user_id = uid),
                    (select s.pagado_hasta from suscripciones s where s.user_id = uid)) + make_interval(days => c.dias);
  end if;
  insert into regalos (user_id, hasta) values (uid, fin)
    on conflict (user_id) do update set hasta = greatest(regalos.hasta, excluded.hasta)
    returning hasta into fin;
  return jsonb_build_object('ok', true, 'tipo', 'gratis', 'hasta', fin);
end;
$$;

-- Solo para la función crear-suscripcion: aparta el uso antes de cobrar y lo devuelve si el pago falla.
create or replace function public.reservar_cupon(uid uuid, codigo_escrito text, plan_elegido text) returns integer
language plpgsql security definer set search_path = public as $$
declare cod text := cupon_limpio(codigo_escrito); c public.cupones;
begin
  if cupon_motivo(uid, cod) <> '' then return null; end if;
  select * into c from cupones where codigo = cod;
  if c.tipo <> 'descuento' or c.planes not in ('ambos', plan_elegido) then return null; end if;
  insert into cupones_usados (codigo, user_id) values (cod, uid);
  return c.porcentaje;
end;
$$;
create or replace function public.soltar_cupon(uid uuid, codigo_escrito text) returns void
language sql security definer set search_path = public as $$
  delete from cupones_usados where codigo = cupon_limpio(codigo_escrito) and user_id = uid;
$$;

-- Panel de cupones (cupones.html): solo administradores.
create or replace function public.cupones_panel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'sin permiso'; end if;
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
      'usos', (select count(*) from cupones_usados u where u.codigo = c.codigo),
      'vencido', c.vence is not null and c.vence <= now()) order by c.creado desc) from cupones c), '[]'::jsonb);
end;
$$;
create or replace function public.cupon_crear(datos jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  cod text := cupon_limpio(datos->>'codigo');
  t text := datos->>'tipo';
begin
  if not es_admin() then raise exception 'sin permiso'; end if;
  if cod = '' then cod := 'CIELO-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)); end if;
  insert into cupones (codigo, tipo, dias, porcentaje, planes, max_usos, vence, nota) values (
    cod, t,
    case when t = 'gratis' then (datos->>'dias')::int end,
    case when t = 'descuento' then (datos->>'porcentaje')::int end,
    case when t = 'descuento' then coalesce(datos->>'planes', 'ambos') else 'ambos' end,
    (datos->>'max_usos')::int,
    ((datos->>'vence')::date + 1)::timestamp at time zone 'America/Mexico_City',   -- hasta el final de ese día
    nullif(trim(datos->>'nota'), ''));
  return cod;
end;
$$;
-- Apagar un cupón impide usarlo a partir de ahora; quien ya lo usó conserva lo que tiene.
create or replace function public.cupon_activar(cod text, encender boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'sin permiso'; end if;
  update cupones set activo = encender where codigo = cod;
end;
$$;

-- Supabase deja llamar a cualquiera las funciones nuevas: aquí se cierra y se abre solo lo necesario.
revoke all on function public.cupon_limpio(text), public.cupon_motivo(uuid, text), public.canjear_cupon(text),
  public.reservar_cupon(uuid, text, text), public.soltar_cupon(uuid, text), public.cupones_panel(),
  public.cupon_crear(jsonb), public.cupon_activar(text, boolean) from public, anon, authenticated;
grant execute on function public.canjear_cupon(text), public.cupones_panel(), public.cupon_crear(jsonb),
  public.cupon_activar(text, boolean) to authenticated;
grant execute on function public.reservar_cupon(uuid, text, text), public.soltar_cupon(uuid, text) to service_role;

select 'Cupones listos' as resultado;
