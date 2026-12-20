/* ===== Cuentas y versión Pro (Supabase + Mercado Pago) =====
   Con CUENTAS.activa = false la app funciona como antes: sin cuentas y todos como Pro
   (regla actual mientras no haya pagos). Con true: inicio de sesión por correo,
   cartas guardadas en la nube y Pro solo para quien tiene la suscripción activa. */
export const CUENTAS = {
  activa: true,
  url: 'https://bodwcqgqqiuprrlxlxbb.supabase.co',
  clave: 'sb_publishable_eZeqB9jdPuPWMR6i7KIQZw_Bk51mswJ', // clave pública: se puede ver en el navegador
  precios: { mensual: 79, anual: 599 },                     // MXN; los que se cobran de verdad están en el servidor
};

const K_PLAN = 'nucleo.plan', K_PERF = 'nucleo.perfiles';
const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/** Plan con el que arranca la página: se decide antes de pintar nada. */
export function planInicial() {
  if (!CUENTAS.activa) return 'pro';
  return leer(K_PLAN, 'gratis') === 'pro' ? 'pro' : 'gratis';
}

let sb = null, usuario = null, alCambiar = () => {};

function cargarSupabase() {
  if (window.supabase) return Promise.resolve(window.supabase);
  return new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = './lib/supabase/supabase.js';
    s.onload = () => ok(window.supabase); s.onerror = mal;
    document.head.appendChild(s);
  });
}

/* ---------- Cartas en la nube ---------- */
async function sincronizarCartas() {
  if (!sb || !usuario) return;
  const { data, error } = await sb.from('cartas').select('id,datos');
  if (error) { console.warn('cartas', error); return; }
  const nube = new Map(data.map(r => [r.id, r.datos]));
  const locales = leer(K_PERF, []);
  // Las del teléfono que aún no están en la nube se suben (si el límite lo permite).
  for (const p of locales) if (!nube.has(p.id)) {
    const { error: e } = await sb.from('cartas').insert({ user_id: usuario.id, id: p.id, datos: p });
    if (!e) nube.set(p.id, p);
  }
  const juntas = [...nube.values()];
  escribir(K_PERF, juntas);
  alCambiar('perfiles');
}

/** Guarda una carta nueva también en la nube. Devuelve un mensaje de error o ''. */
export async function subirCarta(p) {
  if (!sb || !usuario) return '';
  const { error } = await sb.from('cartas').insert({ user_id: usuario.id, id: p.id, datos: p });
  if (error) return /LIMITE_GRATIS/.test(error.message) ? 'limite' : 'No se pudo guardar en tu cuenta; quedó en este teléfono.';
  return '';
}
export async function borrarCarta(id) {
  if (!sb || !usuario) return;
  await sb.from('cartas').delete().eq('id', id);
}

/* ---------- Estado Pro ---------- */
async function revisarPlan() {
  let pro = false;
  if (sb && usuario) {
    const { data, error } = await sb.rpc('es_pro');
    if (!error) pro = !!data;
  }
  const antes = planInicial(), ahora = pro ? 'pro' : 'gratis';
  escribir(K_PLAN, ahora);
  if (antes !== ahora) alCambiar('plan');
}

async function hacersePro(plan) {
  const nota = document.getElementById('cuentaNota');
  nota.textContent = 'Abriendo Mercado Pago…';
  const volver = location.origin + location.pathname + '?pago=vuelta';
  const { data, error } = await sb.functions.invoke('crear-suscripcion', { body: { plan, volver } });
  if (error || !data?.url) { nota.textContent = 'No se pudo abrir el pago. Inténtalo de nuevo en un momento.'; console.warn(error, data); return; }
  location.href = data.url;
}

