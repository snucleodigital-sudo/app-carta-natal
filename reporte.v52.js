/* Al cambiar este archivo, cambia también su nombre (reporte.vXX.js) en index.html y sw.js. */
/* ===== «Tu carta natal, el reporte» (PDF de pago único) =====
   El PDF se arma en el dispositivo con los textos de la enciclopedia que corresponden a esa carta.
   El servidor (función «reporte») cobra y entrega esos textos solo a quien pagó.
   Qué se vende y dónde se ve lo decide el ajuste reporte_activo en Supabase (SQL 016). */
import { CUENTAS, abrirCuenta, esperarSesion, sesion } from './cuenta.v51.js';
import { PAPEL, letrasListas, pintarRueda } from './guardar.v41.js';

/* Texto de bienvenida de Lorena. Mientras esté vacío, el reporte sale sin esa parte. Un párrafo por línea. */
const BIENVENIDA = '';
/* Escenas que todavía siguen una misma fórmula: en su lugar se usan el texto del signo y el de la casa.
   Cuando se reescriban en la enciclopedia, quítalas de aquí. (Signos: 0 Aries … 11 Piscis.) */
const SIN_ESCENA = { 5: [6, 7, 8, 9, 10, 11], 6: 'todos', 7: 'todos', 8: 'todos', 9: 'todos', 11: 'todos', 15: 'todos' };

const MODO_PRUEBA = /^(prueba\.|localhost$|127\.)/.test(location.hostname);
let D = null, estado = null;   // D: lo que presta la app (calcular, rueda, RUTA…)

/* ---------- Qué lleva el reporte de una carta ---------- */
const TOCAN = [0, 1, 2, 3, 4, 'AC'];   // Sol, Luna, Mercurio, Venus, Marte y Ascendente
function balance(c) {   // misma cuenta que el Resumen de la app: Sol, Luna y Ascendente valen doble
  const pts = c.planetas.filter(p => p.id <= 9).map(p => [D.signOf(p.lon), p.id <= 1 ? 2 : 1]).concat([[D.signOf(c.asc), 2]]);
  const out = [];
  for (const [nombres, de] of [[['Fuego', 'Tierra', 'Aire', 'Agua'], 'de '], [['Cardinal', 'Fijo', 'Mutable'], '']]) {
    const t = nombres.map((_, i) => pts.reduce((s, [sg, w]) => s + (sg % nombres.length === i ? w : 0), 0)), mx = Math.max(...t);
    const pred = nombres.filter((_, i) => t[i] === mx);
    if (pred.length === 1) out.push([`Predominio ${de}${pred[0]}`, `/predominio-${D.slug(pred[0])}`]);
    nombres.forEach((n, i) => { if (!t[i]) out.push([`Falta ${de}${n}`, `/falta-${D.slug(n)}`]); });
  }
  return out;
}
/** Partes del reporte, con la dirección de cada tema. */
export function plan(c) {
  const sg = l => D.SIGNOS[D.signOf(l)], gr = l => ((l % 30) + 30) % 30, R = D.RUTA;
  const escena = p => {
    const s = D.signOf(p.lon), f = SIN_ESCENA[p.id], sub = `Casa ${p.casa} · ${D.degStr(p.lon)}${p.vel < 0 && p.id !== 11 ? ' · Retrógrado' : ''}`, titulo = `${p.n} en ${sg(p.lon)}`;
    return f && (f === 'todos' || f.includes(s))
      ? { titulo, sub, temas: [[R.energia(p.n, sg(p.lon)), 'signo'], [R.escenario(p.n, p.casa), 'seguido']] }
      : { titulo, sub, temas: [[R.escena(p.n, sg(p.lon), p.casa), 'completo']], grado: gr(p.lon) };
  };
  const angulo = (n, l) => ({ titulo: `${n} en ${sg(l)}`, sub: D.degStr(l), temas: [[R.energia(n, sg(l)), 'completo']], grado: gr(l) });
  const enc = [...c.aspectos].filter(a => TOCAN.includes(a.a.id) || TOCAN.includes(a.b.id)).sort((a, b) => a.orbe - b.orbe).slice(0, 10)
    .map(a => ({ titulo: `${a.a.n} ${a.nom.toLowerCase()} ${a.b.n}`, sub: `Orbe ${D.degStr(a.orbe)}`, temas: [[R.encuentro(a.a.n, a.nom, a.b.n), 'completo']] }));
  return [
    { titulo: 'Tu puerta y tu rumbo', temas: [angulo('Ascendente', c.asc), angulo('Medio Cielo', c.mc)] },
    { titulo: 'Tus escenas personales', temas: c.planetas.filter(p => p.id <= 4).map(escena) },
    { titulo: 'Tus escenas de fondo', temas: c.planetas.filter(p => p.id > 4).map(escena) },
    { titulo: 'Tus encuentros', temas: enc },
    { titulo: 'Tu balance', temas: balance(c).map(([titulo, r]) => ({ titulo, sub: '', temas: [[r, 'completo']] })) },
  ].filter(s => s.temas.length);
}
export const rutasDe = c => [...new Set(plan(c).flatMap(s => s.temas.flatMap(t => t.temas.map(x => x[0]))))];

