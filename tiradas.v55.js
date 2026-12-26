/* ===== Tarot: elegir una tirada, sacar las cartas y leerlas =====
   Los textos son los de data/tarot.json (y los Pro, del servidor), los mismos de la carta del día: aquí no se escribe nada.
   Lo que cada quien interpreta va en el Diario. Para añadir una tirada basta una línea en TIRADAS.
   Al cambiar este archivo, cambia su nombre en diario.vXX.js y sw.js. */
import { CARTAS, cartaDe, svgCarta, svgDorso } from './baraja.v43.js';
import { CUENTAS, abrirCuenta, cargarTextosPro, enlaceYaPro } from './cuenta.v51.js';
import { compartirTirada, partesTexto } from './compartir.v48.js';
import { alAzar } from './cartadia.v51.js';

// lugares: qué representa cada carta. sino: la carta al derecho responde «Sí» e invertida, «No».
const TIRADAS = [
  { id: 'una', nombre: 'Una carta', sobre: 'Un mensaje para este momento', lugares: [''] },
  { id: 'sino', nombre: 'Sí o no', sobre: 'Una respuesta directa a tu pregunta', lugares: [''], sino: true },
  { id: 'tiempo', nombre: 'Pasado, presente y futuro', sobre: 'De dónde viene, cómo está y hacia dónde va', lugares: ['Pasado', 'Presente', 'Futuro'] },
  { id: 'consejo', nombre: 'Situación, obstáculo y consejo', sobre: 'Para ver con claridad algo que te cuesta', lugares: ['Situación', 'Obstáculo', 'Consejo'] },
  { id: 'vinculo', nombre: 'Tú, la otra persona y el vínculo', sobre: 'Para mirar una relación', lugares: ['Tú', 'La otra persona', 'El vínculo'] },
  { id: 'caminos', nombre: 'Dos caminos', sobre: 'Para decidir entre dos opciones', lugares: ['Opción A', 'Opción B', 'Qué tener en cuenta'] },
];
const K = 'nucleo.tirada';   // la tirada en curso: { tipo, preg, dia, cartas:[{ id, inv, vista }] }
const el = (t, cl, tx) => { const n = document.createElement(t); if (cl) n.className = cl; if (tx != null) n.textContent = tx; return n; };
const boton = (cl, tx, f) => { const b = el('button', cl, tx); b.type = 'button'; b.onclick = f; return b; };
const hoy = () => new Date().toLocaleDateString('en-CA');
let temas = {}, pro = {};

