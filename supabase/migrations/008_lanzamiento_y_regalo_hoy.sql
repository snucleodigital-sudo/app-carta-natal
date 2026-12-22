-- Lanzamiento del cobro (21-dic-2026, ejecutado).
update public.ajustes set valor = (select valor from public.ajustes where clave = 'mp_public_key_produccion') where clave = 'mp_public_key';
update public.ajustes set valor = 'si' where clave = 'cobro_activo';
update public.regalos set hasta = now() + interval '30 days' where hasta is null;

-- Quien cree cuenta antes de 'regalo_registro_hasta' también recibe 30 días de Pro (desde su registro).
insert into public.ajustes (clave, valor) values ('regalo_registro_hasta', '2026-12-22 00:00:00-06')
  on conflict (clave) do update set valor = excluded.valor;
create or replace function public.dar_regalo() returns trigger
language plpgsql security definer set search_path = public as $$
declare limite timestamptz;
begin
  if coalesce((select valor from public.ajustes where clave = 'cobro_activo'), 'no') <> 'si' then
    insert into public.regalos (user_id) values (new.id) on conflict (user_id) do nothing;
  else
    begin
      limite := (select valor from public.ajustes where clave = 'regalo_registro_hasta')::timestamptz;
    exception when others then limite := null;
    end;
    if limite is not null and now() < limite then
      insert into public.regalos (user_id, hasta) values (new.id, now() + interval '30 days') on conflict (user_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;
