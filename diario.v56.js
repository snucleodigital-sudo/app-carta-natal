/* ===== Diario de tiradas de tarot =====
   Las palabras son de quien escribe: la app no interpreta. Cada tirada guarda además la Luna y el encuentro más
   exacto de ese día. Sin cuenta vive en el dispositivo; con cuenta, también en la tabla «diario» de Supabase (SQL 010).
   Al cambiar este archivo, cambia su nombre en diario.html y sw.js. */
import { CARTAS, GRUPOS, cartaDe, svgCarta, svgDorso } from './baraja.v43.js';
import { CUENTAS, planInicial, iniciarCuentas, esperarSesion, abrirCuenta, enlaceYaPro } from './cuenta.v51.js';
import { alAzar as numAzar } from './cartadia.v51.js';
import { iniciarTiradas, olvidarTirada } from './tiradas.v55.js';
import { iniciarPaginas } from './paginas.v54.js';
import { compartirTirada } from './compartir.v48.js';
import SwissEph from './lib/motor/motor.js';

const $ = id => document.getElementById(id), K = 'nucleo.diario', KB = 'nucleo.diarioBorrador', LIMITE = 10;
const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const poner = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const esPro = () => planInicial() === 'pro';
const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const el = (t, cl, tx) => { const n = document.createElement(t); if (cl) n.className = cl; if (tx != null) n.textContent = tx; return n; };

/* ---------- Guardado ----------
   Cada tirada: { id, dia, preg, forma, cartas:[{id,inv,lugar}], inter, desp, cielo, act, de, sucia, borrada }
   de = cuenta a la que pertenece; sucia = falta subirla; borrada = falta borrarla en la nube */
let sb = null, usuario = null, nubeLista = false;
const todas = () => leer(K, []);
const mias = () => todas().filter(t => !t.borrada && (!t.de || (usuario ? t.de === usuario.id : !nubeLista))).sort((a, b) => b.dia.localeCompare(a.dia) || b.act - a.act);
const fila = t => { const { de, sucia, borrada, ...datos } = t; return { user_id: usuario.id, id: t.id, datos, actualizado: new Date(t.act).toISOString() }; };

let cola = Promise.resolve();
const sincronizar = () => cola = cola.then(subirYBajar).catch(e => console.warn('diario', e));   // de una en una
async function subirYBajar() {
  if (!sb || !usuario) return;
  const antes = new Map(todas().map(t => [t.id, t])), yo = usuario.id; let fallos = 0;
  const { data, error } = await sb.from('diario').select('id,datos');
  if (error) { console.warn('diario', error); $('donde').textContent = 'Por ahora tus tiradas se guardan solo en este dispositivo.'; return; }
  const nube = new Map(data.map(r => [r.id, r.datos])), quedan = [];
  for (const t of todas()) {
    if (t.de && t.de !== usuario.id) { if (t.sucia || t.borrada) quedan.push(t); continue; }  // de otra cuenta: solo se conserva lo que no subió
    if (t.borrada) { const r = await sb.from('diario').delete().eq('id', t.id); nube.delete(t.id); if (r.error) quedan.push(t); continue; }
    const n = nube.get(t.id);
    if (t.sucia || !t.de) {
      if (n && n.act >= t.act) continue;                       // la de la nube es más nueva
      const r = await sb.from('diario').upsert(fila(t));
      nube.delete(t.id); if (r.error) fallos++; quedan.push(r.error ? { ...t, sucia: true } : { ...t, de: usuario.id, sucia: false });
    }                                                          // ya subida y ausente en la nube: se borró en otro dispositivo
  }
  for (const n of nube.values()) quedan.push({ ...n, de: usuario.id });
  if (usuario?.id !== yo) return;
  // Lo que se escribió o borró mientras tanto manda sobre lo recién sincronizado
  const final = new Map(quedan.map(t => [t.id, t]));
  for (const t of todas()) { const a = antes.get(t.id); if (!a || a.act !== t.act || !!a.borrada !== !!t.borrada) final.set(t.id, t); }
  poner(K, [...final.values()]); nubeLista = true; pintarLista();
  if (fallos) $('errLista').textContent = fallos === 1 ? 'Una tirada no pudo subir a tu cuenta y sigue solo en este dispositivo.' : `${fallos} tiradas no pudieron subir a tu cuenta y siguen solo en este dispositivo.`;
}
function guardar(t) {
  const l = todas().filter(x => x.id !== t.id); l.push({ ...t, de: t.de || usuario?.id, act: Date.now(), sucia: true });
  return poner(K, l);
}
function borrarTirada(id) {
  const l = todas(), t = l.find(x => x.id === id); if (!t) return;
  poner(K, t.de ? l.map(x => x.id === id ? { ...x, borrada: true } : x) : l.filter(x => x.id !== id));
}

