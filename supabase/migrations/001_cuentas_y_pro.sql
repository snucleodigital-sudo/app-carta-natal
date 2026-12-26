-- Núcleo Astrológico: cuentas, cartas en la nube y estado Pro.
-- YA EJECUTADO: NO repetir. Vuelve a poner una es_pro() antigua que no cuenta regalos, cupones ni promociones
-- (si pasa, ejecutar 016_reparar_es_pro.sql).

-- 1) Cartas guardadas por cada persona (las mismas que antes vivían solo en el teléfono).
create table if not exists public.cartas (
  user_id    uuid not null references auth.users(id) on delete cascade,
  id         text not null,               -- el mismo id que usa la app en el teléfono
  datos      jsonb not null,              -- nombre, fecha, hora, lugar...
  creado     timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.cartas enable row level security;

drop policy if exists "cartas: ver las propias" on public.cartas;
create policy "cartas: ver las propias" on public.cartas
  for select using (auth.uid() = user_id);
drop policy if exists "cartas: crear las propias" on public.cartas;
create policy "cartas: crear las propias" on public.cartas
  for insert with check (auth.uid() = user_id);
drop policy if exists "cartas: cambiar las propias" on public.cartas;
create policy "cartas: cambiar las propias" on public.cartas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cartas: borrar las propias" on public.cartas;
create policy "cartas: borrar las propias" on public.cartas
  for delete using (auth.uid() = user_id);

-- 2) Suscripciones: solo las escriben las funciones del servidor (con la clave secreta).
create table if not exists public.suscripciones (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  mp_id          text unique,             -- id de la suscripción (preapproval) en Mercado Pago
  plan           text,                    -- 'mensual' | 'anual'
  estado         text not null default 'pending', -- pending | authorized | paused | cancelled
  pagado_hasta   timestamptz,             -- Pro sigue activo hasta esta fecha aunque cancele
  actualizado    timestamptz not null default now()
);

alter table public.suscripciones enable row level security;

drop policy if exists "suscripciones: ver la propia" on public.suscripciones;
create policy "suscripciones: ver la propia" on public.suscripciones
  for select using (auth.uid() = user_id);
-- Sin políticas de escritura: desde la app nadie puede hacerse Pro a mano.

-- 3) ¿Esta persona es Pro ahora?
create or replace function public.es_pro(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.suscripciones s
    where s.user_id = uid and uid = auth.uid()  -- cada quien solo puede preguntar por sí
      and (s.estado = 'authorized' or (s.pagado_hasta is not null and s.pagado_hasta > now()))
  );
$$;
grant execute on function public.es_pro(uuid) to authenticated;

-- 4) Límite de 3 cartas para quien no es Pro (por si alguien se salta la app).
create or replace function public.limite_cartas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_pro(new.user_id)
     and (select count(*) from public.cartas where user_id = new.user_id) >= 3 then
    raise exception 'LIMITE_GRATIS';
  end if;
  return new;
end;
$$;
drop trigger if exists cartas_limite on public.cartas;
create trigger cartas_limite before insert on public.cartas
  for each row execute function public.limite_cartas();
