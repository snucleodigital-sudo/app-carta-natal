-- 031: Ver un anuncio para desbloquear (versión gratuita).
-- Se puede ejecutar varias veces sin romper nada.
--
-- Cómo funciona:
--   1. La app pide una «ficha» antes del anuncio (pedir_ficha). El servidor revisa que la persona no sea Pro
--      y que no haya pasado del límite del día.
--   2. Se muestra el anuncio. En la app de tienda lo pone AdMob; al terminar, Google avisa al servidor
--      (función anuncio-visto, verificada con la firma de Google) y se cobra la ficha (otorgar_ficha).
--      Para probar sin AdMob, las administradoras ven un anuncio simulado (simular_anuncio).
--   3. Ficha de texto: los textos completos de esa lectura quedan abiertos unas horas (desbloqueos).
--      Ficha de IA: una pregunta extra para «Pregúntale a tu cielo» (ia_creditos, SQL 012).

-- 1) Ajustes (se cambian aquí sin subir la app)
insert into public.ajustes (clave, valor) values
  ('anuncios_recompensa', 'prueba'),   -- 'no' | 'prueba' (solo administradoras) | 'si'
  ('anuncio_textos_dia', '3'),         -- lecturas que se pueden abrir con anuncio al día
  ('anuncio_ia_dia', '1'),             -- preguntas a la IA con anuncio al día
  ('anuncio_horas', '24'),             -- horas que queda abierto un texto
  ('admob_recompensa_android', 'ca-app-pub-3940256099942544/5224354917'),  -- anuncio de PRUEBA de Google
  ('admob_recompensa_ios', 'ca-app-pub-3940256099942544/1712485313')       -- anuncio de PRUEBA de Google
on conflict (clave) do nothing;

-- 2) Fichas: una por anuncio pedido
create table if not exists public.anuncio_fichas (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users on delete cascade,
  tipo     text not null check (tipo in ('texto', 'ia')),
  rutas    text[] not null default '{}',
  creado   timestamptz not null default now(),
  cobrada  timestamptz,
  origen   text,                 -- 'admob' | 'simulado'
  transaccion text unique        -- id de AdMob, para no cobrar dos veces
);
create index if not exists anuncio_fichas_user on public.anuncio_fichas (user_id, creado);
alter table public.anuncio_fichas enable row level security;
-- Sin políticas: solo las funciones de abajo la tocan.

-- 3) Textos abiertos por anuncio
create table if not exists public.desbloqueos (
  user_id uuid not null references auth.users on delete cascade,
  ruta    text not null,
  hasta   timestamptz not null,
  primary key (user_id, ruta)
);
alter table public.desbloqueos enable row level security;

create or replace function public.ajuste_int(k text, d int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select valor::int from ajustes where clave = k), d);
$$;

-- Inicio del día en la hora de México
create or replace function public.inicio_dia_mx() returns timestamptz
language sql stable as $$
  select date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
$$;

-- 4) Lo que le queda hoy a la persona (la app lo usa para mostrar o no el botón)
create or replace function public.cupo_anuncios()
returns jsonb language sql stable security definer set search_path = public as $$
  with u as (
    select count(*) filter (where tipo = 'texto')::int as textos, count(*) filter (where tipo = 'ia')::int as ia
    from anuncio_fichas where user_id = auth.uid() and cobrada is not null and cobrada >= inicio_dia_mx()
  )
  select jsonb_build_object(
    'activo', coalesce((select valor from ajustes where clave = 'anuncios_recompensa'), 'no'),
    'admin', public.es_admin(),
    'pro', public.es_pro(auth.uid()),
    'horas', ajuste_int('anuncio_horas', 24),
    'textos', greatest(ajuste_int('anuncio_textos_dia', 3) - u.textos, 0),
    'ia', greatest(ajuste_int('anuncio_ia_dia', 1) - u.ia, 0),
    'admob_android', (select valor from ajustes where clave = 'admob_recompensa_android'),
    'admob_ios', (select valor from ajustes where clave = 'admob_recompensa_ios')
  ) from u;
$$;

