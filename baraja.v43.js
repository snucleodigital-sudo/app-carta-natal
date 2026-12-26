/* La baraja de Núcleo Astrológico: 78 cartas de tarot dibujadas con líneas (SVG), sin imágenes.
   Los ids son los mismos que la dirección del Excel de textos (/tarot/<id>).
   Al cambiar este archivo, cambia también su nombre donde se importa y en sw.js. */
const G = '#F2C97E', F = `fill="${G}" stroke="none"`;
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const f = n => +n.toFixed(1);
/* ---------- Trazos comunes ---------- */
const est = (x, y, r) => `<path ${F} d="M${x} ${f(y - r)}Q${f(x + r * .1)} ${f(y - r * .1)} ${f(x + r)} ${y}Q${f(x + r * .1)} ${f(y + r * .1)} ${x} ${f(y + r)}Q${f(x - r * .1)} ${f(y + r * .1)} ${f(x - r)} ${y}Q${f(x - r * .1)} ${f(y - r * .1)} ${x} ${f(y - r)}Z"/>`;
const rayos = (x, y, a, b, n, de = 0, hasta = 1) => { let d = ''; for (let i = 0; i < n; i++) { const t = (de + (hasta - de) * i / (hasta - de === 1 ? n : n - 1)) * Math.PI * 2, q = i % 2 ? b : a + (b - a) * .65; d += `M${f(x + a * Math.cos(t))} ${f(y + a * Math.sin(t))}L${f(x + q * Math.cos(t))} ${f(y + q * Math.sin(t))}`; } return `<path d="${d}"/>`; };
const c = (x, y, r, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" ${a}/>`;
const p = (d, a = '') => `<path d="${d}" ${a}/>`;
const agua = (y, n = 4) => Array.from({ length: n }, (_, i) => p(`M26 ${y + i * 12}q18.5 -9 37 0t37 0t37 0t37 0`, `opacity="${1 - i * .2}"`)).join('');
const infinito = (x, y) => p(`M${x} ${y}c-10 -16 -30 -14 -30 0s20 16 30 0s30 -14 30 0s-20 16 -30 0`);
const suelo = y => p(`M26 ${y}q74 -22 148 0`);
const montes = y => p(`M26 ${y}l26 -34l18 22l30 -42l30 42l18 -22l26 34`, 'opacity=".6"');
const media = (x, y, r) => p(`M${x} ${y - r}a${r} ${r} 0 1 0 0 ${2 * r}a${f(r * .78)} ${r} 0 0 1 0 -${2 * r}Z`, F);

/* ---------- Palos: dibujo centrado en 0,0 y de unos 40 de alto ---------- */
const PALO = {
  Bastos: '<path d="M-2.5 20L-2.5 -18M2.5 20L2.5 -18M-2.5 -18Q0 -23 2.5 -18M-2.5 20h5"/><path d="M2.5 -8q9 -1 10 -10q-9 1 -10 10M-2.5 3q-9 -1 -10 -10q9 1 10 10"/>',
  Copas: `<path d="M-13 -18h26q0 20 -13 21q-13 -1 -13 -21ZM0 3v12M-9 19q9 -7 18 0Z"/><path ${F} d="M0 -13q1 4 4 5q-3 1 -4 5q-1 -4 -4 -5q3 -1 4 -5Z"/>`,
  Espadas: '<path d="M0 -22L4 -15L3 8H-3L-4 -15ZM-10 8h20M0 -15v20M0 8v10"/><circle cx="0" cy="20" r="2.4"/>',
  Oros: `<circle r="17"/><circle r="13" stroke-dasharray="2 3"/><path ${F} d="M0 -10Q1 -1 10 0Q1 1 0 10Q-1 1 -10 0Q-1 -1 0 -10Z"/>`,
};
const palo = (s, x, y, e = 1, g = 0) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${e})" stroke-width="${f(1.4 / e)}">${PALO[s]}</g>`;