/* ---------- El cielo de ese día (solo datos calculados) ---------- */
const SIGNOS = ['Aries', 'Tauro', 'Géminis', 'Cáncer', 'Leo', 'Virgo', 'Libra', 'Escorpio', 'Sagitario', 'Capricornio', 'Acuario', 'Piscis'];
const PLAN = [[0, 'Sol'], [2, 'Mercurio'], [3, 'Venus'], [4, 'Marte'], [5, 'Júpiter'], [6, 'Saturno'], [7, 'Urano'], [8, 'Neptuno'], [9, 'Plutón']];
const ASP = [[0, 'conjunción'], [60, 'sextil'], [90, 'cuadratura'], [120, 'trígono'], [180, 'oposición']];
let swe = null;
const motor = (async () => { const s = new SwissEph(); await s.initSwissEph(); swe = s; })();
function cieloDe(dia) {
  if (!swe || !/^\d{4}-\d\d-\d\d$/.test(dia)) return null;
  const [y, m, d] = dia.split('-').map(Number), ms = dia === isoLocal(new Date()) ? Date.now() : new Date(y, m - 1, d, 12).getTime(), jd = ms / 864e5 + 2440587.5;
  const lon = id => swe.calc_ut(jd, id, swe.SEFLG_SWIEPH | swe.SEFLG_SPEED)[0], luna = lon(1), e = ((luna - lon(0)) % 360 + 360) % 360;
  const fase = Math.min(e, 360 - e) < 8 ? 'Luna nueva' : Math.abs(e - 180) < 8 ? 'Luna llena' : e < 180 ? 'Luna creciente' : 'Luna menguante';
  const P = PLAN.map(([id, n]) => ({ n, l: lon(id) })); let mejor = 1, enc = '';
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < P.length; j++) { let g = Math.abs(P[i].l - P[j].l); if (g > 180) g = 360 - g; for (const [a, n] of ASP) { const o = Math.abs(g - a); if (o <= mejor) { mejor = o; enc = `${P[i].n} ${n} ${P[j].n}`; } } }
  return { signo: SIGNOS[Math.floor(luna / 30) % 12], fase, enc };
}
const cieloTxt = c => c ? [`${c.fase} en ${c.signo}`, c.enc].filter(Boolean).join(' · ') : '';
const fechaTxt = dia => { const [y, m, d] = dia.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }); };

/* ---------- Lista ---------- */
const nombreCartas = t => t.cartas.filter(k => k.id).map(k => cartaDe(k.id)?.nombre).filter(Boolean).join(', ');
function pintarLista() {
  const l = mias(); $('hueca').hidden = l.length > 0;
  $('lista').replaceChildren(...l.map(t => {
    const li = el('li'), b = el('button', 'ent'), tx = el('span'), m = el('span', 'minis'); b.type = 'button';
    tx.append(el('small', '', fechaTxt(t.dia)), el('b', '', t.preg || nombreCartas(t) || 'Tirada sin título'), el('small', '', cieloTxt(t.cielo)));
    m.innerHTML = t.cartas.filter(k => k.id).slice(0, 3).map(k => svgCarta(k.id, k.inv)).join('');
    b.append(tx, m); b.onclick = () => { abrir(t); $('fTit').focus({ preventScroll: true }); subir(); }; li.appendChild(b); return li;
  }));
  const d = $('donde'); d.replaceChildren();
  if (!esPro()) d.append(`${l.length} de ${LIMITE} tiradas gratis. `);
  if (usuario) d.append('Solo tú puedes verlas en la app. Se guardan en tu cuenta.');
  else { d.append('Se guardan solo en este dispositivo. '); if (CUENTAS.activa) { const b = el('button', '', 'Entra para no perderlas'); b.type = 'button'; b.onclick = abrirCuenta; d.append(b); } }
  pintarRepetidas(l);
}
function pintarRepetidas(l) {
  const box = $('rep'), n = new Map(); l.forEach(t => new Set(t.cartas.map(k => k.id).filter(Boolean)).forEach(id => n.set(id, (n.get(id) || 0) + 1)));
  const top = [...n].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3); box.hidden = !top.length; box.replaceChildren(); if (!top.length) return;
  box.appendChild(el('h2', '', 'Lo que se repite'));
  if (!esPro()) { const p = el('p', 'd-nota', 'Hay cartas que vuelven en tus tiradas. Verlas es parte de la versión Pro. '), b = el('button', '', 'Hazte Pro'); b.type = 'button'; b.onclick = abrirCuenta; p.append(b); box.append(p, enlaceYaPro()); return; }
  for (const [id, veces] of top) {
    const f = el('div', 'rep-f'), tx = el('div'), fases = {}; f.innerHTML = svgCarta(id);
    l.filter(t => t.cartas.some(k => k.id === id) && t.cielo).forEach(t => fases[t.cielo.fase] = (fases[t.cielo.fase] || 0) + 1);
    const fa = Object.entries(fases).sort((a, b) => b[1] - a[1])[0];
    tx.append(el('b', '', cartaDe(id).nombre), el('small', 'd-nota', `En ${veces} tiradas${fa && fa[1] > 1 ? `, ${fa[1]} con ${fa[0]}` : ''}`)); f.appendChild(tx); box.appendChild(f);
  }
}

