-- Textos Pro protegidos y datos públicos del pago con tarjeta.
-- Se ejecuta una vez en Supabase > SQL Editor. Se puede volver a ejecutar sin romper nada.

-- 1) Textos extendidos (Pro) de la enciclopedia. Antes iban en data/enciclopedia-pro.json,
--    que cualquiera podía descargar. Ahora viven aquí y solo los recibe quien es Pro.
create table if not exists public.textos_pro (
  ruta  text primary key,     -- la "Dirección en la app" del Excel, p. ej. /sol
  texto jsonb not null,
  actualizado timestamptz not null default now()
);
alter table public.textos_pro enable row level security;
-- Sin políticas: nadie la lee directamente; solo con la función de abajo.

-- Devuelve todos los textos Pro de una vez ({ "/sol": ..., ... }) solo si la persona es Pro.
create or replace function public.textos_pro_todos()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.es_pro(auth.uid())
    then coalesce((select jsonb_object_agg(ruta, texto) from public.textos_pro), '{}'::jsonb)
    else null end;
$$;
revoke all on function public.textos_pro_todos() from public, anon;
grant execute on function public.textos_pro_todos() to authenticated;

-- 2) Clave pública de Mercado Pago (no es secreta: va en el navegador para el formulario de tarjeta).
--    Se cambia aquí al pasar a producción, sin tener que subir la app de nuevo.
insert into public.ajustes (clave, valor) values ('mp_public_key', 'PENDIENTE') on conflict (clave) do nothing;
