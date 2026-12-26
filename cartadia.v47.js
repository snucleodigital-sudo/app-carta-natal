/* ===== Tu carta del día =====
   Una carta al azar por día, la misma hasta la medianoche del dispositivo. Los textos vienen de data/tarot.json
   (herramientas/importar_tarot.py). La sección no aparece hasta que los 22 arcanos mayores tienen texto, y solo
   salen cartas con texto. Al cambiar este archivo, cambia su nombre en diario.v47.js y sw.js. */
import { CARTAS, cartaDe, svgCarta, svgDorso } from './baraja.v43.js';
import { CUENTAS, abrirCuenta, cargarTextosPro, enlaceYaPro } from './cuenta.v46.js';
import { abrirTarjeta, letraQueQuepa, COLOR, LETRA } from './tarjeta.v40.js';
import { parrafo } from './guardar.v41.js';

const K = 'nucleo.cartaDia', ruta = id => `/tarot/${id}`;
const el = (t, cl, tx) => { const n = document.createElement(t); if (cl) n.className = cl; if (tx != null) n.textContent = tx; return n; };
const boton = (cl, tx, f) => { const b = el('button', cl, tx); b.type = 'button'; b.onclick = f; return b; };
let temas = {}, pro = {};

/** Texto de una carta según cómo salió. Sin texto invertido se usa el normal. */
const textoDe = v => { const t = temas[ruta(v.id)], i = v.inv && t.gi; return { g: i ? t.gi : t.g, p: i ? t.pi : t.p, clave: ruta(v.id) + (i ? '/invertida' : '') }; };
/** Separa la frase de la línea «Palabras clave: …». */
function partes(g) {
  const frase = [], claves = [];
  for (const l of g.split('\n')) { const m = l.match(/^\s*Palabras clave:\s*(.+)$/i); if (m) claves.push(...m[1].replace(/\.\s*$/, '').split(/\s*,\s*/)); else if (l.trim()) frase.push(l.trim()); }
  return { frase: frase.join(' '), claves };
}
export function alAzar(n) { const u = new Uint32Array(1); crypto.getRandomValues(u); return Math.floor(u[0] / 4294967296 * n); }

/** caja: dónde se pinta. hoy(): fecha local AAAA-MM-DD. esPro(). enDiario(dia): tirada ya guardada o null. alDiario(id, inv, tirada): la guarda o la abre. */
export async function iniciarCartaDia({ caja, hoy, esPro, enDiario, alDiario }) {
  try { temas = (await (await fetch('./data/tarot.json')).json()).temas || {}; } catch { return () => {}; }
  const mazo = CARTAS.filter(k => temas[ruta(k.id)]?.g);
  if (mazo.filter(k => k.grupo === 'Mayores').length < 22) return () => {};
  let dia = '', carta = null;   // carta = { id, inv }
  const leer = () => { try { const v = JSON.parse(localStorage.getItem(K)); return v?.dia === hoy() && temas[ruta(v.id)]?.g ? v : null; } catch { return null; } };

  function pintar(nueva = false) {
    dia = hoy(); carta = leer() || (nueva ? carta : null); caja.hidden = false; caja.classList.toggle('cd-abierta', !!carta);
    if (!carta) {
      const b = boton('cd-dorso', null, sacar); b.innerHTML = svgDorso(); b.setAttribute('aria-label', 'Sacar mi carta del día');
      const tx = el('div', 'cd-tx'); tx.append(titulo(), el('p', '', 'Respira, piensa en tu día y toca la carta.')); caja.replaceChildren(b, tx); return;
    }
    const k = cartaDe(carta.id), t = textoDe(carta), { frase, claves } = partes(t.g);
    const im = el('div', nueva ? 'cd-carta cd-gira' : 'cd-carta'); im.innerHTML = svgCarta(carta.id, carta.inv);
    const tx = el('div', 'cd-tx'), nom = el('h3', '', k.nombre); nom.tabIndex = -1; if (carta.inv) nom.append(' ', el('small', '', 'invertida')); tx.append(titulo(), nom, el('p', '', frase));
    if (claves.length) { const u = el('ul', 'en-claves'); u.append(...claves.map(c => el('li', '', c))); tx.appendChild(u); }
    if (t.p) {
      if (esPro() && pro[t.clave]) { const d = el('details', 'cd-mas'); d.append(el('summary', '', 'Leer más'), ...pro[t.clave].split('\n').filter(l => l.trim()).map(renglon)); tx.appendChild(d); }
      else if (!esPro() && CUENTAS.activa) tx.append(boton('enlace', 'Leer más con Pro', abrirCuenta), enlaceYaPro());
    }
    const ya = enDiario(dia), ac = el('div', 'cd-acc');
    ac.append(boton('btn', 'Compartir', () => compartir(k, carta.inv, frase, claves)), boton('btn-ghost', ya ? 'Ver en mi diario' : 'Llevar a mi diario', () => alDiario(carta.id, carta.inv, enDiario(dia))));
    tx.appendChild(ac); caja.replaceChildren(im, tx); if (nueva) nom.focus({ preventScroll: true });
  }
  // «Qué representa: …» lleva el comienzo en negrita
  const renglon = l => { const p = el('p'), i = l.indexOf(':'); if (i > 0 && i < 30) p.append(el('b', '', l.slice(0, i + 1)), l.slice(i + 1)); else p.textContent = l.trim(); return p; };
  const titulo = () => { const h = el('h2'); h.innerHTML = 'Tu carta <span class="script">del día</span>'; return h; };
  function sacar() {
    if (!(carta = leer())) { const id = mazo[alAzar(mazo.length)].id; carta = { id, inv: !!temas[ruta(id)].gi && alAzar(2) === 1 }; }   // si ya salió en otra pestaña, es la misma
    try { localStorage.setItem(K, JSON.stringify({ dia: hoy(), ...carta })); } catch { /* sin guardado: vale para esta visita */ }
    pintar(true);
  }
  pintar();
  if (esPro()) {
    const llegan = t => { pro = t; if (carta) pintar(); };
    cargarTextosPro(llegan).then(async () => {
      // El teléfono guarda los textos Pro un día: si esa copia es anterior al tarot, se pide otra (una vez al día)
      if (Object.keys(pro).some(r => r.startsWith('/tarot/')) || localStorage.getItem(K + 'Pro') === hoy()) return;
      localStorage.setItem(K + 'Pro', hoy()); await caches.delete('textos-pro'); cargarTextosPro(llegan);
    }).catch(() => {});
  }
  // Si la app quedó abierta y cambió el día, vuelve la baraja
  document.addEventListener('visibilitychange', () => { if (!document.hidden && dia !== hoy()) { carta = null; pintar(); } });
  return () => pintar();
}

