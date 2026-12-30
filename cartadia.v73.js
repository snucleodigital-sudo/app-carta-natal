/* ===== Tu carta del día =====
   Una carta al azar por día, la misma hasta la medianoche del dispositivo. «Sacar otra carta» añade más sin
   cambiar la del día: quedan arriba, en miniatura, para volver a cualquiera. Los textos vienen de data/tarot.json
   (herramientas/importar_tarot.py). La sección no aparece hasta que los 22 arcanos mayores tienen texto, y solo
   salen cartas con texto. Al cambiar este archivo, cambia su nombre en tiradas.vXX.js, diario.vXX.js, index.html y sw.js. */
import { CARTAS, cartaDe, svgCarta, svgDorso } from './baraja.v43.js';
import { CUENTAS, abrirCuenta, cargarTextosPro, enlaceYaPro } from './cuenta.v73.js';
import { abrirTarjeta, letraQueQuepa, COLOR, LETRA } from './tarjeta.v40.js';
import { parrafo } from './guardar.v41.js';
import { cartaEnLienzo, partesTexto } from './compartir.v48.js';

const K = 'nucleo.cartaDia', ruta = id => `/tarot/${id}`;
const el = (t, cl, tx) => { const n = document.createElement(t); if (cl) n.className = cl; if (tx != null) n.textContent = tx; return n; };
const boton = (cl, tx, f) => { const b = el('button', cl, tx); b.type = 'button'; b.onclick = f; return b; };
let temas = {}, pro = {};

/** Texto de una carta según cómo salió. Sin texto invertido se usa el normal. */
const textoDe = v => { const t = temas[ruta(v.id)], i = v.inv && t.gi; return { g: i ? t.gi : t.g, p: i ? t.pi : t.p, clave: ruta(v.id) + (i ? '/invertida' : '') }; };
export function alAzar(n) { const u = new Uint32Array(1); crypto.getRandomValues(u); return Math.floor(u[0] / 4294967296 * n); }

/** caja: dónde se pinta. hoy(): fecha local AAAA-MM-DD. esPro(). enDiario(clave): tirada ya guardada o null.
    alDiario(id, inv, tirada, clave): la guarda o la abre. La clave es la fecha; en las demás cartas del día, «fecha/id de la carta». */
