/* Al cambiar este archivo, cambia también su nombre (cuenta.vXX.js) en index.html y sw.js:
   el CDN de Hostinger guarda los .js una semana y no vería la versión nueva. */
/* ===== Cuentas y versión Pro (Supabase + Mercado Pago) =====
   Con CUENTAS.activa = false la app funciona como antes: sin cuentas y todos como Pro
   (regla actual mientras no haya pagos). Con true: inicio de sesión por correo,
   cartas guardadas en la nube y Pro solo para quien tiene la suscripción activa. */
export const CUENTAS = {
  activa: true,
  cobro: true,    // false = cuentas sí, pero todos Pro y sin botón de pago (regla mientras no se cobre)
  url: 'https://bodwcqgqqiuprrlxlxbb.supabase.co',
  clave: 'sb_publishable_eZeqB9jdPuPWMR6i7KIQZw_Bk51mswJ', // clave pública: se puede ver en el navegador
  precios: { mensual: 79, anual: 599 },                     // MXN; los que se cobran de verdad están en el servidor
};

const K_PLAN = 'nucleo.plan', K_PERF = 'nucleo.perfiles', K_PERSONA = 'nucleo.persona';
const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/** Plan con el que arranca la página: se decide antes de pintar nada. */
export function planInicial() {
  if (!CUENTAS.activa || !CUENTAS.cobro) return 'pro';
  return leer(K_PLAN, 'gratis') === 'pro' ? 'pro' : 'gratis';
}

let sb = null, usuario = null, alCambiar = () => {}, suscripcion = null, regalo = null, promo = false;
const K_AVISO_REGALO = 'nucleo.avisoRegalo', K_CUPON = 'nucleo.cupon';

/* ---------- La persona: nombre y foto (se guardan en su cuenta) ---------- */
/** Nombre para el saludo «Hola, …» (vacío si no ha entrado o no lo ha puesto). */
export function nombrePersona() { return CUENTAS.activa ? (leer(K_PERSONA, {}).nombre || '') : ''; }
function persona() { return leer(K_PERSONA, {}); }
function guardarPersonaLocal(p) {
  const antes = JSON.stringify(persona()); escribir(K_PERSONA, p);
  if (JSON.stringify(p) !== antes) alCambiar('persona');
}
function personaDeUsuario(u) {
  const m = u?.user_metadata || {};
  return u ? { nombre: (m.nombre || '').trim(), foto: m.foto || '' } : {};
}
async function guardarNombre(nombre) {
  const { data, error } = await sb.auth.updateUser({ data: { nombre: nombre.trim().slice(0, 40) } });
  if (error) return false;
  usuario = data.user; guardarPersonaLocal(personaDeUsuario(usuario)); return true;
}
// Foto: se reduce a 256 px en el teléfono antes de subirla (rápido y ligero).
function reducirFoto(archivo) {
  return new Promise((ok, mal) => {
    const img = new Image(), url = URL.createObjectURL(archivo);
    img.onload = () => {
      const lado = 256, c = document.createElement('canvas'); c.width = c.height = lado;
      const m = Math.min(img.width, img.height), x = (img.width - m) / 2, y = (img.height - m) / 2;
      c.getContext('2d').drawImage(img, x, y, m, m, 0, 0, lado, lado); URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : mal(new Error('foto')), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('foto')); };
    img.src = url;
  });
}
async function guardarFoto(archivo) {
  const blob = await reducirFoto(archivo);
  const ruta = `${usuario.id}/foto.jpg`;
  const { error } = await sb.storage.from('avatares').upload(ruta, blob, { upsert: true, contentType: 'image/jpeg' });
  if (error) { console.warn(error); return false; }
  const url = sb.storage.from('avatares').getPublicUrl(ruta).data.publicUrl + '?v=' + Date.now();
  const r = await sb.auth.updateUser({ data: { foto: url } });
  if (r.error) return false;
  usuario = r.data.user; guardarPersonaLocal(personaDeUsuario(usuario)); return true;
}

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
async function revisarPlan(preguntarMP = false) {
  if (!CUENTAS.cobro) return;   // sin cobro todos son Pro: nada que revisar
  let pro = false;
  // Pregunta a Mercado Pago por la suscripción (por si el aviso automático no llegó).
  if (preguntarMP && sb && usuario) await sb.functions.invoke('revisar-suscripcion', { body: {} }).catch(() => {});
  if (sb && usuario) {
    const { data, error } = await sb.rpc('es_pro');
    if (!error) pro = !!data;
    const s = await sb.from('suscripciones').select('plan,estado,pagado_hasta').maybeSingle();
    suscripcion = s.data || null;
    // Mes de Pro de regalo (probadores antes del lanzamiento). hasta = null: aún no empieza a contar.
    const r = await sb.from('regalos').select('hasta').maybeSingle();
    regalo = r.error ? null : (r.data || null);
  }
  if (promo) pro = true;   // promoción: Pro libre para todos hoy
  const antes = planInicial(), ahora = pro ? 'pro' : 'gratis';
  escribir(K_PLAN, ahora);
  if (antes !== ahora) alCambiar('plan');
  avisoFinRegalo(pro);
}

