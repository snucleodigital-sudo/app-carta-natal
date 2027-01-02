/* ===== Ver un anuncio para desbloquear (versión gratuita) =====
   Dos premios: abrir 24 h los textos completos de una lectura, o ganar una pregunta para «Pregúntale a tu cielo».
   El servidor (SQL 031) lleva el límite diario y entrega el premio solo cuando el anuncio se terminó:
   - App de tienda (Capacitor + plugin AdMob): Google avisa al servidor (función anuncio-visto).
   - Web: no hay anuncios con recompensa; el botón solo lo ven las administradoras, con un anuncio simulado, para probar.
   Se enciende y apaga en Supabase (ajuste anuncios_recompensa: 'no' | 'prueba' | 'si').
   Al cambiar este archivo, cambia también su nombre (recompensa.vXX.js) en index.html, asistente y sw.js. */
import { CUENTAS, esperarSesion, sesion } from './cuenta.v75.js';

let cupo = null, revisado = 0, desbloqueados = {};

// Estilos propios (van aquí para no tocar tema.css)
const CSS = `.anuncio-rec{margin:0 0 12px}.anuncio-rec[hidden]{display:none}
.anuncio-btn{display:flex;align-items:center;gap:12px;width:100%;padding:11px 14px;min-height:48px;border:1px solid var(--line,#E3DCCD);border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.anuncio-btn:hover:not(:disabled),.anuncio-btn:focus-visible{border-color:var(--dorado,#C9A15E);outline:none}
.anuncio-btn:disabled{opacity:.55;cursor:default}
.anuncio-ic{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--dorado,#F2C97E);color:#120A09;font-size:11px;padding-left:2px}
.anuncio-t{display:flex;flex-direction:column;gap:2px;min-width:0}.anuncio-t b{font-weight:600}.anuncio-t small{color:var(--muted,#6E6158);font-size:12.5px}
.anuncio-nota{margin:6px 2px 0;font-size:13px;color:var(--terracota,#B5523A)}.anuncio-nota:empty{display:none}
.anuncio-abierto{margin:0}
.anuncio-sim{border:1px solid #F2C97E;border-radius:10px;background:#120A09;color:#F6F1E7;padding:22px;width:min(92vw,420px);text-align:center}
.anuncio-sim::backdrop{background:rgba(0,0,0,.75)}
.anuncio-sim-eb{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#BDB0A0}
.anuncio-sim-c{margin:18px 0;padding:36px 12px;border:1px dashed #3A2B25;border-radius:8px}
.anuncio-sim-t{margin:0 0 10px;font-size:15px}.anuncio-sim-n{margin:0;color:#F2C97E;font-size:20px}`;
if (!document.getElementById('css-recompensa')) { const st = document.createElement('style'); st.id = 'css-recompensa'; st.textContent = CSS; document.head.appendChild(st); }


const admob = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.AdMob || null;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const espera = ms => new Promise(r => setTimeout(r, ms));

async function sesionLista() {
  const { sb } = await esperarSesion(); if (!sb) return {};
  for (let i = 0; i < 12 && !sesion().usuario; i++) await espera(250);
  return sesion();
}

/** Lo que le queda hoy (se guarda 1 minuto). null = no hay anuncios para esta persona. */
export async function cupoAnuncios(forzar) {
  if (!CUENTAS.activa || !CUENTAS.cobro) return null;
  if (!forzar && cupo && Date.now() - revisado < 60e3) return cupo;
  const { sb, usuario } = await sesionLista();
  if (!sb || !usuario) return (cupo = null);
  const { data, error } = await sb.rpc('cupo_anuncios');
  revisado = Date.now();
  if (error || !data || data.pro || data.activo === 'no') return (cupo = null);
  // En la web solo hay anuncio simulado, para las administradoras. En la app de tienda, AdMob.
  const puede = admob() ? (data.activo === 'si' || data.admin) : data.admin;
  return (cupo = puede ? data : null);
}

/** Textos abiertos con anuncio que siguen vigentes: { ruta: texto }. */
export async function textosDesbloqueados() {
  if (!CUENTAS.activa || !CUENTAS.cobro) return {};
  const { sb, usuario } = await sesionLista();
  if (!sb || !usuario) return {};
  const { data, error } = await sb.rpc('textos_desbloqueados');
  if (error || !data) return desbloqueados;
  desbloqueados = {};
  for (const [r, v] of Object.entries(data)) desbloqueados[r] = { texto: v.texto, hasta: new Date(v.hasta) };
  return desbloqueados;
}
/** Hasta cuándo está abierta una ruta (Date) o null. */
export const abiertoHasta = ruta => (desbloqueados[ruta]?.hasta > new Date() ? desbloqueados[ruta].hasta : null);

/** Botón «Ver un anuncio para…». tipo: 'texto' (con rutas) o 'ia'. alGanar() se llama cuando el servidor entregó el premio.
    Devuelve null si esta persona no puede ver anuncios ahora (se decide después de consultar: el botón aparece solo). */
