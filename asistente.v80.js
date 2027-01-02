/* ===== «Pregúntale a tu cielo»: asistente de IA (solo Pro) =====
   La app manda al servidor (función «preguntar» de Supabase) la pregunta, los datos de la carta natal (o del
   cielo del día, en el Clima astrológico, o los números de Numerología) y la lista de sus temas en la enciclopedia. El servidor elige los textos y responde solo con ellos.
   Se enciende y apaga desde Supabase (ajuste ia_activa): 'no', 'prueba' (solo en prueba.) o 'si'.
   Al cambiar este archivo, cambia también su nombre (asistente.vXX.js) en index.html y sw.js. */
import { CUENTAS, esperarSesion, sesion, abrirCuenta } from './cuenta.v75.js';
import { botonAnuncio } from './recompensa.v80.js';

const TEMAS = [
  ['♀', 'Amor y pareja', '¿Qué dice mi carta sobre el amor y la pareja?'],
  ['♄', 'Trabajo y vocación', '¿Qué dice mi carta sobre mi trabajo y mi vocación?'],
  ['☽', 'Familia y hogar', '¿Qué dice mi carta sobre mi familia y mi hogar?'],
  ['☉', 'Mi propósito', '¿Cuál es mi propósito según mi carta?'],
  ['♃', 'Dinero', '¿Qué dice mi carta sobre el dinero y lo que valoro?'],
  ['☊', 'Mi camino', '¿Hacia dónde me invita a crecer mi carta?'],
];
const TEMAS_CIELO = [
  ['☉', 'Cómo viene el día', '¿Cómo viene el clima astrológico de este día?'],
  ['☽', 'La Luna de hoy', '¿Qué me propone la Luna de este día?'],
  ['♀', 'Amor y vínculos', '¿Qué clima hay para el amor y los vínculos?'],
  ['♄', 'Trabajo y proyectos', '¿Qué clima hay para el trabajo y los proyectos?'],
  ['℞', 'Retrógrados', '¿Qué retrógrados hay y qué piden?'],
  ['✦', 'Lo que viene', '¿Qué cambios vienen en el cielo próximamente?'],
];
const TEMAS_NUM = [
  ['✦', 'Mi Camino de vida', '¿Qué dice mi Camino de vida sobre mí?'],
  ['♡', 'Mi Alma', '¿Qué busca mi Alma según mis números?'],
  ['☉', 'Mis dones', '¿Qué dones y talentos muestran mis números?'],
  ['♄', 'Trabajo y vocación', '¿Qué dicen mis números sobre mi trabajo y vocación?'],
  ['♀', 'Amor y vínculos', '¿Qué dicen mis números sobre cómo me vinculo?'],
  ['☽', 'Mi Año personal', '¿Qué me propone mi Año personal?'],
];
/* Lo que cambia según dónde se pregunte: carta natal, Clima astrológico o Numerología. */
const SEGUN = {
  natal: { temas: TEMAS, eyebrow: f => f.nombre ? `Carta de ${f.nombre}` : 'Tu carta natal', de: f => f.nombre ? 'Carta de ' + f.nombre + ' · ' : '',
    intro: 'Te respondo leyendo tu carta con los textos de la enciclopedia Núcleo.', leyendo: '✦ Tu cielo está leyendo tu carta…',
    pie: 'Responde solo con la enciclopedia Núcleo y tu carta. No sustituye una consulta.' },
  cielo: { temas: TEMAS_CIELO, eyebrow: f => `Clima astrológico · ${f.titulo}`, de: f => f.titulo + ' · ',
    intro: 'Te cuento el clima del día, el mismo para todos, con los textos de la enciclopedia Núcleo.', leyendo: '✦ Tu cielo está leyendo el clima del día…',
    pie: 'Responde solo con la enciclopedia Núcleo y el cielo de ese día. Es el clima para todos, no una lectura personal.' },
  numerologia: { temas: TEMAS_NUM, script: 'a tus números', eyebrow: f => `Numerología · ${f.titulo}`, de: () => 'Tus números · ',
    intro: 'Te respondo leyendo tus números con los textos de numerología de Núcleo.', leyendo: '✦ Tu cielo está leyendo tus números…',
    pie: 'Responde solo con los textos de Núcleo y tus números. No sustituye una consulta.' },
};
const segun = f => SEGUN[f?.tipo] || SEGUN.natal;
const ESTRELLA = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><ellipse cx="32" cy="32" rx="29" ry="12" transform="rotate(-25 32 32)" opacity=".6"/><ellipse cx="32" cy="32" rx="29" ry="12" transform="rotate(25 32 32)" opacity=".6"/><path d="M32 12 C34 28 36 30 52 32 C36 34 34 36 32 52 C30 36 28 34 12 32 C28 30 30 28 32 12Z" fill="currentColor" stroke="none"/></svg>';