/** Una sola vez: «tu Pro de regalo terminó», con «Hazte Pro» o «Seguir en la versión gratuita». */
function avisoFinRegalo(pro) {
  if (pro || !regalo?.hasta || new Date(regalo.hasta) > new Date()) return;
  if (leer(K_AVISO_REGALO, '') === regalo.hasta) return;
  escribir(K_AVISO_REGALO, regalo.hasta);
  const d = document.getElementById('cuentaDlg'); if (!d) return;
  pintarVentana();
  document.getElementById('cuentaFin').hidden = false;
  document.getElementById('cuentaNota').textContent = '';
  if (!d.open) d.showModal();
}

/* ---------- Cupones ----------
   Los crea la administradora en cupones.html. De acceso gratis: abren Pro al momento. De descuento: bajan
   el precio al contratar. El servidor decide siempre si valen (SQL 015 y función crear-suscripcion).
   Con un enlace «…/?cupon=CODIGO» el código queda escrito, aunque haya que entrar primero con el correo. */
let cupon = null;   // cupón de descuento aceptado: { codigo, porcentaje, planes }
const MOTIVOS_CUPON = {
  no_existe: 'No encontramos ese cupón. Revisa que esté bien escrito.',
  vencido: 'Ese cupón ya no está vigente.',
  usado: 'Ya usaste ese cupón.',
  agotado: 'Ese cupón ya se usó todas las veces disponibles.',
  ya_paga: 'Ya tienes una suscripción Pro activa, así que no necesitas el cupón.',
  espera: 'Son muchos intentos seguidos. Prueba de nuevo en una hora.',
  sesion: 'Entra a tu cuenta para usar el cupón.',
};
const sinFin = f => new Date(f).getFullYear() >= 2090;   // regalo sin fecha de fin
const sirveEn = plan => !!cupon && (cupon.planes === 'ambos' || cupon.planes === plan);
function precioDe(plan) {
  const p = CUENTAS.precios[plan];
  return sirveEn(plan) ? Math.round(p * (100 - cupon.porcentaje) / 100) : p;   // misma cuenta que en el servidor
}
function pintarPrecios() {
  document.querySelectorAll('#cuentaPro [data-plan]').forEach(b => {
    const plan = b.dataset.plan, fin = plan === 'anual' ? 'MXN al año' : 'MXN al mes';
    b.replaceChildren();
    if (sirveEn(plan)) {
      const antes = document.createElement('s'); antes.textContent = CUENTAS.precios[plan];
      antes.setAttribute('aria-label', `antes ${CUENTAS.precios[plan]},`); antes.style.cssText = 'opacity:.7;margin-right:8px';
      b.append(antes);
    }
    b.append(`${precioDe(plan)} ${fin}`);
  });
}
async function aplicarCupon() {
  const $ = id => document.getElementById(id), nota = $('cuentaNota'), codigo = $('cuentaCuponCodigo').value.trim();
  if (!codigo) { nota.textContent = 'Escribe el código de tu cupón.'; return; }
  $('cuentaCuponUsar').disabled = true; nota.textContent = 'Revisando tu cupón…';
  const { data, error } = await sb.rpc('canjear_cupon', { codigo_escrito: codigo });
  $('cuentaCuponUsar').disabled = false;
  if (error || !data) { nota.textContent = 'No se pudo revisar el cupón. Inténtalo de nuevo en un momento.'; return; }
  escribir(K_CUPON, '');
  if (!data.ok) { nota.textContent = MOTIVOS_CUPON[data.motivo] || 'Ese cupón no se puede usar.'; return; }
  $('cuentaCupon').open = false; $('cuentaCuponCodigo').value = '';
  if (data.tipo === 'gratis') {
    const msg = sinFin(data.hasta) ? '¡Listo! Tu cupón abrió la versión Pro.'
      : `¡Listo! Tu cupón abrió la versión Pro hasta el ${new Date(data.hasta).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
    try { sessionStorage.setItem('nucleo.bienvenidaPro', msg); } catch { /* nada */ }
    $('cuentaFin').hidden = true;
    await revisarPlan(false); pintarVentana(); nota.textContent = msg;   // si era gratuita, la app se recarga ya como Pro
    return;
  }
  cupon = data; pintarPrecios();
  const donde = { ambos: '', mensual: ' en el plan mensual', anual: ' en el plan anual' }[data.planes];
  nota.textContent = planInicial() === 'pro'
    ? `Tu cupón vale ${data.porcentaje} % de descuento${donde}. Ya tienes Pro abierto: guarda el código y úsalo cuando vayas a contratar.`
    : `Cupón aplicado: ${data.porcentaje} % de descuento${donde}, mientras mantengas tu suscripción.`;
}
/** Deja escrito el cupón que llegó por enlace y abre la cuenta para usarlo. */
function ofrecerCupon() {
  const codigo = leer(K_CUPON, ''), d = document.getElementById('cuentaDlg');
  if (!codigo || !CUENTAS.cobro) return;
  if (!d.open) abrirCuenta();
  document.getElementById('cuentaCuponCodigo').value = codigo;
  document.getElementById('cuentaCupon').open = true;
  document.getElementById('cuentaNota').textContent = usuario ? 'Tienes un cupón listo. Toca «Usar cupón».'
    : `Tienes el cupón ${codigo}. Entra con tu correo y lo usas al volver.`;
}

/* ---------- Pago con tarjeta (formulario de Mercado Pago dentro de la app) ----------
   El formulario lo dibuja Mercado Pago (Card Payment Brick): la tarjeta va directo a Mercado Pago
   y a la app solo le llega un token de un solo uso, que el servidor usa para crear la suscripción. */
let brick = null;
function cargarScript(src, listo) {
  if (listo()) return Promise.resolve();
  return new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s);
  });
}
async function clavePublicaMP() {
  const { data } = await sb.from('ajustes').select('valor').eq('clave', 'mp_public_key').maybeSingle();
  return data?.valor && data.valor !== 'PENDIENTE' ? data.valor : '';
}
async function cerrarPago() {
  try { await brick?.unmount(); } catch { /* ya cerrado */ }
  brick = null;
  const $ = id => document.getElementById(id);
  if ($('cuentaPago')) { $('cuentaPago').hidden = true; $('cuentaPro').hidden = planInicial() === 'pro'; $('cuentaCupon').hidden = suscripcion?.estado === 'authorized'; }
}
async function hacersePro(plan) {
  const $ = id => document.getElementById(id), nota = $('cuentaNota');
  nota.textContent = 'Preparando el pago seguro…';
  let pk = '';
  try {
    [pk] = await Promise.all([clavePublicaMP(), cargarScript('https://sdk.mercadopago.com/js/v2', () => window.MercadoPago)]);
  } catch { /* sin conexión */ }
  if (!pk || !window.MercadoPago) { nota.textContent = 'No se pudo abrir el pago. Revisa tu conexión e inténtalo en un momento.'; return; }
  const precio = precioDe(plan), codigoCupon = sirveEn(plan) ? cupon.codigo : '';
  $('cuentaPro').hidden = $('cuentaCupon').hidden = true; $('cuentaPago').hidden = false;
  $('cuentaPagoTit').textContent = plan === 'anual' ? `Pro anual · ${precio} MXN al año` : `Pro mensual · ${precio} MXN al mes`;
  $('cuentaPagoCupon').hidden = !codigoCupon;
  nota.textContent = '';
  await cerrarPagoSoloBrick();
  const mp = new window.MercadoPago(pk, { locale: 'es-MX' });
  brick = await mp.bricks().create('cardPayment', 'cuentaTarjeta', {
    initialization: { amount: precio, payer: { email: usuario.email } },
    customization: {
      visual: {
        style: { theme: 'dark', customVariables: { baseColor: getComputedStyle(document.documentElement).getPropertyValue('--dorado').trim() || '#C9A86A' } },
        texts: { formSubmit: 'Pagar y activar Pro' },
      },
      paymentMethods: { maxInstallments: 1 },
    },
    callbacks: {
      onReady: () => {},
      onError: e => { console.warn('Mercado Pago', e); },
      onSubmit: datos => new Promise(async (ok, mal) => {
        if (!$('cuentaAcepto2').checked) { nota.textContent = 'Para contratar Pro, marca la casilla del aviso de privacidad y los términos.'; mal(); return; }
        sb.auth.updateUser({ data: { acepto_terminos_pro: new Date().toISOString() } }).catch(() => {});
        nota.textContent = 'Activando tu versión Pro…';
        const { data, error } = await sb.functions.invoke('crear-suscripcion', {
          // Con cupón el token va con otro nombre: así un servidor sin cupones lo rechaza en vez de cobrar completo.
          body: { plan, correo: datos.payer?.email, ...(codigoCupon ? { token_con_cupon: datos.token, cupon: codigoCupon } : { token: datos.token }) },
        });
        if (error || !data?.ok) {
          let msg = 'No se pudo completar el pago. Inténtalo de nuevo.';
          try { msg = (await error?.context?.json())?.error || data?.error || msg; } catch { /* sin detalle */ }
          nota.textContent = msg; mal(); return;
        }
        ok();
        if (data.pro) {
          nota.textContent = '¡Listo! Ya tienes la versión Pro.';
          try { sessionStorage.setItem('nucleo.bienvenidaPro', '¡Listo! Ya tienes la versión Pro. Gracias por apoyar el proyecto.'); } catch { /* nada */ }
          await cerrarPago(); await revisarPlan(false); pintarVentana();   // la app se recarga ya como Pro
        } else {
          nota.textContent = 'Mercado Pago está revisando el pago. Te avisamos aquí en cuanto se confirme.';
          await cerrarPago();
          for (const ms of [4000, 12000, 30000]) setTimeout(() => revisarPlan(true), ms);
        }
      }),
    },
  });
}
async function cerrarPagoSoloBrick() { try { await brick?.unmount(); } catch { /* nada */ } brick = null; }

let cancelarPendiente = false;
async function cancelarSuscripcion() {
  const $ = id => document.getElementById(id), nota = $('cuentaNota');
  if (!cancelarPendiente) {
    cancelarPendiente = true;
    $('cuentaCancelar').textContent = 'Sí, cancelar mi suscripción';
    nota.textContent = 'Mercado Pago dejará de cobrarte. Conservas Pro hasta el final del periodo que ya pagaste.';
    return;
  }
  cancelarPendiente = false;
  $('cuentaCancelar').disabled = true; nota.textContent = 'Cancelando…';
  const { data, error } = await sb.functions.invoke('cancelar-suscripcion', { body: {} });
  $('cuentaCancelar').disabled = false;
  if (error || !data?.ok) { nota.textContent = 'No se pudo cancelar. Inténtalo de nuevo en un momento.'; pintarVentana(); return; }
  nota.textContent = 'Suscripción cancelada. No se te cobrará más.';
  await revisarPlan(false); pintarVentana();
}

/* ---------- Textos Pro de la enciclopedia ----------
   Solo los recibe quien es Pro (el servidor lo comprueba). Se guardan en el teléfono para leerlos
   sin conexión y se renuevan como mucho una vez al día. */
const CACHE_PRO = 'textos-pro';
export async function cargarTextosPro(alLlegar) {
  if (!CUENTAS.activa || !CUENTAS.cobro) return;   // sin cobro, la app usa el archivo de siempre
  const clave = './textos-pro.json';
  let guardado = null;
  try {
    const c = await caches.open(CACHE_PRO), r = await c.match(clave);
    if (r) { guardado = { fecha: Number(r.headers.get('x-fecha')) || 0, temas: await r.json() }; alLlegar(guardado.temas); }
  } catch { /* sin caché */ }
  if (guardado && Date.now() - guardado.fecha < 864e5) return;
  // Espera a que haya sesión (la app arranca antes que Supabase).
  for (let i = 0; i < 40 && !(sb && (usuario || promo)); i++) await new Promise(r => setTimeout(r, 250));
  if (!sb || !(usuario || promo)) return;
  const { data, error } = await sb.rpc('textos_pro_todos');
  if (error || !data) return;
  alLlegar(data);
  try {
    const c = await caches.open(CACHE_PRO);
    await c.put(clave, new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'x-fecha': String(Date.now()) } }));
  } catch { /* sin espacio: se vuelve a pedir la próxima vez */ }
}
async function borrarTextosPro() { try { await caches.delete(CACHE_PRO); } catch { /* nada */ } }

/* ---------- Ventana de cuenta ---------- */
function crearVentana() {
  const d = document.createElement('dialog');
  d.id = 'cuentaDlg'; d.className = 'card cuenta';
  d.setAttribute('aria-labelledby', 'cuentaTit');
  d.innerHTML = `
    <form method="dialog" class="cuenta-cerrar"><button class="x" aria-label="Cerrar">×</button></form>
    <h2 id="cuentaTit">Tu cuenta</h2>
    <div id="cuentaFuera">
      <p class="hint">Entra con tu correo para guardar tus cartas en la nube y usar Pro en cualquier dispositivo. Te enviaremos un enlace para entrar, sin contraseña. Si ya tienes Pro, usa el mismo correo. Si tienes un cupón, lo escribes aquí mismo después de entrar.</p>
      <label for="cuentaCorreo">Correo</label>
      <input id="cuentaCorreo" type="email" autocomplete="email" inputmode="email" required>
      <label class="cuenta-acepto"><input type="checkbox" id="cuentaAcepto1"> <span>Acepto el <a href="./privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a> y los <a href="./terminos.html" target="_blank" rel="noopener">términos</a>.</span></label>
      <button class="btn" id="cuentaEnviar" type="button">Enviarme el enlace</button>
    </div>
    <div id="cuentaDentro" hidden>
      <div class="cuenta-yo">
        <button type="button" class="cuenta-foto" id="cuentaFoto" aria-label="Cambiar foto de perfil"></button>
        <p style="margin:0"><b id="cuentaEmail"></b><br><span class="hint" id="cuentaPlan"></span></p>
      </div>
      <input type="file" id="cuentaArchivo" accept="image/*" hidden>
      <label for="cuentaNombre">Tu nombre (para saludarte)</label>
      <input id="cuentaNombre" autocomplete="given-name" maxlength="40">
      <button class="btn-ghost" id="cuentaGuardarNombre" type="button">Guardar nombre</button>
      <div id="cuentaFin" hidden>
        <p style="margin:14px 0 4px"><b>Tu Pro de regalo llegó a su fin</b></p>
        <p class="hint">Gracias por probar Núcleo Astrológico. Si quieres seguir con todo abierto, puedes contratar Pro. Si no, sigues usando la versión gratuita sin perder tus cartas.</p>
        <button class="btn-ghost" id="cuentaSeguirGratis" type="button">Seguir en la versión gratuita</button>
      </div>
      <div id="cuentaPro">
        <p class="hint">Pro: cartas ilimitadas, textos extendidos de la enciclopedia y el clima de cualquier día.</p>
        <div class="cuenta-planes">
          <button class="btn" type="button" data-plan="mensual"></button>
          <button class="btn-ghost" type="button" data-plan="anual"></button>
        </div>
        <p class="hint">Pago seguro con tarjeta a través de Mercado Pago. Puedes cancelar cuando quieras desde aquí.</p>
      </div>
      <details id="cuentaCupon">
        <summary>¿Tienes un cupón?</summary>
        <label for="cuentaCuponCodigo">Código del cupón</label>
        <input id="cuentaCuponCodigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30">
        <button class="btn-ghost" id="cuentaCuponUsar" type="button">Usar cupón</button>
      </details>
      <div id="cuentaPago" hidden>
        <p style="margin:12px 0 4px"><b id="cuentaPagoTit"></b></p>
        <label class="cuenta-acepto"><input type="checkbox" id="cuentaAcepto2"> <span>Acepto el <a href="./privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a> y los <a href="./terminos.html" target="_blank" rel="noopener">términos</a>.</span></label>
        <div id="cuentaTarjeta"></div>
        <p class="hint">Los datos de tu tarjeta van directo a Mercado Pago; la app no los ve ni los guarda. Se cobra hoy y luego cada periodo hasta que canceles.<span id="cuentaPagoCupon" hidden> El precio con descuento se mantiene mientras siga activa tu suscripción.</span></p>
        <button class="btn-ghost" id="cuentaPagoVolver" type="button">Volver</button>
      </div>
      <div id="cuentaSus" hidden>
        <p class="hint" id="cuentaSusTxt"></p>
        <button class="btn-ghost" id="cuentaCancelar" type="button">Cancelar suscripción</button>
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
    if (!$('cuentaAcepto1').checked) { $('cuentaNota').textContent = 'Para crear tu cuenta, marca la casilla del aviso de privacidad y los términos.'; return; }
    $('cuentaEnviar').disabled = true; $('cuentaNota').textContent = 'Enviando…';
    const { error } = await sb.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: location.origin + location.pathname, data: { acepto_terminos: new Date().toISOString() } } });
    $('cuentaEnviar').disabled = false;
    if (error) { $('cuentaNota').textContent = /rate|seconds/i.test(error.message) ? 'Espera un momento antes de pedir otro correo.' : 'No se pudo enviar el correo. Revisa la dirección.'; return; }
    $('cuentaNota').textContent = 'Listo. Abre el enlace que te llegó al correo desde este mismo teléfono o computadora (revisa también la carpeta de spam).';
  };
  $('cuentaGuardarNombre').onclick = async () => {
    $('cuentaNota').textContent = (await guardarNombre($('cuentaNombre').value)) ? 'Nombre guardado.' : 'No se pudo guardar el nombre.';
    pintarVentana();
  };
  $('cuentaFoto').onclick = () => $('cuentaArchivo').click();
  $('cuentaArchivo').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    $('cuentaNota').textContent = 'Subiendo foto…';
    const bien = await guardarFoto(f).catch(() => false);
    $('cuentaNota').textContent = bien ? 'Foto guardada.' : 'No se pudo guardar la foto. Prueba con otra imagen.';
    pintarVentana();
  };
  pintarPrecios();
  $('cuentaCupon').querySelector('summary').style.cssText = 'cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--accent);font-size:14px;text-decoration:underline;text-underline-offset:3px';
  $('cuentaCuponUsar').onclick = aplicarCupon;
  $('cuentaCuponCodigo').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); aplicarCupon(); } };
  d.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => hacersePro(b.dataset.plan));
  $('cuentaSeguirGratis').onclick = () => { $('cuentaFin').hidden = true; d.close(); };
  $('cuentaPagoVolver').onclick = () => { $('cuentaNota').textContent = ''; cerrarPago(); };
  $('cuentaCancelar').onclick = cancelarSuscripcion;
  d.addEventListener('close', () => { cerrarPago(); cancelarPendiente = false; if (usuario) escribir(K_CUPON, ''); });
  $('cuentaSalir').onclick = async () => { await borrarTextosPro(); await sb.auth.signOut(); escribir(K_PLAN, 'gratis'); escribir(K_PERSONA, {}); location.reload(); };
  return d;
}

