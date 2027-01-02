-- «Resumen del día»: un solo texto por fecha, igual para todas las personas (tengan cuenta o no).
-- Lo escribe la función «resumen-dia» la primera vez que alguien abre la app ese día y queda guardado aquí.
-- No contiene ni usa datos personales. Se puede repetir sin romper nada.

-- 'no' = apagado · 'prueba' = solo lo ven los administradores · 'si' = lo ven todos.
insert into public.ajustes (clave, valor) values ('resumen_dia', 'prueba') on conflict (clave) do nothing;

create table if not exists public.resumen_dia (
  fecha     date primary key,
  titulo    text,
  resumen   text,                               -- null = todavía se está escribiendo
  consejo   text,
  fuentes   jsonb not null default '[]',        -- [{ruta, titulo}] temas de la enciclopedia de los que salió
  modelo    text,
  costo_usd numeric(10,5) not null default 0,   -- suma de todos los intentos
  intentos  int not null default 1,
  tomado    timestamptz not null default now(), -- cuándo empezó el último intento
  creado    timestamptz not null default now()
);
-- Sin políticas: la app solo lee con resumen_de(); escribe solo la función del servidor.
alter table public.resumen_dia enable row level security;
revoke all on public.resumen_dia from public, anon, authenticated;
grant select, insert, update, delete on public.resumen_dia to service_role;

-- Lo que ve la app: null = apagado para esta persona · {"falta":true} = aún no está escrito · el resumen.
create or replace function public.resumen_de(f date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text; r resumen_dia;
begin
  select valor into v from ajustes where clave = 'resumen_dia';
  if v is distinct from 'si' and not (v = 'prueba' and coalesce(es_admin(), false)) then return null; end if;
  select * into r from resumen_dia where fecha = f and resumen is not null;
  if not found then return jsonb_build_object('falta', true); end if;
  return jsonb_build_object('fecha', r.fecha, 'titulo', r.titulo, 'resumen', r.resumen, 'consejo', r.consejo, 'fuentes', r.fuentes);
end $$;
revoke all on function public.resumen_de(date) from public;
grant execute on function public.resumen_de(date) to anon, authenticated, service_role;

-- Aparta el turno para escribirlo: aunque entren muchas personas a la vez, solo una petición llama a la IA.
-- Si un intento falla se puede repetir pasados 90 segundos, y como mucho 5 veces por fecha.
create or replace function public.resumen_tomar(f date) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into resumen_dia as r (fecha) values (f)
  on conflict (fecha) do update set intentos = r.intentos + 1, tomado = now()
    where r.resumen is null and r.intentos < 5 and r.tomado < now() - interval '90 seconds';
  return found;
end $$;
revoke all on function public.resumen_tomar(date) from public, anon, authenticated;
grant execute on function public.resumen_tomar(date) to service_role;

-- Para volver a escribir el de un día:  delete from public.resumen_dia where fecha = '2027-01-01';
-- Gasto del mes:  select count(*), sum(costo_usd) from public.resumen_dia where fecha >= date_trunc('month', now());
