/* ===== Compartir una lectura =====
   Cualquier texto de la enciclopedia, numerología o el diario como tarjeta: el título, la versión breve (gratis)
   y sus palabras clave. El texto Pro nunca va en la imagen.
   Al cambiar este archivo, cambia su nombre donde se importa y en sw.js. */
import { abrirTarjeta, letraQueQuepa, COLOR, LETRA } from './tarjeta.v40.js';
import { parrafo, letrasListas } from './guardar.v41.js';
import { cartaDe, svgCarta } from './baraja.v43.js';

const ICONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1"/></svg>';
const archivo = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lectura';

/** Separa el texto breve en frase y palabras clave. */
export function partesTexto(g) {
  const frase = [], claves = [];
  for (const l of g.split('\n')) { const m = l.match(/^\s*Palabras clave:\s*(.+)$/i); if (m) claves.push(...m[1].replace(/\.\s*$/, '').split(/\s*,\s*/)); else if (l.trim()) frase.push(l.trim()); }
  return { frase: frase.join(' '), claves };
}
const contarLineas = (ctx, t, w) => { let n = 1, l = ''; for (const p of t.split(' ')) { if (l && ctx.measureText(`${l} ${p}`).width > w) { n++; l = p; } else l = l ? `${l} ${p}` : p; } return n; };

/** Reparte las palabras clave en renglones, sin dejar el punto separador al final. */
function renglones(ctx, claves, w) {
  const ls = []; for (const c of claves) { const u = ls.at(-1), j = `${u}  ·  ${c}`; if (u && ctx.measureText(j).width <= w) ls[ls.length - 1] = j; else ls.push(c); }
  return ls;
}
/** Abre la tarjeta de una lectura. l = { encabezado:['En el','cielo'], titulo, texto } */
export async function compartirLectura({ encabezado, titulo, texto }) {
  const { frase, claves } = partesTexto(texto);
  await letrasListas();
  abrirTarjeta({ archivo: archivo(titulo), contenido: () => ({
    titulo: encabezado[0], script: encabezado[1], alt: `${titulo}. ${frase}`,
    dibujar(ctx, x, y, ancho, alto) {
      const cx = x + ancho / 2; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      // Baja la letra hasta que quepan el título, la frase y las palabras clave
      let k = 1, h = 0, nT = 0, nF = 0, nC = 0; const T = 98, F = 58, C = 32, aT = T * 1.04, aF = F * 1.26, aC = C * 1.6;
      for (; k > .4; k -= .04) {
        ctx.font = `${T * k}px ${LETRA.titulo}`; nT = contarLineas(ctx, titulo, ancho); ctx.font = `${F * k}px ${LETRA.titulo}`; nF = contarLineas(ctx, frase, ancho - 40);
        ctx.font = `${C * k}px ${LETRA.texto}`; nC = renglones(ctx, claves, ancho - 60).length;
        h = (nT * aT + 90 + nF * aF + (nC ? 40 + nC * aC : 0)) * k; if (h <= alto) break;
      }
      let yy = y + Math.max(0, (alto - h) / 2) + T * .8 * k;
      ctx.fillStyle = COLOR.crema; ctx.font = `${T * k}px ${LETRA.titulo}`; yy = parrafo(ctx, titulo, cx, yy, ancho, aT * k);
      // Filete con la estrella de la marca
      const fy = yy - T * .45 * k; ctx.strokeStyle = ctx.fillStyle = COLOR.dorado; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - 130, fy); ctx.lineTo(cx - 26, fy); ctx.moveTo(cx + 26, fy); ctx.lineTo(cx + 130, fy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, fy - 15); ctx.quadraticCurveTo(cx + 2, fy - 2, cx + 15, fy); ctx.quadraticCurveTo(cx + 2, fy + 2, cx, fy + 15); ctx.quadraticCurveTo(cx - 2, fy + 2, cx - 15, fy); ctx.quadraticCurveTo(cx - 2, fy - 2, cx, fy - 15); ctx.fill();
      yy = fy + (46 + F * .85) * k; ctx.fillStyle = COLOR.suave; ctx.font = `${F * k}px ${LETRA.titulo}`; yy = parrafo(ctx, frase, cx, yy, ancho - 40, aF * k);
      ctx.fillStyle = COLOR.dorado; ctx.font = `${C * k}px ${LETRA.texto}`; renglones(ctx, claves, ancho - 60).forEach((l, i) => ctx.fillText(l, cx, yy + (14 + i * aC) * k));
    },
  }) });
}

