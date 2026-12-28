/* ===== «En tu carta»: qué toca de una carta natal cada evento del cielo =====
   Solo cálculo, sin textos de interpretación ni pantalla. Al cambiar este archivo, cambia también su nombre
   (encarta.vXX.js) donde se importa y en sw.js.

   Un evento es { tipo, puntos:[{ id, n, g, lon }], nom?, signo?, rango? }
     tipo   'ingreso' | 'estacion' | 'retro' | 'paso' | 'encuentro' | 'luna-nueva' | 'luna-llena' | 'eclipse-solar' | 'eclipse-lunar'
     puntos dónde ocurre: un planeta, los dos de un encuentro o la Luna de una lunación
     nom    nombre del aspecto, en los encuentros
     signo  índice 0-11 del signo al que entra, en los ingresos y los pasos
     rango  longitudes por las que pasa el planeta mientras dura el retrógrado */

export const ORBE = 3;                    // grados: a esta distancia o menos decimos que «toca» un punto natal
const ANGULOS = [[0, 'conjunción'], [180, 'oposición'], [90, 'cuadratura'], [120, 'trígono'], [60, 'sextil']];
const LUNACIONES = ['luna-nueva', 'luna-llena', 'eclipse-solar', 'eclipse-lunar'];
export const esLunacion = ev => LUNACIONES.includes(ev.tipo);

const nrm = x => ((x % 360) + 360) % 360;
const separa = (a, b) => { const d = Math.abs(nrm(a - b)); return d > 180 ? 360 - d : d; };

/** Casa (1-12) de una longitud, con las cúspides natales en casas[1..12]. */
export function casaDe(lon, casas) {
  for (let i = 1; i <= 12; i++) { const a = casas[i], b = casas[i % 12 + 1]; if (nrm(lon - a) < nrm(b - a)) return i; }
  return 12;
}

/** Cruza un evento con una carta natal ({ casas, puntos, planetas }).
    Sin hora de nacimiento no hay casas, y la Luna natal no se compara: en un día recorre unos 13°. */
export function enTuCarta(ev, natal) {
  const casas = natal.casas, sinHora = !casas;
  const puntos = ev.puntos.map(p => ({ ...p, casa: casas ? casaDe(p.lon, casas) : null, natal: natal.planetas.find(x => x.id === p.id) || null }));
  // Otras casas por las que se reparte el signo (ingresos) o que recorre el retrógrado
  const otras = new Set();
  if (casas) {
    if (ev.signo != null) for (let g = 0.05; g < 30; g += 0.5) otras.add(casaDe(ev.signo * 30 + g, casas));
    for (const l of ev.rango || []) otras.add(casaDe(l, casas));
    for (const p of puntos) otras.delete(p.casa);
  }
  const contactos = [];
  for (const p of puntos) for (const q of natal.puntos) {
    if (sinHora && q.id === 1) continue;
    const s = separa(p.lon, q.lon);
    for (const [ang, nom] of ANGULOS) { const orbe = Math.abs(s - ang);
      if (orbe <= ORBE) contactos.push({ de: p, a: q, nom, orbe, regreso: ang === 0 && p.id === q.id && !esLunacion(ev) }) }
  }
  // Primero las conjunciones, que son las que más se notan; luego lo más exacto. Cada punto natal, una sola vez.
  contactos.sort((x, y) => (x.nom !== 'conjunción') - (y.nom !== 'conjunción') || x.orbe - y.orbe);
  const vistos = new Set(), unicos = contactos.filter(x => !vistos.has(x.a.id) && vistos.add(x.a.id));
  return { sinHora, puntos, otras: [...otras].sort((a, b) => a - b), contactos: unicos };
}

/** Direcciones de los textos en la enciclopedia. */
export const RUTA_EN = {
  casa: (ev, p) => esLunacion(ev) ? `/en-tu-carta/${ev.tipo}-en-casa-${p.casa}` : `/en-tu-carta/${p.slug}-por-casa-${p.casa}`,
  retro: casa => `/en-tu-carta/retrogrado-en-casa-${casa}`,
  toca: slug => `/en-tu-carta/toca-a-${slug}`
};