/* ---------- Tarjeta para compartir ---------- */
async function compartir(k, inv, frase, claves) {
  // Los letreros se escriben en el lienzo: dentro de una imagen SVG no se cargan las letras de la marca
  const tmp = el('div'); tmp.innerHTML = svgCarta(k.id); const svg = tmp.firstChild, letreros = [...svg.querySelectorAll('text')].map(t => ({ x: +t.getAttribute('x'), y: +t.getAttribute('y'), tam: +t.getAttribute('font-size'), s: t.textContent }));
  svg.querySelectorAll('text').forEach(t => t.remove()); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', 800); svg.setAttribute('height', 1320);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode().catch(() => {});
  abrirTarjeta({
    archivo: `carta-del-dia-${k.id}${inv ? '-invertida' : ''}`,
    contenido: () => ({ titulo: 'Mi carta', script: 'del día', subtitulo: inv ? `${k.nombre}, invertida` : '', alt: `Mi carta del día: ${k.nombre}${inv ? ', invertida' : ''}. ${frase}`, dibujar: (ctx, x, y, ancho, alto) => {
      const cx = x + ancho / 2; ctx.textAlign = 'center';
      const lineas = (t, w) => { let n = 1, l = ''; for (const p of t.split(' ')) { if (l && ctx.measureText(`${l} ${p}`).width > w) { n++; l = p; } else l = l ? `${l} ${p}` : p; } return n; };
      // La letra baja hasta que la carta conserve al menos la mitad del alto
      let tam = 52, h = 0; for (; tam > 28; tam -= 2) { ctx.font = `${tam}px ${LETRA.titulo}`; h = 70 + lineas(frase, ancho - 40) * tam * 1.24 + (claves.length ? 60 : 0); if (h <= alto * .5) break; }
      const ch = Math.min(alto - h, ancho * .72 * 1.65), cw = ch / 1.65, e = cw / 200, x0 = cx - cw / 2, y0 = y + (alto - h - ch) / 2;
      ctx.save(); if (inv) { ctx.translate(cx, y0 + ch / 2); ctx.rotate(Math.PI); ctx.translate(-cx, -y0 - ch / 2); }
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.drawImage(img, x0, y0, cw, ch); ctx.restore();
      ctx.fillStyle = COLOR.dorado; for (const t of letreros) { ctx.font = `${t.tam * e}px ${LETRA.titulo}`; ctx.fillText(t.s, x0 + t.x * e, y0 + t.y * e); }
      ctx.restore();
      ctx.fillStyle = COLOR.crema; ctx.font = `${tam}px ${LETRA.titulo}`; const yy = parrafo(ctx, frase, cx, y0 + ch + 70 + tam * .4, ancho - 40, tam * 1.24);
      if (claves.length) { ctx.fillStyle = COLOR.dorado; letraQueQuepa(ctx, claves.join('  ·  '), LETRA.texto, 32, ancho, 20); ctx.fillText(claves.join('  ·  '), cx, yy + 14); }
    } }),
  });
}