/* ---------- Ventana de cuenta ---------- */
function crearVentana() {
  const d = document.createElement('dialog');
  d.id = 'cuentaDlg'; d.className = 'card cuenta';
  d.setAttribute('aria-labelledby', 'cuentaTit');
  d.innerHTML = `
    <form method="dialog" class="cuenta-cerrar"><button class="x" aria-label="Cerrar">×</button></form>
    <h2 id="cuentaTit">Tu cuenta</h2>
    <div id="cuentaFuera">
      <p class="hint">Entra con tu correo para guardar tus cartas en la nube y usar Pro en cualquier dispositivo. Te enviaremos un enlace y un código.</p>
      <label for="cuentaCorreo">Correo</label>
      <input id="cuentaCorreo" type="email" autocomplete="email" inputmode="email" required>
      <button class="btn" id="cuentaEnviar" type="button">Enviarme el enlace</button>
      <div id="cuentaCodigoBox" hidden>
        <label for="cuentaCodigo">O escribe el código del correo</label>
        <input id="cuentaCodigo" inputmode="numeric" autocomplete="one-time-code" maxlength="8">
        <button class="btn-ghost" id="cuentaVerificar" type="button">Entrar con el código</button>
      </div>
    </div>
    <div id="cuentaDentro" hidden>
      <p><b id="cuentaEmail"></b><br><span class="hint" id="cuentaPlan"></span></p>
      <div id="cuentaPro">
        <p class="hint">Pro: cartas ilimitadas, textos extendidos de la enciclopedia y el clima de cualquier día.</p>
        <div class="cuenta-planes">
          <button class="btn" type="button" data-plan="mensual">${CUENTAS.precios.mensual} MXN al mes</button>
          <button class="btn-ghost" type="button" data-plan="anual">${CUENTAS.precios.anual} MXN al año</button>
        </div>
        <p class="hint">El pago se hace en Mercado Pago. Puedes cancelar cuando quieras.</p>
      </div>
      <button class="btn-ghost" id="cuentaSalir" type="button">Cerrar sesión</button>
    </div>
    <p class="hint" id="cuentaNota" role="status"></p>`;
  document.body.appendChild(d);
  const $ = id => document.getElementById(id);
  let correo = '';
  $('cuentaEnviar').onclick = async () => {
    correo = $('cuentaCorreo').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { $('cuentaNota').textContent = 'Escribe un correo válido.'; return; }
    $('cuentaEnviar').disabled = true; $('cuentaNota').textContent = 'Enviando…';
    const { error } = await sb.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: location.origin + location.pathname } });
    $('cuentaEnviar').disabled = false;
    if (error) { $('cuentaNota').textContent = /rate|seconds/i.test(error.message) ? 'Espera un momento antes de pedir otro correo.' : 'No se pudo enviar el correo. Revisa la dirección.'; return; }
    $('cuentaNota').textContent = 'Listo. Abre el enlace del correo en este mismo navegador, o escribe aquí el código.';
    $('cuentaCodigoBox').hidden = false; $('cuentaCodigo').focus();
  };
  $('cuentaVerificar').onclick = async () => {
    const token = $('cuentaCodigo').value.trim();
    if (!token) return;
    const { error } = await sb.auth.verifyOtp({ email: correo, token, type: 'email' });
    $('cuentaNota').textContent = error ? 'Ese código no es válido o ya caducó.' : '';
  };
  d.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => hacersePro(b.dataset.plan));
  $('cuentaSalir').onclick = async () => { await sb.auth.signOut(); escribir(K_PLAN, 'gratis'); location.reload(); };
  return d;
}

function pintarVentana() {
  const $ = id => document.getElementById(id);
  if (!$('cuentaDlg')) return;
  $('cuentaFuera').hidden = !!usuario; $('cuentaDentro').hidden = !usuario;
  if (usuario) {
    const pro = planInicial() === 'pro';
    $('cuentaEmail').textContent = usuario.email;
    $('cuentaPlan').textContent = pro ? 'Versión Pro activa' : 'Versión gratuita';
    $('cuentaPro').hidden = pro;
  }
  const btn = $('cuentaBtn'); if (btn) btn.textContent = usuario ? 'Mi cuenta' : 'Entrar';
}

/** Abre la ventana de cuenta (o la de hacerse Pro si ya hay sesión). */
export function abrirCuenta() {
  const d = document.getElementById('cuentaDlg'); if (!d) return;
  document.getElementById('cuentaNota').textContent = '';
  pintarVentana(); d.showModal();
}

/** Arranca las cuentas. cambio('plan'|'perfiles') avisa a la app para que se actualice. */
export async function iniciarCuentas(cambio) {
  if (!CUENTAS.activa) return;
  alCambiar = cambio || alCambiar;
  const btn = document.getElementById('cuentaBtn');
  if (btn) { btn.hidden = false; btn.onclick = abrirCuenta; }
  try { await cargarSupabase(); } catch { console.warn('Sin conexión: cuentas no disponibles'); return; }
  sb = window.supabase.createClient(CUENTAS.url, CUENTAS.clave, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });
  crearVentana();
  const vueltaDePago = new URLSearchParams(location.search).has('pago');
  sb.auth.onAuthStateChange((ev, s) => {
    const nuevo = s?.user ?? null, cambioUsuario = (nuevo?.id ?? null) !== (usuario?.id ?? null);
    usuario = nuevo; pintarVentana();
    // Sin sesión no hay Pro (por ejemplo, si la sesión caducó).
    if (!usuario && planInicial() === 'pro') { escribir(K_PLAN, 'gratis'); alCambiar('plan'); return; }
    if (cambioUsuario && usuario) {
      setTimeout(async () => {   // fuera del aviso de Supabase, como pide su documentación
        await revisarPlan(); await sincronizarCartas(); pintarVentana();
        const d = document.getElementById('cuentaDlg');
        if (ev === 'SIGNED_IN' && d.open) document.getElementById('cuentaNota').textContent = 'Has entrado. Tus cartas ya están en tu cuenta.';
      }, 0);
    }
  });
  if (vueltaDePago) {
    history.replaceState(null, '', location.pathname);
    // Mercado Pago avisa al servidor en unos segundos: se revisa varias veces.
    for (const ms of [1500, 4000, 8000, 15000]) setTimeout(revisarPlan, ms);
  }
}
