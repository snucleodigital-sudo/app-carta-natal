/* ===== Kin maya: cálculo, dibujos y rueda =====
   Cuenta Dreamspell (kin 1 a 260). El 29 de febrero no suma: quien nació ese día toma el kin del 28 de febrero
   si fue antes del mediodía y el del 1 de marzo si fue después.
   Los textos están en data/kin.json. Los 20 sellos son dibujos propios: no copian los de Dreamspell ni los de bancos de imágenes.
   Al cambiar este archivo, cambia su nombre en kin.html y en sw.js. */

/* ---------- Cálculo ---------- */
const DIA = 864e5, mod = (n, m) => ((n % m) + m) % m;
const numDia = (a, m, d) => { const f = new Date(0); f.setUTCFullYear(a, m - 1, d); return Math.round(f / DIA); };
const bisiestos = a => Math.floor(a / 4) - Math.floor(a / 100) + Math.floor(a / 400);
export const partes = iso => iso.split('-').map(Number);
export const mas = (iso, n) => { const [a, m, d] = partes(iso); return new Date((numDia(a, m, d) + n) * DIA).toISOString().slice(0, 10); };
export const esBisiesto = iso => iso.slice(5) === '02-29';
/** Días contados (sin los 29 de febrero). Sirve también para saber cuánto gira la rueda. */
export function cuenta(iso) { const [a, m, d] = partes(iso); return numDia(a, m, d) - bisiestos(m > 2 ? a : a - 1); }
const ANCLA = cuenta('1987-07-26');   // kin 34
/** Kin (1 a 260). En un 29 de febrero, tarde = false da el kin del 28 de febrero y tarde = true el del 1 de marzo. */
export const kinDe = (iso, tarde = false) => mod(33 + cuenta(iso) - ANCLA - (esBisiesto(iso) && !tarde ? 1 : 0), 260) + 1;
export const selloDe = k => mod(k - 1, 20) + 1;
export const tonoDe = k => mod(k - 1, 13) + 1;
const S = n => mod(n - 1, 20) + 1;
/** Los cuatro sellos que acompañan a un kin. */
export function compania(k) {
  const s = selloDe(k), t = tonoDe(k);
  return { guia: S(s + [8, 0, 12, 4, 16][t % 5]), apoyo: S(19 - s), reto: S(s + 10), oculto: S(21 - s) };
}

/* ---------- Nombres ---------- */
const COLORES = ['Rojo', 'Blanco', 'Azul', 'Amarillo'], COLOR_F = ['Roja', 'Blanca', 'Azul', 'Amarilla'];
export const SELLOS = [['Dragón'], ['Viento'], ['Noche', 1], ['Semilla', 1], ['Serpiente', 1], ['Enlazador de Mundos'], ['Mano', 1], ['Estrella', 1], ['Luna', 1], ['Perro'],
  ['Mono'], ['Humano'], ['Caminante del Cielo'], ['Mago'], ['Águila', 1], ['Guerrero'], ['Tierra', 1], ['Espejo'], ['Tormenta', 1], ['Sol']];
export const TONOS = ['Magnético', 'Lunar', 'Eléctrico', 'Autoexistente', 'Entonado', 'Rítmico', 'Resonante', 'Galáctico', 'Solar', 'Planetario', 'Espectral', 'Cristal', 'Cósmico'];
export const esFem = s => !!SELLOS[s - 1][1];
export const color = s => (s - 1) % 4;   // 0 rojo, 1 blanco, 2 azul, 3 amarillo
export const nombreSello = s => `${SELLOS[s - 1][0]} ${(SELLOS[s - 1][1] ? COLOR_F : COLORES)[color(s)]}`;
export const nombreTono = (t, s) => SELLOS[s - 1][1] ? TONOS[t - 1].replace(/o$/, 'a') : TONOS[t - 1];

