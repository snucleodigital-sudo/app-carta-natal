-- Arreglo del 26-dic-2026: en el servidor, es_pro() había vuelto a la versión de la SQL 001, que solo cuenta
-- suscripciones. Quien tenía Pro de regalo o por cupón aparecía como «Versión gratuita».
-- Esto vuelve a poner la versión de la SQL 009: promoción, suscripción vigente o regalo vigente.
create or replace function public.es_pro(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select uid = auth.uid() and (
    public.promo_activa()
    or exists (select 1 from public.suscripciones s where s.user_id = uid
            and (s.estado = 'authorized' or (s.pagado_hasta is not null and s.pagado_hasta > now())))
    or exists (select 1 from public.regalos r where r.user_id = uid and r.hasta > now())
  );
$$;

select case when prosrc like '%regalos%' then 'Arreglado: los regalos y cupones ya cuentan como Pro' else 'Sigue igual' end as resultado
  from pg_proc where oid = 'public.es_pro(uuid)'::regprocedure;
