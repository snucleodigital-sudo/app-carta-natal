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

## Asistente de IA «Pregúntale a tu cielo» (SQL 012 y 013 + función `preguntar`)
Solo Pro, con límite de preguntas al mes. Responde únicamente con los textos de `textos_pro` que
corresponden a la carta de la persona y dice de qué temas salió la respuesta.
1. Ejecutar `migrations/012_asistente_ia.sql` en SQL Editor (tablas `ia_uso` e `ia_creditos`, función `cupo_ia()`
   y los ajustes `ia_activa`, `ia_limite_pro`, `ia_tope_usd_mes`).
2. Crear una cuenta en https://platform.claude.com (Anthropic), cargar saldo y crear una clave de API.
   Guardarla como secreto `ANTHROPIC_API_KEY` en Supabase > Edge Functions > Secrets (nunca en el chat).
3. Publicar `functions/preguntar` con «Verify JWT» desactivado (la función comprueba la sesión).
4. `ia_activa`: 'prueba' = solo se ve en prueba.nucleodigital.studio y para los administradores (SQL 013) · 'si' = también en cielo · 'no' = apagado.
   `update public.ajustes set valor = 'si' where clave = 'ia_activa';`
- Modelos: Claude Haiku 5.5 elige los temas y Claude Sonnet 5.5 redacta (≈0,03–0,05 USD por respuesta, estimado).
- No se guardan preguntas ni respuestas en el servidor; solo el conteo y el costo (`ia_uso`). Las preguntas
  de la persona quedan en su propio teléfono.
- `ia_creditos.extra`: preguntas extra (para anuncios con recompensa en el futuro); se gastan cuando se acaban las del mes.
- Gasto del mes: `select count(*), sum(costo_usd) from public.ia_uso where creado >= public.ia_inicio_mes();`
- Tipos de pregunta (campo `carta.tipo`): 'natal' (carta natal), 'cielo' (Clima astrológico del día, temas /clima/) y 'numerologia' (números de la persona, temas /numerologia/). Cada tipo usa sus propias instrucciones.

## Reporte en PDF de pago único (SQL 019 + función `reporte`)
1. Ejecutar `migrations/019_reportes.sql` en SQL Editor (tabla `reportes`, funciones `estado_reportes()` y `textos_reporte()`, ajustes). No toca lo que ya existe.
2. Publicar la función `reporte` (`index.ts` y `validar.ts`) con «Verify JWT» desactivado. Recibe también los avisos de Mercado Pago (`?aviso=1`); no hay que configurar otro webhook.
3. Para probar sin dinero real: secreto `MP_ACCESS_TOKEN_PRUEBA` (Access Token de la app «Nucleo Prueba»), secreto opcional
   `MP_PAYER_EMAIL_PRUEBA` y `update public.ajustes set valor = '<Public Key de Nucleo Prueba>' where clave = 'mp_public_key_prueba';`
4. `reporte_activo`: 'prueba' = solo en prueba.nucleodigital.studio y solo para administradoras · 'si' = a la venta en cielo · 'no' = apagado.
   El precio que se cobra está en `reporte_precio`.
- El PDF se arma en el dispositivo (`reporte.vXX.js`); el servidor solo entrega los textos de esa carta a quien la pagó.
- Las escenas que aún siguen una fórmula (Júpiter de Libra a Piscis, Neptuno, Plutón, Nodo Norte y Quirón) se sustituyen por signo + casa: lista `SIN_ESCENA`.

## Cupones (SQL 015 + función `crear-suscripcion` actualizada)
Se administran en `cupones.html` (solo cuentas de la tabla `administradores`). Dos tipos:
- Acceso gratis: `canjear_cupon()` abre Pro escribiendo en `regalos` (se suma a lo que la persona ya tenga; sin días = hasta 2099).
- Descuento: `crear-suscripcion` aparta el uso (`reservar_cupon`), crea la suscripción con el precio rebajado y lo
  devuelve (`soltar_cupon`) si el pago falla. El precio rebajado dura mientras la suscripción siga activa.
Enlace para compartir: `https://cielo.nucleodigital.studio/?cupon=CODIGO`. Límite: 10 códigos equivocados por hora y persona.
Orden para publicar: 1) SQL 015, 2) función `crear-suscripcion`, 3) paquete de la app.