/* ---------- Los 20 sellos (dibujo propio, lienzo de 64 × 64) ---------- */
const PIEDRA = 'M32 3C52 2 61 12 61 32S53 62 32 61 3 52 3 32 12 4 32 3Z';
const punto = (x, y, r = 2.4) => `<circle class="r" cx="${x}" cy="${y}" r="${r}"/>`;
const DIBUJOS = [
  /* Dragón */ `<path d="M50 30l4-5-7-3-6 1c-3-6-8-9-15-9 1 4 3 6 5 8-10 2-16 9-16 18 0 5 1 8 3 12M50 30l-2 4-11 1c2 3 6 4 11 4l-3 6c-5 1-9 0-12-2 0 4 1 6 4 9"/><path d="M19 27l-7-3 3 8M15 36l-6 1 6 5M26 14l-4-4"/><path class="r" d="M43 34.500l4 0-2 4z"/>${punto(37, 28, 2.6)}${punto(50, 26, 1.5)}`,
  /* Viento */ `<path d="M12 23h27c9 0 9-11 2-11-4 0-6 3-5 6M12 33h36c9 0 8 12 1 12-4 0-6-3-5-6M12 43h17c8 0 7 10 1 10-3 0-5-2-4-5"/>`,
  /* Noche */ `<path d="M13 50V34c0-12 8-21 19-21s19 9 19 21v16"/><path d="M21 50V36c0-7 5-13 11-13s11 6 11 13v14M10 50h44"/><path class="r" d="M32 29l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>`,
  /* Semilla */ `<path d="M32 53c-9 0-14-6-14-12 0-7 7-12 14-12s14 5 14 12c0 6-5 12-14 12z"/><path d="M32 45V21M32 24c0-8 6-12 14-12 0 8-6 12-14 12zM32 29c-1-7-6-10-13-10 0 6 5 10 13 10z"/>`,
  /* Serpiente */ `<path d="M17 50c8 4 27 4 29-5 2-10-25-7-25-17 0-7 8-9 14-9"/><path d="M35 13c8-2 14 2 14 7s-6 8-14 5c-3-3-3-9 0-12zM49 20h6"/>${punto(41, 18.5, 2)}<path d="M27 50l2-4M36 50l-1-5M42 46l-4-3"/>`,
  /* Enlazador */ `<circle cx="17" cy="43" r="7"/><circle class="r" cx="47" cy="43" r="7"/><path d="M17 31c3-10 9-15 15-15s12 5 15 15M23 33c2-6 5-9 9-9s7 3 9 9M24 43h16"/>`,
  /* Mano */ `<path d="M21 36V21c0-5 6-5 6 0v-5c0-5 6-5 6 0v3c0-5 6-5 6 0v5c0-4 6-4 6 0v15c0 9-5 14-13 14-7 0-10-4-13-9l-6-9c-2-4 3-7 6-3z"/><path d="M27 21v9M33 19v11M39 24v7"/><circle cx="32" cy="41" r="4"/>`,
  /* Estrella */ `<path d="M32 11c2 13 8 19 21 21-13 2-19 8-21 21-2-13-8-19-21-21 13-2 19-8 21-21z"/><circle cx="32" cy="32" r="4"/>${punto(18, 18)}${punto(46, 18)}${punto(18, 46)}${punto(46, 46)}`,
  /* Luna */ `<path d="M38 12c-13 0-22 8-22 18 0 8 5 13 12 15-3-5-4-10-3-16 1-8 6-14 13-17z"/><path class="r" d="M42 24c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z"/><path d="M14 52c4-4 8-4 12 0s8 4 12 0 8-4 12 0"/>`,
  /* Perro */ `<path d="M21 20c3-3 19-3 22 0l4 14c0 11-7 18-15 18s-15-7-15-18z"/><path d="M21 20c-6-4-11 0-11 7 0 6 3 10 6 11M43 20c6-4 11 0 11 7 0 6-3 10-6 11M32 41v4M26 47c2 2 10 2 12 0"/><path class="r" d="M28 37h8l-4 5z"/>${punto(25, 30)}${punto(39, 30)}`,
  /* Mono */ `<circle cx="13" cy="31" r="5"/><circle cx="51" cy="31" r="5"/><path d="M18 30c0-11 6-17 14-17s14 6 14 17c0 13-6 22-14 22s-14-9-14-22z"/><path d="M32 27c-3-5-11-4-10 3 0 4 2 5 2 8 0 6 4 10 8 10s8-4 8-10c0-3 2-4 2-8 1-7-7-8-10-3zM27 42c3 3 7 3 10 0"/>${punto(27, 30)}${punto(37, 30)}`,
  /* Humano */ `<circle cx="32" cy="19" r="6.5"/><path d="M13 19c3 9 9 13 19 13s16-4 19-13M32 32v8M32 40c-4 2-7 7-8 13M32 40c4 2 7 7 8 13"/>${punto(32, 19, 2)}`,
  /* Caminante */ `<path d="M20 53L27 27M44 53L37 27M22.500 45h19M25 36h14"/><path class="r" d="M32 8l2.500 6.500L41 17l-6.500 2.500L32 26l-2.500-6.500L23 17l6.500-2.500z"/><path d="M12 25c0-3 2-5 5-5M52 25c0-3-2-5-5-5"/>${punto(13, 36, 1.8)}${punto(51, 36, 1.8)}`,
  /* Mago */ `<path d="M15 14l9 7c5-2 11-2 16 0l9-7 1 20c0 11-8 18-18 18s-18-7-18-18z"/><path d="M21 32c3-3 6-3 8 0M35 32c2-3 5-3 8 0M29 41h6l-3 3zM32 44c-1 3-4 3-6 2M32 44c1 3 4 3 6 2M18 42l-6 1M46 42l6 1"/><path class="r" d="M32 22l3 4-3 4-3-4z"/>`,
  /* Águila */ `<path d="M32 21C24 12 15 12 8 17c1 11 7 18 17 20M32 21c8-9 17-9 24-4-1 11-7 18-17 20"/><path d="M28 17c0-6 8-6 8 0v20l-4 6-4-6zM28 41l-4 11 8-4 8 4-4-11M15 20c2 6 6 10 11 12M49 20c-2 6-6 10-11 12"/>${punto(32, 17, 1.8)}`,
  /* Guerrero */ `<path d="M32 11l17 6c1 17-4 28-17 36-13-8-18-19-17-36z"/><path d="M32 46V25M24 32l8-8 8 8"/>${punto(24, 41)}${punto(40, 41)}`,
  /* Tierra */ `<path d="M9 45l14-22 8 12 6-9 18 19"/><path d="M12 52h40"/><path d="M43 20a5 5 0 1 1-5-5c5 0 9 3 9 8"/><path d="M19 30l4 3 4-3"/>${punto(20, 45, 2)}${punto(31, 45, 2)}${punto(42, 45, 2)}`,
  /* Espejo */ `<path d="M32 9l20 23-20 23-20-23z"/><path d="M32 9v11M32 44v11M12 32h10M42 32h10"/><path d="M32 20l10 12-10 12-10-12z"/><path d="M28 34l6-7"/>`,
  /* Tormenta */ `<path d="M19 35c-7 0-10-5-9-10s6-7 10-6c2-6 8-8 13-7s8 4 9 8c6-1 11 2 11 8 0 5-4 7-9 7"/><path class="r" d="M34 27l-9 13h7l-3 12 11-16h-7z"/><path d="M18 42l-3 6M45 42l-3 6"/>`,
  /* Sol */ `<circle cx="32" cy="32" r="13"/><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M49 15l-4 4M19 45l-4 4"/>${punto(27, 29)}${punto(37, 29)}<path d="M27 36c2 4 8 4 10 0"/>`,
];
/** Dentro de otro svg. */
const selloG = s => `<path class="piedra c${color(s)}" d="${PIEDRA}"/><g class="trazo">${DIBUJOS[s - 1]}</g>`;
/** Suelto, para tarjetas y listas. */
export const selloSvg = s => `<svg class="sello" viewBox="0 0 64 64" aria-hidden="true">${selloG(s)}</svg>`;
/** Numeral maya: punto = 1, barra = 5. Centrado en 0,0. */
function numeral(t, u = 1) {
  const barras = Math.floor(t / 5), puntos = t % 5, filas = barras + (puntos ? 1 : 0), paso = 7 * u;
  let y = -(filas - 1) * paso / 2, h = '';
  if (puntos) { for (let i = 0; i < puntos; i++) h += `<circle cx="${(i - (puntos - 1) / 2) * 6.6 * u}" cy="${y}" r="${2.3 * u}"/>`; y += paso; }
  for (let i = 0; i < barras; i++, y += paso) h += `<rect x="${-13 * u}" y="${y - 1.9 * u}" width="${26 * u}" height="${3.8 * u}" rx="${1.5 * u}"/>`;
  return h;
}
export const tonoSvg = t => `<svg class="tono" viewBox="-20 -14 40 28" aria-hidden="true">${numeral(t, 1.15)}</svg>`;

