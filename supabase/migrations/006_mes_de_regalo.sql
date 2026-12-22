-- Mes de Pro de regalo para quienes crean cuenta ANTES de abrir el cobro.
-- Mientras el cobro está apagado, cada cuenta nueva recibe su regalo con hasta = null (aún no cuenta).
-- El día del lanzamiento (después de poner cobro_activo = 'si') se ejecuta UNA vez:
--   update public.regalos set hasta = now() + interval '30 days' where hasta is null;
-- Así todos reciben 30 días completos de Pro desde el lanzamiento. Al vencer, la app les avisa
-- (una sola vez) y pueden contratar Pro o seguir en la versión gratuita.

create table if not exists public.regalos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hasta   timestamptz,              -- null = el mes aún no empieza (antes del lanzamiento)
  creado  timestamptz not null default now()
);
alter table public.regalos enable row level security;
drop policy if exists "regalos: ver el propio" on public.regalos;
create policy "regalos: ver el propio" on public.regalos for select using (auth.uid() = user_id);
grant select on public.regalos to authenticated;
grant select, insert, update, delete on public.regalos to service_role;

-- Cuentas que ya existen hoy.
insert into public.regalos (user_id) select id from auth.users on conflict (user_id) do nothing;

-- Cuentas nuevas mientras el cobro siga apagado.
create or replace function public.dar_regalo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select valor from public.ajustes where clave = 'cobro_activo'), 'no') <> 'si' then
    insert into public.regalos (user_id) values (new.id) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists regalo_al_crear_cuenta on auth.users;
create trigger regalo_al_crear_cuenta after insert on auth.users
  for each row execute function public.dar_regalo();

-- Pro = suscripción vigente o mes de regalo vigente.
create or replace function public.es_pro(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid = auth.uid() and (
    exists (select 1 from public.suscripciones s where s.user_id = uid
            and (s.estado = 'authorized' or (s.pagado_hasta is not null and s.pagado_hasta > now())))
    or exists (select 1 from public.regalos r where r.user_id = uid and r.hasta > now())
  );
$$;