const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin espacio */ } };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

let ops = null, panel = null, cupo = null, enCurso = false, conversacion = null;

/** ¿Se muestra el asistente? Lo decide el ajuste ia_activa de Supabase. */
export async function asistenteVisible() {
  if (!CUENTAS.activa) return false;
  const { sb } = await esperarSesion(); if (!sb) return false;
  const { data } = await sb.from('ajustes').select('valor').eq('clave', 'ia_activa').maybeSingle();
  const v = data?.valor || 'no';
  const enPrueba = /^(prueba\.|localhost$|127\.0\.0\.1$)/.test(location.hostname);
  if (v === 'si' || (v === 'prueba' && enPrueba)) return true;
  if (v !== 'prueba') return false;
  // En modo prueba, también lo ven los administradores (en cielo), para probarlo en la app real.
  const { data: s } = await sb.auth.getSession();
  if (!s?.session) return false;
  const { data: admin } = await sb.rpc('es_admin');
  return admin === true;
}

/** ops: { panel, ficha: () => {tipo:'natal'|'cielo'|'numerologia',clave,nombre,titulo?,datos,temas}|null, leer: (ruta,titulo) => void, pedirCarta: () => void,
    vacio?: {texto, boton} (qué decir mientras no hay datos) } */
export function iniciarAsistente(o) { ops = o; panel = o.panel; }

/** Pinta la pestaña (se llama al abrirla y al cambiar de carta o de cuenta). */
export async function pintarAsistente() {
  if (!panel) return;
  if (conversacion && conversacion.clave === ops.ficha()?.clave) { pintarChat(); return; }
  conversacion = null;
  pintarEntrada();
  await revisarCupo();
  if (!conversacion) pintarEntrada();
}

async function revisarCupo() {
  const { sb, usuario } = sesion();
  if (!sb || !usuario) { cupo = null; return; }
  const { data, error } = await sb.rpc('cupo_ia');
  cupo = error ? null : data;
}

function hero(f) {
  const h = el('div', 'ia-hero');
  const s = el('span', 'ia-estrella'); s.innerHTML = ESTRELLA; h.appendChild(s);
  h.appendChild(el('div', 'ia-eyebrow', f ? segun(f).eyebrow(f) : 'Tu carta natal'));
  const t = el('h2', 'ia-tit'); t.append('Pregúntale '); t.appendChild(el('span', 'script', segun(f).script || 'a tu cielo')); h.appendChild(t);
  h.appendChild(el('p', null, segun(f).intro));
  return h;
}

function pintarEntrada() {
  const f = ops.ficha(); panel.replaceChildren();
  const caja = el('div', 'ia'); panel.appendChild(caja);
  caja.appendChild(hero(f));
  if (!f) {
    caja.appendChild(el('p', 'hint', ops.vacio?.texto || 'Primero calcula tu carta natal y aquí podrás preguntarle.'));
    const b = el('button', 'btn', ops.vacio?.boton || 'Calcular mi carta'); b.type = 'button'; b.onclick = ops.pedirCarta; caja.appendChild(b); return;
  }
  const { usuario } = sesion();
  if (!usuario) {
    caja.appendChild(el('p', 'hint ia-nota', 'Entra en tu cuenta para preguntarle a tu cielo. Es parte de la versión Pro.'));
    const b = el('button', 'btn', 'Entrar'); b.type = 'button'; b.onclick = abrirCuenta; caja.appendChild(b); return;
  }
  if (cupo && !cupo.pro && cupo.restantes <= 0) { caja.appendChild(candado()); return; }

  caja.appendChild(el('div', 'ia-lbl', '¿Por dónde empezamos?'));
  const chips = el('div', 'ia-chips');
  for (const [g, nom, preg] of segun(f).temas) {
    const b = el('button', 'ia-chip'); b.type = 'button';
    b.appendChild(el('i', null, g + '\uFE0E')); b.append(nom); b.onclick = () => preguntar(preg); chips.appendChild(b);
  }
  caja.appendChild(chips);
  caja.appendChild(formulario('Escribe tu pregunta…'));
  caja.appendChild(contador());
  const hist = leer('nucleo.ia.' + f.clave, []);
  if (hist.length) {
    const h = el('div', 'ia-hist'); h.appendChild(el('div', 'ia-lbl', 'Tus preguntas'));
    for (const x of hist.slice(-5).reverse()) {
      const b = el('button', 'ia-histrow'); b.type = 'button';
      b.appendChild(el('span', null, x.p));
      b.appendChild(el('span', 'ia-fecha', new Date(x.t).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })));
      b.onclick = () => { conversacion = { clave: f.clave, turnos: [x] }; pintarChat(); };
      h.appendChild(b);
    }
    caja.appendChild(h);
  }
}