export async function iniciarCartaDia({ caja, hoy, esPro, enDiario, alDiario }) {
  try { temas = (await (await fetch('./data/tarot.json')).json()).temas || {}; } catch { return () => {}; }
  const mazo = CARTAS.filter(k => temas[ruta(k.id)]?.g);
  if (mazo.filter(k => k.grupo === 'Mayores').length < 22) return () => {};
  let dia = '', cartas = [], ver = 0;   // cartas = [{ id, inv }]: la primera es la del día; ver = cuál se muestra
  const sirve = c => !!temas[ruta(c?.id)]?.g;
  const leer = () => { try { const v = JSON.parse(localStorage.getItem(K)); return v?.dia === hoy() && sirve(v) ? [{ id: v.id, inv: v.inv }, ...(v.otras || []).filter(sirve)] : null; } catch { return null; } };
  const ponerse = () => { cartas = leer() || (dia === hoy() ? cartas : []); dia = hoy(); if (ver >= cartas.length) ver = 0; };   // al día con lo guardado, también desde otra pestaña

  function pintar(nueva = false) {
    ponerse(); const carta = cartas[ver], otra = ver > 0; caja.hidden = false; caja.classList.toggle('cd-abierta', !!carta);
    if (!carta) {
      const b = boton('cd-dorso', null, sacar); b.innerHTML = svgDorso(); b.setAttribute('aria-label', 'Sacar mi carta del día');
      const tx = el('div', 'cd-tx'); tx.append(titulo(), el('p', '', 'Respira, piensa en tu día y toca la carta.')); caja.replaceChildren(b, tx); return;
    }
    const k = cartaDe(carta.id), t = textoDe(carta), { frase, claves } = partesTexto(t.g);
    const im = el('div', nueva ? 'cd-carta cd-gira' : 'cd-carta'); im.innerHTML = svgCarta(carta.id, carta.inv);
    const tx = el('div', 'cd-tx'), nom = el('h3', '', k.nombre); nom.tabIndex = -1; if (carta.inv) nom.append(' ', el('small', '', 'invertida')); tx.append(titulo(otra), nom, el('p', '', frase));
    if (claves.length) { const u = el('ul', 'en-claves'); u.append(...claves.map(c => el('li', '', c))); tx.appendChild(u); }
    if (t.p) {
      if (esPro() && pro[t.clave]) { const d = el('details', 'cd-mas'); d.append(el('summary', '', 'Leer más'), ...pro[t.clave].split('\n').filter(l => l.trim()).map(renglon)); tx.appendChild(d); }
      else if (!esPro() && CUENTAS.activa) tx.append(boton('enlace', 'Leer más con Pro', abrirCuenta), enlaceYaPro());
    }
    const clave = otra ? `${dia}/${carta.id}` : dia, ya = enDiario(clave), ac = el('div', 'cd-acc');
    ac.append(boton('btn', 'Compartir', () => compartir(k, carta.inv, frase, claves, otra)), boton('btn-ghost', ya ? 'Ver en mi diario' : 'Llevar a mi diario', () => alDiario(carta.id, carta.inv, enDiario(clave), clave)));
    if (cartas.length < mazo.length) ac.append(boton('btn-ghost', 'Sacar otra carta', sacarOtra));
    tx.appendChild(ac); caja.replaceChildren(...(cartas.length > 1 ? [miniaturas()] : []), im, tx); if (nueva) nom.focus({ preventScroll: true });
  }
  // «Qué representa: …» lleva el comienzo en negrita
  const renglon = l => { const p = el('p'), i = l.indexOf(':'); if (i > 0 && i < 30) p.append(el('b', '', l.slice(0, i + 1)), l.slice(i + 1)); else p.textContent = l.trim(); return p; };
  const titulo = otra => { const h = el('h2'); h.innerHTML = otra ? 'Otra <span class="script">carta</span>' : 'Tu carta <span class="script">del día</span>'; return h; };
  function miniaturas() {
    const f = el('div', 'cd-minis'); f.setAttribute('role', 'group'); f.setAttribute('aria-label', 'Tus cartas de hoy');
    f.append(...cartas.map((c, i) => {
      const b = boton('', null, () => { ver = i; pintar(); caja.querySelectorAll('.cd-minis button')[i]?.focus({ preventScroll: true }); });
      b.innerHTML = svgCarta(c.id, c.inv); b.setAttribute('aria-pressed', i === ver); b.setAttribute('aria-label', `${i ? 'Otra carta' : 'Carta del día'}: ${cartaDe(c.id).nombre}${c.inv ? ', invertida' : ''}`); return b;
    }));
    return f;
  }
  const alAzarDe = m => { const id = m[alAzar(m.length)].id; return { id, inv: !!temas[ruta(id)].gi && alAzar(2) === 1 }; };
  const guardar = () => { try { localStorage.setItem(K, JSON.stringify({ dia, ...cartas[0], otras: cartas.slice(1) })); } catch { /* sin guardado: vale para esta visita */ } };
  function sacar() {
    ponerse(); if (!cartas.length) { cartas = [alAzarDe(mazo)]; guardar(); }   // si ya salió en otra pestaña, es la misma
    ver = 0; pintar(true);
  }
  function sacarOtra() {
    ponerse(); if (!cartas.length) { pintar(); return; }   // cambió el día con la app abierta: primero, la carta nueva
    const quedan = mazo.filter(k => !cartas.some(c => c.id === k.id)); if (!quedan.length) { pintar(); return; }
    cartas.push(alAzarDe(quedan)); guardar(); ver = cartas.length - 1; pintar(true);
    const f = caja.querySelector('.cd-minis'); f.scrollLeft = f.scrollWidth;
    if (caja.getBoundingClientRect().top < 0) caja.scrollIntoView({ block: 'start' });   // en el celular el botón queda abajo: se sube a ver la carta
  }
  pintar();
  if (esPro()) {
    const llegan = t => { pro = t; if (cartas.length) pintar(); };
    cargarTextosPro(llegan).then(async () => {
      // El teléfono guarda los textos Pro un día: si esa copia es anterior al tarot, se pide otra (una vez al día)
      if (Object.keys(pro).some(r => r.startsWith('/tarot/')) || localStorage.getItem(K + 'Pro') === hoy()) return;
      localStorage.setItem(K + 'Pro', hoy()); await caches.delete('textos-pro'); cargarTextosPro(llegan);
    }).catch(() => {});
  }
  // Si la app quedó abierta y cambió el día, vuelve la baraja
  document.addEventListener('visibilitychange', () => { if (!document.hidden && dia !== hoy()) pintar(); });
  return () => pintar();
}

/* ---------- Tarjeta para compartir ---------- */
async function compartir(k, inv, frase, claves, otra) {
  const pintaCarta = await cartaEnLienzo(k.id);
  abrirTarjeta({
    archivo: `${otra ? 'otra-carta' : 'carta-del-dia'}-${k.id}${inv ? '-invertida' : ''}`,
    contenido: () => ({ titulo: otra ? 'Mi' : 'Mi carta', script: otra ? 'carta' : 'del día', subtitulo: inv ? `${k.nombre}, invertida` : '', alt: `${otra ? 'Otra carta' : 'Mi carta del día'}: ${k.nombre}${inv ? ', invertida' : ''}. ${frase}`, dibujar: (ctx, x, y, ancho, alto) => {
      const cx = x + ancho / 2; ctx.textAlign = 'center';
      const lineas = (t, w) => { let n = 1, l = ''; for (const p of t.split(' ')) { if (l && ctx.measureText(`${l} ${p}`).width > w) { n++; l = p; } else l = l ? `${l} ${p}` : p; } return n; };
      // La letra baja hasta que la carta conserve al menos la mitad del alto
      let tam = 52, h = 0; for (; tam > 28; tam -= 2) { ctx.font = `${tam}px ${LETRA.titulo}`; h = 70 + lineas(frase, ancho - 40) * tam * 1.24 + (claves.length ? 60 : 0); if (h <= alto * .5) break; }
      const ch = Math.min(alto - h, ancho * .72 * 1.65), cw = ch / 1.65, x0 = cx - cw / 2, y0 = y + (alto - h - ch) / 2;
      pintaCarta(ctx, x0, y0, cw, inv);
      ctx.fillStyle = COLOR.crema; ctx.font = `${tam}px ${LETRA.titulo}`; const yy = parrafo(ctx, frase, cx, y0 + ch + 70 + tam * .4, ancho - 40, tam * 1.24);
      if (claves.length) { ctx.fillStyle = COLOR.dorado; letraQueQuepa(ctx, claves.join('  ·  '), LETRA.texto, 32, ancho, 20); ctx.fillText(claves.join('  ·  '), cx, yy + 14); }
    } }),
  });
}