/** caja: dónde se pinta. esPro(). alDiario({ preg, dia, cartas:[{ id, inv, lugar }] }). arriba(): vuelve al inicio de la página. */
export function iniciarTiradas({ caja, esPro, alDiario, arriba }) {
  let act = null; const abiertas = new Set();
  const guardar = () => { try { if (act) localStorage.setItem(K, JSON.stringify(act)); else localStorage.removeItem(K); } catch { /* sin guardado: vale para esta visita */ } };
  const tipo = () => TIRADAS.find(t => t.id === act.tipo);
  fetch('./data/tarot.json').then(r => r.json()).then(d => { temas = d.temas || {}; if (act) pintarLectura(); }).catch(() => {});
  if (esPro()) cargarTextosPro(t => { pro = t; if (act) pintarLectura(); }).catch(() => {});

  function mostrar() {
    try { act = JSON.parse(localStorage.getItem(K)); } catch { act = null; }
    if (!act || !TIRADAS.some(t => t.id === act.tipo) || !act.cartas?.every(k => cartaDe(k.id))) act = null;
    if (act) pintarMesa(); else pintarMenu();
  }

  function pintarMenu() {
    const h = el('h1'); h.innerHTML = 'Elige tu <span class="script">tirada</span>';
    const l = el('div', 'ti-menu');
    l.append(...TIRADAS.map(t => {
      const b = boton('ti-op', null, () => empezar(t)), ab = el('span', 'ti-abanico ti-n' + t.lugares.length), tx = el('span');
      ab.innerHTML = svgDorso().repeat(t.lugares.length); ab.setAttribute('aria-hidden', 'true');
      tx.append(el('b', '', t.nombre), el('small', '', t.sobre)); b.append(ab, tx); return b;
    }));
    caja.replaceChildren(h, l);
  }

  function empezar(t) {
    const mazo = CARTAS.map(k => k.id); abiertas.clear();
    act = { tipo: t.id, preg: '', dia: hoy(), cartas: t.lugares.map(() => ({ id: mazo.splice(alAzar(mazo.length), 1)[0], inv: alAzar(2) === 1, vista: false })) };
    guardar(); pintarMesa(); arriba(); caja.querySelector('h1').focus({ preventScroll: true });
  }

  let lectura, pista;
  function pintarMesa() {
    const t = tipo(), h = el('h1', '', t.nombre), f = el('div', 'f ti-preg'), lb = el('label', '', 'Tu pregunta (opcional)'), inp = el('input');
    h.tabIndex = -1; inp.type = 'text'; inp.id = 'tiPreg'; inp.maxLength = 200; inp.autocomplete = 'off'; lb.htmlFor = 'tiPreg'; inp.value = act.preg;
    inp.placeholder = t.sino ? '¿Es buen momento para…?' : '¿Qué quiero mirar?'; inp.oninput = () => { act.preg = inp.value; guardar(); };
    f.append(lb, inp);
    const m = el('div', 'ti-mesa ti-n' + t.lugares.length); m.append(...act.cartas.map((k, i) => casilla(k, i)));
    pista = el('p', 'ti-pista'); lectura = el('div', 'ti-lectura'); lectura.setAttribute('aria-live', 'polite');
    caja.replaceChildren(boton('ti-volver', '‹ Todas las tiradas', () => { act = null; guardar(); pintarMenu(); arriba(); }), h, f, m, pista, lectura); pintarLectura();
  }
  function casilla(k, i, gira) {
    const d = el('div', 'ti-carta'), lugar = tipo().lugares[i];
    if (lugar) d.appendChild(el('span', 'ti-lugar', lugar));
    if (k.vista) { const c = el('div', gira ? 'cd-gira' : ''); c.innerHTML = svgCarta(k.id, k.inv); d.appendChild(c); }
    else { const b = boton('cd-dorso', null, () => { k.vista = true; guardar(); d.replaceWith(casilla(k, i, true)); pintarLectura(); }); b.innerHTML = svgDorso(); b.setAttribute('aria-label', `Voltear la carta${lugar ? ': ' + lugar : ''}`); d.appendChild(b); }
    return d;
  }

  const textoDe = k => { const t = temas[`/tarot/${k.id}`] || {}, i = k.inv && t.gi; return { g: i ? t.gi : t.g, p: i ? t.pi : t.p, clave: `/tarot/${k.id}${i ? '/invertida' : ''}` }; };
  const renglon = l => { const p = el('p'), i = l.indexOf(':'); if (i > 0 && i < 30) p.append(el('b', '', l.slice(0, i + 1)), l.slice(i + 1)); else p.textContent = l.trim(); return p; };
  function pintarLectura() {
    if (!lectura) return; const t = tipo(), vistas = act.cartas.filter(k => k.vista).length, todas = vistas === act.cartas.length;
    pista.hidden = todas; pista.textContent = act.cartas.length === 1 ? 'Respira, piensa en tu pregunta y toca la carta.' : vistas ? 'Toca la siguiente carta.' : 'Respira, piensa en tu pregunta y toca cada carta.';
    lectura.replaceChildren(...act.cartas.map((k, i) => {
      if (!k.vista) return null; const x = textoDe(k), s = el('section', 'ti-texto');
      if (t.sino) s.append(el('p', 'ti-sino', k.inv ? 'No' : 'Sí'), el('p', 'd-nota', 'La carta al derecho responde sí; invertida, no.'));
      if (t.lugares[i]) s.appendChild(el('span', 'ti-lugar', t.lugares[i]));
      const h = el('h2', '', cartaDe(k.id).nombre); if (k.inv) h.append(' ', el('small', '', 'invertida')); s.appendChild(h);
      if (x.g) { const { frase, claves } = partesTexto(x.g); s.appendChild(el('p', '', frase)); if (claves.length) { const u = el('ul', 'en-claves'); u.append(...claves.map(c => el('li', '', c))); s.appendChild(u); } }
      if (x.p && esPro() && pro[x.clave]) { const d = el('details', 'cd-mas'); d.open = abiertas.has(i); d.ontoggle = () => d.open ? abiertas.add(i) : abiertas.delete(i); d.append(el('summary', '', 'Leer más'), ...pro[x.clave].split('\n').filter(l => l.trim()).map(renglon)); s.appendChild(d); }
      return s;
    }).filter(Boolean));
    if (!todas) return;
    if (!esPro() && CUENTAS.activa && act.cartas.some(k => textoDe(k).p)) { const p = el('div', 'ti-pro'); p.append(boton('enlace', 'Leer más de cada carta con Pro', abrirCuenta), enlaceYaPro()); lectura.appendChild(p); }
    const conLugar = () => act.cartas.map((k, i) => ({ id: k.id, inv: k.inv, lugar: t.lugares[i] })), ac = el('div', 'cd-acc');
    ac.append(boton('btn', 'Llevar a mi diario', () => { const v = { preg: act.preg.trim() || t.nombre, dia: act.dia, cartas: conLugar() }; act = null; guardar(); alDiario(v); }),
      boton('btn-ghost', 'Compartir', () => compartirTirada({ cartas: conLugar(), preg: act.preg.trim(), fecha: new Date(act.dia + 'T12:00').toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) })),
      boton('btn-ghost', 'Otra tirada', () => { act = null; guardar(); pintarMenu(); arriba(); }));
    lectura.appendChild(ac);
  }
  return mostrar;
}
/** Al salir de la cuenta, la tirada en curso tampoco se queda en el dispositivo. */
export const olvidarTirada = () => localStorage.removeItem(K);