function candado() {
  const c = el('div', 'ia-lock');
  const g = el('div', 'ia-lock-g'); g.innerHTML = ESTRELLA; c.appendChild(g);
  const bd = el('div', 'ia-lock-bd');
  bd.appendChild(el('div', 'ia-eyebrow', 'Exclusivo Pro'));
  const ul = el('ul');
  for (const t of [`${cupo?.limite_pro || 20} preguntas al mes sobre tu carta y el clima del día`, 'Respuestas basadas solo en la enciclopedia Núcleo', 'Para ti y para tus cartas guardadas'])
    ul.appendChild(el('li', null, t));
  bd.appendChild(ul);
  const b = el('button', 'btn', `Hazte Pro · ${CUENTAS.precios.mensual} MXN/mes`); b.type = 'button'; b.onclick = abrirCuenta; bd.appendChild(b);
  // Sin Pro: una pregunta breve viendo un anuncio (recompensa.v80.js). Solo aparece si hay anuncios para esta persona.
  bd.appendChild(botonAnuncio({ tipo: 'ia', alGanar: () => pintarAsistente() }));
  c.appendChild(bd); return c;
}

function contador() {
  const q = el('div', 'ia-cupo');
  if (!cupo) return q;
  const txt = cupo.limite ? `Te quedan ${cupo.restantes} de ${cupo.limite} preguntas este mes` : `Te quedan ${cupo.restantes} preguntas`;
  q.appendChild(el('span', null, txt));
  if (cupo.limite) { const bar = el('span', 'ia-bar'); const i = el('b'); i.style.width = Math.min(100, Math.max(0, cupo.restantes / cupo.limite * 100)) + '%'; bar.appendChild(i); q.appendChild(bar); }
  return q;
}

function formulario(ph) {
  const f = el('form', 'ia-ask'); f.noValidate = true;
  const i = el('input'); i.type = 'text'; i.maxLength = 500; i.placeholder = ph; i.setAttribute('aria-label', 'Tu pregunta'); i.autocomplete = 'off';
  const b = el('button', 'ia-go', '→'); b.type = 'submit'; b.setAttribute('aria-label', 'Preguntar');
  f.append(i, b);
  f.onsubmit = e => { e.preventDefault(); const v = i.value.trim(); if (v.length >= 3) preguntar(v); else i.focus(); };
  return f;
}

/* Texto de la respuesta: párrafos y **negritas**, sin HTML. */
function parrafos(txt) {
  const fr = document.createDocumentFragment();
  for (const par of txt.split(/\n\s*\n|\n/).map(s => s.trim()).filter(Boolean)) {
    const p = el('p');
    par.split(/(\*\*[^*]+\*\*)/).forEach(t => { if (/^\*\*[^*]+\*\*$/.test(t)) p.appendChild(el('b', null, t.slice(2, -2))); else if (t) p.append(t); });
    fr.appendChild(p);
  }
  return fr;
}

