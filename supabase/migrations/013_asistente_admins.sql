-- (Ya ejecutado el 21-dic-2026 como «009_asistente_admins.sql»; renombrado para no chocar con otra 009.)
-- Asistente de IA: con ia_activa = 'prueba', además de en prueba.nucleodigital.studio, lo ven y lo usan
-- los administradores (tabla administradores, SQL 007) en cielo. Así se prueba en la app real sin que
-- lo vea nadie más. Se puede volver a ejecutar sin romper nada.
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from administradores where user_id = auth.uid());
$$;
revoke all on function public.es_admin() from public, anon;
grant execute on function public.es_admin() to authenticated;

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
    'admin', public.es_admin(),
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
