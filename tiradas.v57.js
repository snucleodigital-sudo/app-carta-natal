/* ===== Tarot: elegir una tirada, sacar las cartas y leerlas =====
   Las tiradas (nombre, plan, posiciones) y los matices de cada carta salen del Excel de Lorena: data/tiradas.json
   (herramientas/importar_tiradas.py). El texto de cada carta es el de la carta del día (data/tarot.json; los Pro, del servidor).
   Aquí no se escribe nada: lo que cada quien interpreta va en el Diario.
   Al cambiar este archivo, cambia su nombre en diario.vXX.js y sw.js. */
import { CARTAS, cartaDe, svgCarta, svgDorso } from './baraja.v43.js';
import { CUENTAS, abrirCuenta, cargarTextosPro, enlaceYaPro } from './cuenta.v51.js';
import { compartirTirada, partesTexto } from './compartir.v48.js';
import { alAzar } from './cartadia.v51.js';

// Lo que cambia según la tirada: qué matiz de la carta se lee (s: sí/no, f: pasado, presente y futuro, v: vínculo) y cómo se acomodan
const MATIZ = { 'si-no-matizado': 's', ppf: 'f', 'vinculo-espejo': 'v' }, FORMA = { 'cruz-5': ' ti-cruz' };
const K = 'nucleo.tirada';   // la tirada en curso: { tipo, preg, dia, cartas:[{ id, inv, vista }] }
const el = (t, cl, tx) => { const n = document.createElement(t); if (cl) n.className = cl; if (tx != null) n.textContent = tx; return n; };
const boton = (cl, tx, f) => { const b = el('button', cl, tx); b.type = 'button'; b.onclick = f; return b; };
const hoy = () => new Date().toLocaleDateString('en-CA');
/** «Sí (salto de fe)» o «Sí con iniciativa» → ['Sí', 'salto de fe']. Si no empieza por una respuesta, va entero como frase. */
const respuesta = t => { const m = /^(Sí|No por ahora|No|Depende|Aún no)(?=\s|$)\s*(.*)$/.exec(t); return m ? [m[1], m[2].replace(/^\((.*)\)$/, '$1')] : ['', t]; };
let temas = {}, pro = {}, tiradas = [], matices = {};