/* ---------- Formulario ---------- */
const FORMAS = { una: ['Una carta', ['']], tres: ['Tres cartas', ['Pasado', 'Presente', 'Futuro']], libre: ['Libre', ['']] };
let act = null, esNueva = true, casilla = 0;
const vacia = () => ({ id: crypto.randomUUID?.() || `t${Date.now()}${Math.random().toString(36).slice(2, 8)}`, dia: isoLocal(new Date()), preg: '', forma: 'tres', cartas: FORMAS.tres[1].map(lugar => ({ id: '', inv: false, lugar })), inter: '', desp: '' });
/* false = la pestaña Tarot dice «Próximamente». true = abre las tiradas, ya programadas en tiradas.vXX.js.
   Falta que Lorena revise las tiradas y qué responde cada carta en «Sí o no». */
const TIRADAS_ABIERTAS = false;
/* La pestaña Tarot (tiradas.vXX.js) saca y lee las cartas; aquí, en el Diario, se anotan y se interpretan */
let pagina = 'diario', pintarTarot = () => {};
const borrador = () => { if (act) poner(KB, { t: act, esNueva }); };
const ver = form => { $('vTarot').hidden = true; $('vForm').hidden = !form; $('vLista').hidden = form; };
const subir = () => $('pagina').scrollIntoView();
const llena = () => !esPro() && mias().length >= LIMITE;
function mostrar(p) {
  pagina = p; document.title = `${p === 'tarot' ? 'Tarot' : 'Diario de tarot'} · Núcleo Astrológico`;
  if (p === 'tarot') { $('vForm').hidden = $('vLista').hidden = true; $('vTarot').hidden = false; pintarTarot(); return; }
  const b = leer(KB, null); if (b?.t?.cartas) abrir(b.t, b.esNueva); else { act = null; ver(false); pintarLista(); }
}
function pronto() {
  const v = el('div', 'ti-pronto'), h = el('h1'), ab = el('div', 'ti-abanico ti-n3'), b = el('button', 'btn-ghost', 'Ir a mi diario');
  h.innerHTML = 'Tiradas <span class="script">de tarot</span>'; ab.innerHTML = svgDorso().repeat(3); ab.setAttribute('aria-hidden', 'true');
  b.type = 'button'; b.onclick = () => paginas.ir('diario');
  v.append(ab, h, el('p', 'ti-pronto-t', 'Próximamente'), el('p', '', 'Podrás elegir una tirada, sacar tus cartas y leerlas aquí. Mientras tanto, anota las tuyas en el Diario.'), b); $('vTarot').replaceChildren(v);
}
function cerrar() { act = null; localStorage.removeItem(KB); }
/* Una tirada que llega de Hoy o de Tarot. Si en el Diario había otra a medio editar, se guarda antes de abrir esta. */
function recibir(t, nueva = true) {
  const b = leer(KB, null); if (b?.t?.id === t.id) return;
  if (b?.t?.cartas?.some(k => k.id) && !(b.esNueva && llena())) guardar(b.t);
  poner(KB, { t, esNueva: nueva });
}
function abrir(t, nueva = false) {
  act = structuredClone(t); esNueva = nueva; $('errForm').textContent = '';
  $('fTit').innerHTML = nueva ? 'Nueva <span class="script">tirada</span>' : 'Tu <span class="script">tirada</span>';
  $('preg').value = act.preg; $('dia').value = act.dia; $('inter').value = act.inter; $('desp').value = act.desp; $('borrar').hidden = nueva; $('borrar').textContent = 'Borrar'; $('borrar').dataset.ok = '';
  pintarNota();
  pintarMesa(); pintarCielo(); ver(true);
}
function pintarNota() {
  const n = $('fNota'); n.hidden = !(esNueva && llena()); if (n.hidden) return;
  n.replaceChildren(`Ya tienes ${LIMITE} tiradas guardadas, el máximo de la versión gratuita. Puedes escribir esta, pero para guardarla necesitas Pro. `);
  if (CUENTAS.activa) { const b = el('button', '', 'Hazte Pro'); b.type = 'button'; b.onclick = abrirCuenta; n.append(b); }
}
function pintarCielo() { const c = cieloDe(act.dia) || act.cielo; if (c) act.cielo = c; $('cielo').textContent = c ? `Ese día: ${cieloTxt(c)}` : ''; }
function pintarMesa() {
  $('formas').replaceChildren(...Object.entries(FORMAS).map(([k, [n]]) => { const b = el('button', '', n); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', act.forma === k); b.onclick = () => cambiarForma(k); return b; }));
  const m = $('mesa'); m.className = 'mesa ' + act.forma;
  m.replaceChildren(...act.cartas.map((k, i) => {
    const d = el('div', 'casilla'), b = el('button', 'c'); b.type = 'button'; b.onclick = () => elegir(i);
    if (k.id) { b.innerHTML = svgCarta(k.id, k.inv); b.setAttribute('aria-label', `${cartaDe(k.id).nombre}${k.inv ? ', invertida' : ''}. Cambiar carta`); }
    else { b.innerHTML = '<span class="mas"><i>+</i>Elegir</span>'; b.setAttribute('aria-label', `Elegir la carta ${i + 1}`); }
    d.appendChild(b);
    if (act.forma !== 'una') { const inp = el('input'); inp.type = 'text'; inp.value = k.lugar; inp.maxLength = 30; inp.placeholder = 'Posición'; inp.setAttribute('aria-label', `Posición de la carta ${i + 1}`); inp.oninput = () => { k.lugar = inp.value; borrador(); }; d.appendChild(inp); }
    const bts = el('div', 'bts');
    if (k.id) { const g = el('button', '', k.inv ? 'Enderezar' : 'Invertir'); g.type = 'button'; g.onclick = () => { k.inv = !k.inv; pintarMesa(); borrador(); }; bts.appendChild(g); }
    if (act.forma === 'libre' && act.cartas.length > 1) { const q = el('button', '', 'Quitar'); q.type = 'button'; q.onclick = () => { act.cartas.splice(i, 1); pintarMesa(); borrador(); }; bts.appendChild(q); }
    d.appendChild(bts); return d;
  }));
  if (act.forma === 'libre' && act.cartas.length < 12) { const d = el('div', 'casilla'), b = el('button', 'c'); b.type = 'button'; b.innerHTML = '<span class="mas"><i>+</i>Añadir</span>'; b.onclick = () => { act.cartas.push({ id: '', inv: false, lugar: '' }); pintarMesa(); elegir(act.cartas.length - 1); }; if (act.cartas.every(k => k.id)) { d.appendChild(b); m.appendChild(d); } }
  $('azar').hidden = act.cartas.every(k => k.id);
}
function cambiarForma(k) {
  // Las cartas ya elegidas se conservan mientras quepan
  const antes = act.cartas.filter(x => x.id), n = Math.max(FORMAS[k][1].length, k === 'libre' ? antes.length : 0);
  act.forma = k; act.cartas = Array.from({ length: n }, (_, i) => ({ id: antes[i]?.id || '', inv: antes[i]?.inv || false, lugar: FORMAS[k][1][i] || (k === 'libre' ? antes[i]?.lugar || '' : '') })); pintarMesa(); borrador();
}
function alAzar() {
  const usadas = new Set(act.cartas.map(k => k.id)), mazo = CARTAS.filter(k => !usadas.has(k.id));
  act.cartas.forEach(k => { if (!k.id) k.id = mazo.splice(numAzar(mazo.length), 1)[0].id; }); pintarMesa(); borrador();
}
let grupo = 'Mayores';
function elegir(i) { casilla = i; const k = act.cartas[i]; if (k.id) grupo = cartaDe(k.id).grupo; pintarMazo(); if (!$('elige').open) $('elige').showModal(); }
function pintarMazo() {
  $('grupos').replaceChildren(...GRUPOS.map(g => { const b = el('button', '', g); b.type = 'button'; b.setAttribute('aria-pressed', g === grupo); b.onclick = () => { grupo = g; pintarMazo(); }; return b; }));
  $('mazo').replaceChildren(...CARTAS.filter(k => k.grupo === grupo).map(k => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', k.nombre); b.innerHTML = svgCarta(k.id); b.onclick = () => { Object.assign(act.cartas[casilla], { id: k.id, inv: false }); $('elige').close(); pintarMesa(); borrador(); }; return b; }));
}
$('eX').onclick = () => $('elige').close(); $('elige').onclick = e => { if (e.target === $('elige')) $('elige').close(); };
$('azar').onclick = alAzar;
for (const [id, k] of [['preg', 'preg'], ['inter', 'inter'], ['desp', 'desp']]) $(id).oninput = e => { act[k] = e.target.value; borrador(); };
$('dia').onchange = e => { if (e.target.value) { act.dia = e.target.value; pintarCielo(); borrador(); } };
$('nueva').onclick = () => { abrir(vacia(), true); $('fTit').focus({ preventScroll: true }); subir(); };
$('compartir').onclick = () => {
  if (!act.cartas.some(k => k.id)) { $('errForm').textContent = 'Elige al menos una carta.'; return; }
  $('errForm').textContent = ''; compartirTirada({ cartas: act.cartas.map(k => ({ ...k, lugar: act.forma === 'una' ? '' : k.lugar })), preg: act.preg.trim(), fecha: fechaTxt(act.dia) });
};
$('volver').onclick = () => { cerrar(); mostrar('diario'); subir(); };
$('vForm').onsubmit = e => {
  e.preventDefault(); act.cartas = act.cartas.filter((k, i) => k.id || act.forma !== 'libre' || i === 0);
  if (!act.cartas.some(k => k.id)) { $('errForm').textContent = 'Elige al menos una carta.'; pintarMesa(); return; }
  if (esNueva && llena()) { $('errForm').textContent = `La versión gratuita guarda ${LIMITE} tiradas. Con Pro no hay límite. Tu tirada sigue aquí mientras tanto.`; if (CUENTAS.activa) abrirCuenta(); return; }
  if (!guardar(act)) { $('errForm').textContent = 'No se pudo guardar: este dispositivo no tiene espacio o bloquea el guardado.'; return; }
  cerrar(); sincronizar(); mostrar('diario'); subir();
};
$('borrar').onclick = e => { const b = e.currentTarget; if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Sí, borrar para siempre'; return; } borrarTirada(act.id); cerrar(); mostrar('diario'); subir(); sincronizar(); };

/* ---------- Arranque ---------- */
$('dorso').innerHTML = svgDorso();
try { const llega = JSON.parse(sessionStorage.getItem('nucleo.alDiario')); sessionStorage.removeItem('nucleo.alDiario'); if (llega) recibir(llega.t, llega.esNueva); } catch { /* nada */ }
pintarTarot = !TIRADAS_ABIERTAS ? pronto : iniciarTiradas({ caja: $('vTarot'), esPro, arriba: subir,
  alDiario: v => { recibir({ ...vacia(), ...v, forma: v.cartas.length === 1 ? 'una' : 'tres' }); paginas.ir('diario'); } });
const paginas = iniciarPaginas({ diario: () => mostrar('diario'), tarot: () => mostrar('tarot') });
motor.then(() => { if (act) pintarCielo(); }).catch(() => {});
if (CUENTAS.activa) {
  iniciarCuentas(q => { if (q === 'plan') location.reload(); });
  esperarSesion().then(async r => {
    if (!r.sb) return; sb = r.sb; const { data } = await sb.auth.getSession(); usuario = data?.session?.user || null;
    sb.auth.onAuthStateChange((ev, s) => { const n = s?.user || null; if ((n?.id || '') === (usuario?.id || '')) return; usuario = n; setTimeout(sincronizar, 0); pintarLista(); });
    if (usuario) { pintarLista(); await sincronizar(); return; }
    // Al salir de la cuenta, lo que ya está a salvo en la nube no se queda en el dispositivo
    const conSesion = Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k));
    if (!conSesion) {
      if (todas().some(t => t.de)) { localStorage.removeItem(KB); olvidarTirada(); mostrar(pagina); }   // el borrador también es privado
      poner(K, todas().filter(t => !t.de || t.sucia || t.borrada)); nubeLista = true; pintarLista(); }
  });
}
