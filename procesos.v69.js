/* ===== Comienzo, momento exacto y fin de los procesos del cielo =====
   Solo cálculo, sin textos ni pantalla. Las fechas van en día juliano (tiempo universal).
   Un encuentro (aspecto) «dura» mientras los dos planetas están a 1° o menos del ángulo exacto:
   es el mismo margen con el que aparece en «Destacados», así que la fila sale y se va en esas fechas.
   Al cambiar este archivo, cambia también su nombre (procesos.vXX.js) donde se importa y en sw.js.

   `lon(jd, id)` da la longitud del planeta y `vel(jd, id)` su velocidad en grados por día. */

export const MARGEN = 1;
// Velocidad máxima de cada planeta visto desde la Tierra (grados por día, redondeada hacia arriba)
const VMAX = { 0: 1.03, 2: 2.3, 3: 1.3, 4: 0.82, 5: 0.26, 6: 0.15, 7: 0.075, 8: 0.045, 9: 0.05, 15: 0.17 };
const PASO_MIN = 0.1;                    // días
const LEJOS = 20, SIN_VOLVER = 500;      // a partir de aquí (grados, días) ya no es el mismo proceso
const TOPE = 365.25 * 12;                // no buscar más allá de 12 años a cada lado

const dif = x => { const d = ((x % 360) + 360) % 360; return d > 180 ? d - 360 : d; };
function afinar(cumple, a, b) {          // cumple(a) es verdadero y cumple(b) no: el instante en que cambia
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (cumple(m)) a = m; else b = m; }
  return (a + b) / 2;
}

function separacion(lon, jd, a, b, ang) { // grados que faltan (−) o sobran (+) para el ángulo exacto
  const d = dif(lon(jd, a) - lon(jd, b)), s = d < 0 ? -1 : 1;
  return t => dif(lon(t, a) - lon(t, b) - s * ang);
}

/** El paso que está ocurriendo en jd: { ini, fin, exactos: [jd…], cerca: { t, orbe } }, o null si no hay encuentro. */
export function pasoActual(lon, jd, a, b, ang) {
  const f = separacion(lon, jd, a, b, ang);
  return Math.abs(f(jd)) > MARGEN ? null : medirPaso(f, jd, VMAX[a] + VMAX[b]);
}

function medirPaso(f, jd, v) {
  const dentro = t => Math.abs(f(t)) <= MARGEN, exactos = [];
  let cerca = { t: jd, orbe: Math.abs(f(jd)) };
  const borde = sentido => {
    let t = jd, ft = f(t);
    while (Math.abs(t - jd) < TOPE) {
      // Paso corto: ni se salta la salida ni el cruce por el punto exacto
      const h = Math.max(PASO_MIN, Math.min(MARGEN - Math.abs(ft), Math.abs(ft) || MARGEN) / v), t2 = t + sentido * h, f2 = f(t2);
      if (ft * f2 < 0) { const signo = Math.sign(ft); exactos.push(afinar(x => Math.sign(f(x)) === signo, t, t2)); }
      if (Math.abs(f2) > MARGEN) return afinar(dentro, t, t2);
      if (Math.abs(f2) < cerca.orbe) cerca = { t: t2, orbe: Math.abs(f2) };
      t = t2; ft = f2;
    }
    return t;
  };
  const ini = borde(-1), fin = borde(1);
  exactos.sort((x, y) => x - y);
  if (exactos.length) cerca = { t: exactos[0], orbe: 0 };
  return { ini, fin, exactos, cerca };
}

/** Todos los pasos del mismo proceso. Cuando un planeta retrocede puede repetir el encuentro dos, tres o más veces.
    Devuelve { pasos: […en orden], actual: índice del que ocurre en jd } o null. */
export function proceso(lon, jd, a, b, ang) {
  const f = separacion(lon, jd, a, b, ang), v = VMAX[a] + VMAX[b];
  if (Math.abs(f(jd)) > MARGEN) return null;
  const este = medirPaso(f, jd, v), pasos = [este];
  // El Sol nunca retrocede: su siguiente encuentro ya es otro proceso
  if (a !== 0 && b !== 0) for (const sentido of [-1, 1]) {
    let ultimo = sentido < 0 ? este.ini : este.fin, t = ultimo + sentido * PASO_MIN;
    while (Math.abs(t - jd) < TOPE && Math.abs(t - ultimo) < SIN_VOLVER) {
      const o = Math.abs(f(t));
      if (o > LEJOS) break;
      if (o <= MARGEN) {
        const p = medirPaso(f, t, v); pasos.push(p);
        ultimo = sentido < 0 ? p.ini : p.fin; t = ultimo + sentido * PASO_MIN;
      } else t += sentido * Math.max(PASO_MIN, (o - MARGEN) / v);
    }
  }
  pasos.sort((x, y) => x.ini - y.ini);
  return { pasos, actual: pasos.indexOf(este) };
}

/** Comienzo y fin del movimiento retrógrado que está ocurriendo en jd: { ini, fin }, o null. */
export function retrogrado(vel, jd, id) {
  const atras = t => vel(t, id) < 0;
  if (!atras(jd)) return null;
  const borde = sentido => { let t = jd; while (Math.abs(t - jd) < 300) { const t2 = t + sentido; if (!atras(t2)) return afinar(atras, t, t2); t = t2; } return t; };
  return { ini: borde(-1), fin: borde(1) };
}