-- 5) Pedir ficha antes de mostrar el anuncio
create or replace function public.pedir_ficha(tipo_ficha text, rutas_pedidas text[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare c jsonb; r text[]; nueva uuid;
begin
  if auth.uid() is null then raise exception 'Entra en tu cuenta.'; end if;
  c := public.cupo_anuncios();
  if c->>'activo' = 'no' or (c->>'activo' = 'prueba' and not (c->>'admin')::boolean) then raise exception 'Los anuncios no están activos.'; end if;
  if (c->>'pro')::boolean then raise exception 'Ya tienes Pro.'; end if;
  if tipo_ficha = 'texto' then
    if (c->>'textos')::int <= 0 then raise exception 'Ya abriste las lecturas de hoy. Mañana hay más.'; end if;
    select coalesce(array_agg(x), '{}') into r from (
      select distinct x from unnest(rutas_pedidas) x where x in (select ruta from textos_pro) limit 8) s;
    if cardinality(r) = 0 then raise exception 'Esta lectura no tiene texto completo.'; end if;
  elsif tipo_ficha = 'ia' then
    if (c->>'ia')::int <= 0 then raise exception 'Ya usaste la pregunta de hoy. Mañana hay otra.'; end if;
    r := '{}';
  else raise exception 'Tipo desconocido.'; end if;
  -- Borra fichas viejas sin cobrar (anuncios que no se terminaron)
  delete from anuncio_fichas where user_id = auth.uid() and cobrada is null and creado < now() - interval '1 day';
  insert into anuncio_fichas (user_id, tipo, rutas) values (auth.uid(), tipo_ficha, r) returning id into nueva;
  return nueva;
end $$;

-- 6) Cobrar la ficha: abre los textos o suma la pregunta. Solo el servidor (función anuncio-visto) o simular_anuncio.
create or replace function public.otorgar_ficha(ficha uuid, origen_anuncio text, transaccion_anuncio text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare f anuncio_fichas;
begin
  update anuncio_fichas set cobrada = now(), origen = origen_anuncio, transaccion = transaccion_anuncio
    where id = ficha and cobrada is null and creado > now() - interval '1 day'
    returning * into f;
  if f.id is null then return false; end if;   -- ya cobrada o no existe
  if f.tipo = 'texto' then
    insert into desbloqueos (user_id, ruta, hasta)
      select f.user_id, x, now() + make_interval(hours => ajuste_int('anuncio_horas', 24)) from unnest(f.rutas) x
    on conflict (user_id, ruta) do update set hasta = excluded.hasta;
  else
    insert into ia_creditos (user_id, extra) values (f.user_id, 1)
    on conflict (user_id) do update set extra = ia_creditos.extra + 1, actualizado = now();
  end if;
  return true;
end $$;
revoke all on function public.otorgar_ficha(uuid, text, text) from public, anon, authenticated;
grant execute on function public.otorgar_ficha(uuid, text, text) to service_role;

-- 7) Anuncio simulado (solo administradoras, para probar sin AdMob)
create or replace function public.simular_anuncio(ficha uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo para pruebas.'; end if;
  if not exists (select 1 from anuncio_fichas where id = ficha and user_id = auth.uid()) then return false; end if;
  return public.otorgar_ficha(ficha, 'simulado', null);
end $$;

-- 8) ¿Ya se cobró? (la app espera el aviso de Google unos segundos)
create or replace function public.ficha_cobrada(ficha uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from anuncio_fichas where id = ficha and user_id = auth.uid() and cobrada is not null);
$$;

-- 9) Textos abiertos que siguen vigentes ({ "/sol": ..., ... })
create or replace function public.textos_desbloqueados()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(t.ruta, jsonb_build_object('texto', t.texto, 'hasta', d.hasta)), '{}'::jsonb)
  from desbloqueos d join textos_pro t on t.ruta = d.ruta
  where d.user_id = auth.uid() and d.hasta > now();
$$;

revoke all on function public.cupo_anuncios(), public.pedir_ficha(text, text[]), public.simular_anuncio(uuid),
  public.ficha_cobrada(uuid), public.textos_desbloqueados() from public, anon;
grant execute on function public.cupo_anuncios(), public.pedir_ficha(text, text[]), public.simular_anuncio(uuid),
  public.ficha_cobrada(uuid), public.textos_desbloqueados() to authenticated;

-- Para ver cuántos anuncios se han visto:
--   select tipo, origen, count(*) from public.anuncio_fichas where cobrada is not null group by 1, 2;
