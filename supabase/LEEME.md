# Servidor (Supabase) de la versión Pro

Proyecto Supabase: `bodwcqgqqiuprrlxlxbb` (organización «Núcleo Astrologico»).

- `migrations/001_cuentas_y_pro.sql`: tablas `cartas` y `suscripciones`, reglas de seguridad (RLS),
  función `es_pro()` y límite de 3 cartas para la versión gratuita. Ya ejecutado el 20-dic-2026.
- `functions/crear-suscripcion`: crea la suscripción con la tarjeta escrita en el formulario de Mercado Pago
  dentro de la app (Card Payment Brick → `card_token_id`, `status: authorized`) y la guarda en `suscripciones`.
- `functions/cancelar-suscripcion`: la persona cancela desde «Mi cuenta»; conserva Pro hasta `pagado_hasta`.
- `functions/revisar-suscripcion`: pregunta a Mercado Pago el estado al entrar (por si el aviso no llega).
- `migrations/004_textos_pro_y_tarjeta.sql`: tabla `textos_pro` (textos extendidos, solo para Pro vía
  `textos_pro_todos()`) y ajuste `mp_public_key` (clave pública de Mercado Pago que usa el formulario).
  Los 2.472 textos se cargaron el 20-dic-2026. Para actualizarlos hay que volver a cargarlos desde el
  enciclopedia-pro.json nuevo (función temporal de carga; ver historial del hilo «Activar el cobro de la versión Pro»).
- Textos Pro de numerología (127, rutas `/numerologia/...`): se cargan con `010_textos_pro_numerologia.sql`, que no va al
  repositorio porque lleva los textos; está en los archivos del proyecto (supabase/). Se puede ejecutar varias veces.
- `functions/mp-aviso`: recibe los avisos de Mercado Pago y actualiza `suscripciones`.
  Dirección para configurar en Mercado Pago > Webhooks (evento «Planes y suscripciones»):
  `https://bodwcqgqqiuprrlxlxbb.supabase.co/functions/v1/mp-aviso`

Las funciones se publicaron desde el panel de Supabase con «Verify JWT with legacy secret» desactivado
(`crear-suscripcion` comprueba la sesión por su cuenta).

Secretos (Supabase > Edge Functions > Secrets; nunca en el código ni en el chat):
- `MP_ACCESS_TOKEN` (obligatorio).
- Opcionales: `PRECIO_MENSUAL` (79), `PRECIO_ANUAL` (599), `APP_URL`, `MP_PAYER_EMAIL_PRUEBA`
  (solo en pruebas: correo del comprador de prueba de Mercado Pago).

Ninguna lleva Verify JWT. En la app, `cuenta.vXX.js` lleva la configuración (`CUENTAS.activa`). Con `false` todo funciona como antes (todos Pro).

## Mes de Pro de regalo (SQL 006, ejecutado el 21-dic-2026)
Toda cuenta creada mientras `cobro_activo` no sea 'si' recibe un regalo (tabla `regalos`, `hasta` = null).
El día del lanzamiento, justo después de activar el cobro, ejecutar una vez:
`update public.regalos set hasta = now() + interval '30 days' where hasta is null;`
Al vencer, la app (cuenta.v28.js) muestra una sola vez «Tu mes de Pro de regalo llegó a su fin».