export function botonAnuncio({ tipo, rutas = [], alGanar }) {
  const caja = el('div', 'anuncio-rec'); caja.hidden = true;
  cupoAnuncios().then(c => {
    if (!c) return;
    const quedan = tipo === 'ia' ? c.ia : c.textos;
    const b = el('button', 'anuncio-btn'); b.type = 'button';
    const ic = el('span', 'anuncio-ic'); ic.setAttribute('aria-hidden', 'true'); ic.textContent = '▶';
    const t = el('span', 'anuncio-t');
    t.append(el('b', null, tipo === 'ia' ? 'Ver un anuncio para preguntar' : 'Ver un anuncio para leerlo completo'));
    t.append(el('small', null, quedan > 0
      ? (tipo === 'ia' ? `Una pregunta con respuesta breve · te quedan ${quedan} hoy` : `Queda abierto ${c.horas} horas · te quedan ${quedan} hoy`)
      : (tipo === 'ia' ? 'Ya usaste la pregunta de hoy. Mañana hay otra.' : 'Ya abriste las lecturas de hoy. Mañana hay más.')));
    b.append(ic, t); b.disabled = quedan <= 0;
    const nota = el('p', 'anuncio-nota'); nota.setAttribute('role', 'status');
    b.onclick = async () => {
      b.disabled = true; nota.textContent = '';
      const r = await verAnuncio(tipo, rutas);
      if (r.ok) { await cupoAnuncios(true); alGanar?.(); return; }
      nota.textContent = r.error || 'No se pudo mostrar el anuncio. Inténtalo más tarde.'; b.disabled = false;
    };
    caja.append(b, nota); caja.hidden = false;
  });
  return caja;
}

/** Pide la ficha, muestra el anuncio y espera el premio. → {ok} | {error} */
async function verAnuncio(tipo, rutas) {
  const { sb } = sesion(); if (!sb) return { error: 'Entra en tu cuenta.' };
  const { data: ficha, error } = await sb.rpc('pedir_ficha', { tipo_ficha: tipo, rutas_pedidas: rutas });
  if (error || !ficha) return { error: error?.message || 'No se pudo preparar el anuncio.' };
  const ad = admob();
  if (ad) {
    try {
      const esIos = window.Capacitor.getPlatform() === 'ios';
      if (!verAnuncio.iniciado) { await ad.initialize({}); verAnuncio.iniciado = true; }
      await ad.prepareRewardVideoAd({ adId: esIos ? cupo.admob_ios : cupo.admob_android, ssv: { customData: ficha, userId: sesion().usuario.id } });
      const premio = await ad.showRewardVideoAd();
      if (!premio) return { error: 'El anuncio se cerró antes de terminar.' };
    } catch (e) { return { error: 'El anuncio se cerró antes de terminar.' }; }
    // Google avisa al servidor en unos segundos.
    for (const ms of [800, 1500, 2500, 4000, 6000]) {
      await espera(ms);
      const { data } = await sb.rpc('ficha_cobrada', { ficha });
      if (data === true) return { ok: true };
    }
    return { error: 'Tu anuncio se registró, pero el premio está tardando. Vuelve a abrir la lectura en un momento.' };
  }
  // Web: anuncio simulado (solo administradoras).
  const visto = await anuncioSimulado();
  if (!visto) return { error: 'Cerraste el anuncio antes de terminar.' };
  const { data: ok, error: e2 } = await sb.rpc('simular_anuncio', { ficha });
  return ok ? { ok: true } : { error: e2?.message || 'No se pudo registrar el anuncio.' };
}

/** Pantalla de anuncio de prueba: 5 segundos, se puede cerrar antes (sin premio). */
function anuncioSimulado() {
  return new Promise(fin => {
    const d = el('dialog', 'anuncio-sim');
    const eb = el('div', 'anuncio-sim-eb', 'Anuncio de prueba');
    const c = el('div', 'anuncio-sim-c');
    c.append(el('p', 'anuncio-sim-t', 'Aquí se verá el anuncio de Google en la app de tienda.'));
    const cuenta = el('p', 'anuncio-sim-n'); c.append(cuenta);
    const x = el('button', 'btn-ghost', 'Cerrar'); x.type = 'button';
    d.append(eb, c, x); document.body.appendChild(d); d.showModal();
    let n = 5, listo = false;
    const paso = () => { cuenta.textContent = n > 0 ? `Premio en ${n} s` : 'Listo: ya puedes cerrar'; if (n <= 0) { listo = true; x.textContent = 'Cerrar y recibir'; } n--; };
    paso(); const t = setInterval(() => { paso(); if (listo) clearInterval(t); }, 1000);
    const cerrar = () => { clearInterval(t); d.close(); d.remove(); fin(listo); };
    x.onclick = cerrar; d.addEventListener('cancel', e => { e.preventDefault(); cerrar(); });
  });
}