function pintarVentana() {
  const $ = id => document.getElementById(id);
  if (!$('cuentaDlg')) return;
  document.documentElement.classList.toggle('con-sesion', !!usuario);
  $('cuentaFuera').hidden = !!usuario; $('cuentaDentro').hidden = !usuario;
  if (usuario) {
    const pro = planInicial() === 'pro';
    $('cuentaEmail').textContent = usuario.email;
    const fechaR = f => new Date(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', ...(new Date(f).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
    const deRegalo = pro && regalo?.hasta && new Date(regalo.hasta) > new Date() && suscripcion?.estado !== 'authorized';
    $('cuentaPlan').textContent = !CUENTAS.cobro ? 'Todo abierto mientras probamos la app'
      : deRegalo ? (sinFin(regalo.hasta) ? 'Pro de regalo' : `Pro de regalo hasta el ${fechaR(regalo.hasta)}`) : pro ? 'Versión Pro activa' : 'Versión gratuita';
    $('cuentaPro').hidden = pro || !CUENTAS.cobro || !$('cuentaPago').hidden;
    $('cuentaCupon').hidden = !CUENTAS.cobro || !$('cuentaPago').hidden || suscripcion?.estado === 'authorized';
    // Suscripción: próximo cobro o hasta cuándo dura si se canceló.
    const fecha = f => f ? new Date(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const sus = CUENTAS.cobro && pro && !deRegalo ? suscripcion : null;
    $('cuentaSus').hidden = !sus;
    if (sus) {
      const activa = sus.estado === 'authorized';
      $('cuentaSusTxt').textContent = activa
        ? `Pro ${sus.plan === 'anual' ? 'anual' : 'mensual'}${sus.pagado_hasta ? ` · próximo cobro el ${fecha(sus.pagado_hasta)}` : ''}.`
        : `Suscripción cancelada${sus.pagado_hasta ? `. Conservas Pro hasta el ${fecha(sus.pagado_hasta)}` : ''}.`;
      $('cuentaCancelar').hidden = !activa;
      if (!cancelarPendiente) $('cuentaCancelar').textContent = 'Cancelar suscripción';
    }
    const yo = persona();
    if (document.activeElement !== $('cuentaNombre')) $('cuentaNombre').value = yo.nombre || '';
    pintarFoto($('cuentaFoto'), yo, 'big');
  }
  const btn = $('cuentaBtn');
  if (btn) {
    btn.replaceChildren();
    const yo = persona();
    if (usuario && yo.foto) { const i = document.createElement('img'); i.src = yo.foto; i.alt = ''; btn.appendChild(i); }
    btn.append(usuario ? 'Mi cuenta' : 'Entrar');
  }
}

function pintarFoto(el, yo) {
  el.replaceChildren();
  if (yo.foto) { const i = document.createElement('img'); i.src = yo.foto; i.alt = ''; el.appendChild(i); }
  else el.textContent = (yo.nombre || usuario?.email || '?').trim().charAt(0).toUpperCase();
}

/** Abre la ventana de cuenta (o la de hacerse Pro si ya hay sesión). */
export function abrirCuenta() {
  const d = document.getElementById('cuentaDlg'); if (!d) return;
  document.getElementById('cuentaNota').textContent = '';
  pintarVentana(); d.showModal();
}

/** «¿Ya tienes Pro? Inicia sesión», para poner junto a los candados. Se oculta solo si ya hay sesión. */
export function enlaceYaPro() {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ya-pro'; b.textContent = '¿Ya tienes Pro? Inicia sesión'; b.onclick = abrirCuenta;
  return b;
}

/** Arranca las cuentas. cambio('plan'|'perfiles') avisa a la app para que se actualice. */
export async function iniciarCuentas(cambio) {
  if (!CUENTAS.activa) return;
  alCambiar = cambio || alCambiar;
  const btn = document.getElementById('cuentaBtn');
  if (btn) { btn.hidden = false; btn.onclick = abrirCuenta; btn.classList.add('cuenta-btnfoto'); }
  try { await cargarSupabase(); } catch { console.warn('Sin conexión: cuentas no disponibles'); return; }
  sb = window.supabase.createClient(CUENTAS.url, CUENTAS.clave, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });
  crearVentana();
  // Promoción del día (se enciende y apaga en Supabase: ajuste pro_libre_hasta).
  try { const r = await sb.rpc('promo_activa'); promo = !r.error && r.data === true; } catch { promo = false; }
  if (promo && CUENTAS.cobro) {
    if (planInicial() !== 'pro') { escribir(K_PLAN, 'pro'); alCambiar('plan'); }
    avisoPromo();
  }
  const parametros = new URLSearchParams(location.search), vueltaDePago = parametros.has('pago');
  let cuponPorEnlace = (parametros.get('cupon') || '').trim().toUpperCase().slice(0, 30);
  if (cuponPorEnlace) { escribir(K_CUPON, cuponPorEnlace); history.replaceState(null, '', location.pathname + location.hash); }
  sb.auth.onAuthStateChange((ev, s) => {
    const nuevo = s?.user ?? null, cambioUsuario = (nuevo?.id ?? null) !== (usuario?.id ?? null);
    usuario = nuevo;
    if (usuario) guardarPersonaLocal(personaDeUsuario(usuario));
    pintarVentana();
    // Sin sesión no hay Pro (por ejemplo, si la sesión caducó).
    if (!usuario && persona().nombre) guardarPersonaLocal({});
    if (CUENTAS.cobro && !usuario && !promo && planInicial() === 'pro') { borrarTextosPro(); escribir(K_PLAN, 'gratis'); alCambiar('plan'); return; }
    if (!usuario && cuponPorEnlace) { cuponPorEnlace = ''; setTimeout(() => ofrecerCupon(), 0); }
    if (cambioUsuario && usuario) {
      setTimeout(async () => {   // fuera del aviso de Supabase, como pide su documentación
        await revisarPlan(true); await sincronizarCartas(); pintarVentana();
        ofrecerCupon();
        const d = document.getElementById('cuentaDlg');
        if (ev === 'SIGNED_IN' && d.open && !leer(K_CUPON, '')) document.getElementById('cuentaNota').textContent = 'Has entrado. Tus cartas ya están en tu cuenta.';
      }, 0);
    }
  });
  let bienvenida = '';
  try { bienvenida = sessionStorage.getItem('nucleo.bienvenidaPro') || ''; sessionStorage.removeItem('nucleo.bienvenidaPro'); } catch { /* nada */ }
  if (bienvenida && planInicial() === 'pro') {
    abrirCuenta(); document.getElementById('cuentaNota').textContent = bienvenida;
  }
  if (vueltaDePago) {
    history.replaceState(null, '', location.pathname);
    // Mercado Pago avisa al servidor en unos segundos: se revisa varias veces.
    for (const ms of [1500, 5000, 12000]) setTimeout(() => revisarPlan(true), ms);
  }
}

/* ---------- Para el asistente de IA ---------- */
/** Cliente de Supabase y persona con sesión (null si no ha entrado). */
export const sesion = () => ({ sb, usuario });
/** Espera a que Supabase arranque (máx. ~5 s). */
export async function esperarSesion() {
  for (let i = 0; i < 20 && !sb; i++) await new Promise(r => setTimeout(r, 250));
  return { sb, usuario };
}

/* ---------- Aviso de la promoción (Pro libre hoy) ---------- */
function avisoPromo() {
  if (document.getElementById('avisoPromo')) return;
  const a = document.createElement('div');
  a.id = 'avisoPromo'; a.setAttribute('role', 'status');
  a.style.cssText = 'margin:10px auto 0;max-width:640px;padding:12px 16px;border:1px solid var(--dorado,#F2C97E);border-radius:6px;text-align:center;font-size:15px;line-height:1.45;background:rgba(242,201,126,.08)';
  const t = document.createElement('p'); t.style.margin = '0';
  t.innerHTML = '<b>Solo por hoy, la versión Pro está libre para todos.</b> Crea tu cuenta hoy y llévate un mes de Pro gratis.';
  a.appendChild(t);
  if (!usuario) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.style.marginTop = '10px';
    b.textContent = 'Crear mi cuenta'; b.addEventListener('click', abrirCuenta); a.appendChild(b);
  }
  const main = document.querySelector('main') || document.body;
  main.insertBefore(a, main.firstChild);
}
