-- Promoción: Pro libre para todos hasta 'pro_libre_hasta' y mes gratis a quien se registre hasta 'regalo_registro_hasta'.
insert into public.ajustes (clave, valor) values
  ('pro_libre_hasta', '2026-12-23 00:00:00-06'),
  ('regalo_registro_hasta', '2026-12-23 00:00:00-06')
on conflict (clave) do update set valor = excluded.valor;

create or replace function public.promo_activa() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare limite timestamptz;
begin
  begin
    limite := (select valor from public.ajustes where clave = 'pro_libre_hasta')::timestamptz;
  exception when others then return false;
  end;
  return limite is not null and now() < limite;
end;
$$;
grant execute on function public.promo_activa() to anon, authenticated;

create or replace function public.es_pro(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid = auth.uid() and (
    public.promo_activa()
    or exists (select 1 from public.suscripciones s where s.user_id = uid
            and (s.estado = 'authorized' or (s.pagado_hasta is not null and s.pagado_hasta > now())))
    or exists (select 1 from public.regalos r where r.user_id = uid and r.hasta > now())
  );
$$;

create or replace function public.textos_pro_todos()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.promo_activa() or public.es_pro(auth.uid())
    then coalesce((select jsonb_object_agg(ruta, texto) from public.textos_pro), '{}'::jsonb)
    else null end;
$$;
grant execute on function public.textos_pro_todos() to anon, authenticated;

select public.promo_activa() as promo_hoy;
