-- Contador de uso sencillo y SIN datos personales.
-- Solo se guardan totales por día: no hay IP, ni identificador del aparato, ni cookies, ni quién fue.
-- La app avisa con contar_uso('persona' | 'persona_instalada' | 'apertura' | 'carta').
-- «persona»: el aparato se cuenta una vez al día (la app recuerda la fecha en su propio almacenamiento
-- y no la envía). Los días van en hora del centro de México.

create table if not exists public.uso_diario (
  dia    date not null,
  evento text not null,
  total  integer not null default 0,
  primary key (dia, evento)
);
alter table public.uso_diario enable row level security;   -- sin políticas: nadie lo lee directo
grant select, insert, update, delete on public.uso_diario to service_role;

create or replace function public.contar_uso(que text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if que not in ('persona', 'persona_instalada', 'apertura', 'carta') then return; end if;
  insert into public.uso_diario (dia, evento, total)
  values ((now() at time zone 'America/Mexico_City')::date, que, 1)
  on conflict (dia, evento) do update set total = public.uso_diario.total + 1;
end $$;
revoke all on function public.contar_uso(text) from public;
grant execute on function public.contar_uso(text) to anon, authenticated;

-- Quién puede ver el panel de estadísticas (estadisticas.html).
create table if not exists public.administradores (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.administradores enable row level security;
grant select, insert, update, delete on public.administradores to service_role;
insert into public.administradores (user_id)
  select id from auth.users where email in ('snucleodigital@gmail.com', 'lorenapaolavazmu@gmail.com')
  on conflict (user_id) do nothing;

-- Datos del panel: solo para administradores.
create or replace function public.panel_uso(dias integer default 30) returns json
language plpgsql security definer set search_path = public as $$
declare
  hoy date := (now() at time zone 'America/Mexico_City')::date;
  r json;
begin
  if not exists (select 1 from public.administradores where user_id = auth.uid()) then
    raise exception 'sin permiso';
  end if;
  select json_build_object(
    'hoy', hoy,
    'cuentas', (select count(*) from auth.users),
    'cuentas_sin_admin', (select count(*) from auth.users u
                          where not exists (select 1 from public.administradores a where a.user_id = u.id)),
    'cuentas_con_cartas', (select count(distinct user_id) from public.cartas),
    'cartas_guardadas', (select count(*) from public.cartas),
    'pro_pagando', (select count(*) from public.suscripciones where estado = 'authorized'),
    'dias', coalesce((
      select json_agg(json_build_object(
        'dia', d.dia,
        'personas', coalesce((select total from public.uso_diario where dia = d.dia and evento = 'persona'), 0),
        'instaladas', coalesce((select total from public.uso_diario where dia = d.dia and evento = 'persona_instalada'), 0),
        'aperturas', coalesce((select total from public.uso_diario where dia = d.dia and evento = 'apertura'), 0),
        'cartas', coalesce((select total from public.uso_diario where dia = d.dia and evento = 'carta'), 0),
        'cuentas_nuevas', (select count(*) from auth.users
                           where (created_at at time zone 'America/Mexico_City')::date = d.dia)
      ) order by d.dia desc)
      from (select generate_series(hoy - (greatest(dias, 1) - 1), hoy, interval '1 day')::date as dia) d
    ), '[]'::json)
  ) into r;
  return r;
end $$;
revoke all on function public.panel_uso(integer) from public;
grant execute on function public.panel_uso(integer) to authenticated;
