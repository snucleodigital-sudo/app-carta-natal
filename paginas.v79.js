/* ===== Pestañas y deslizar entre páginas =====
   Hoy · Carta astral · Numerología · Kin maya · Diario · Tarot. Se cambia tocando la pestaña o deslizando el dedo.
   Hoy y Carta astral viven en index.html; Diario y Tarot, en diario.html; Numerología, en numerologia.html; Kin maya, en kin.html.
   Las pestañas son enlaces normales escritos en cada página: si esto falla, siguen funcionando.
   Al cambiar este archivo, cambia su nombre en todas las páginas y en sw.js. */
const PAGINAS = [
  { id: 'hoy', url: './', titulo: 'Hoy', script: '' },
  { id: 'carta', url: './#carta', titulo: 'Carta', script: 'astral' },
  { id: 'numerologia', url: './numerologia.html', titulo: 'Tus', script: 'números' },
  { id: 'kin', url: './kin.html', titulo: 'Kin', script: 'maya' },
  { id: 'diario', url: './diario.html', titulo: 'Mi diario', script: 'de tarot' },
  { id: 'tarot', url: './diario.html#tarot', titulo: 'Tarot', script: '' },
];
const K = 'nucleo.paso';   // de qué pestaña se viene, para que la página nueva entre por el lado correcto
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const indice = id => PAGINAS.findIndex(p => p.id === id);

/** propias: { id: función que la muestra } de las páginas que viven en este documento. La primera es la de entrada.
    Devuelve { ir(id), actual() }. */
