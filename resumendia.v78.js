/* ===== «Resumen del día»: un texto por fecha, igual para todos, arriba de «La Luna de hoy» =====
   Lo escribe el servidor una sola vez al día (función «resumen-dia», SQL 030) con los textos de la enciclopedia.
   No gasta preguntas y no hace falta cuenta. Si está apagado o no hay conexión, no se muestra nada.
   Se enciende y apaga en Supabase: ajuste resumen_dia ('no', 'prueba' = solo administradores, 'si').
   Al cambiar este archivo, cambia también su nombre en index.html y sw.js. */
import { esperarSesion } from './cuenta.v75.js';

const K = 'nucleo.resumenDia';
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const pedidos = new Map();   // fecha → promesa, para no repetir la petición al repintar
const oyentes = new Map();   // fecha → qué hacer cuando empieza a escribirse

function guardado(fecha) { try { const v = JSON.parse(localStorage.getItem(K)); return v?.fecha === fecha && v.resumen ? v : null; } catch { return null; } }

async function traer(fecha) {
  const { sb } = await esperarSesion(); if (!sb) return guardado(fecha);
  const { data, error } = await sb.rpc('resumen_de', { f: fecha });
  if (error) return guardado(fecha);
  let r = data;
  if (r?.falta) {
    oyentes.get(fecha)?.();
    // La primera persona del día espera unos segundos mientras se escribe; las demás ya lo encuentran hecho.
    for (let i = 0; i < 5 && r?.falta; i++) {
      if (i) await espera(5000);
      const x = await sb.functions.invoke('resumen-dia', { body: { fecha } });
      if (x.error) return null;
      r = x.data;
    }
  }
  if (!r?.resumen) { try { if (!r) localStorage.removeItem(K); } catch { /* sin almacenamiento */ } return null; }
  try { localStorage.setItem(K, JSON.stringify(r)); } catch { /* sin espacio */ }
  return r;
}

/* Párrafos y **negritas**, sin HTML. */
function parrafos(txt) {
  return txt.split(/\n+/).map(s => s.trim()).filter(Boolean).map(par => {
    const p = el('p');
    par.split(/(\*\*[^*]+\*\*)/).forEach(t => { if (/^\*\*[^*]+\*\*$/.test(t)) p.appendChild(el('b', null, t.slice(2, -2))); else if (t) p.append(t); });
    return p;
  });
}

function pintar(caja, r, leer) {
  const t = el('article', 'rd');
  t.appendChild(el('h3', 'rd-t', r.titulo));
  t.append(...parrafos(r.resumen));
  if (r.consejo) { const c = el('p', 'rd-c'); c.append(el('span', null, 'Para hoy'), ' ', r.consejo); t.appendChild(c); }
  if (r.fuentes?.length) {
    const f = el('div', 'en-fuentes'); f.appendChild(el('span', null, 'Leer más'));
    for (const x of r.fuentes) { const b = el('button', null, x.titulo); b.type = 'button'; b.onclick = () => leer(x.ruta, x.titulo); f.appendChild(b); }
    t.appendChild(f);
  }
  t.appendChild(el('p', 'rd-pie', 'El mismo para todos. Escrito con ayuda de IA a partir de la enciclopedia Núcleo.'));
  caja.replaceChildren(el('div', 'rslbl', 'Resumen del día'), t); caja.hidden = false;
}

/** Devuelve el hueco del resumen; se llena solo cuando llega. fecha = 'AAAA-MM-DD'; leer(ruta, titulo) abre un tema. */
export function resumenDelDia(fecha, leer) {
  const caja = el('section'); caja.hidden = true; caja.setAttribute('aria-label', 'Resumen del día');
  const ya = guardado(fecha); if (ya) pintar(caja, ya, leer);
  oyentes.set(fecha, () => {
    const p = el('p', 'rd rd-espera', 'Preparando el resumen de hoy…'); p.setAttribute('role', 'status');
    caja.replaceChildren(el('div', 'rslbl', 'Resumen del día'), p); caja.hidden = false;
  });
  if (!pedidos.has(fecha)) pedidos.set(fecha, traer(fecha).catch(() => guardado(fecha)));
  pedidos.get(fecha).then(r => {
    if (r) { if (!ya || ya.resumen !== r.resumen) pintar(caja, r, leer); }
    else { caja.hidden = true; pedidos.delete(fecha); }   // se intenta de nuevo la próxima vez que se abra Hoy
  });
  return caja;
}
