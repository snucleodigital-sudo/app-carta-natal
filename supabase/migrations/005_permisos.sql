-- Permisos de tabla que faltaban (el proyecto no da permisos automáticos a tablas nuevas).
-- Sin esto la app no podía leer ni guardar cartas en la nube ni leer el ajuste de Mercado Pago,
-- y las funciones del servidor no podían guardar las suscripciones. Ejecutado el 21-dic-2026.
grant select on public.ajustes to anon, authenticated;
grant select on public.suscripciones to authenticated;
grant select, insert, update, delete on public.cartas to authenticated;
grant select, insert, update, delete on public.cartas, public.suscripciones, public.ajustes, public.textos_pro to service_role;