/* ---------- Arcanos mayores ---------- */
const MAYORES = [
  ['El Loco', c(148, 70, 15) + rayos(148, 70, 20, 32, 20) + p('M26 262h70l10 -30h68') + p('M66 254L124 116') + p('M124 116q-26 -8 -30 14q-2 22 22 22q22 -4 8 -36Z') + est(108, 134, 7) + p('M64 254q-4 -16 6 -24M150 232q0 -14 0 -20') + c(150, 206, 6) + c(150, 206, 1.6, F) + montes(200)],
  ['El Mago', infinito(100, 58) + p('M100 102v72') + est(100, 100, 13) + rayos(100, 100, 16, 24, 16) + p('M34 196h132M42 196v62M158 196v62M34 202h132') + palo('Copas', 56, 172, .9) + palo('Oros', 144, 176, .85) + palo('Espadas', 76, 226, 1.1) + palo('Bastos', 124, 226, 1.1)],
  ['La Sacerdotisa', p('M34 262V74h26v188M140 262V74h26v188M30 74h34M136 74h34M30 262h34M136 262h34') + c(47, 60, 8) + c(153, 60, 8) + media(108, 118, 30) + p('M64 96q36 24 72 0', 'opacity=".5"') + p('M76 184h48v40h-48ZM84 194h32M84 203h32M84 212h20') + p('M66 250q34 -12 68 0', 'opacity=".6"')],
  ['La Emperatriz', c(100, 128, 34) + p('M100 162v44M80 186h40') + p('M80 112l-4 -26l14 12l10 -18l10 18l14 -12l-4 26') + Array.from({ length: 9 }, (_, i) => { const t = Math.PI * (1 + i / 8); return est(f(100 + 66 * Math.cos(t)), f(124 + 66 * Math.sin(t)), 6); }).join('') + [40, 60, 140, 160].map(x => p(`M${x} 264v-46`) + [0, 1, 2, 3].map(i => p(`M${x} ${246 - i * 9}q-8 -2 -8 -10q8 1 8 10q8 -1 8 -10q-8 1 -8 10`)).join('')).join('') + suelo(268)],
  ['El Emperador', p('M62 262V120h76v142M54 262h92M62 176h76') + p('M62 120q-28 4 -26 -18q6 -16 20 -6q6 8 -4 12M138 120q28 4 26 -18q-6 -16 -20 -6q-6 8 4 12') + p('M76 98l-6 -36l18 16l12 -26l12 26l18 -16l-6 36Z') + c(100, 148, 14) + est(100, 148, 11) + montes(262) + p('M84 262v-60h32v60', 'fill="#1C100D"')],
  ['El Hierofante', p('M100 46v128M84 74h32M74 98h52M64 122h72') + rayos(100, 90, 58, 69, 24) + `<g transform="translate(100 222) rotate(40)">${c(0, -28, 10)}${p('M0 -18V34M0 34h10M0 24h8')}</g><g transform="translate(100 222) rotate(-40)">${c(0, -28, 10)}${p('M0 -18V34M0 34h-10M0 24h-8')}</g>`],
  ['Los Enamorados', c(100, 66, 18) + rayos(100, 66, 23, 42, 28) + c(76, 168, 42) + c(124, 168, 42) + p('M100 186q-22 -14 -15 -27q8 -9 15 3q7 -12 15 -3q7 13 -15 27Z', F) + suelo(262) + est(40, 226, 7) + est(160, 226, 7)],
  ['El Carro', p('M44 110q56 -40 112 0M44 110v66M156 110v66M36 176h128v34H36Z') + est(100, 72, 14) + est(72, 100, 5) + est(128, 100, 5) + [60, 140].map(x => c(x, 232, 27) + c(x, 232, 6) + rayos(x, 232, 6, 27, 8)).join('') + p('M76 160l-4 -26l16 12l12 -20l12 20l16 -12l-4 26Z') + p('M88 193h24') + c(100, 193, 6, F)],
  ['La Fuerza', infinito(100, 58) + rayos(100, 164, 48, 78, 44) + c(100, 164, 46) + p('M80 152q6 -6 12 0M108 152q6 -6 12 0M92 172h16l-8 9ZM100 181v7M84 190q8 8 16 -2q8 10 16 2') + p('M64 132q-12 -20 8 -20M136 132q12 -20 -8 -20') + suelo(266)],
  ['El Ermitaño', p('M80 104h40l8 14v66H72v-66ZM72 184h56M84 104q16 -24 32 0M100 92v-22') + c(100, 62, 8) + est(100, 146, 26) + rayos(100, 146, 64, 82, 22, .55, .95) + p('M152 262V120q0 -12 10 -10') + montes(262)],
  ['La Rueda de la Fortuna', c(100, 156, 70) + c(100, 156, 58) + c(100, 156, 26) + c(100, 156, 5, F) + Array.from({ length: 8 }, (_, i) => { const t = i * Math.PI / 4; return p(`M${f(100 + 26 * Math.cos(t))} ${f(156 + 26 * Math.sin(t))}L${f(100 + 58 * Math.cos(t))} ${f(156 + 58 * Math.sin(t))}`); }).join('') + [[40, 60], [160, 60], [40, 252], [160, 252]].map(q => est(...q, 11)).join('')],
  ['La Justicia', p('M100 48L107 62L104 220H96L93 62ZM78 220h44M100 220v26') + c(100, 252, 6) + p('M40 104q60 -18 120 0') + [44, 156].map(x => p(`M${x} 103l-18 54M${x} 103l18 54M${x - 22} 157h44q-4 18 -22 18q-18 0 -22 -18Z`)).join('')],
  ['El Colgado', p('M34 54h132M50 54v208M150 54v208M100 54v30') + p('M100 84v62M100 104l22 12l-22 14') + p('M100 146l-26 40h52Z') + c(100, 206, 15) + rayos(100, 206, 21, 38, 24) + p('M42 74q-8 -6 -8 -14M158 74q8 -6 8 -14')],
  ['La Muerte', p('M58 262L128 62') + p('M130 58q-60 -14 -94 34q42 -22 88 -14') + p('M26 236h148', 'opacity=".6"') + p('M128 236a22 22 0 0 1 44 0') + rayos(150, 236, 26, 40, 11, .5, 1) + `<g transform="translate(118 170)">${c(0, 0, 9)}${c(0, 0, 3, F)}${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M-7 -8q-6 -16 7 -18q13 2 7 18"/>`).join('')}</g>` + p('M118 196q4 30 -8 66')],
  ['La Templanza', palo('Copas', 62, 112, 1.6, 28) + palo('Copas', 138, 206, 1.6, -10) + p('M82 92Q128 96 134 168M88 86Q138 92 142 168', 'opacity=".8"') + c(146, 72, 14) + rayos(146, 72, 18, 28, 18) + p('M44 176l20 -34l20 34Z') + agua(244, 3)],
  ['El Diablo', c(100, 128, 48) + p(`M${[0, 2, 4, 1, 3].map(i => { const t = Math.PI / 2 + i * Math.PI * 2 / 5; return `${f(100 + 48 * Math.cos(t))} ${f(128 + 48 * Math.sin(t))}`; }).join('L')}Z`) + p('M70 88q-24 -8 -22 -38q14 18 36 26M130 88q24 -8 22 -38q-14 18 -36 26') + p('M100 176v18M72 206a8 11 0 1 0 .1 0M100 194a8 11 0 1 0 .1 0M128 206a8 11 0 1 0 .1 0M78 210l14 -6M122 210l-14 -6') + p('M50 262q2 -20 22 -34M150 262q-2 -20 -22 -34') + suelo(266)],
  ['La Torre', p('M68 262V112h64v150M60 112h80M60 112V96h14v8h12v-8h28v8h12v-8h14v16') + p('M92 146q8 -12 16 0v16H92ZM92 198q8 -12 16 0v16H92Z') + p('M152 40L120 82h16L108 112', 'stroke-width="2.4"') + p('M44 66l-6 -20l12 8l6 -14l8 12l10 -10l0 22Z', '') + [[44, 140], [54, 176], [38, 204], [156, 140], [148, 180], [162, 210]].map(q => p(`M${q[0]} ${q[1]}q-7 9 0 14q7 -5 0 -14`, F)).join('') + p('M30 262h140')],
  ['La Estrella', est(100, 102, 58) + c(100, 102, 66, 'stroke-dasharray="2 6"') + [[40, 52], [160, 52], [34, 150], [166, 150], [62, 186], [138, 186]].map(q => est(...q, 9)).join('') + agua(224)],
  ['La Luna', c(100, 100, 50) + media(112, 100, 48) + rayos(100, 100, 58, 72, 24) + p('M30 262V196h22v66M148 262V196h22v66M30 196l11-14l11 14M148 196l11-14l11 14') + p('M100 270q-26 -22 0 -42t0 -34')],
  ['El Sol', c(100, 116, 36, F) + c(100, 116, 44) + rayos(100, 116, 50, 82, 32) + p('M26 262q74 -46 148 0') + [[52, 249], [84, 240], [116, 240], [148, 249]].map(([x, y]) => p(`M${x} ${y}v-14`) + c(x, y - 21, 7) + c(x, y - 21, 2, F)).join('')],
  ['El Juicio', `<g transform="translate(104 120) rotate(28)">${p('M-4 -66h8L7 30q4 18 18 24H-25q14 -6 18 -24ZM-6 -40h12')}</g>` + p('M112 78h44v44h-36M134 78v44M114 100h42') + p('M26 92q-2 -20 18 -18q8 -20 28 -8q18 0 14 18', 'opacity=".7"') + rayos(78, 176, 40, 62, 14, .08, .42) + [52, 100, 148].map(x => c(x, 244, 7) + p(`M${x - 14} 266q0 -14 14 -14q14 0 14 14`)).join('')],
  ['El Mundo', `<ellipse cx="100" cy="156" rx="56" ry="84"/><ellipse cx="100" cy="156" rx="45" ry="72"/>` + Array.from({ length: 28 }, (_, i) => { const t = i * Math.PI / 14; return p(`M${f(100 + 45 * Math.cos(t))} ${f(156 + 72 * Math.sin(t))}L${f(100 + 56 * Math.cos(t + .12))} ${f(156 + 84 * Math.sin(t + .12))}`); }).join('') + est(100, 156, 36) + c(100, 156, 26, 'stroke-dasharray="2 4"') + [[38, 58], [162, 58], [38, 254], [162, 254]].map(q => est(...q, 11)).join('')],
];
const ROMANO = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

/* ---------- Arcanos menores ---------- */
const VALOR = ['As', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez', 'Sota', 'Caballero', 'Reina', 'Rey'];
const I = 62, D = 138, M = 100;
const LUGAR = { 2: [[M, 106], [M, 206]], 3: [[M, 88], [I, 200], [D, 200]], 4: [[I, 104], [D, 104], [I, 208], [D, 208]], 5: [[I, 88], [D, 88], [M, 156], [I, 224], [D, 224]],
  6: [[I, 84], [D, 84], [I, 156], [D, 156], [I, 228], [D, 228]], 7: [[I, 84], [D, 84], [M, 120], [I, 156], [D, 156], [I, 228], [D, 228]], 8: [[I, 84], [D, 84], [M, 120], [I, 156], [D, 156], [M, 192], [I, 228], [D, 228]],
  9: [[I, 76], [D, 76], [I, 128], [D, 128], [M, 156], [I, 184], [D, 184], [I, 236], [D, 236]], 10: [[I, 76], [D, 76], [M, 102], [I, 128], [D, 128], [I, 184], [D, 184], [M, 210], [I, 236], [D, 236]] };
const FIGURA = {
  Sota: p('M72 104q0 -34 28 -34q28 0 28 34ZM64 104h72v10H64ZM120 74q26 -10 28 -32q-24 2 -32 28') + est(100, 91, 8),
  Caballero: p('M76 118q-2 -26 14 -38l-2 -14l14 8q26 2 30 44h-14q-2 -18 -14 -20l-18 12l-8 -8ZM70 118h68v8H70Z') + c(103, 86, 2.2, F),
  Reina: p('M66 114l-6 -40l20 16l20 -28l20 28l20 -16l-6 40ZM66 120h68') + [[60, 70], [100, 57], [140, 70]].map(q => c(...q, 4.5, F)).join(''),
  Rey: p('M64 114V72l18 14l18 -20l18 20l18 -14v42ZM64 122h72M100 66V44M91 53h18') + est(100, 98, 9),
};
const menor = (s, i) => i === 0 ? rayos(100, 156, 70, 88, 40) + c(100, 156, 64, 'stroke-dasharray="3 5"') + palo(s, 100, 156, 2.3)
  : i < 10 ? LUGAR[i + 1].map(([x, y]) => palo(s, x, y, i > 7 ? .92 : 1.15)).join('')
  : FIGURA[VALOR[i]] + c(100, 196, 50) + palo(s, 100, 196, 1.75) + est(40, 150, 6) + est(160, 150, 6) + est(40, 242, 6) + est(160, 242, 6);

/** Las 78 cartas: { id, nombre, grupo, num, dibujo } */
export const CARTAS = [
  ...MAYORES.map(([nombre, dibujo], i) => ({ id: slug(nombre), nombre, grupo: 'Mayores', num: ROMANO[i], dibujo: () => dibujo })),
  ...Object.keys(PALO).flatMap(s => VALOR.map((v, i) => ({ id: slug(`${v} de ${s}`), nombre: `${v} de ${s}`, grupo: s, num: i < 10 ? String(i + 1) : '', dibujo: () => menor(s, i) }))),
];
export const GRUPOS = ['Mayores', ...Object.keys(PALO)];
const POR_ID = new Map(CARTAS.map(k => [k.id, k]));
export const cartaDe = id => POR_ID.get(id) || null;

const marco = (dentro, etiqueta) => `<svg class="carta" viewBox="0 0 200 330" role="img" aria-label="${etiqueta}"><rect width="200" height="330" rx="9" fill="#1C100D"/><rect x="8" y="8" width="184" height="314" rx="5" fill="none" stroke="${G}" stroke-width="1.5"/><rect x="13" y="13" width="174" height="304" rx="3" fill="none" stroke="${G}" stroke-width=".6"/><g fill="none" stroke="${G}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${dentro}</g></svg>`;
/** SVG de una carta. invertida = girada de cabeza */
export function svgCarta(id, invertida = false) {
  const k = cartaDe(id); if (!k) return svgDorso();
  const t = (x, y, s, tam) => `<text x="${x}" y="${y}" text-anchor="middle" fill="${G}" stroke="none" font-family="Instrument Serif,Georgia,serif" font-size="${tam}">${s}</text>`;
  const dentro = k.dibujo() + (k.num ? `<rect x="80" y="20" width="40" height="22" fill="#1C100D" stroke="none"/>` + t(100, 37, k.num, 18) : '') + t(100, 304, k.nombre, k.nombre.length > 17 ? 19 : 24);
  return marco(invertida ? `<g transform="rotate(180 100 165)">${dentro}</g>` : dentro, k.nombre + (invertida ? ', invertida' : ''));
}
export const svgDorso = () => marco(c(100, 165, 70) + c(100, 165, 52, 'stroke-dasharray="3 5"') + rayos(100, 165, 74, 86, 32) + est(100, 165, 46) + est(100, 46, 12) + est(100, 284, 12), 'Dorso de la carta');