/* ---------- Texto de la enciclopedia → párrafos ---------- */
const ETIQUETA = /^(Qué significa|El escenario|El encuentro|Cómo se nota en ti|Su luz|Su reto|Para practicar y verlo en tu carta|Para practicar|Para equilibrarlo|En automático|Consciente|La herida y el don|Dignidad|Regentes? del signo[^:]{0,40}|El eje|Lectura|Palabras clave):/;
const conEtiqueta = t => { const m = ETIQUETA.exec(t); return m ? { b: m[0], t: t.slice(m[0].length).trim() } : { t }; };
/** modo: 'completo' | 'signo' (frase breve y lo propio del signo) | 'seguido' (sin frase inicial) */
function bloques(txt, modo, grado, frase) {
  const L = txt.split('\n').map(x => x.trim()).filter(Boolean), out = []; let h = null;
  if (modo === 'signo') {
    if (frase) out.push({ k: 'frase', t: frase });
    const v = L.filter(l => l.startsWith('•')).map(l => l.replace(/^•\s*/, ''));
    // Fuera lo que habla de toda la serie o depende de otras condiciones
    const utiles = v.filter(l => !/^(Recepción mutua|Signos? que rige|Qué tipo de (cuerpo|punto) es|Para verlo en tu carta)/.test(l));
    for (const l of (utiles.length ? utiles : v)) out.push({ k: 'p', ...conEtiqueta(l) });
    return out;
  }
  if (L[0]?.includes(' · ')) L.shift();   // repite el título
  let primera = modo === 'completo' && !ETIQUETA.test(L[0] || '');
  const pon = b => { if (h) { out.push(h); h = null; } out.push(b); };
  for (const l of L) {
    if (/^[•·]/.test(l)) {
      const t = l.replace(/^[•·]\s*/, '');
      if (/^\d+°/.test(t)) { if (D.esSuGrado(t, grado ?? null)) pon({ k: 'v', b: 'Tu grado:', t: t.slice(t.indexOf(' · ') + 3) }); continue; }
      pon({ k: 'v', ...conEtiqueta(t) }); continue;
    }
    if (/^palabras clave:/i.test(l)) { out.push({ k: 'kw', t: l }); continue; }
    if (l.length <= 70 && !/[.?!…:;,]$/.test(l)) { h = { k: 'h4', t: l }; continue; }
    if (primera) { primera = false; pon({ k: 'frase', t: l }); continue; }
    pon({ k: 'p', ...conEtiqueta(l) });
  }
  return out;
}

