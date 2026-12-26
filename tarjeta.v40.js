/* ===== Tarjeta para compartir (imagen) =====
   Marco común de las tarjetas de la app (números, carta natal…): fondo, marca, título, pie,
   vista previa y botones Compartir / Descargar. Quien la usa solo dibuja el centro.
   Todo pasa en el teléfono: la imagen no se sube a ningún sitio.
   Al cambiar este archivo, cambia también su nombre (tarjeta.vXX.js) donde se importa y en sw.js.

   abrirTarjeta({
     archivo: 'mis-numeros',                         // nombre del archivo, sin extensión
     controles: [                                    // opcionales; al cambiar, la tarjeta se redibuja
       {id:'nombre', tipo:'texto', etiqueta:'Nombre en la tarjeta', valor:'Ana', max:24},
       {id:'datos', tipo:'casilla', etiqueta:'Mostrar fecha y lugar', valor:false}],
     contenido: op => ({                             // op = {nombre:'Ana', datos:false}
       titulo:'Los números de', script:'Ana',        // Instrument Serif + Pinyon Script
       subtitulo:'',                                 // opcional
       alt:'Texto que describe la imagen',
       dibujar(ctx, x, y, ancho, alto, formato){}    // el centro; formato = 'historia' | 'publicacion'
     })
   }) */

export const COLOR = { noche:'#120A09', crema:'#F6F1E7', suave:'#CDBFAE', dorado:'#F2C97E' };
export const LETRA = { titulo:'"Instrument Serif", Georgia, serif', texto:'"Nunito Sans", system-ui, sans-serif', script:'"Pinyon Script", "Instrument Serif", cursive' };
const DIRECCION = 'cielo.nucleodigital.studio';
const FORMATOS = {
  historia:    { nombre:'Historia',    ancho:1080, alto:1920, arriba:190, abajo:210 },  // deja libre lo que tapan Instagram y WhatsApp
  publicacion: { nombre:'Publicación', ancho:1080, alto:1350, arriba:64,  abajo:64 },
};
const DEGRADADOS = {
  fuego:['#ff9a6a','#c9403a','#6d1f1f'], tierra:['#e9cf9e','#4f7a66','#163a35'], aire:['#f3e1b0','#8d9fd0','#4f5ea6'],
  agua:['#d3a8ee','#7f6fd6','#3d3ea6'], ascua:['#f0c27c','#b5603e','#3b1a14'],
};