/* ---------- La rueda: dos engranes que se tocan arriba ----------
   20 sellos por fuera y 13 tonos por dentro, con los dientes del mismo tamaño: cada día avanzan un lugar los dos. */
const C = 200, RO = 194, RI = 146, ro = RI * 13 / 20, ri = ro - 33, CY = C - RI + ro;
const pol = (r, g, cy) => { const a = (g - 90) * Math.PI / 180; return `${(C + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`; };
const gajo = (r1, r2, g, cy) => `M${pol(r1, -g, cy)}A${r1} ${r1} 0 0 1 ${pol(r1, g, cy)}L${pol(r2, g, cy)}A${r2} ${r2} 0 0 0 ${pol(r2, -g, cy)}Z`;
export function crearRueda(caja) {
  const PS = 360 / 20, PT = 360 / 13; let h = '';
  const anillo = (r1, r2, cy) => `<path class="aro" fill-rule="evenodd" d="M${C - r1} ${cy}a${r1} ${r1} 0 1 0 ${2 * r1} 0a${r1} ${r1} 0 1 0 ${-2 * r1} 0ZM${C - r2} ${cy}a${r2} ${r2} 0 1 0 ${2 * r2} 0a${r2} ${r2} 0 1 0 ${-2 * r2} 0Z"/>`;
  h += `<g class="gira" data-g="s">${anillo(RO, RI, C)}`;
  for (let i = 0; i < 20; i++) h += `<path class="corte" d="M${pol(RO, (i + .5) * PS, C)}L${pol(RI, (i + .5) * PS, C)}"/><g transform="rotate(${i * PS} ${C} ${C}) translate(${C - 19.5} ${C - RO + 4.5}) scale(.61)">${selloG(i + 1)}</g>`;
  h += `</g><g class="gira" data-g="t">${anillo(ro - 1, ri, CY)}`;
  for (let i = 0; i < 13; i++) h += `<path class="corte" d="M${pol(ro - 1, (i + .5) * PT, CY)}L${pol(ri, (i + .5) * PT, CY)}"/><g class="num-maya" transform="rotate(${i * PT} ${C} ${CY}) translate(${C} ${CY - (ro + ri) / 2})">${numeral(i + 1, .95)}</g>`;
  h += `</g><path class="marco" d="${gajo(RO + 2, RI, 9, C)}"/><path class="marco" d="${gajo(ro - 1, ri - 2, PT / 2, CY)}"/>`;
  h += `<text class="kin-t" x="${C}" y="${CY - 17}">Kin</text><text class="kin-n" x="${C}" y="${CY + 27}"></text><g class="grande" transform="translate(${C - 41.6} ${CY + ro + 8}) scale(1.3)"></g>`;
  caja.innerHTML = `<svg viewBox="0 0 400 400" role="img">${h}</svg>`;
  const svg = caja.firstChild, gs = svg.querySelector('[data-g=s]'), gt = svg.querySelector('[data-g=t]'), n = svg.querySelector('.kin-n'), g = svg.querySelector('.grande');
  gs.style.transformOrigin = `${C}px ${C}px`; gt.style.transformOrigin = `${C}px ${CY}px`;
  let as = null, at = null, previo = null;
  /** dias = lugar en la cuenta (para girar hacia adelante o hacia atrás). */
  return (kin, dias) => {
    const ps = -(selloDe(kin) - 1) * PS, pt = -(tonoDe(kin) - 1) * PT;
    if (as === null) { as = ps; at = pt; }
    else if (dias !== previo) {
      const sent = dias > previo ? -1 : 1, lejos = Math.abs(dias - previo) > 13;
      const llegar = (a, p) => a + sent * (mod(sent * (p - a) + .001, 360) - .001 + (lejos ? 360 : 0));
      as = llegar(as, ps); at = llegar(at, pt);
    }
    previo = dias; gs.style.transform = `rotate(${as}deg)`; gt.style.transform = `rotate(${at}deg)`;
    n.textContent = kin; g.innerHTML = selloG(selloDe(kin)); svg.setAttribute('aria-label', `Rueda del kin ${kin}: sello ${nombreSello(selloDe(kin))} y tono ${tonoDe(kin)}, ${TONOS[tonoDe(kin) - 1]}`);
  };
}