/* ---------- PDF con texto real (se puede buscar, copiar y leer en voz alta) ---------- */
const W = 612, H = 792, MX = 57, ARRIBA = 66, ABAJO = 62, ANCHO = W - 2 * MX;
export async function crearPDF(c, carta, textos) {
  const [{ PDFDocument, rgb, fontkit }, ...ttf] = await Promise.all([import('./lib/pdf/pdf.v52.js'),
    ...['nunito-400', 'nunito-700', 'serif', 'serif-i'].map(f => fetch(`./fonts/pdf/${f}.ttf`).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); })), letrasListas()]);
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const [tx, tb, se, si] = await Promise.all(ttf.slice(0, 4).map(b => doc.embedFont(b)));
  const col = h => rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const PAPELC = col('#FBF7EF'), TINTA = col('#2A201C'), BRONCE = col('#8C5A2C'), GRIS = col('#6E6158'), LINEA = col('#D9C9A8');
  // Las letras del PDF son latinas: lo que no tengan (otro alfabeto, símbolos) se quita o pierde su acento
  const hay = new Map([tx, tb, se, si].map(f => [f, new Set(f.getCharacterSet())]));
  const limpio = (t, f) => [...t.replaceAll('′', "'").replaceAll('\uFE0E', '')].map(ch => { const S = hay.get(f); if (S.has(ch.codePointAt(0))) return ch; const b = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', ı: 'i' }[ch] || ch.normalize('NFD')[0]; return S.has(b.codePointAt(0)) ? b : ''; }).join('');
  const medidas = new Map(), ancho = (t, f, z) => { const k = f.ref + '|' + t; let w = medidas.get(k); if (w === undefined) { w = f.widthOfTextAtSize(t, 100) / 100; medidas.set(k, w); } return w * z; };
  /** Reparte trozos [{t,f}] en líneas; cada línea es una lista de [texto, letra, x]. */
  const lineas = (trozos, z, w) => {
    const L = [[]]; let x = 0;
    for (const { t, f } of trozos) for (const p of limpio(t, f).split(/\s+/).filter(Boolean)) {
      const a = ancho(p, f, z), e = x ? ancho(' ', f, z) : 0;
      if (x && x + e + a > w) { L.push([]); x = 0; }
      const l = L[L.length - 1], u = l[l.length - 1], x0 = x ? x + e : 0;
      if (u && u[1] === f) u[0] += ' ' + p; else l.push([p, f, x0]);
      x = x0 + a;
    }
    return L;
  };
  let pag, y; const pies = [];
  const nueva = () => { pag = doc.addPage([W, H]); pag.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPELC }); y = H - ARRIBA; };
  const pinta = (l, x, z, color) => { for (const [t, f, dx] of l) pag.drawText(t, { x: x + dx, y, size: z, font: f, color }); };
  const centro = (t, f, z, yy, color, cx = W / 2, max = ANCHO) => { t = limpio(t, f); while (z > 9 && ancho(t, f, z) > max) z--; pag.drawText(t, { x: cx - ancho(t, f, z) / 2, y: yy, size: z, font: f, color }); };
  const EST = {   // letra, tamaño, interlínea, color, espacio antes y después
    h2: [se, 23, 26, TINTA, 0, 1], sub: [tx, 10, 14, GRIS, 0, 5], frase: [si, 14.5, 19, TINTA, 2, 7], h4: [se, 15, 18, BRONCE, 8, 1],
    p: [tx, 10.5, 16, TINTA, 0, 6], v: [tx, 10.5, 16, TINTA, 0, 6], kw: [tx, 9.5, 14, GRIS, 2, 6],
  };
  const medir = b => { const [f, z, il, , a, d] = EST[b.k], w = ANCHO - (b.k === 'v' ? 12 : 0); b.L = lineas([...(b.b ? [{ t: b.b, f: tb }] : []), { t: b.t, f }], z, w); b.alto = a + b.L.length * il + d; return b; };
  /** Pinta un tema cuidando que un título no quede solo al pie ni una línea suelta en otra página. */
  const poner = lista => lista.map(medir).forEach((b, i) => {
    const [, z, il, color, antes, despues] = EST[b.k], titulo = /^(h2|sub|h4)$/.test(b.k) || (b.k === 'frase' && i < 3);
    let falta = antes + il * Math.min(b.L.length, 2);
    if (titulo) { falta = b.alto; for (let j = i + 1; j < lista.length; j++) { const s = lista[j]; if (/^(sub|frase|h4)$/.test(s.k)) falta += s.alto; else { falta += EST[s.k][2] * Math.min(2, s.L.length); break; } } }
    if (y - falta < ABAJO) nueva(); else y -= antes;
    b.L.forEach((l, n) => {
      const quedan = b.L.length - n;
      if (y - il < ABAJO || (quedan === 2 && b.L.length > 2 && y - 2 * il < ABAJO)) nueva();
      y -= il; if (b.k === 'v') { pag.drawRectangle({ x: MX, y: y - 4, width: 1.2, height: il, color: LINEA }); pinta(l, MX + 12, z, color); } else pinta(l, MX, z, color);
    });
    y -= despues;
  });
  const indice = [];
  const capitulo = t => { nueva(); y -= 26; pag.drawText(limpio(t, si), { x: MX, y, size: 30, font: si, color: BRONCE }); y -= 14; pag.drawLine({ start: { x: MX, y }, end: { x: W - MX, y }, thickness: .8, color: LINEA }); y -= 22; indice.push({ t, n: doc.getPageCount(), cap: true }); };

  // Portada
  nueva();
  const lado = 1300, cv = document.createElement('canvas'); cv.width = cv.height = lado; const g = cv.getContext('2d'); g.fillStyle = '#FBF7EF'; g.fillRect(0, 0, lado, lado); pintarRueda(g, D.rueda(c), 0, 0, lado, PAPEL);
  const img = await doc.embedJpg(await (await new Promise((si2, no) => cv.toBlob(b => b ? si2(b) : no(new Error('rueda')), 'image/jpeg', .92))).arrayBuffer());
  const nombre = carta.nombre || '';
  centro('Tu carta natal', tb, 11, 700, BRONCE); centro(nombre || 'El reporte', se, 56, 640, TINTA);
  const fecha = new Date(carta.fecha + 'T00:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  centro(`${fecha} · ${carta.hora} · ${carta.lugar.name}`, tx, 10.5, 614, GRIS);
  pag.drawImage(img, { x: (W - 430) / 2, y: 168, width: 430, height: 430 });
  [['Sol', c.planetas[0].lon], ['Luna', c.planetas[1].lon], ['Ascendente', c.asc]].forEach(([k, l], i) => { const cx = MX + ANCHO / 3 * (i + .5); centro(k, tb, 10, 128, BRONCE, cx, 150); centro(D.SIGNOS[D.signOf(l)], se, 24, 102, TINTA, cx, 150); });
  centro('Núcleo Astrológico', se, 12, 48, GRIS);
  // Índice: se reserva la página y se escribe al final, cuando se conocen los números
  nueva(); const pagIndice = pag;
  if (BIENVENIDA) { capitulo('Antes de empezar'); poner(BIENVENIDA.split('\n').filter(Boolean).map(t => ({ k: 'p', t }))); }
  for (const s of plan(c)) {
    capitulo(s.titulo); let primero = true;
    for (const t of s.temas) {
      const cuerpo = t.temas.flatMap(([r, modo]) => textos[r] ? bloques(String(textos[r]), modo, t.grado, D.frase(r)) : []);
      if (!cuerpo.length) throw new Error(`Falta el texto de ${t.temas[0][0]}`);   // nunca se entrega un reporte incompleto
      if (!primero) y -= 20; primero = false;
      poner([{ k: 'h2', t: t.titulo }, ...(t.sub ? [{ k: 'sub', t: t.sub }] : []), ...cuerpo]);
    }
  }
  capitulo('Tus notas'); for (let yy = y - 20; yy > ABAJO + 10; yy -= 28) pag.drawLine({ start: { x: MX, y: yy }, end: { x: W - MX, y: yy }, thickness: .5, color: LINEA });
  pag = pagIndice; y = H - ARRIBA - 26; pag.drawText('Contenido', { x: MX, y, size: 30, font: si, color: BRONCE }); y -= 14; pag.drawLine({ start: { x: MX, y }, end: { x: W - MX, y }, thickness: .8, color: LINEA }); y -= 40;
  for (const e of indice) { pag.drawText(limpio(e.t, se), { x: MX, y, size: 18, font: se, color: TINTA }); const n = String(e.n); pag.drawText(n, { x: W - MX - ancho(n, tx, 11), y, size: 11, font: tx, color: GRIS }); y -= 34; }
  doc.getPages().forEach((p, i) => { if (!i) return; p.drawText('Núcleo Astrológico', { x: MX, y: 34, size: 11, font: se, color: GRIS }); const n = String(i + 1); p.drawText(n, { x: W - MX - ancho(n, tx, 9), y: 34, size: 9, font: tx, color: GRIS }); });
  doc.setTitle(`Carta natal${nombre ? ' de ' + nombre : ''}`, { showInWindowTitleBar: true }); doc.setAuthor('Núcleo Astrológico'); doc.setLanguage('es-MX'); doc.setCreator('cielo.nucleodigital.studio');
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

/* ---------- Servidor ---------- */
async function pedirEstado() {
  const { sb, usuario } = sesion(); if (!sb || !usuario) { estado = null; return null; }
  const { data, error } = await sb.rpc('estado_reportes'); estado = error ? null : data; return estado;
}
/** Llama a la función «reporte». Devuelve { ok, … } o { error }. */
async function llamar(cuerpo) {
  const { sb } = sesion();
  const { data, error } = await sb.functions.invoke('reporte', { body: { ...cuerpo, prueba: MODO_PRUEBA } });
  if (!error) return data;
  let e = ''; try { e = (await error.context.json()).error; } catch { /* sin detalle */ }
  return { error: e || 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.', sinRespuesta: !e };
}
const datosCarta = p => ({ nombre: p.nombre || '', fecha: p.fecha, hora: p.hora, lugar: { name: p.lugar.name, admin: p.lugar.admin || '', cc: p.lugar.cc, lat: p.lugar.lat, lon: p.lugar.lon, tz: p.lugar.tz }, offsetManual: p.offsetManual ?? null });
const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// Igual que en el servidor (functions/reporte/validar.ts)
const huella = c => [plano(c.nombre), c.fecha, c.hora, c.lugar.lat.toFixed(3), c.lugar.lon.toFixed(3), c.offsetManual ?? ''].join('|');
const pesos = () => `${estado?.precio ?? 249} MXN`;
const deQuien = c => c.nombre || 'tu carta';
const resumen = c => `${new Date(c.fecha + 'T00:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${c.hora} · ${c.lugar.name}`;

/* ---------- Ventanas ---------- */
function ventana(titulo, html) {
  const d = document.createElement('dialog'); d.className = 'tj rp'; d.setAttribute('aria-labelledby', 'rpTit');
  d.innerHTML = `<div class="tj-cab"><h2 id="rpTit"></h2><button type="button" class="tj-x" aria-label="Cerrar">×</button></div>${html}<p class="tj-nota" role="status"></p>`;
  d.querySelector('h2').textContent = titulo; d.querySelector('.tj-x').onclick = () => d.close();
  d.addEventListener('close', () => d.remove()); document.body.appendChild(d); d.showModal(); return d;
}
/** Arma el PDF de un reporte pagado y ofrece descargarlo o compartirlo. */
async function abrirReporte(r) {
  const d = ventana('Tu reporte', `<p class="rp-datos"></p><div class="tj-acc"><button type="button" class="btn tj-compartir" hidden>Compartir</button><button type="button" class="btn tj-descargar" disabled>Descargar</button></div>`);
  const q = s => d.querySelector(s), nota = q('[role=status]'); q('.rp-datos').textContent = `${deQuien(r.carta)} · ${resumen(r.carta)}`; nota.textContent = 'Preparando tu reporte…';
  let url = ''; d.addEventListener('close', () => { if (url) URL.revokeObjectURL(url); });
  try {
    const { data, error } = await sesion().sb.rpc('textos_reporte', { rid: r.id }); if (error || !data) throw error || new Error('sin textos');
    await D.listo; const b = await crearPDF(D.calcular({ ...r.carta, sinHora: false }), r.carta, data);
    const f = new File([b], `${D.slug(`carta natal ${r.carta.nombre}`)}-reporte.pdf`, { type: 'application/pdf' }); if (!d.open) return; url = URL.createObjectURL(f);
    let puede = false; try { puede = !!navigator.canShare && navigator.canShare({ files: [f] }); } catch { /* no se puede */ }
    const bC = q('.tj-compartir'), bD = q('.tj-descargar'); bC.hidden = !puede; if (puede) bD.className = 'btn-ghost tj-descargar'; bD.disabled = false; nota.textContent = 'Listo. Siempre podrás volver a descargarlo desde «Mi cuenta».';
    bC.onclick = async () => { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') nota.textContent = 'No se pudo abrir el menú de compartir. Usa «Descargar».'; } };
    bD.onclick = () => { const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); nota.textContent = 'Reporte descargado.'; };
  } catch (e) { console.error('reporte', e); nota.textContent = 'No se pudo preparar el reporte. Tu compra está guardada: ciérralo e inténtalo otra vez, o escríbenos a hola@nucleodigital.studio.'; }
}

function cargarMP() {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://sdk.mercadopago.com/js/v2'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
}
async function comprar(c) {
  const p = c.p, carta = datosCarta(p), h = huella(carta), rutas = rutasDe(c);
  const d = ventana('Tu carta natal, el reporte', `
    <div class="rp-fotos" tabindex="0" role="group" aria-label="Páginas de muestra">${[1, 2, 3].map(i => `<img src="./muestra/reporte-${i}.jpg" alt="Página de muestra ${i}" width="510" height="660" loading="lazy">`).join('')}</div>
    <p>Tu carta entera en un PDF de unas 25 páginas para leer con calma o imprimir: Ascendente, Medio Cielo, tus planetas, tus encuentros más exactos y el balance de tus energías.</p>
    <p class="rp-datos"><b></b><br><span></span></p>
    <div class="rp-acc"></div><div id="rpTarjeta"></div>`);
  const q = s => d.querySelector(s), nota = q('[role=status]'), acc = q('.rp-acc'); let brick = null, ocupado = false;
  q('.rp-datos b').textContent = deQuien(carta); q('.rp-datos span').textContent = resumen(carta);
  d.addEventListener('close', () => { try { brick?.unmount(); } catch { /* ya cerrado */ } });
  d.addEventListener('cancel', e => { if (ocupado) e.preventDefault(); });
  const boton = (txt, clase, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = clase; b.textContent = txt; b.onclick = fn; acc.appendChild(b); return b; };
  const linea = t => { const x = document.createElement('p'); x.className = 'tj-nota'; x.textContent = t; acc.appendChild(x); };
  const terminar = async r => {   // r: respuesta del servidor
    await pedirEstado(); pintarCuenta();
    const mio = estado?.reportes.find(x => x.id === r.id);
    if (r.estado === 'pagado' && mio) { d.close(); abrirReporte(mio); return; }
    acc.replaceChildren(); nota.textContent = 'Mercado Pago está revisando el pago. En cuanto se confirme, tu reporte aparecerá en «Mi cuenta». No vuelvas a pagar.';
  };
  const { usuario } = sesion();
  if (!usuario) { linea(`Cuesta ${pesos()}, un solo pago. Entra con tu correo para que el reporte quede guardado en tu cuenta.`); boton('Entrar para comprar', 'btn', () => { d.close(); abrirCuenta(); }); return; }
  const ya = estado.reportes.find(r => r.huella === h && r.prueba === MODO_PRUEBA);
  if (ya) { if (ya.estado === 'pagado') boton('Abrir mi reporte', 'btn', () => { d.close(); abrirReporte(ya); }); else linea('El pago de este reporte está en revisión. No vuelvas a pagar.'); return; }
  // ¿Es la misma persona con otra hora o lugar? Se ofrece la corrección gratis.
  const previo = carta.nombre && estado.reportes.find(r => r.estado === 'pagado' && !r.correcciones && r.prueba === MODO_PRUEBA && plano(r.carta.nombre) === plano(carta.nombre));
  if (previo) {
    linea(`Ya tienes un reporte de ${carta.nombre} con ${resumen(previo.carta)}. Puedes cambiarlo una vez por los datos de arriba, sin pagar de nuevo.`); let seguro = false;
    const b = boton('Corregir mi reporte gratis', 'btn', async () => {
      if (!seguro) { seguro = true; b.textContent = 'Sí, usar mi única corrección'; return; }
      b.disabled = true; nota.textContent = 'Corrigiendo…'; const r = await llamar({ accion: 'corregir', id: previo.id, carta, rutas });
      if (r?.ok) return terminar(r); nota.textContent = r?.error || 'No se pudo corregir.'; b.disabled = false;
    });
  }
  const acepto = document.createElement('label'); acepto.className = 'tj-casilla'; acepto.innerHTML = '<input type="checkbox"><span>Los datos de la carta son correctos y acepto los <a href="./terminos.html" target="_blank" rel="noopener">términos</a>.</span>'; acc.appendChild(acepto);
  const ok = () => { if (acepto.firstChild.checked) return true; nota.textContent = 'Revisa los datos y marca la casilla para continuar.'; acepto.firstChild.focus(); return false; };
  const bPagar = boton(`Comprar por ${pesos()}`, estado.incluido || previo ? 'btn-ghost' : 'btn', async () => {
    if (!ok()) return; bPagar.disabled = true; nota.textContent = 'Preparando el pago seguro…';
    try {
      const { data } = await sesion().sb.from('ajustes').select('valor').eq('clave', MODO_PRUEBA ? 'mp_public_key_prueba' : 'mp_public_key').maybeSingle();
      if (!data?.valor || data.valor === 'PENDIENTE') throw new Error('clave pública'); await cargarMP(); if (!d.open) return;
      const mp = new window.MercadoPago(data.valor, { locale: 'es-MX' });
      brick = await mp.bricks().create('cardPayment', 'rpTarjeta', {
        initialization: { amount: Number(estado.precio), payer: { email: usuario.email } },
        customization: { visual: { style: { theme: 'dark', customVariables: { baseColor: '#C9A86A' } }, texts: { formSubmit: `Pagar ${pesos()}` } }, paymentMethods: { maxInstallments: 1 } },
        callbacks: {
          onReady: () => { nota.textContent = 'Un solo pago. Los datos de tu tarjeta van directo a Mercado Pago; la app no los ve.'; acc.hidden = true; q('#rpTarjeta').scrollIntoView({ block: 'nearest' }); },
          onError: e => console.warn('Mercado Pago', e),
          onSubmit: x => new Promise(async (bien, mal) => {
            ocupado = true; q('.tj-x').disabled = true; nota.textContent = 'Haciendo el pago… No cierres esta ventana.';
            const r = await llamar({ accion: 'comprar', carta, rutas, token: x.token, metodo: x.payment_method_id, emisor: x.issuer_id, correo: x.payer?.email });
            ocupado = false; q('.tj-x').disabled = false;
            if (r?.ok) { bien(); try { await brick.unmount(); } catch { /* nada */ } brick = null; acc.hidden = false; return terminar(r); }
            // Sin respuesta puede que sí se haya cobrado: no se invita a pagar otra vez
            if (r?.sinRespuesta) { bien(); try { await brick.unmount(); } catch { /* nada */ } brick = null; acc.hidden = false; acc.replaceChildren(); nota.textContent = 'Se cortó la conexión y no sabemos si el pago pasó. Antes de intentarlo otra vez, revisa «Mis reportes» en tu cuenta.'; return; }
            nota.textContent = r?.error || 'No se pudo completar el pago.'; mal();
          }),
        },
      });
    } catch (e) { console.warn('pago', e); nota.textContent = 'No se pudo abrir el pago. Revisa tu conexión e inténtalo en un momento.'; bPagar.disabled = false; }
  });
  if (estado.incluido || MODO_PRUEBA) {
    const b = boton(estado.incluido ? 'Usar el reporte de mi Pro anual' : 'Simular Pro anual (solo prueba)', estado.incluido ? 'btn' : 'btn-ghost', async () => {
      if (!ok()) return; b.disabled = true; nota.textContent = 'Preparando…'; const r = await llamar({ accion: 'incluido', carta, rutas });
      if (r?.ok) return terminar(r); nota.textContent = r?.error || 'No se pudo crear.'; b.disabled = false;
    });
  }
  if (estado.incluido) acc.insertBefore(acc.lastChild, bPagar);
}

/* ---------- «Mis reportes» dentro de Mi cuenta ---------- */
function pintarCuenta() {
  const antes = document.getElementById('cuentaSalir'); if (!antes) return;
  let caja = document.getElementById('misReportes'); if (!caja) { caja = document.createElement('div'); caja.id = 'misReportes'; antes.before(caja); }
  caja.replaceChildren(); if (!estado?.reportes.length) return;
  const h = document.createElement('p'); h.style.margin = '16px 0 4px'; h.innerHTML = '<b>Mis reportes</b>'; caja.appendChild(h);
  for (const r of estado.reportes) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-ghost rp-item'; b.textContent = `${deQuien(r.carta)}${r.prueba ? ' (prueba)' : ''}${r.estado === 'pendiente' ? ' · pago en revisión' : ''}`;
    b.setAttribute('aria-label', `${r.estado === 'pagado' ? 'Abrir' : 'Revisar'} el reporte de ${deQuien(r.carta)}, ${resumen(r.carta)}`);
    b.onclick = async () => { if (r.estado === 'pagado') { document.getElementById('cuentaDlg')?.close(); abrirReporte(r); return; } b.disabled = true; await llamar({ accion: 'revisar' }); await pedirEstado(); pintarCuenta(); };
    caja.appendChild(b);
  }
}

/* ---------- Botón en la carta natal ---------- */
let boton = null, visible = false;
/** La app lo llama cada vez que pinta una carta. */
export function pintarReporte(c) {
  if (!boton) return;
  boton.hidden = !(visible && c?.tipo === 'natal' && !c.p.ejemplo && !c.p.sinHora);
  boton.querySelector('small').textContent = `Un PDF de unas 25 páginas · ${pesos()}, un solo pago`;
}
/** api: { boton, listo, calcular, rueda, RUTA, SIGNOS, signOf, degStr, slug, esSuGrado, frase, actual } */
export async function iniciarReporte(api) {
  D = api; boton = api.boton; boton.onclick = () => { const c = D.actual(); if (c?.tipo === 'natal') comprar(c); };
  if (!CUENTAS.activa) return;
  const { sb } = await esperarSesion(); if (!sb) return;
  const revisar = async () => {
    const e = await pedirEstado();
    if (e) visible = MODO_PRUEBA ? e.admin && e.activo !== 'no' : e.activo === 'si';
    else { // sin sesión solo se sabe si está a la venta
      const { data } = await sb.from('ajustes').select('clave,valor').in('clave', ['reporte_activo', 'reporte_precio']); const a = Object.fromEntries((data || []).map(x => [x.clave, x.valor]));
      visible = !MODO_PRUEBA && a.reporte_activo === 'si'; if (a.reporte_precio) estado = { precio: Number(a.reporte_precio), reportes: [] };
    }
    if (e?.reportes.some(r => r.estado === 'pendiente')) { await llamar({ accion: 'revisar' }); await pedirEstado(); }
    pintarCuenta(); pintarReporte(D.actual());
  };
  let quien;
  sb.auth.onAuthStateChange((_, s) => { const id = s?.user?.id ?? null; if (id === quien) return; quien = id; setTimeout(revisar, 0); });
}