/* ---------- Piezas de dibujo (también para quien dibuja el centro) ---------- */
/** Texto con espacio entre letras. x es el centro. */
export function textoEspaciado(ctx, txt, x, y, esp) {
  const ls = [...txt], anchos = ls.map(l => ctx.measureText(l).width);
  let cx = x - (anchos.reduce((a, b) => a + b, 0) + esp * (ls.length - 1)) / 2;
  const al = ctx.textAlign; ctx.textAlign = 'left';
  ls.forEach((l, i) => { ctx.fillText(l, cx, y); cx += anchos[i] + esp; });
  ctx.textAlign = al;
}
/** Pone la letra más grande que quepa en el ancho (de max hacia abajo) y devuelve su tamaño. */
export function letraQueQuepa(ctx, txt, familia, max, ancho, min = 24) {
  let t = max; ctx.font = `${t}px ${familia}`;
  const w = ctx.measureText(txt).width;
  if (w > ancho) { t = Math.max(min, Math.floor(t * ancho / w)); ctx.font = `${t}px ${familia}`; }
  return t;
}
export function rectRedondo(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/** Panel de color con el mismo degradado de la app. tono = fuego | tierra | aire | agua | ascua */
export function panel(ctx, x, y, w, h, tono, r = 14) {
  const g = ctx.createRadialGradient(x + w * .85, y, 0, x + w * .85, y, Math.hypot(w, h) * 1.05), c = DEGRADADOS[tono] || DEGRADADOS.ascua;
  g.addColorStop(0, c[0]); g.addColorStop(.45, c[1]); g.addColorStop(1, c[2]);
  rectRedondo(ctx, x, y, w, h, r); ctx.fillStyle = g; ctx.fill();
  const s = ctx.createLinearGradient(0, y, 0, y + h);
  s.addColorStop(0, 'rgba(0,0,0,.10)'); s.addColorStop(1, 'rgba(0,0,0,.38)'); ctx.fillStyle = s; ctx.fill();
}
/** Símbolo de la marca: estrella de cuatro puntas en dos órbitas. */
export function simbolo(ctx, cx, cy, lado, color = COLOR.dorado) {
  const e = lado / 120; ctx.save(); ctx.translate(cx - 60 * e, cy - 60 * e); ctx.scale(e, e);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(60, 60, 56, 0, 7); ctx.stroke();
  ctx.lineWidth = 2; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(60, 60, 40, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.fill(new Path2D('M60 20 C62.5 48 72 57.5 100 60 C72 62.5 62.5 72 60 100 C57.5 72 48 62.5 20 60 C48 57.5 57.5 48 60 20 Z'));
  ctx.fillStyle = COLOR.noche; ctx.beginPath(); ctx.arc(60, 60, 5, 0, 7); ctx.fill(); ctx.restore();
}
let grano = null;
function ponerGrano(ctx, w, h) {
  if (!grano) {
    grano = document.createElement('canvas'); grano.width = grano.height = 256;
    const g = grano.getContext('2d'), d = g.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  ctx.save(); ctx.globalAlpha = .13; ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(grano, 'repeat'); ctx.fillRect(0, 0, w, h); ctx.restore();
}

/* ---------- La tarjeta completa ---------- */
async function letrasListas() {
  if (!document.fonts) return;
  // La muestra con «ā» trae también el archivo de letras latinas extendidas
  await Promise.all([LETRA.titulo, LETRA.texto, LETRA.script, '700 ' + LETRA.texto].map(f => {
    const peso = f.startsWith('700 ') ? '700 ' : ''; return document.fonts.load(`${peso}40px ${f.replace('700 ', '')}`, 'Añā').catch(() => {});
  }));
}
/** Dibuja la tarjeta y devuelve el canvas. */
export async function dibujarTarjeta(contenido, formato = 'historia') {
  await letrasListas();
  const f = FORMATOS[formato], W = f.ancho, H = f.alto, cv = document.createElement('canvas');
  cv.width = W; cv.height = H; const ctx = cv.getContext('2d'), cx = W / 2;
  // Fondo: noche cálida con luz de vela y dos órbitas finas
  ctx.fillStyle = COLOR.noche; ctx.fillRect(0, 0, W, H);
  const luz = ctx.createRadialGradient(W * .3, H * .1, 0, W * .3, H * .1, H * .75);
  luz.addColorStop(0, '#5A2E1A'); luz.addColorStop(.5, '#2a1410'); luz.addColorStop(1, COLOR.noche);
  ctx.fillStyle = luz; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(242,201,126,.16)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W * .92, H * .06, 330, 0, 7); ctx.stroke();
  ctx.setLineDash([4, 10]); ctx.beginPath(); ctx.arc(W * .92, H * .06, 430, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  // Marca
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  let y = f.arriba;
  simbolo(ctx, cx, y + 34, 68); y += 112;
  ctx.fillStyle = COLOR.dorado; ctx.font = `700 22px ${LETRA.texto}`; textoEspaciado(ctx, 'NÚCLEO ASTROLÓGICO', cx, y, 6);
  // Título en dos partes: serif en mayúsculas y la palabra caligráfica
  y += formato === 'historia' ? 100 : 84;
  if (contenido.titulo) {
    ctx.fillStyle = COLOR.crema; letraQueQuepa(ctx, contenido.titulo.toUpperCase(), LETRA.titulo, 74, W - 160); ctx.fillText(contenido.titulo.toUpperCase(), cx, y);
  }
  if (contenido.script) {
    y += 108; ctx.fillStyle = COLOR.dorado; letraQueQuepa(ctx, contenido.script, LETRA.script, 128, W - 200, 48); ctx.fillText(contenido.script, cx, y);
  }
  y += 30;
  if (contenido.subtitulo) {
    y += contenido.script ? 58 : 34; ctx.fillStyle = COLOR.suave; letraQueQuepa(ctx, contenido.subtitulo, LETRA.texto, 30, W - 160, 20); ctx.fillText(contenido.subtitulo, cx, y); y += 10;
  }
  // Centro
  const m = 72, arriba = y + (formato === 'historia' ? 44 : 22), pie = H - f.abajo;
  ctx.save(); contenido.dibujar(ctx, m, arriba, W - 2 * m, pie - 70 - arriba, formato); ctx.restore();
  // Pie
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLOR.crema; ctx.font = `600 30px ${LETRA.texto}`; ctx.fillText(DIRECCION, cx, pie);
  ponerGrano(ctx, W, H);
  return cv;
}

/* ---------- Ventana con vista previa ---------- */
export function abrirTarjeta({ archivo, controles = [], contenido }) {
  const op = Object.fromEntries(controles.map(c => [c.id, c.valor]));
  let formato = 'historia', blob = null, url = '', vuelta = 0;
  const d = document.createElement('dialog'); d.className = 'tj'; d.setAttribute('aria-labelledby', 'tjTit');
  d.innerHTML = `<div class="tj-cab"><h2 id="tjTit">Tu tarjeta</h2><button type="button" class="tj-x" aria-label="Cerrar">×</button></div>
    <div class="seg" role="group" aria-label="Formato"></div>
    <div class="tj-vista"><img alt=""></div>
    <div class="tj-op"></div>
    <div class="tj-acc"><button type="button" class="btn tj-compartir" hidden disabled>Compartir</button><button type="button" class="btn tj-descargar" disabled>Descargar</button></div>
    <p class="tj-nota" role="status"></p>`;
  const q = s => d.querySelector(s), img = q('img'), nota = q('.tj-nota'), bC = q('.tj-compartir'), bD = q('.tj-descargar');
  const nombre = () => `${archivo}-${formato}.jpg`;
  const fichero = () => new File([blob], nombre(), { type:'image/jpeg' });

  // La imagen se prepara al dibujar, no al pulsar: Safari solo deja compartir justo después del toque.
  async function pintar() {
    const v = ++vuelta; bC.disabled = bD.disabled = true;
    try {
      const c = contenido({ ...op }), cv = await dibujarTarjeta(c, formato);
      const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92));
      if (v !== vuelta) return;            // ya hay un dibujo más nuevo
      if (!b) throw new Error('imagen');
      blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b);
      img.src = url; img.alt = c.alt || 'Vista previa de la tarjeta'; nota.textContent = '';
      let puede = false; try { puede = !!navigator.canShare && navigator.canShare({ files:[fichero()] }); } catch { /* no se puede */ }
      bC.hidden = !puede; bD.className = puede ? 'btn-ghost tj-descargar' : 'btn tj-descargar';
      bC.disabled = bD.disabled = false;
    } catch { if (v === vuelta) nota.textContent = 'No se pudo crear la imagen. Cierra la ventana e inténtalo otra vez.'; }
  }

  for (const [k, f] of Object.entries(FORMATOS)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = f.nombre; b.setAttribute('aria-pressed', k === formato);
    b.onclick = () => { formato = k; for (const o of q('.seg').children) o.setAttribute('aria-pressed', o === b); pintar(); };
    q('.seg').appendChild(b);
  }
  let espera = 0;
  for (const c of controles) {
    const l = document.createElement('label'), i = document.createElement('input'), t = document.createElement('span'); t.textContent = c.etiqueta;
    if (c.tipo === 'casilla') { l.className = 'tj-casilla'; i.type = 'checkbox'; i.checked = !!c.valor; l.append(i, t); i.onchange = () => { op[c.id] = i.checked; pintar(); }; }
    else { l.className = 'tj-texto'; i.type = 'text'; i.value = c.valor || ''; i.maxLength = c.max || 24; i.autocomplete = 'off'; l.append(t, i);
      i.oninput = () => { op[c.id] = i.value.trim(); clearTimeout(espera); espera = setTimeout(pintar, 250); bC.disabled = bD.disabled = true; }; }
    q('.tj-op').appendChild(l);
  }
  bC.onclick = async () => {
    try { await navigator.share({ files:[fichero()] }); }
    catch (e) { if (e.name !== 'AbortError') nota.textContent = 'No se pudo abrir el menú de compartir. Usa «Descargar».'; }
  };
  bD.onclick = () => {
    const a = document.createElement('a'); a.href = url; a.download = nombre(); document.body.appendChild(a); a.click(); a.remove();
    nota.textContent = 'Imagen descargada. Si no la ves, mantén pulsada la vista previa para guardarla.';
  };
  q('.tj-x').onclick = () => d.close();
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = () => { vuelta++; clearTimeout(espera); if (url) URL.revokeObjectURL(url); d.remove(); };
  document.body.appendChild(d); d.showModal(); pintar();
  return d;
}
