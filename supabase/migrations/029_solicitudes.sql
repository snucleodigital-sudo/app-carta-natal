-- Solicitudes de los servicios extra: «informe» (carta astral por correo), «pregunta» (una sola),
-- «consulta» (una hora con un astrólogo) y «tarot» (una hora, con numerología).
-- No cobra nada: solo guarda lo que la persona pide. Se ven en cielo.nucleodigital.studio/solicitudes.html
-- (solo administradores, tabla de la SQL 007). Se puede repetir sin romper nada.

create table if not exists public.solicitudes (
  id       uuid primary key default gen_random_uuid(),
  tipo     text not null check (tipo in ('informe', 'pregunta', 'consulta', 'tarot')),
  nombre   text not null check (char_length(nombre) between 1 and 80),
  correo   text not null check (char_length(correo) <= 120),
  mensaje  text check (char_length(mensaje) <= 1000),
  fecha    date,                       -- informe y pregunta: datos de nacimiento
  hora     time,                       -- null = no la sabe
  lugar    text check (char_length(lugar) <= 120),
  user_id  uuid references auth.users(id) on delete cascade,   -- null = sin cuenta
  atendida boolean not null default false,
  avisada  boolean not null default false,                     -- ya se mandó el correo de aviso
  creado   timestamptz not null default now()
);
create index if not exists solicitudes_creado_idx on public.solicitudes (creado desc);

-- Sin políticas: desde la app nadie lee ni escribe la tabla; todo pasa por las funciones de abajo.
alter table public.solicitudes enable row level security;
revoke all on public.solicitudes from public, anon, authenticated;
grant select, insert, update, delete on public.solicitudes to service_role;

-- Enviar una solicitud (con o sin cuenta). Devuelve su identificador.
create or replace function public.solicitar(datos jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t text := datos->>'tipo';
  n text := btrim(coalesce(datos->>'nombre', ''));
  c text := lower(btrim(coalesce(datos->>'correo', '')));
  m text := nullif(btrim(coalesce(datos->>'mensaje', '')), '');
  l text := nullif(btrim(coalesce(datos->>'lugar', '')), '');
  f date; h time; nuevo uuid; natal boolean := coalesce(t in ('informe', 'pregunta'), false);
begin
  begin
    f := nullif(datos->>'fecha', '')::date; h := nullif(datos->>'hora', '')::time;
  exception when others then raise exception 'datos';
  end;
  if t is null or t not in ('informe', 'pregunta', 'consulta', 'tarot') or char_length(n) not between 1 and 80
     or char_length(c) > 120 or c !~ '^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]{2,}$'
     or char_length(coalesce(m, '')) > 1000 or char_length(coalesce(l, '')) > 120
     or (natal and (f is null or l is null)) or (t in ('pregunta', 'consulta') and m is null) then
    raise exception 'datos';
  end if;
  -- Un turno a la vez, para que los límites no se puedan saltar con envíos simultáneos
  perform pg_advisory_xact_lock(hashtext('solicitudes'));
  -- Lo que promete el aviso de privacidad: se guardan 12 meses como máximo
  delete from solicitudes where creado < now() - interval '12 months';
  if (select count(*) from solicitudes where correo = c and creado > now() - interval '1 day') >= 3
     or (select count(*) from solicitudes where creado > now() - interval '1 day') >= 100 then
    raise exception 'limite';
  end if;
  insert into solicitudes (tipo, nombre, correo, mensaje, fecha, hora, lugar, user_id)
  values (t, n, c, m, case when natal then f end, case when natal then h end,
          case when natal then l end, auth.uid())
  returning id into nuevo;
  return nuevo;
end $$;

-- La usa aviso-solicitud.php: dice qué tipo de solicitud es, una sola vez y solo si es reciente.
-- No devuelve ningún dato de la persona.
create or replace function public.solicitud_por_avisar(sid uuid) returns text
language sql security definer set search_path = public as $$
  update solicitudes set avisada = true
  where id = sid and not avisada and creado > now() - interval '15 minutes'
  returning tipo;
$$;

-- Panel: solo administradores.
create or replace function public.solicitudes_panel() returns json
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'sin permiso'; end if;
  return coalesce((select json_agg(json_build_object('id', id, 'tipo', tipo, 'nombre', nombre, 'correo', correo,
    'mensaje', mensaje, 'fecha', fecha, 'hora', to_char(hora, 'HH24:MI'), 'lugar', lugar,
    'atendida', atendida, 'creado', creado) order by atendida, creado desc) from solicitudes), '[]'::json);
end $$;
create or replace function public.solicitud_atender(sid uuid, lista boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'sin permiso'; end if;
  update solicitudes set atendida = lista where id = sid;
end $$;
create or replace function public.solicitud_borrar(sid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'sin permiso'; end if;
  delete from solicitudes where id = sid;
end $$;

revoke all on function public.solicitar(jsonb), public.solicitud_por_avisar(uuid), public.solicitudes_panel(),
  public.solicitud_atender(uuid, boolean), public.solicitud_borrar(uuid) from public, anon, authenticated;
grant execute on function public.solicitar(jsonb), public.solicitud_por_avisar(uuid) to anon, authenticated;
grant execute on function public.solicitudes_panel(), public.solicitud_atender(uuid, boolean),
  public.solicitud_borrar(uuid) to authenticated;
