# Servidor (Supabase) de la versión Pro

Proyecto Supabase: `bodwcqgqqiuprrlxlxbb` (organización «Núcleo Astrologico»).

- `migrations/001_cuentas_y_pro.sql`: tablas `cartas` y `suscripciones`, reglas de seguridad (RLS),
  función `es_pro()` y límite de 3 cartas para la versión gratuita. Ya ejecutado el 20-dic-2026.
- `functions/crear-suscripcion`: crea la suscripción en Mercado Pago y devuelve el enlace de pago.
- `functions/mp-aviso`: recibe los avisos de Mercado Pago y actualiza `suscripciones`.
  Dirección para configurar en Mercado Pago > Webhooks (evento «Planes y suscripciones»):
  `https://bodwcqgqqiuprrlxlxbb.supabase.co/functions/v1/mp-aviso`

Las dos funciones se publicaron desde el panel de Supabase con «Verify JWT with legacy secret» desactivado
(`crear-suscripcion` comprueba la sesión por su cuenta).

Secretos (Supabase > Edge Functions > Secrets; nunca en el código ni en el chat):
- `MP_ACCESS_TOKEN` (obligatorio).
- Opcionales: `PRECIO_MENSUAL` (79), `PRECIO_ANUAL` (599), `APP_URL`, `MP_PAYER_EMAIL_PRUEBA`
  (solo en pruebas: correo del comprador de prueba de Mercado Pago).

En la app, `cuenta.js` lleva la configuración (`CUENTAS.activa`). Con `false` todo funciona como antes (todos Pro).
