-- (Ya ejecutado el 21-dic-2026 como «008_asistente_ia.sql»; renombrado para no chocar con otra 008.)
-- Asistente de IA «Pregúntale a tu cielo» (solo Pro, con límite de preguntas al mes).
-- Se ejecuta una vez en Supabase > SQL Editor. Se puede volver a ejecutar sin romper nada.
-- No se guarda el texto de las preguntas ni de las respuestas: solo cuántas se hicieron y cuánto costaron.

-- 1) Ajustes que se cambian aquí, sin subir la app de nuevo.
--    ia_activa: 'no' (apagado), 'prueba' (solo se ve en prueba.nucleodigital.studio), 'si' (en todas partes).
--    ia_limite_pro: preguntas al mes incluidas en Pro.
--    ia_tope_usd_mes: freno de seguridad; si el gasto total del mes llega a esta cifra (dólares), el asistente se pausa.
insert into public.ajustes (clave, valor) values
  ('ia_activa', 'prueba'), ('ia_limite_pro', '20'), ('ia_tope_usd_mes', '30')
on conflict (clave) do nothing;

-- 2) Registro de uso (una fila por pregunta respondida). de_credito = se pagó con una pregunta extra
--    (por ejemplo, ganada viendo un anuncio), no con las del mes.
create table if not exists public.ia_uso (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  creado      timestamptz not null default now(),
  de_credito  boolean not null default false,
  modelo      text,
  tokens_entrada integer,
  tokens_salida  integer,
  costo_usd   numeric(10,5)
);
create index if not exists ia_uso_user_creado on public.ia_uso (user_id, creado);
alter table public.ia_uso enable row level security;
drop policy if exists "ia_uso: ver el propio" on public.ia_uso;
create policy "ia_uso: ver el propio" on public.ia_uso for select using (auth.uid() = user_id);

-- 3) Preguntas extra (para el futuro: anuncios con recompensa o regalos). Solo el servidor las da y las gasta.
create table if not exists public.ia_creditos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  extra   integer not null default 0 check (extra >= 0),
  actualizado timestamptz not null default now()
);
alter table public.ia_creditos enable row level security;
drop policy if exists "ia_creditos: ver el propio" on public.ia_creditos;
create policy "ia_creditos: ver el propio" on public.ia_creditos for select using (auth.uid() = user_id);

grant select on public.ia_uso, public.ia_creditos to authenticated;
grant select, insert, update, delete on public.ia_uso, public.ia_creditos to service_role;
grant usage, select on sequence public.ia_uso_id_seq to service_role;

-- 4) Inicio del mes en la hora de México (el contador se renueva el día 1).
create or replace function public.ia_inicio_mes() returns timestamptz
language sql stable as $$
  select date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
$$;

-- 5) Cuántas preguntas le quedan a la persona este mes. La app lo usa para el contador.
create or replace function public.cupo_ia()
returns jsonb language sql stable security definer set search_path = public as $$
  with a as (
    select coalesce((select valor from ajustes where clave = 'ia_activa'), 'no') as activa,
           coalesce((select valor::int from ajustes where clave = 'ia_limite_pro'), 20) as limite_pro
  ), u as (
    select count(*)::int as usadas from ia_uso
    where user_id = auth.uid() and not de_credito and creado >= ia_inicio_mes()
  )
  select jsonb_build_object(
    'activa', a.activa,
    'pro', public.es_pro(auth.uid()),
    'limite_pro', a.limite_pro,
    'limite', case when public.es_pro(auth.uid()) then a.limite_pro else 0 end,
    'usadas', u.usadas,
    'extra', coalesce((select extra from ia_creditos where user_id = auth.uid()), 0),
    'restantes', greatest((case when public.es_pro(auth.uid()) then a.limite_pro else 0 end) - u.usadas, 0)
                 + coalesce((select extra from ia_creditos where user_id = auth.uid()), 0)
  ) from a, u;
$$;
revoke all on function public.cupo_ia() from public, anon;
grant execute on function public.cupo_ia() to authenticated;

-- Gasto del mes (para ver cuánto va costando el asistente):
--   select count(*) preguntas, sum(costo_usd) dolares from public.ia_uso where creado >= public.ia_inicio_mes();
