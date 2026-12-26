-- Reporte de la carta en PDF, de pago único (249 MXN) o incluido en Pro anual.
-- Se ejecuta una vez en Supabase > SQL Editor. Se puede volver a ejecutar sin romper nada.
-- No cambia nada de lo que ya existe (suscripciones, cartas, textos).

-- 1) Ajustes que se cambian aquí, sin subir la app de nuevo.
--    reporte_activo: 'no' (apagado) · 'prueba' (solo en prueba.nucleodigital.studio y solo para administradoras) · 'si' (a la venta en cielo).
--    mp_public_key_prueba: Public Key del vendedor de prueba de Mercado Pago (no es secreta).
insert into public.ajustes (clave, valor) values
  ('reporte_activo', 'prueba'), ('reporte_precio', '249'), ('mp_public_key_prueba', 'PENDIENTE')
on conflict (clave) do nothing;

-- 2) Un renglón por reporte. Solo los escribe el servidor (función «reporte»).
create table if not exists public.reportes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  carta        jsonb not null,            -- nombre, fecha, hora y lugar con los que se arma el PDF
  huella       text not null,             -- resumen de esos datos, para no vender dos veces la misma carta
  rutas        text[] not null,           -- los temas de esa carta; al pagar quedan fijos
  estado       text not null default 'pendiente'
               check (estado in ('pendiente', 'pagado', 'rechazado', 'devuelto')),
  origen       text not null check (origen in ('compra', 'anual')),
  periodo      date,                      -- año de Pro anual al que pertenece el incluido
  precio       numeric(10,2) not null default 0,
  mp_pago      text unique,
  prueba       boolean not null default false,
  correcciones integer not null default 0,
  creado       timestamptz not null default now(),
  actualizado  timestamptz not null default now()
);
create index if not exists reportes_user on public.reportes (user_id, creado desc);
-- Un solo reporte incluido por cada año pagado.
create unique index if not exists reportes_anual on public.reportes (user_id, periodo, prueba) where origen = 'anual';

alter table public.reportes enable row level security;
drop policy if exists "reportes: ver los propios" on public.reportes;
create policy "reportes: ver los propios" on public.reportes for select using (auth.uid() = user_id);
-- Sin políticas de escritura: desde la app nadie puede marcar un reporte como pagado.
revoke all on public.reportes from anon, authenticated;
grant select on public.reportes to authenticated;
grant select, insert, update, delete on public.reportes to service_role;

-- 3) Lo que la app necesita saber para pintar la compra.
create or replace function public.estado_reportes()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'activo', coalesce((select valor from ajustes where clave = 'reporte_activo'), 'no'),
    'precio', coalesce((select valor::numeric from ajustes where clave = 'reporte_precio'), 249),
    'admin', public.es_admin(),
    -- ¿Tiene Pro anual pagado y aún no usa el reporte de este año?
    'incluido', exists (
      select 1 from suscripciones s where s.user_id = auth.uid() and s.plan = 'anual' and s.estado in ('authorized', 'cancelled')
        and s.pagado_hasta > now()
        and not exists (select 1 from reportes r where r.user_id = s.user_id and r.origen = 'anual'
                        and not r.prueba and r.periodo = (s.pagado_hasta at time zone 'UTC')::date)),
    'reportes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'carta', carta, 'huella', huella, 'estado', estado,
        'origen', origen, 'prueba', prueba, 'correcciones', correcciones, 'creado', creado) order by creado desc)
      from reportes where user_id = auth.uid() and estado in ('pagado', 'pendiente')
        and (not prueba or public.es_admin())), '[]'::jsonb));
$$;
revoke all on function public.estado_reportes() from public, anon;
grant execute on function public.estado_reportes() to authenticated;

-- 4) Los textos de un reporte: solo los de esa carta, solo a su dueña y solo si está pagado.
create or replace function public.textos_reporte(rid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select (select coalesce(jsonb_object_agg(t.ruta, t.texto), '{}'::jsonb)
          from textos_pro t where t.ruta = any (r.rutas))
  from reportes r
  where r.id = rid and r.user_id = auth.uid() and r.estado = 'pagado'
    and (not r.prueba or public.es_admin());
$$;
revoke all on function public.textos_reporte(uuid) from public, anon;
grant execute on function public.textos_reporte(uuid) to authenticated;

-- Ventas del mes:
--   select count(*), sum(precio) from public.reportes
--   where origen = 'compra' and estado = 'pagado' and not prueba and creado >= date_trunc('month', now());