function pintarChat() {
  const f = ops.ficha(); panel.replaceChildren();
  const caja = el('div', 'ia ia-chat'); panel.appendChild(caja);
  const cab = el('div', 'ia-chathead');
  const v = el('button', 'ia-back', '‹'); v.type = 'button'; v.setAttribute('aria-label', 'Volver'); v.onclick = () => { conversacion = null; pintarEntrada(); };
  const t = el('div'); const b = el('b'); b.append('Pregúntale '); b.appendChild(el('span', 'script', segun(f).script || 'a tu cielo')); t.appendChild(b);
  const de = f ? segun(f).de(f) : '';
  if (cupo) t.appendChild(el('small', null, `${de}${cupo.restantes} preguntas restantes`));
  cab.append(v, t); caja.appendChild(cab);
  const log = el('div', 'ia-log'); log.setAttribute('aria-live', 'polite'); caja.appendChild(log);
  for (const x of conversacion.turnos) {
    log.appendChild(el('div', 'ia-yo', x.p));
    const a = el('div', 'ia-ans');
    if (x.cargando) { a.classList.add('cargando'); a.appendChild(el('div', 'ia-who', segun(f).leyendo)); a.appendChild(el('div', 'ia-puntos')); }
    else if (x.error) { a.classList.add('error'); a.appendChild(el('p', null, x.error)); if (x.sinCupo) { const h = el('button', 'btn', cupo?.pro ? 'Ver mi cuenta' : 'Hazte Pro'); h.type = 'button'; h.onclick = abrirCuenta; a.appendChild(h); } }
    else {
      a.appendChild(el('div', 'ia-who', '✦ Tu cielo responde'));
      a.appendChild(parrafos(x.r));
      if (x.f?.length) {
        const s = el('div', 'ia-src'); s.appendChild(el('div', 'ia-srct', 'De dónde sale'));
        for (const fu of x.f) { const l = el('button', null); l.type = 'button'; l.append(fu.titulo); l.appendChild(el('span', null, 'Leer')); l.onclick = () => ops.leer(fu.ruta, fu.titulo); s.appendChild(l); }
        a.appendChild(s);
      }
    }
    log.appendChild(a);
  }
  const ult = conversacion.turnos.at(-1);
  if (ult && !ult.cargando && ult.s?.length) {
    const sg = el('div', 'ia-sug');
    for (const s of ult.s) { const b2 = el('button', null, s); b2.type = 'button'; b2.onclick = () => preguntar(s); sg.appendChild(b2); }
    caja.appendChild(sg);
  }
  caja.appendChild(formulario('Sigue preguntando…'));
  caja.appendChild(el('p', 'ia-pie', segun(f).pie));
  if (enCurso) caja.querySelectorAll('input,button[type=submit]').forEach(x => { x.disabled = true; });
  (log.lastElementChild || caja).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

async function preguntar(p) {
  const f = ops.ficha(); if (!f || enCurso) return;
  const { sb, usuario } = sesion(); if (!sb || !usuario) { abrirCuenta(); return; }
  if (!conversacion || conversacion.clave !== f.clave) conversacion = { clave: f.clave, turnos: [] };
  const historial = conversacion.turnos.filter(x => x.r).slice(-3).map(x => ({ p: x.p, r: x.r }));
  const turno = { p, cargando: true, t: Date.now() };
  conversacion.turnos.push(turno); enCurso = true; pintarChat();
  let data = null, error = null;
  try { ({ data, error } = await sb.functions.invoke('preguntar', { body: { pregunta: p, carta: { tipo: f.tipo, nombre: f.nombre, datos: f.datos, temas: f.temas }, historial } })); }
  catch (e) { error = e; }
  enCurso = false; turno.cargando = false;
  if (error || !data?.respuesta) {
    let det = data || null;
    try { det = det || await error?.context?.json(); } catch { /* sin detalle */ }
    turno.error = det?.error || (navigator.onLine ? 'No se pudo preparar la respuesta. Inténtalo de nuevo en un momento.' : 'Sin conexión. Revisa tu internet e inténtalo de nuevo.');
    turno.sinCupo = !!det?.sinCupo; if (det?.cupo) cupo = det.cupo;
  } else {
    Object.assign(turno, { r: data.respuesta, f: data.fuentes || [], s: data.sugerencias || [] });
    if (cupo) cupo = { ...cupo, restantes: data.restantes, usadas: (cupo.usadas || 0) + 1 };
    const k = 'nucleo.ia.' + f.clave, hist = leer(k, []);
    hist.push({ p, r: turno.r, f: turno.f, s: turno.s, t: turno.t }); escribir(k, hist.slice(-20));
  }
  pintarChat();
}