/* ---------- Cómo se llega a cada acompañante ----------
   Reto: el sello de enfrente (10 lugares). Apoyo: los dos números suman 19 (el Sol cuenta como 0). Tesoro oculto: suman 21.
   Guía: los cinco sellos del mismo color forman una estrella; el tono 1 se queda en su punta y cada tono siguiente
   avanza una (12 lugares en la rueda); después de cinco, vuelve a empezar. */
export function camino(k, papel) {
  const s = selloDe(k), t = tonoDe(k), R = 158, pos = n => pol(R, (n - s) * 18, C).split(' ').map(Number), c = compania(k);
  // Entre sellos cercanos la línea se curva hacia el centro, para que se vea
  const linea = (a, b, cls) => {
    const [x1, y1] = pos(a), [x2, y2] = pos(b), cerca = cls === 'kva' && Math.hypot(x2 - x1, y2 - y1) < 150, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, q = cerca ? .55 : 0, cx = mx + (C - mx) * q, cy = my + (C - my) * q;
    const borde = (x, y, r) => { const d = Math.hypot(cx - x, cy - y) || 1, m = Math.min(r, d * .6); return `${x + (cx - x) / d * m} ${y + (cy - y) / d * m}`; };
    return `<path class="${cls}" d="M${borde(x1, y1, 30)}Q${cx} ${cy} ${borde(x2, y2, 32)}"/>`;
  };
  let h = '<defs><marker id="kflecha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>';
  const vivos = new Set([s]), pasos = (t - 1) % 5, estrella = [0, 1, 2, 3, 4, 5].map(i => S(s + 12 * i));
  if (papel === 'guia') {
    for (let i = 0; i < 5; i++) h += linea(estrella[i], estrella[i + 1], i < pasos ? 'kva' : 'kve');
    estrella.forEach(n => vivos.add(n));
  } else {
    // Las demás parejas, tenues: se ve que todas siguen la misma regla
    if (papel === 'apoyo' || papel === 'oculto') for (let n = 1; n <= 20; n++) { const o = S((papel === 'apoyo' ? 19 : 21) - n); if (n < o && n !== s && o !== s) h += linea(n, o, 'kve'); }
    for (const p of papel === 'centro' ? ['guia', 'apoyo', 'reto', 'oculto'] : [papel]) { vivos.add(c[p]); if (c[p] !== s) h += linea(s, c[p], 'kva'); }
  }
  const fin = papel === 'centro' ? null : c[papel];
  for (let n = 1; n <= 20; n++) {
    const [x, y] = pos(n), e = n === s || n === fin ? .86 : .62, r = 32 * e;
    h += `<g class="${vivos.has(n) ? '' : 'klejos'}${n === fin ? ' kfin' : ''}"><g transform="translate(${x - r} ${y - r}) scale(${e})">${selloG(n)}</g>` +
      `<text x="${C + (R + 37) * (x - C) / R}" y="${C + (R + 37) * (y - C) / R + 5}">${n}</text></g>`;
  }
  return `<svg viewBox="-8 -8 416 416" aria-hidden="true">${h}</svg>`;
}