/** caja: dónde se pinta. esPro(). cartaDia(): abre la carta del día. alDiario({ preg, dia, cartas:[{ id, inv, lugar }] }). arriba(): vuelve al inicio de la página. */
export function iniciarTiradas({ caja, esPro, alDiario, arriba, cartaDia }) {
  let act = null, pedida = false; const abiertas = new Set();
  const guardar = () => { try { if (act) localStorage.setItem(K, JSON.stringify(act)); else localStorage.removeItem(K); } catch { /* sin guardado: vale para esta visita */ } };
  const tipo = () => tiradas.find(t => t.id === act.tipo);
  const cargar = () => Promise.all(['tarot', 'tiradas'].map(n => fetch(`./data/${n}.json`).then(r => { if (!r.ok) throw r.status; return r.json(); })))
    .then(([a, b]) => { temas = a.temas; tiradas = b.tiradas.filter(t => t.listo); matices = b.cartas; if (pedida) mostrar(); })
    .catch(() => { if (pedida) caja.replaceChildren(el('p', 'ti-pista', 'No se pudieron cargar las tiradas. Revisa tu conexión.'), boton('btn-ghost', 'Intentar de nuevo', cargar)); });
  cargar();
  if (esPro()) cargarTextosPro(t => { pro = t; if (act) pintarLectura(); }).catch(() => {});

  function mostrar() {
    pedida = true; if (!tiradas.length) return;
    try { act = JSON.parse(localStorage.getItem(K)); } catch { act = null; }
    if (!act || !tiradas.some(t => t.id === act.tipo && t.lugares.length === act.cartas?.length && (!t.pro || esPro())) || !act.cartas?.every(k => cartaDe(k.id))) act = null;
    if (act) pintarMesa(); else pintarMenu();
  }

  function pintarMenu() {
    const h = el('h1'); h.innerHTML = 'Elige tu <span class="script">tirada</span>';
    const l = el('div', 'ti-menu');
    l.append(...tiradas.map(t => {
      const cerrada = t.pro && !esPro(), n = t.lugares.length;
      const b = boton('ti-op', null, () => t.id === 'carta-dia' ? cartaDia() : cerrada ? abrirCuenta() : empezar(t)), ab = el('span', 'ti-abanico ti-n' + n), tx = el('span'), nom = el('b', '', t.nombre);
      ab.innerHTML = svgDorso().repeat(n); ab.setAttribute('aria-hidden', 'true');
      if (cerrada) nom.append(' ', el('span', 'ti-sello', 'Pro'));
      tx.append(nom, el('small', '', t.preg)); b.append(ab, tx); return b;
    }));
    if (!esPro() && CUENTAS.activa) { caja.replaceChildren(h, l, enlaceYaPro()); return; }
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
    inp.placeholder = t.preg; inp.oninput = () => { act.preg = inp.value; guardar(); };
    f.append(lb, inp);
    const m = el('div', 'ti-mesa ti-n' + t.lugares.length + (FORMA[t.id] || '')); m.append(...act.cartas.map((k, i) => casilla(k, i)));
    pista = el('p', 'ti-pista'); lectura = el('div', 'ti-lectura'); lectura.setAttribute('aria-live', 'polite');
    caja.replaceChildren(boton('ti-volver', '‹ Todas las tiradas', () => { act = null; guardar(); pintarMenu(); arriba(); }), h, el('p', 'd-nota', t.nota), f, m, pista, lectura); pintarLectura();
  }
  function casilla(k, i, gira) {
    const d = el('div', 'ti-carta'), lugar = tipo().lugares[i];
    if (lugar) d.appendChild(el('span', 'ti-lugar', lugar));
    if (k.vista) { const c = el('div', gira ? 'cd-gira' : ''); c.innerHTML = svgCarta(k.id, k.inv); d.appendChild(c); }
    else { const b = boton('cd-dorso', null, () => { k.vista = true; guardar(); d.replaceWith(casilla(k, i, true)); pintarLectura(); }); b.innerHTML = svgDorso(); b.setAttribute('aria-label', `Voltear la carta${lugar ? ': ' + lugar : ''}`); d.appendChild(b); }
    return d;
  }

  const textoDe = k => { const t = temas[`/tarot/${k.id}`] || {}, i = k.inv && t.gi; return { g: (tipo().lugares.length > 1 && matices[k.id]?.b?.[i ? 1 : 0]) || (i ? t.gi : t.g), p: i ? t.pi : t.p, clave: `/tarot/${k.id}${i ? '/invertida' : ''}` }; };
  const renglon = l => { const p = el('p'), i = l.indexOf(':'); if (i > 0 && i < 30) p.append(el('b', '', l.slice(0, i + 1)), l.slice(i + 1)); else p.textContent = l.trim(); return p; };
  function pintarLectura() {
    if (!lectura) return; const t = tipo(), vistas = act.cartas.filter(k => k.vista).length, todas = vistas === act.cartas.length;
    pista.hidden = todas; pista.textContent = act.cartas.length === 1 ? 'Respira, piensa en tu pregunta y toca la carta.' : vistas ? 'Toca la siguiente carta.' : 'Respira, piensa en tu pregunta y toca cada carta.';
    lectura.replaceChildren(...act.cartas.map((k, i) => {
      if (!k.vista) return null; const x = textoDe(k), s = el('section', 'ti-texto'), tipoMatiz = MATIZ[t.id], mz = matices[k.id]?.[tipoMatiz]?.[k.inv ? 1 : 0];
      if (mz && tipoMatiz === 's') { const [si, por] = respuesta(mz); if (si) s.appendChild(el('p', 'ti-sino', si)); if (por) s.appendChild(el('p', 'ti-porque', por[0].toUpperCase() + por.slice(1))); }
      if (t.lugares[i]) s.appendChild(el('span', 'ti-lugar', t.lugares[i]));
      const h = el('h2', '', cartaDe(k.id).nombre); if (k.inv) h.append(' ', el('small', '', 'invertida')); s.appendChild(h);
      if (mz && tipoMatiz !== 's') s.appendChild(el('p', 'ti-matiz', mz));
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
