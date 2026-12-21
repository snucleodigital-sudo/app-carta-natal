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

## Pendiente antes de enviar a las tiendas

1. Borrar la cuenta desde la app (lo piden las dos tiendas).
2. Entrar con código de 6 cifras: el enlace del correo abre el navegador, no la app.
3. Ocultar el pago con Mercado Pago dentro de la app y usar el cobro de Google / Apple (RevenueCat).
4. Cuenta de prueba para los revisores, aviso diario opcional, compartir la carta como imagen.
5. iPhone: armar en la nube (Codemagic) con la cuenta de Apple Developer.
