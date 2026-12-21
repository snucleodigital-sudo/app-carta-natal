# app-carta-natal

App web de carta natal de **Núcleo Astrológico**: bella, sencilla y sin saturar de información.

Beta publicada en https://astrologico.nucleodigital.studio/carta/ (no indexada).

## Qué hay aquí

- `index.html`: la app completa (formulario, rueda, aspectos, energías, retorno solar, perfiles).
- `lib/motor/`: motor de cálculo libre. `motor.js` (casas, nodo, ΔT, retorno solar), `astronomy.min.js` ([Astronomy Engine](https://github.com/cosinekitty/astronomy) 2.1.19, licencia MIT) y `quiron.js` (Quirón, generado con `herramientas/generar_quiron.py` desde JPL Horizons, datos públicos de la NASA).
- `data/ciudades.txt`: lista de ciudades (GeoNames, población ≥ 1000) con zona horaria.
- `manifest.webmanifest`, `sw.js`, `icons/`: lo que hace la app instalable y que funcione sin conexión.
- `fonts/`: Fraunces, Inter y Noto Sans Symbols servidas desde aquí (licencia SIL OFL), para no depender de Google Fonts sin conexión.
- `.htaccess`: tipos de archivo, caché y https para Hostinger.
- `data/enciclopedia.json`: los textos gratuitos de la enciclopedia que la app muestra (se genera, no se edita a mano).
- `herramientas/`: scripts de mantenimiento. **No se suben a Hostinger.**

## Enciclopedia

Cada elemento de la carta abre su lectura: la escena (Personaje + Energía + Escenario) y, debajo, lo que la completa (encuentros, las piezas de la escena, dignidad y retrogradación). En el retorno solar, el planeta en la casa del retorno y la superposición con la casa natal.

Cada tema se busca por su **Dirección en la app** de la lista de la enciclopedia (Excel, que se guarda fuera del repositorio). Si tiene versión gratuita, se muestra; si no, aparece «Próximamente». Los textos de la versión Pro van en `data/enciclopedia-pro.json`, que **no se guarda en el repositorio** (se genera con el script y se incluye solo en el paquete que se sube a Hostinger). La app solo lo carga si `PLANES.actual` es `'pro'` (al principio del `<script>` de `index.html`). **Ahora mismo está en `'pro'`**: todo desbloqueado. Para volver a la versión gratuita, cambia a `'gratis'` y no subas ese archivo. Cualquier archivo subido al hosting lo puede descargar cualquiera; con cuentas Pro de verdad, los textos Pro deberán servirse desde el servidor.

Para actualizar los textos después de editar el Excel:

```
python3 herramientas/importar_enciclopedia.py RUTA/lista-enciclopedia.xlsx
```

y luego subir `VERSION` en `sw.js`. Si cambias una dirección en el Excel, también hay que cambiarla en `RUTA` dentro de `index.html`.

## App instalable y sin conexión

La primera visita guarda todo (unos 7 MB) en el teléfono o el ordenador. Después la app abre y calcula cartas sin internet.

**Al publicar cambios**, sube el número `VERSION` al principio de `sw.js` (v1 → v2…). Si no, quien ya la tenga instalada seguirá viendo partes antiguas.

Para que se pueda instalar necesita https y estar en la raíz de su (sub)dominio o carpeta; todas las rutas son relativas.

Todo funciona en el navegador; no hay servidor. Para probarla en local basta servir la carpeta, por ejemplo `python3 -m http.server`.

## Licencia del motor y créditos

El motor ya no usa Swiss Ephemeris: todo es de licencia libre apta para una app de pago.

- Astronomy Engine (MIT, Don Cross): posiciones del Sol, la Luna y los planetas. Hay que conservar su aviso de licencia (va al principio de `astronomy.min.js`).
- Quirón: datos de JPL Horizons (NASA/JPL-Caltech), de uso libre.
- Ciudades: GeoNames (CC BY 4.0, pide mencionarlo). Zonas horarias: tz-lookup (CC0). Supabase (MIT). Letras (SIL OFL).

Precisión comprobada contra Swiss Ephemeris en 3.000 cartas de 1800 a 2400 (ver `herramientas/comparar_motor.mjs`): entre 1800 y 2100 los planetas, la Luna, el nodo y Quirón difieren menos de 20″ (un tercio de minuto de arco) y las casas menos de 5″.
