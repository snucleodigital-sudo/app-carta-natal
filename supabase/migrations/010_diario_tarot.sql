-- Diario de tiradas de tarot. Se ejecuta una vez en Supabase > SQL Editor; se puede repetir sin romper nada.
create table if not exists public.diario (
  user_id     uuid not null references auth.users(id) on delete cascade,
  id          text not null,
  datos       jsonb not null check (octet_length(datos::text) < 60000),
  actualizado timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.diario enable row level security;
drop policy if exists "diario: ver el propio" on public.diario;
create policy "diario: ver el propio" on public.diario for select using (auth.uid() = user_id);
drop policy if exists "diario: crear el propio" on public.diario;
create policy "diario: crear el propio" on public.diario for insert with check (auth.uid() = user_id);
drop policy if exists "diario: cambiar el propio" on public.diario;
create policy "diario: cambiar el propio" on public.diario for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "diario: borrar el propio" on public.diario;
create policy "diario: borrar el propio" on public.diario for delete using (auth.uid() = user_id);
grant select, insert, update, delete on public.diario to authenticated;

-- Versión gratuita: 10 tiradas. Editar una que ya existe siempre se puede.
create or replace function public.limite_diario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.diario where user_id = new.user_id and id = new.id) then return new; end if;
  if not public.es_pro(new.user_id) and (select count(*) from public.diario where user_id = new.user_id) >= 10 then
    raise exception 'LIMITE_GRATIS';
  end if;
  return new;
end;
$$;
drop trigger if exists diario_limite on public.diario;
create trigger diario_limite before insert on public.diario for each row execute function public.limite_diario();

select 'Diario listo' as resultado;
