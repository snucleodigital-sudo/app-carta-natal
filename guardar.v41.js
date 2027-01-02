/* Guardar la carta: dibuja la rueda en un lienzo (para la tarjeta) y arma el PDF para imprimir.
   Todo se crea en el dispositivo; no se envía nada a ningún servidor. Sin librerías. */

const SER = '"Instrument Serif", Georgia, serif', SCR = '"Pinyon Script", cursive', TXT = '"Nunito Sans", sans-serif', GLI = '"Noto Sans Symbols", "Segoe UI Symbol", sans-serif';
const AZABACHE = '#120A09', TINTA = '#2A201C', GRIS = '#6E6158', BRONCE = '#8C5A2C', LINEA = '#E3DCCD';

/** Espera las letras de la app: un lienzo no las pide por su cuenta. */
export async function letrasListas() {
  const S = '☉☽☿♀♂♃♄♅♆♇♈♓☊⚷☌△□⚹';
  await Promise.all([`40px ${SER}`, `40px ${SCR}`, `400 20px ${TXT}`, `700 20px ${TXT}`].map(f => document.fonts.load(f, 'Añ')).concat(document.fonts.load(`40px ${GLI}`, S)).map(p => p.catch(() => {})));
}

/** Pasa la rueda (SVG de círculos, líneas y textos) a un lienzo. `colores` cambia colores, p. ej. para papel claro. */
export function pintarRueda(ctx, svg, x, y, tam, colores = {}) {
  const lado = svg.viewBox.baseVal.width, n = (e, a, d = 0) => { const v = parseFloat(e.getAttribute(a)); return Number.isNaN(v) ? d : v; };
  const col = c => colores[c] || c;
  ctx.save(); ctx.translate(x, y); ctx.scale(tam / lado, tam / lado);
  for (const e of svg.querySelectorAll('circle,line,text')) {
    const trazo = e.getAttribute('stroke'), relleno = e.getAttribute('fill');
    ctx.beginPath(); ctx.setLineDash([]);
    if (e.tagName === 'text') {
      const fam = (e.getAttribute('font-family') || '').startsWith('Noto') ? GLI : TXT;
      ctx.font = `${e.getAttribute('font-weight') || 400} ${n(e, 'font-size', 12)}px ${fam}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col(relleno);
      ctx.fillText(e.textContent, n(e, 'x'), n(e, 'y')); continue;
    }
    if (e.tagName === 'circle') ctx.arc(n(e, 'cx'), n(e, 'cy'), n(e, 'r'), 0, 2 * Math.PI);
    else { ctx.moveTo(n(e, 'x1'), n(e, 'y1')); ctx.lineTo(n(e, 'x2'), n(e, 'y2')); }
    if (relleno && relleno !== 'none') { ctx.fillStyle = col(relleno); ctx.fill(); }
    if (trazo && trazo !== 'none') {
      const g = e.getAttribute('stroke-dasharray'); if (g && g !== 'none') ctx.setLineDash(g.split(/[ ,]+/).map(Number));
      ctx.globalAlpha = n(e, 'stroke-opacity', 1); ctx.strokeStyle = col(trazo); ctx.lineWidth = n(e, 'stroke-width', 1); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

/** Texto en varias líneas centradas. Devuelve la y siguiente. */
export function parrafo(ctx, t, cx, y, ancho, alto) {
  let l = ''; for (const p of t.split(' ')) { if (l && ctx.measureText(`${l} ${p}`).width > ancho) { ctx.fillText(l, cx, y); y += alto; l = p; } else l = l ? `${l} ${p}` : p; }
  ctx.fillText(l, cx, y); return y + alto;
}
/** Centro de la tarjeta de una carta: la rueda y, debajo, Sol, Luna y Ascendente. */
export function centroCarta(d, T) {
  return (ctx, x, y, ancho, alto) => {
    const base = 170, tam = Math.min(ancho, alto - base), hueco = (alto - base - tam) / 2;
    pintarRueda(ctx, d.rueda, x + (ancho - tam) / 2, y + hueco, tam);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; const paso = ancho / d.triada.length, yy = y + hueco + tam + 50;
    d.triada.forEach(([k, s], i) => { const cx = x + paso * (i + .5); ctx.fillStyle = T.COLOR.suave; ctx.font = `600 28px ${T.LETRA.texto}`; ctx.fillText(k, cx, yy);
      ctx.fillStyle = T.COLOR.crema; T.letraQueQuepa(ctx, s, T.LETRA.titulo, 58, paso - 16); ctx.fillText(s, cx, yy + 62); });
  };
}
/** Centro de la tarjeta de la energía del día: dos frases y las palabras clave. */
export function centroEnergia(frases, claves, T) {
  return (ctx, x, y, ancho, alto) => {
    const cx = x + ancho / 2, pinta = (tam, real, y0) => { ctx.font = `${tam}px ${T.LETRA.titulo}`; let yy = y0; const c = real ? ctx : { measureText: t => ctx.measureText(t), fillText() {} };
      frases.forEach((f, i) => { yy = parrafo(c, f, cx, yy, ancho - 40, tam * 1.24) + (i < frases.length - 1 ? tam * .55 : 0); }); return yy - y0; };
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = T.COLOR.crema;
    let tam = 68; while (tam > 34 && pinta(tam, false, 0) + 90 > alto) tam -= 2;
    const h = pinta(tam, false, 0) + 90, y0 = y + (alto - h) / 2 + tam; pinta(tam, true, y0);
    ctx.fillStyle = T.COLOR.dorado; T.letraQueQuepa(ctx, claves.join('  ·  '), T.LETRA.texto, 34, ancho); ctx.fillText(claves.join('  ·  '), cx, y0 + h - 50);
  };
}

/** Centro de la tarjeta de un evento de «Lo que viene». e: { glifo, dia, evento, frase, claves } */
export function centroEvento(e, T) {
  return (ctx, x, y, ancho, alto) => {
    const cx = x + ancho / 2, linea = t => t * 1.24;
    ctx.textAlign = 'center';
    const lineas = (t, fuente, w) => { ctx.font = fuente; let n = 1, l = ''; for (const p of t.split(' ')) { if (l && ctx.measureText(`${l} ${p}`).width > w) { n++; l = p; } else l = l ? `${l} ${p}` : p; } return n; };
    // Baja la letra hasta que quepa todo
    let k = 1, h = 0, nE = 0, nF = 0;
    for (; k > .55; k -= .05) { nE = lineas(e.evento, `${92 * k}px ${T.LETRA.titulo}`, ancho); nF = e.frase ? lineas(e.frase, `${50 * k}px ${T.LETRA.titulo}`, ancho - 60) : 0;
      h = 190 * k + 70 * k + nE * linea(92 * k) * .84 + (nF ? 50 * k + nF * linea(50 * k) : 0) + (e.claves.length ? 80 * k : 0); if (h <= alto) break; }
    let yy = y + Math.max(0, (alto - h) / 2);
    const r = 78 * k; ctx.strokeStyle = T.COLOR.dorado; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, yy + r, r, 0, 7); ctx.stroke();
    ctx.fillStyle = T.COLOR.dorado; ctx.textBaseline = 'middle'; ctx.font = `${84 * k}px ${GLI}`; ctx.fillText(e.glifo, cx, yy + r + 4 * k); ctx.textBaseline = 'alphabetic';
    yy += 190 * k + 34 * k; ctx.font = `700 ${36 * k}px ${T.LETRA.texto}`; ctx.fillText(e.dia, cx, yy);
    yy += 36 * k + 70 * k; ctx.fillStyle = T.COLOR.crema; ctx.font = `${92 * k}px ${T.LETRA.titulo}`; yy = parrafo(ctx, e.evento, cx, yy, ancho, linea(92 * k) * .84);
    if (e.frase) { yy += 10 * k; ctx.fillStyle = T.COLOR.suave; ctx.font = `${50 * k}px ${T.LETRA.titulo}`; yy = parrafo(ctx, e.frase, cx, yy, ancho - 60, linea(50 * k)); }
    if (e.claves.length) { ctx.fillStyle = T.COLOR.dorado; T.letraQueQuepa(ctx, e.claves.join('  ·  '), T.LETRA.texto, 32 * k, ancho, 20); ctx.fillText(e.claves.join('  ·  '), cx, yy + 34 * k); }
  };
}

/** Ventana del PDF. datos(conDatos) devuelve lo que pide pdfCarta. */
export function abrirPDF({ archivo, casilla, datos }) {
  const d = document.createElement('dialog'); d.className = 'tj'; d.setAttribute('aria-labelledby', 'pdfTit');
  d.innerHTML = `<div class="tj-cab"><h2 id="pdfTit">Tu carta en PDF</h2><button type="button" class="tj-x" aria-label="Cerrar">×</button></div>
    <p class="tj-nota">Dos páginas tamaño carta: la rueda, los planetas, las casas y los aspectos.</p>
    <div class="tj-op"><label class="tj-casilla"><input type="checkbox"><span></span></label></div>
    <div class="tj-acc"><button type="button" class="btn tj-compartir" hidden disabled>Compartir</button><button type="button" class="btn tj-descargar" disabled>Descargar</button></div>
    <p class="tj-nota" role="status"></p>`;
  const q = s => d.querySelector(s), nota = q('[role=status]'), bC = q('.tj-compartir'), bD = q('.tj-descargar'), ch = q('input');
  q('label span').textContent = casilla; let f = null, url = '', vuelta = 0;
  // Se prepara al abrir: Safari solo deja compartir justo después del toque
  async function crear() {
    const v = ++vuelta; bC.disabled = bD.disabled = true; nota.textContent = 'Preparando el PDF…';
    try { const b = await pdfCarta(datos(ch.checked)); if (v !== vuelta) return;
      f = new File([b], `${archivo}.pdf`, { type: 'application/pdf' }); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f);
      let puede = false; try { puede = !!navigator.canShare && navigator.canShare({ files: [f] }); } catch { /* no se puede */ }
      bC.hidden = !puede; bD.className = puede ? 'btn-ghost tj-descargar' : 'btn tj-descargar'; bC.disabled = bD.disabled = false; nota.textContent = '';
    } catch { if (v === vuelta) nota.textContent = 'No se pudo crear el PDF. Cierra la ventana e inténtalo otra vez.'; }
  }
  ch.onchange = crear;
  bC.onclick = async () => { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') nota.textContent = 'No se pudo abrir el menú de compartir. Usa «Descargar».'; } };
  bD.onclick = () => { const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); nota.textContent = 'PDF descargado.'; };
  q('.tj-x').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = () => { vuelta++; if (url) URL.revokeObjectURL(url); d.remove(); };
  document.body.appendChild(d); d.showModal(); crear(); return d;
}

/* ===== PDF: tamaño carta, dos páginas ===== */
const W = 1700, H = 2200, M = 130; // 200 puntos por pulgada
// Colores de la rueda sobre papel claro
export const PAPEL = { '#E2BC77': BRONCE, '#F6F1E7': TINTA, 'rgba(245,239,230,.55)': GRIS, '#93B5A6': '#3F7A63', '#E38B6C': '#B0492A' };

function pagina(pie) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.strokeStyle = BRONCE; c.lineWidth = 2; c.strokeRect(60, 60, W - 120, H - 120);
  texto(c, 'Núcleo Astrológico', M, H - 105, `34px ${SER}`, TINTA); texto(c, pie, W - M, H - 105, `24px ${TXT}`, GRIS, 'right');
  return [cv, c];
}
function texto(c, t, x, y, fuente, color, al = 'left', max) {
  c.font = fuente; c.fillStyle = color; c.textAlign = al; c.textBaseline = 'alphabetic';
  // Si no cabe, reduce la letra en vez de aplastarla
  if (max) { const w = c.measureText(t).width; if (w > max) c.font = fuente.replace(/([\d.]+)px/, (_, p) => `${Math.floor(p * max / w)}px`); }
  c.fillText(t, x, y);
}
function tabla(c, titulo, x, y, ancho, filas, cols, alto) {
  texto(c, titulo, x, y, `46px ${SER}`, BRONCE); y += 26;
  for (const f of filas) {
    c.strokeStyle = LINEA; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + ancho, y); c.stroke();
    cols.forEach((k, i) => { if (f[i]) texto(c, f[i], x + k.x, y + alto * .68, k.g ? `34px ${GLI}` : `${k.b ? 700 : 400} 26px ${TXT}`, k.g ? BRONCE : k.s ? GRIS : TINTA, 'left', k.w); });
    y += alto;
  }
  return y;
}

/** d: { titulo, lineas[], triada[[nombre,signo,grado]], rueda (svg), nota?, planetas[[glifo,nombre,signo,detalle]], casas[[nombre,signo y grado]], aspectos[[glifo,texto,orbe]], pie } */
export async function pdfCarta(d) {
  await letrasListas();
  const [p1, a] = pagina(d.pie);
  texto(a, d.titulo, W / 2, 235, `104px ${SER}`, TINTA, 'center', W - 2 * M);
  d.lineas.forEach((l, i) => texto(a, l, W / 2, 300 + i * 42, `30px ${TXT}`, GRIS, 'center', W - 2 * M));
  pintarRueda(a, d.rueda, 170, 390, 1360, PAPEL);
  const paso = (W - 2 * M) / d.triada.length;
  d.triada.forEach(([k, s, g], i) => { const x = M + paso * (i + .5); texto(a, k, x, 1840, `700 28px ${TXT}`, BRONCE, 'center'); texto(a, s, x, 1910, `66px ${SER}`, TINTA, 'center', paso - 20); texto(a, g, x, 1956, `28px ${TXT}`, GRIS, 'center'); });
  const [p2, b] = pagina(d.pie), izq = 800, dx = M + izq + 70, der = W - M - dx;
  let y = tabla(b, 'Planetas', M, 190, izq, d.planetas, [{ x: 0, g: 1 }, { x: 62, b: 1, w: 200 }, { x: 270, w: 260 }, { x: 540, s: 1, w: 260 }], 54);
  if (d.casas.length) y = tabla(b, 'Casas', M, y + 80, izq, d.casas.slice(0, 6).map((f, i) => [...f, ...(d.casas[i + 6] || [])]), [{ x: 0, b: 1, w: 110 }, { x: 120, w: 270 }, { x: 410, b: 1, w: 110 }, { x: 530, w: 270 }], 54);
  if (d.nota) texto(b, d.nota, M, y + 60, `24px ${TXT}`, GRIS, 'left', izq);
  // Aspectos: los más exactos primero, hasta llenar la columna
  const alto = 48, caben = Math.floor((H - 330 - 190) / alto);
  tabla(b, d.aspectos.length > caben ? `Aspectos (los ${caben} más exactos)` : 'Aspectos', dx, 190, der, d.aspectos.slice(0, caben), [{ x: 0, g: 1 }, { x: 56, w: der - 150 }, { x: der - 84, s: 1, w: 84 }], alto);
  return hacerPDF([p1, p2]);
}

/** PDF mínimo: una imagen JPEG por página, tamaño carta (612 × 792 pt). */
export async function hacerPDF(lienzos) {
  const enc = new TextEncoder(), partes = [], pos = []; let largo = 0;
  const pon = x => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); largo += b.length; };
  const obj = (n, f) => { pos[n] = largo; pon(`${n} 0 obj\n`); f(); pon('\nendobj\n'); };
  pon('%PDF-1.4\n'); pon(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, () => pon('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => pon(`<</Type/Pages/Count ${lienzos.length}/Kids[${lienzos.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  for (const [i, cv] of lienzos.entries()) {
    const n = 3 + i * 3, jpg = new Uint8Array(await (await new Promise((r, no) => cv.toBlob(b => b ? r(b) : no(new Error('No se pudo crear la página')), 'image/jpeg', .9))).arrayBuffer());
    const s = 'q 612 0 0 792 0 0 cm /I Do Q';
    obj(n, () => pon(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    obj(n + 1, () => { pon(`<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); pon(jpg); pon('\nendstream'); });
    obj(n + 2, () => pon(`<</Length ${s.length}>>\nstream\n${s}\nendstream`));
  }
  const total = 3 + lienzos.length * 3, x = largo;
  pon(`xref\n0 ${total}\n0000000000 65535 f \n` + Array.from({ length: total - 1 }, (_, i) => `${String(pos[i + 1]).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(partes, { type: 'application/pdf' });
}