/** Botón «Compartir» para una lectura. Sin texto breve no hay nada que compartir: devuelve null. */
export function botonCompartir(l, clase = 'comp-lec') {
  if (!l.texto) return null;
  const b = document.createElement('button'); b.type = 'button'; b.className = clase; b.innerHTML = `${ICONO}<span>Compartir</span>`;
  b.setAttribute('aria-label', `Compartir: ${l.titulo}`); b.onclick = () => compartirLectura(l); return b;
}

/* ---------- Tiradas del diario ---------- */
/** SVG de una carta como imagen y, aparte, sus letreros: dentro de una imagen no se cargan las letras de la marca. */
export async function cartaEnLienzo(id) {
  const tmp = document.createElement('div'); tmp.innerHTML = svgCarta(id); const svg = tmp.firstChild;
  const letreros = [...svg.querySelectorAll('text')].map(t => ({ x: +t.getAttribute('x'), y: +t.getAttribute('y'), tam: +t.getAttribute('font-size'), s: t.textContent }));
  svg.querySelectorAll('text').forEach(t => t.remove()); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', 800); svg.setAttribute('height', 1320);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await img.decode().catch(() => {});
  /** Pinta la carta con su esquina en x0, y0 y ese ancho (alto = ancho × 1.65). */
  return (ctx, x0, y0, cw, inv) => {
    const ch = cw * 1.65, e = cw / 200; ctx.save(); ctx.textAlign = 'center';
    if (inv) { ctx.translate(x0 + cw / 2, y0 + ch / 2); ctx.rotate(Math.PI); ctx.translate(-x0 - cw / 2, -y0 - ch / 2); }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = cw / 9; ctx.shadowOffsetY = cw / 25; ctx.drawImage(img, x0, y0, cw, ch); ctx.restore();
    ctx.fillStyle = COLOR.dorado; for (const t of letreros) { ctx.font = `${t.tam * e}px ${LETRA.titulo}`; ctx.fillText(t.s, x0 + t.x * e, y0 + t.y * e); }
    ctx.restore();
  };
}
/** Tarjeta de una tirada: las cartas y sus posiciones. La pregunta solo si se marca; lo que la persona escribió, nunca. */
export async function compartirTirada({ cartas, preg, fecha }) {
  const ks = cartas.filter(k => k.id), pinta = await Promise.all(ks.map(k => cartaEnLienzo(k.id)));
  const nombre = k => cartaDe(k.id).nombre + (k.inv ? ' (invertida)' : '');
  abrirTarjeta({ archivo: 'mi-tirada', controles: preg ? [{ id: 'preg', tipo: 'casilla', etiqueta: 'Mostrar mi pregunta', valor: false }] : [],
    contenido: op => ({ titulo: 'Mi tirada', script: 'de tarot', subtitulo: fecha, alt: `Tirada de tarot: ${ks.map(nombre).join(', ')}`,
      dibujar(ctx, x, y, ancho, alto) {
        ctx.textAlign = 'center'; const cx = x + ancho / 2; let hp = 0, tam = 50;
        if (op.preg) { let n; do { tam -= 2; ctx.font = `${tam}px ${LETRA.titulo}`; n = contarLineas(ctx, preg, ancho - 40); } while (tam > 26 && n * tam * 1.24 > alto * .25); hp = n * tam * 1.24 + 40; }
        const pie = ks.some(k => k.lugar) ? 58 : 0, libre = alto - hp, sep = 26;
        // Las columnas que dejan las cartas más grandes
        let cols = 1, cw = 0; for (let c = 1; c <= ks.length; c++) { const f = Math.ceil(ks.length / c), w = Math.min((ancho - sep * (c - 1)) / c, ((libre - sep * (f - 1)) / f - pie) / 1.65, 560); if (w > cw) { cw = w; cols = c; } }
        const filas = Math.ceil(ks.length / cols), hc = cw * 1.65 + pie, total = hp + filas * hc + (filas - 1) * sep; let y0 = y + (alto - total) / 2;
        if (op.preg) { ctx.fillStyle = COLOR.crema; ctx.font = `${tam}px ${LETRA.titulo}`; parrafo(ctx, preg, cx, y0 + tam * .8, ancho - 40, tam * 1.24); y0 += hp; }
        ks.forEach((k, i) => { const f = Math.floor(i / cols), enFila = Math.min(cols, ks.length - f * cols), x0 = cx - (enFila * cw + (enFila - 1) * sep) / 2 + (i % cols) * (cw + sep), yy = y0 + f * (hc + sep);
          pinta[i](ctx, x0, yy, cw, k.inv); if (k.lugar) { ctx.fillStyle = COLOR.suave; letraQueQuepa(ctx, k.lugar, LETRA.texto, 30, cw, 14); ctx.fillText(k.lugar, x0 + cw / 2, yy + cw * 1.65 + 42); } });
      } }) });
}