export function iniciarPaginas(propias) {
  const ids = Object.keys(propias), caja = document.getElementById('pagina'), barra = document.getElementById('pestanas');
  const enlaces = PAGINAS.map(p => barra.querySelector(`[data-p="${p.id}"]`)), raya = barra.querySelector('.pes-raya');
  const deUrl = () => { const h = location.hash.slice(1); return ids.includes(h) ? h : ids[0]; };
  let actual = deUrl(), ocupado = false;

  /* ---------- Barra ---------- */
  const lugar = i => ({ x: enlaces[i].offsetLeft, w: enlaces[i].offsetWidth });
  function ponerRaya(i, hacia = i, parte = 0, anima = true) {
    const a = lugar(i), b = lugar(hacia), m = (u, v) => u + (v - u) * parte;
    raya.style.transition = anima && !quieto() ? '' : 'none';
    raya.style.width = m(a.w, b.w) + 'px'; raya.style.transform = `translateX(${m(a.x, b.x)}px)`;
  }
  function marcar(anima = true) {
    enlaces.forEach((a, i) => { if (PAGINAS[i].id === actual) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const i = indice(actual), { x, w } = lugar(i);
    barra.scrollTo({ left: x + w / 2 - barra.clientWidth / 2, behavior: anima && !quieto() ? 'smooth' : 'auto' });
    ponerRaya(i, i, 0, anima);
  }
  // Cada página empieza bajo las pestañas: si la cabecera ya no se veía, sigue sin verse
  const cabecera = () => barra.offsetTop > 0 && barra.previousElementSibling ? barra.previousElementSibling.offsetTop + barra.previousElementSibling.offsetHeight : 0;
  const arriba = () => { if (scrollY > cabecera()) scrollTo(0, cabecera()); };

  /* ---------- Movimiento ---------- */
  const vecina = document.createElement('div'); vecina.className = 'pag-vecina'; vecina.setAttribute('aria-hidden', 'true'); vecina.hidden = true; document.body.appendChild(vecina);
  function asomar(p, dx, dir) {
    if (vecina.dataset.p !== p.id) { vecina.dataset.p = p.id; vecina.textContent = p.titulo; if (p.script) { const s = document.createElement('span'); s.className = 'script'; s.textContent = p.script; vecina.append(' ', s); } }
    vecina.hidden = false; vecina.style.top = Math.max(0, barra.getBoundingClientRect().bottom) + 'px';
    vecina.style.transform = `translateX(${dir * innerWidth + dx}px)`;
  }
  function soltar() { caja.style.transition = caja.style.transform = ''; vecina.hidden = true; vecina.style.transition = vecina.style.transform = ''; }
  function entrar(dir) {
    if (quieto() || !dir) return;
    caja.classList.remove('entra-der', 'entra-izq'); void caja.offsetWidth;
    caja.classList.add(dir > 0 ? 'entra-der' : 'entra-izq');
  }
  caja.addEventListener('animationend', e => { if (e.target === caja) caja.classList.remove('entra-der', 'entra-izq'); });

  function poner(id, dir) { actual = id; propias[id](); soltar(); arriba(); marcar(); entrar(dir); }

  async function ir(id) {
    if (ocupado || id === actual) { if (id === actual) arriba(); return; }
    const p = PAGINAS[indice(id)], dir = Math.sign(indice(id) - indice(actual)), aqui = ids.includes(id);
    ocupado = true;
    if (!quieto()) {
      const t = 'transform .17s ease-out'; asomar(p, new DOMMatrix(getComputedStyle(caja).transform).m41, dir); void vecina.offsetWidth;
      caja.style.transition = vecina.style.transition = t; ponerRaya(indice(id));
      caja.style.transform = `translateX(${-dir * innerWidth}px)`; vecina.style.transform = 'translateX(0)';
      await new Promise(r => setTimeout(r, 170));
    }
    if (aqui) {
      history.pushState(null, '', id === ids[0] ? location.pathname + location.search : '#' + id);
      ocupado = false; poner(id, dir); return;
    }
    try { sessionStorage.setItem(K, JSON.stringify({ de: actual, dir, plegada: scrollY >= cabecera() && cabecera() > 0 })); } catch { /* sin guardado: entra sin animación */ }
    location.href = p.url;
    setTimeout(() => { ocupado = false; soltar(); marcar(); }, 6000);   // si la página no llegó a abrirse
  }

  barra.addEventListener('click', e => {
    const a = e.target.closest('a[data-p]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); ir(a.dataset.p);
  });
  // Atrás y adelante del navegador. El regreso del correo de acceso (#access_token=…) no es una pestaña y no se toca.
  addEventListener('popstate', () => { const n = deUrl(); if (n !== actual) poner(n, Math.sign(indice(n) - indice(actual))); });
  addEventListener('pageshow', e => { if (e.persisted) { ocupado = false; soltar(); marcar(false); propias[actual](); } });
  addEventListener('resize', () => marcar(false));

  /* ---------- Deslizar con el dedo ---------- */
  // Donde el dedo ya sirve para otra cosa no se cambia de página: la casilla en la que se escribe, tablas anchas y filas que se deslizan
  const ajeno = n => { for (; n && n !== caja; n = n.parentElement) { if (n === document.activeElement && n.matches('input,textarea,select') || n.matches('.sugg,.menu-cartas')) return true; if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; } return false; };
  let g = null;
  caja.addEventListener('touchstart', e => {
    const t = e.touches[0]; g = null;
    // Los bordes son del sistema (gesto de «atrás»)
    if (ocupado || e.touches.length > 1 || t.clientX < 22 || t.clientX > innerWidth - 22 || (window.visualViewport?.scale || 1) > 1.05 || ajeno(e.target)) return;
    g = { x: t.clientX, y: t.clientY, t: e.timeStamp, dx: 0, fijo: false };
  }, { passive: true });
  caja.addEventListener('touchmove', e => {
    if (!g) return; if (e.touches.length > 1) { cancelar(); return; }
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.fijo) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.4) { g = null; return; }
      g.fijo = true; caja.classList.remove('entra-der', 'entra-izq'); caja.style.transition = 'none';
    }
    if (e.cancelable) e.preventDefault();
    const i = indice(actual), dir = dx < 0 ? 1 : -1, p = PAGINAS[i + dir];
    g.dx = p ? dx : dx * .22; g.p = p; g.v = dx / Math.max(1, e.timeStamp - g.t);
    caja.style.transform = `translateX(${g.dx}px)`; vecina.style.transition = 'none';
    if (p) { asomar(p, dx, dir); ponerRaya(i, i + dir, Math.min(1, Math.abs(dx) / innerWidth), false); } else { vecina.hidden = true; ponerRaya(i, i, 0, false); }
  }, { passive: false });
  function cancelar() {
    if (!g?.fijo) { g = null; return; }
    const { p, dx } = g; g = null; if (quieto()) { soltar(); marcar(); return; }
    caja.style.transition = vecina.style.transition = 'transform .2s ease-out'; caja.style.transform = 'translateX(0)';
    if (p) vecina.style.transform = `translateX(${dx < 0 ? innerWidth : -innerWidth}px)`;
    marcar(); ocupado = true; setTimeout(() => { ocupado = false; soltar(); }, 200);
  }
  caja.addEventListener('touchend', () => {
    if (!g?.fijo) { g = null; return; }
    if (g.p && (Math.abs(g.dx) > innerWidth * .28 || Math.abs(g.v) > .4 && Math.abs(g.dx) > 40)) { const id = g.p.id; g = null; ir(id); } else cancelar();
  });
  caja.addEventListener('touchcancel', cancelar);

  /* ---------- Entrada ---------- */
  let paso = null; try { paso = JSON.parse(sessionStorage.getItem(K)); sessionStorage.removeItem(K); } catch { /* nada */ }
  propias[actual]();
  if (paso && enlaces[indice(paso.de)]) { ponerRaya(indice(paso.de), indice(paso.de), 0, false); void raya.offsetWidth; if (paso.plegada) scrollTo(0, cabecera()); marcar(); entrar(paso.dir); }
  else marcar(false);
  document.fonts?.ready.then(() => marcar(false));
  return { ir, actual: () => actual };
}
