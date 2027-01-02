# La app en las tiendas (Google Play y App Store)

Esta carpeta mete la misma app web de `cielo.nucleodigital.studio` dentro de una app nativa con
[Capacitor](https://capacitorjs.com). **No se sube a Hostinger.**

- `copiar-web.mjs`: copia la app web (raíz del repositorio) a `www/`, que es lo que va dentro de la app.
- `capacitor.config.json`: nombre de la app (`Núcleo Astrológico`) e identificador (`studio.nucleodigital.cielo`).
  El identificador no se puede cambiar una vez publicada la app.
- `android/` y `ios/`: proyectos nativos generados. `assets/`: icono y pantalla de inicio de los que salen todos los tamaños
  (`npx @capacitor/assets generate`).

## Probar en Android

Cada cambio subido a una rama `claude/...` arma un APK de prueba en GitHub (pestaña **Actions → Android de prueba**,
archivo `carta-natal-prueba-apk`). Se instala en el teléfono permitiendo «orígenes desconocidos». No es la versión de tienda.

En local (requiere Node 24, JDK 21 y Android SDK): `npm ci && npm run android:apk`.

## Hecho para tiendas (rama claude/project-thread-bdrcoh, sin publicar)

- «Borrar mi cuenta» en Mi cuenta (también sirve en la web). Necesita desplegar la función `supabase/functions/borrar-cuenta`
  (cancela Mercado Pago, borra la foto y el usuario; las tablas se borran en cascada). **Aún no desplegada.**
- `EN_TIENDA` en `cuenta.v75.js`: dentro de la app de tienda se ocultan (clase `no-tienda`) el pago con Mercado Pago, cupones,
  suscripción de MP, «Continuar con Google» y el enlace a servicios aparte. Se muestra un aviso `solo-tienda`.
- Al llevar estos cambios a cielo hay que renombrar `cuenta.v75.js` (y sus importaciones y `sw.js`) a la versión nueva.

## Pendiente antes de enviar a las tiendas

1. Cobro de Google / Apple con RevenueCat (decidido el 2-ene-2027).
2. Cuenta de prueba para los revisores.
3. Toques nativos: aviso diario opcional, compartir con el menú del teléfono, vibración.
4. iPhone: armar en la nube (Codemagic) con la cuenta de Apple Developer.
5. Ficha de cada tienda (capturas, textos, privacidad).
