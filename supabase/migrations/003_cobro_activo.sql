-- Interruptor del cobro: mientras 'cobro_activo' no sea 'si', todos son Pro también en el servidor
-- (sin límite de 3 cartas). Para empezar a cobrar: update public.ajustes set valor = 'si' where clave = 'cobro_activo';
create table if not exists public.ajustes (clave text primary key, valor text not null);
alter table public.ajustes enable row level security;
drop policy if exists "ajustes: lectura" on public.ajustes;
create policy "ajustes: lectura" on public.ajustes for select using (true);
insert into public.ajustes (clave, valor) values ('cobro_activo', 'no') on conflict (clave) do nothing;

create or replace function public.limite_cartas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select valor from public.ajustes where clave = 'cobro_activo'), 'no') = 'si'
     and not public.es_pro(new.user_id)
     and (select count(*) from public.cartas where user_id = new.user_id) >= 3 then
    raise exception 'LIMITE_GRATIS';
  end if;
  return new;
end;
$$;
