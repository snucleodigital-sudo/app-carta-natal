/* Al cambiar este archivo, cambia también su nombre (cuenta.vXX.js) en index.html y sw.js:
   el CDN de Hostinger guarda los .js una semana y no vería la versión nueva. */
/* ===== Cuentas y versión Pro (Supabase + Mercado Pago) =====
   Con CUENTAS.activa = false la app funciona como antes: sin cuentas y todos como Pro
   (regla actual mientras no haya pagos). Con true: inicio de sesión con contraseña, Google o enlace por correo,
   cartas guardadas en la nube y Pro solo para quien tiene la suscripción activa. */
export const CUENTAS = {
  activa: true,
  cobro: true,    // false = cuentas sí, pero todos Pro y sin botón de pago (regla mientras no se cobre)
  url: 'https://bodwcqgqqiuprrlxlxbb.supabase.co',
  clave: 'sb_publishable_eZeqB9jdPuPWMR6i7KIQZw_Bk51mswJ', // clave pública: se puede ver en el navegador
  precios: { mensual: 79, anual: 599 },                     // MXN; los que se cobran de verdad están en el servidor
};

/* Dentro de la app de Google Play o App Store (Capacitor) no se puede cobrar con Mercado Pago ni mandar a pagar
   a la web: se ocultan el pago, los cupones, la suscripción de Mercado Pago y los servicios aparte, y también
   «Continuar con Google» (Google no deja entrar desde una app envuelta; en iPhone exigiría «Iniciar sesión con Apple»).
   Lo oculto se marca con la clase «no-tienda»; la regla está en estiloTienda(). */
export const EN_TIENDA = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
function estiloTienda() {
  if (!EN_TIENDA) return;
  document.documentElement.classList.add('en-tienda');
  const st = document.createElement('style');
  st.textContent = '.en-tienda .no-tienda{display:none!important}html:not(.en-tienda) .solo-tienda{display:none!important}';
  document.head.appendChild(st);
}
estiloTienda();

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
  // Quien entra con Google trae su nombre completo: para saludar basta el primero, y se puede cambiar en «Mi cuenta».
  const deGoogle = String(m.full_name || m.name || '').trim().split(/\s+/)[0].slice(0, 40);
  return u ? { nombre: (m.nombre ?? deGoogle).trim(), foto: m.foto || '' } : {};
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
    : `Tienes el cupón ${codigo}. Entra o crea tu cuenta y lo usas enseguida.`;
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
/** «Borrar mi cuenta»: lo hace el servidor (función borrar-cuenta); aquí se limpia el dispositivo. */
async function borrarCuenta() {
  const $ = id => document.getElementById(id), nota = $('cuentaNota'), btn = $('cuentaBorrarSi');
  if ($('cuentaBorrarTexto').value.trim().toUpperCase() !== 'BORRAR') { nota.textContent = 'Escribe BORRAR para confirmar.'; $('cuentaBorrarTexto').focus(); return; }
  btn.disabled = true; nota.textContent = 'Borrando tu cuenta…'; nota.scrollIntoView({ block: 'nearest' });
  const { data, error } = await sb.functions.invoke('borrar-cuenta', { body: {} });
  if (error || !data?.ok) {
    let msj = 'No se pudo borrar la cuenta. Inténtalo de nuevo.';
    try { const j = await error?.context?.json(); if (j?.error) msj = j.error; } catch { /* sigue */ }
    nota.textContent = msj; btn.disabled = false; return;
  }
  await borrarTextosPro();
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  [K_PLAN, K_PERSONA, K_PERF].forEach(k => { try { localStorage.removeItem(k); } catch { /* nada */ } });
  alert('Tu cuenta se borró. Gracias por haber usado Núcleo Astrológico.');
  location.reload();
}

async function borrarTextosPro() { try { await caches.delete(CACHE_PRO); } catch { /* nada */ } }

/* ---------- Entrar: contraseña, Google o enlace por correo ----------
   El botón de Google aparece solo cuando está encendido en Supabase (Authentication > Providers). */
const LARGO_CLAVE = 8;
const K_NUEVA_CLAVE = 'nucleo.nuevaClave';   // vino del correo «crear o recuperar contraseña» y aún no la ha escrito
const alVolver = () => location.origin + location.pathname;
let modo = 'entrar', pendiente = false;
/** ¿Hay una sesión guardada en este dispositivo? (aunque ahora no se pueda comprobar por falta de conexión) */
const haySesionGuardada = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
const pideClave = () => { try { return !!sessionStorage.getItem(K_NUEVA_CLAVE); } catch { return false; } };
const marcarClave = si => { try { si ? sessionStorage.setItem(K_NUEVA_CLAVE, '1') : sessionStorage.removeItem(K_NUEVA_CLAVE); } catch { /* nada */ } };
/** Quien crea su cuenta con Google acepta el aviso y los términos al volver, antes de guardar nada. */
const faltaAceptar = () => !!usuario && usuario.app_metadata?.provider === 'google' && !usuario.user_metadata?.acepto_terminos;
const tieneClave = () => !!usuario?.user_metadata?.con_clave;

function errorDeAcceso(e, siNo) {
  const c = `${e?.code || ''} ${e?.message || ''}`;
  if (/tarda/.test(c)) return 'El servidor está tardando en responder. Inténtalo de nuevo en un momento.';
  if (e?.status === 429 || /rate|seconds|over_/i.test(c)) return 'Acabas de pedirlo. Espera un minuto antes de intentarlo otra vez y revisa tu correo, también el spam.';
  if (/fetch|network/i.test(c) || e?.status === 0) return 'No hay conexión. Revisa tu internet e inténtalo de nuevo.';
  if (/same_password|different from the old/i.test(c)) return 'Esa ya es tu contraseña. Escribe una distinta.';
  if (/weak_password|password should/i.test(c)) return 'Esa contraseña es fácil de adivinar. Prueba con una más larga, con letras y números.';
  if (/reauth/i.test(c)) return 'Por seguridad, cierra sesión y usa «Crear o recuperar contraseña».';
  return siNo;
}
async function buscarGoogle() {
  try {
    const r = await fetch(CUENTAS.url + '/auth/v1/settings', { headers: { apikey: CUENTAS.clave } });
    document.getElementById('cuentaConGoogle').hidden = !(await r.json())?.external?.google;
  } catch { /* sin conexión: queda oculto */ }
}
/* Cada paso tiene su propia pantalla: entrar, crear (cuenta), clave (pedir contraseña), enlace y enviado (revisa tu correo). */
const PASOS = {
  entrar: { tit: 'Entra a tu cuenta', intro: 'Usa el mismo correo de siempre: ahí están tus cartas y tu Pro.', boton: 'Entrar' },
  crear:  { tit: 'Crea tu cuenta', intro: 'Guarda tus cartas en la nube y ábrelas en cualquier dispositivo.', boton: 'Crear mi cuenta' },
  clave:  { tit: 'Crea o recupera tu contraseña', intro: 'Escribe el correo de tu cuenta. Te enviaremos un mensaje con un botón para elegir tu contraseña.', boton: 'Enviarme el correo' },
  enlace: { tit: 'Entra con un enlace', intro: 'Escribe el correo de tu cuenta. Te enviaremos un enlace para entrar sin contraseña.', boton: 'Enviarme el enlace' },
};
let enviado = { tipo: '', correo: '', cuando: 0 }, relojEnvio = 0;
function ponerModo(m) {
  modo = m;
  const $ = id => document.getElementById(id), fin = m === 'enviado', conClave = m === 'entrar' || m === 'crear', p = PASOS[m];
  $('cuentaTit').textContent = fin ? 'Revisa tu correo' : p.tit;
  $('cuentaForm').hidden = fin; $('cuentaEnviado').hidden = !fin;
  $('cuentaIntro').hidden = fin;
  $('cuentaGoogleCaja').hidden = !conClave;
  $('cuentaClaveFila').hidden = !conClave;
  $('cuentaClaveAyuda').hidden = $('cuentaAceptoFila').hidden = m !== 'crear';
  $('cuentaOtras').hidden = m !== 'entrar';
  $('cuentaCambiarTxt').textContent = m === 'entrar' ? '¿Aún no tienes cuenta?' : m === 'crear' ? '¿Ya tienes cuenta?' : '';
  $('cuentaCambiar').textContent = m === 'entrar' ? 'Crear cuenta' : m === 'crear' ? 'Entrar' : fin ? 'Entrar con mi contraseña' : 'Volver';
  if (fin) { pintarEnviado(); return; }
  $('cuentaIntro').textContent = p.intro; $('cuentaEnviar').textContent = p.boton;
  $('cuentaClaveEntrar').autocomplete = m === 'crear' ? 'new-password' : 'current-password';
}
/** Cambia de paso porque la persona lo pidió: limpia el aviso y deja el cursor donde toca escribir. */
function irAPaso(m) {
  document.getElementById('cuentaNota').textContent = ''; ponerModo(m);
  document.getElementById('cuentaDlg').scrollTop = 0;
  if (m !== 'enviado') document.getElementById('cuentaCorreo').focus({ preventScroll: true });
}
function correoEnviado(tipo, correo) { enviado = { tipo, correo, cuando: Date.now() }; irAPaso('enviado'); document.getElementById('cuentaTit').focus(); }
function pintarEnviado() {
  const $ = id => document.getElementById(id);
  $('cuentaEnviadoA').textContent = enviado.correo;
  $('cuentaEnviadoQue').textContent = { clave: 'Abre el mensaje, toca el botón y elige tu contraseña.', enlace: 'Abre el enlace en este mismo dispositivo y entrarás a tu cuenta.',
    crear: 'Abre el mensaje y confirma que el correo es tuyo. Después entra aquí con tu contraseña.' }[enviado.tipo] || '';
  $('cuentaEnviadoSi').textContent = enviado.tipo === 'crear' ? 'Vas a recibir' : 'Si ese correo tiene cuenta, vas a recibir';
  clearInterval(relojEnvio);
  const b = $('cuentaReenviar'), tic = () => {
    const faltan = Math.ceil((enviado.cuando + 60000 - Date.now()) / 1000);
    b.disabled = faltan > 0; b.textContent = faltan > 0 ? `Enviar otra vez (en ${faltan} s)` : 'Enviar otra vez';
    if (faltan <= 0) clearInterval(relojEnvio);
  };
  relojEnvio = setInterval(tic, 1000); tic();
}
/** Si el servidor no contesta, se avisa en vez de dejar la ventana esperando. */
const conLimite = p => Promise.race([p, new Promise((_, mal) => setTimeout(() => mal(new Error('tarda')), 25000))]);
function correoEscrito() {
  const $ = id => document.getElementById(id), correo = $('cuentaCorreo').value.trim();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return correo;
  $('cuentaNota').textContent = 'Escribe tu correo completo.'; $('cuentaCorreo').focus(); return '';
}
async function entrarOCrear() {
  const $ = id => document.getElementById(id), nota = $('cuentaNota'), correo = correoEscrito(); if (!correo) return;
  if (modo === 'clave' || modo === 'enlace') { await pedirCorreo($('cuentaEnviar'), modo, correo); return; }
  const clave = $('cuentaClaveEntrar').value;
  if (!clave) { nota.textContent = 'Escribe tu contraseña.'; $('cuentaClaveEntrar').focus(); return; }
  if (modo === 'crear' && clave.length < LARGO_CLAVE) { nota.textContent = `La contraseña necesita al menos ${LARGO_CLAVE} caracteres.`; $('cuentaClaveEntrar').focus(); return; }
  if (modo === 'crear' && !$('cuentaAcepto1').checked) { nota.textContent = 'Para crear tu cuenta, marca la casilla del aviso de privacidad y los términos.'; return; }
  $('cuentaEnviar').disabled = true; nota.textContent = modo === 'crear' ? 'Creando tu cuenta…' : 'Entrando…';
  try {
    if (modo === 'entrar') {
      const { error } = await conLimite(sb.auth.signInWithPassword({ email: correo, password: clave }));
      if (!error) { $('cuentaClaveEntrar').value = ''; return; }   // onAuthStateChange pinta lo demás
      if (/not_confirmed|not confirmed/i.test(`${error.code} ${error.message}`)) {
        await sb.auth.resend({ type: 'signup', email: correo, options: { emailRedirectTo: alVolver() } });
        correoEnviado('crear', correo); nota.textContent = 'Falta confirmar tu correo. Te enviamos otra vez el mensaje.'; return;
      }
      nota.textContent = /invalid/i.test(`${error.code} ${error.message}`)
        ? 'El correo y la contraseña no coinciden. Si antes entrabas con un enlace, aún no tienes contraseña: toca «Crear o recuperar contraseña».'
        : errorDeAcceso(error, 'No se pudo entrar. Inténtalo de nuevo en un momento.');
      return;
    }
    const { data, error } = await conLimite(sb.auth.signUp({ email: correo, password: clave,
      options: { emailRedirectTo: alVolver(), data: { acepto_terminos: new Date().toISOString(), con_clave: true } } }));
    if (/already/i.test(`${error?.code} ${error?.message}`) || (data?.user && !data.session && !data.user.identities?.length)) {
      ponerModo('entrar');
      nota.textContent = 'Ese correo ya tiene cuenta. Entra con tu contraseña o toca «Crear o recuperar contraseña».'; return;
    }
    if (error) { nota.textContent = errorDeAcceso(error, 'No se pudo crear la cuenta. Revisa el correo e inténtalo de nuevo.'); return; }
    if (data.session) return;
    $('cuentaClaveEntrar').value = ''; correoEnviado('crear', correo);
  } catch (e) { nota.textContent = errorDeAcceso(e, 'Algo falló. Inténtalo de nuevo en un momento.'); }
  finally { $('cuentaEnviar').disabled = false; }
}
/** Correos de respaldo: crear o recuperar la contraseña, o entrar con un enlace. No dicen si ese correo tiene cuenta. */
async function pedirCorreo(boton, tipo, correo) {
  const nota = document.getElementById('cuentaNota'); if (!correo) return;
  boton.disabled = true; nota.textContent = 'Enviando…';
  try {
    const { error } = await conLimite(tipo === 'clave' ? sb.auth.resetPasswordForEmail(correo, { redirectTo: alVolver() })
      : tipo === 'crear' ? sb.auth.resend({ type: 'signup', email: correo, options: { emailRedirectTo: alVolver() } })
      : sb.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: alVolver(), shouldCreateUser: false } }));
    if (error && !/signups not allowed|otp_disabled|user_not_found/i.test(`${error.code} ${error.message}`)) {
      nota.textContent = errorDeAcceso(error, 'No se pudo enviar el correo. Inténtalo de nuevo en un momento.'); return;
    }
    correoEnviado(tipo, correo);
  } catch (e) { nota.textContent = errorDeAcceso(e, 'No se pudo enviar el correo.'); }
  finally { if (modo !== 'enviado' || boton.id !== 'cuentaReenviar') boton.disabled = false; }
}
async function entrarConGoogle() {
  const nota = document.getElementById('cuentaNota');
  nota.textContent = 'Abriendo Google…';
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: alVolver() } });
  if (error) nota.textContent = 'No se pudo abrir Google. Entra con tu correo o inténtalo de nuevo.';
}
async function guardarClave() {
  const $ = id => document.getElementById(id), nota = $('cuentaNota'), clave = $('cuentaClaveNueva').value;
  if (clave.length < LARGO_CLAVE) { nota.textContent = `La contraseña necesita al menos ${LARGO_CLAVE} caracteres.`; $('cuentaClaveNueva').focus(); return; }
  $('cuentaGuardarClave').disabled = true; nota.textContent = 'Guardando…';
  const { data, error } = await sb.auth.updateUser({ password: clave, data: { con_clave: true } }).catch(e => ({ error: e }));
  $('cuentaGuardarClave').disabled = false;
  if (error) { nota.textContent = errorDeAcceso(error, 'No se pudo guardar la contraseña. Inténtalo de nuevo.'); return; }
  usuario = data.user; marcarClave(false); $('cuentaClaveNueva').value = ''; $('cuentaClave').open = false;
  pintarVentana(); nota.textContent = 'Contraseña guardada. Desde ahora entras con tu correo y esta contraseña.';
}
async function aceptarTerminos() {
  const $ = id => document.getElementById(id), nota = $('cuentaNota');
  if (!$('cuentaAcepto3').checked) { nota.textContent = 'Marca la casilla para continuar.'; return; }
  const { data, error } = await sb.auth.updateUser({ data: { acepto_terminos: new Date().toISOString() } }).catch(e => ({ error: e }));
  if (error) { nota.textContent = errorDeAcceso(error, 'No se pudo guardar. Inténtalo de nuevo.'); return; }
  usuario = data.user; nota.textContent = ''; pintarVentana(); await trasEntrar(true);
}
/** Al entrar: plan, cartas y cupón. */
async function trasEntrar(avisar) {
  await revisarPlan(true); await sincronizarCartas(); pintarVentana();
  ofrecerCupon();
  if (avisar && document.getElementById('cuentaDlg').open && !pideClave() && !leer(K_CUPON, '')) document.getElementById('cuentaNota').textContent = 'Has entrado. Tus cartas ya están en tu cuenta.';
}
/** Botón «Ver» de una casilla de contraseña. */
function botonVer(boton, casilla) {
  boton.onclick = () => {
    const ver = casilla.type === 'password'; casilla.type = ver ? 'text' : 'password';
    boton.textContent = ver ? 'Ocultar' : 'Ver'; boton.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Ver contraseña');
  };
}
// Van aquí, y no en index.html, para que la ventana se vea igual en todas las páginas.
const ESTILO = `
dialog.cuenta{width:min(420px,calc(100vw - 32px));border:1px solid var(--line);border-radius:12px;padding:22px 22px 18px;background:var(--surface);color:var(--fg)}
dialog.cuenta::backdrop{background:rgba(10,5,4,.7)}
dialog.cuenta h2{margin:0 0 10px;font-family:var(--f-display);font-weight:400;font-size:28px}
dialog.cuenta label{display:block;font-size:13px;margin:12px 0 4px}
dialog.cuenta input{width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--field);color:var(--fg);font:inherit}
dialog.cuenta .btn{margin-top:12px;width:100%}
dialog.cuenta .btn-ghost{margin-top:10px}
.cuenta-planes{display:grid;gap:8px}
dialog.cuenta .cuenta-acepto{display:flex;gap:10px;align-items:flex-start;font-size:13px;margin:12px 0 4px;line-height:1.4}
dialog.cuenta .cuenta-acepto input{width:20px;height:20px;min-height:0;flex:none;margin:0;accent-color:var(--dorado)}
dialog.cuenta .cuenta-acepto a{color:var(--accent)}
.cuenta-yo{display:flex;align-items:center;gap:14px;margin:4px 0 6px}
.cuenta-foto{width:64px;height:64px;border-radius:50%;flex:none;background:var(--bg) center/cover no-repeat;border:1px solid var(--dorado);display:grid;place-items:center;font-family:var(--f-display);font-size:26px;color:var(--accent);overflow:hidden;cursor:pointer;padding:0}
.cuenta-foto img{width:100%;height:100%;object-fit:cover}
.cuenta-btnfoto{position:relative}
.cuenta-btnfoto img{width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;margin:-4px 6px -4px -4px}
.cuenta-planes .btn,.cuenta-planes .btn-ghost{width:100%;min-height:44px;margin:0}
.cuenta-cerrar{position:absolute;top:10px;right:10px;margin:0}
.cuenta-cerrar .x{background:none;border:0;font-size:24px;line-height:1;cursor:pointer;color:var(--muted);min-width:44px;min-height:44px}
dialog.cuenta .hint{font-size:13px;line-height:1.5;color:var(--muted)}
dialog.cuenta .cta-nota{margin:0 0 12px;padding:12px 14px;border:1px solid var(--dorado,#C9A86A);border-left-width:4px;border-radius:8px;background:rgba(201,168,106,.16);color:var(--fg);font-size:15px;font-weight:600;line-height:1.45}
dialog.cuenta .cta-nota:empty{margin:0;padding:0;border:0}
dialog.cuenta #cuentaTit{padding-right:44px;outline:none}
#cuentaEnviado p{font-size:15px;line-height:1.5;margin:0 0 12px}
#cuentaReenviar:disabled{opacity:.6;cursor:default}
dialog.cuenta .cta-clave{position:relative}
dialog.cuenta .cta-clave input{padding-right:84px}
dialog.cuenta .cta-ver{position:absolute;right:2px;top:0;height:100%;min-width:72px;min-height:44px;background:none;border:0;color:var(--accent);font:inherit;font-size:14px;cursor:pointer}
dialog.cuenta .cta-link{background:none;border:0;padding:0 2px;min-height:44px;color:var(--accent);font:inherit;font-size:14px;text-decoration:underline;text-underline-offset:3px;cursor:pointer;text-align:left}
dialog.cuenta .cta-otras{display:grid;justify-items:start;margin-top:6px}
dialog.cuenta .cta-pie{margin:8px 0 0;padding-top:6px;border-top:1px solid var(--line);font-size:14px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
dialog.cuenta .cta-google{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;min-height:48px;margin:14px 0 0;padding:0 16px;background:#fff;color:#1f1f1f;border:1px solid #747775;border-radius:8px;font:600 15px var(--f-text,"Nunito Sans",sans-serif);cursor:pointer}
dialog.cuenta .cta-o{display:flex;align-items:center;gap:12px;margin:16px 0 0;color:var(--muted);font-size:13px}
dialog.cuenta .cta-o::before,dialog.cuenta .cta-o::after{content:"";flex:1;border-top:1px solid var(--line)}
dialog.cuenta :is(button,input,summary):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
dialog.cuenta [hidden]{display:none!important}
#cuentaClave summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--accent);font-size:14px;text-decoration:underline;text-underline-offset:3px}
#cuentaDentro.solo-clave>:not(#cuentaClave),#cuentaDentro.solo-terminos>:not(#cuentaTerminos),#cuentaDentro.solo-clave summary{display:none!important}`;
const LOGO_GOOGLE = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

/* ---------- Ventana de cuenta ---------- */
function crearVentana() {
  const css = document.createElement('style'); css.textContent = ESTILO; document.head.appendChild(css);
  const d = document.createElement('dialog');
  d.id = 'cuentaDlg'; d.className = 'card cuenta';
  d.setAttribute('aria-labelledby', 'cuentaTit');
  d.innerHTML = `
    <form method="dialog" class="cuenta-cerrar"><button class="x" aria-label="Cerrar">×</button></form>
    <h2 id="cuentaTit" tabindex="-1">Tu cuenta</h2>
    <p class="cta-nota" id="cuentaNota" role="status"></p>
    <div id="cuentaFuera">
      <p class="hint" id="cuentaIntro"></p>
      <div id="cuentaGoogleCaja" class="no-tienda"><div id="cuentaConGoogle" hidden>
        <button type="button" class="cta-google" id="cuentaGoogle">${LOGO_GOOGLE}<span>Continuar con Google</span></button>
        <p class="cta-o">o con tu correo</p>
      </div></div>
      <form id="cuentaForm" novalidate>
        <label for="cuentaCorreo">Correo</label>
        <input id="cuentaCorreo" name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" required>
        <div id="cuentaClaveFila"><label for="cuentaClaveEntrar">Contraseña</label>
        <div class="cta-clave"><input id="cuentaClaveEntrar" name="password" type="password" autocapitalize="none" spellcheck="false" required><button type="button" class="cta-ver" id="cuentaVer1" aria-label="Ver contraseña">Ver</button></div></div>
        <p class="hint" id="cuentaClaveAyuda" hidden>Al menos ${LARGO_CLAVE} caracteres.</p>
        <label class="cuenta-acepto" id="cuentaAceptoFila" hidden><input type="checkbox" id="cuentaAcepto1"> <span>Acepto el <a href="./privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a> y los <a href="./terminos.html" target="_blank" rel="noopener">términos</a>.</span></label>
        <button class="btn" id="cuentaEnviar" type="submit">Entrar</button>
      </form>
      <div id="cuentaEnviado" hidden>
        <p><span id="cuentaEnviadoSi"></span> un mensaje de <b>Núcleo Astrológico</b> en:<br><b id="cuentaEnviadoA" style="overflow-wrap:anywhere"></b></p>
        <p id="cuentaEnviadoQue"></p>
        <p class="hint">Puede tardar un par de minutos. Si no lo ves, revisa el spam y que el correo esté bien escrito.</p>
        <button type="button" class="btn-ghost" id="cuentaReenviar"></button>
      </div>
      <div class="cta-otras" id="cuentaOtras">
        <button type="button" class="cta-link" id="cuentaOlvido">Crear o recuperar contraseña</button>
        <button type="button" class="cta-link" id="cuentaEnlace">Entrar con un enlace al correo</button>
      </div>
      <p class="cta-pie"><span id="cuentaCambiarTxt"></span> <button type="button" class="cta-link" id="cuentaCambiar"></button></p>
    </div>
    <div id="cuentaDentro" hidden>
      <div id="cuentaTerminos" hidden>
        <p>Ya casi. Para crear tu cuenta con Google falta un paso.</p>
        <label class="cuenta-acepto"><input type="checkbox" id="cuentaAcepto3"> <span>Acepto el <a href="./privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a> y los <a href="./terminos.html" target="_blank" rel="noopener">términos</a>.</span></label>
        <button class="btn" id="cuentaAceptar" type="button">Aceptar y continuar</button>
        <p class="hint">Si cierras esta ventana sin aceptar, saldrás de la cuenta.</p>
      </div>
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
      <p class="hint solo-tienda">La versión Pro llegará pronto a esta app. Si ya eres Pro, entra con tu cuenta y la tendrás aquí también.</p>
      <div id="cuentaPro" class="no-tienda">
        <p class="hint">Pro: cartas ilimitadas, textos extendidos de la enciclopedia y el clima de cualquier día.</p>
        <div class="cuenta-planes">
          <button class="btn" type="button" data-plan="mensual"></button>
          <button class="btn-ghost" type="button" data-plan="anual"></button>
        </div>
        <p class="hint">Pago seguro con tarjeta a través de Mercado Pago. Puedes cancelar cuando quieras desde aquí.</p>
      </div>
      <details id="cuentaCupon" class="no-tienda">
        <summary>¿Tienes un cupón?</summary>
        <label for="cuentaCuponCodigo">Código del cupón</label>
        <input id="cuentaCuponCodigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30">
        <button class="btn-ghost" id="cuentaCuponUsar" type="button">Usar cupón</button>
      </details>
      <div id="cuentaPago" class="no-tienda" hidden>
        <p style="margin:12px 0 4px"><b id="cuentaPagoTit"></b></p>
        <label class="cuenta-acepto"><input type="checkbox" id="cuentaAcepto2"> <span>Acepto el <a href="./privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a> y los <a href="./terminos.html" target="_blank" rel="noopener">términos</a>.</span></label>
        <div id="cuentaTarjeta"></div>
        <p class="hint">Los datos de tu tarjeta van directo a Mercado Pago; la app no los ve ni los guarda. Se cobra hoy y luego cada periodo hasta que canceles.<span id="cuentaPagoCupon" hidden> El precio con descuento se mantiene mientras siga activa tu suscripción.</span></p>
        <button class="btn-ghost" id="cuentaPagoVolver" type="button">Volver</button>
      </div>
      <div id="cuentaSus" class="no-tienda" hidden>
        <p class="hint" id="cuentaSusTxt"></p>
        <button class="btn-ghost" id="cuentaCancelar" type="button">Cancelar suscripción</button>
      </div>
      <details id="cuentaClave">
        <summary id="cuentaClaveTit"></summary>
        <form id="cuentaClaveForm" novalidate>
          <input type="hidden" name="email" autocomplete="username" id="cuentaClaveCorreo">
          <label for="cuentaClaveNueva">Contraseña nueva</label>
          <div class="cta-clave"><input id="cuentaClaveNueva" name="new-password" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false"><button type="button" class="cta-ver" id="cuentaVer2" aria-label="Ver contraseña">Ver</button></div>
          <p class="hint">Al menos ${LARGO_CLAVE} caracteres. Con ella entras sin esperar el correo.</p>
          <button class="btn-ghost" id="cuentaGuardarClave" type="submit">Guardar contraseña</button>
        </form>
      </details>
      <button class="btn-ghost" id="cuentaSalir" type="button">Cerrar sesión</button>
      <details id="cuentaBorrar">
        <summary>Borrar mi cuenta</summary>
        <p class="hint">Se borran para siempre tus cartas guardadas, tu diario, tu foto y tu suscripción (si tienes una activa, se cancela y ya no se cobra). No se puede deshacer.</p>
        <label for="cuentaBorrarTexto">Para confirmar, escribe BORRAR</label>
        <input id="cuentaBorrarTexto" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="10">
        <button class="btn-ghost" id="cuentaBorrarSi" type="button">Borrar mi cuenta para siempre</button>
      </details>
    </div>`;
  document.body.appendChild(d);
  const $ = id => document.getElementById(id);
  ponerModo('entrar'); buscarGoogle();
  $('cuentaForm').onsubmit = e => { e.preventDefault(); entrarOCrear(); };
  $('cuentaCambiar').onclick = () => irAPaso(modo === 'entrar' ? 'crear' : 'entrar');
  $('cuentaOlvido').onclick = () => irAPaso('clave');
  $('cuentaEnlace').onclick = () => irAPaso('enlace');
  $('cuentaReenviar').onclick = e => pedirCorreo(e.currentTarget, enviado.tipo, enviado.correo);
  // El aviso está arriba: si la ventana es larga y se había bajado, se sube para que siempre se vea.
  new MutationObserver(() => { if ($('cuentaNota').textContent) d.scrollTop = 0; }).observe($('cuentaNota'), { childList: true, characterData: true, subtree: true });
  $('cuentaGoogle').onclick = entrarConGoogle;
  $('cuentaClaveForm').onsubmit = e => { e.preventDefault(); guardarClave(); };
  $('cuentaAceptar').onclick = aceptarTerminos;
  botonVer($('cuentaVer1'), $('cuentaClaveEntrar')); botonVer($('cuentaVer2'), $('cuentaClaveNueva'));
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
  $('cuentaBorrarSi').onclick = borrarCuenta;
  d.addEventListener('close', () => { cerrarPago(); cancelarPendiente = false; if (usuario) escribir(K_CUPON, '');
    marcarClave(false); if (usuario) pintarVentana();
    if (faltaAceptar()) sb.auth.signOut({ scope: 'local' }); });
  $('cuentaSalir').onclick = async () => { await borrarTextosPro(); await sb.auth.signOut({ scope: 'local' }); /* solo en este dispositivo */ escribir(K_PLAN, 'gratis'); escribir(K_PERSONA, {}); location.reload(); };
  return d;
}

function pintarVentana() {
  const $ = id => document.getElementById(id);
  if (!$('cuentaDlg')) return;
  document.documentElement.classList.toggle('con-sesion', !!usuario);
  $('cuentaFuera').hidden = !!usuario; $('cuentaDentro').hidden = !usuario;
  if (!usuario) ponerModo(modo);
  else {
    const terminos = faltaAceptar(), clave = !terminos && pideClave();
    $('cuentaTit').textContent = terminos ? 'Un último paso' : clave ? 'Elige tu contraseña' : 'Tu cuenta';
    $('cuentaDentro').classList.toggle('solo-terminos', terminos); $('cuentaDentro').classList.toggle('solo-clave', clave);
    $('cuentaTerminos').hidden = !terminos;
    if (clave) { $('cuentaClave').open = true; if ($('cuentaDlg').open && document.activeElement !== $('cuentaClaveNueva')) $('cuentaClaveNueva').focus(); }
    $('cuentaClaveTit').textContent = tieneClave() ? 'Cambiar mi contraseña' : 'Crear una contraseña';
    $('cuentaClaveCorreo').value = usuario.email;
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
    btn.append(usuario || pendiente ? 'Mi cuenta' : 'Entrar');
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
  document.getElementById('cuentaNota').textContent = !usuario && pendiente ? 'Tu sesión sigue guardada en este dispositivo. Se abrirá sola en cuanto haya conexión.' : '';
  if (!d.open) d.showModal(); pintarVentana();
}

/** «¿Ya tienes Pro? Inicia sesión», para poner junto a los candados. Se oculta solo si ya hay sesión. */
export function enlaceYaPro() {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ya-pro'; b.textContent = '¿Ya tienes Pro? Inicia sesión'; b.onclick = abrirCuenta;
  return b;
}

/** La sesión está guardada pero no se pudo renovar: se intenta otra vez, sin pedirle nada a la persona. */
let reintentando = false;
function reintentarSesion() {
  if (reintentando) return; reintentando = true;
  // Supabase no vuelve a preguntar hasta un rato después de un fallo; mientras tanto esto no gasta red.
  const probar = () => { if (pendiente) sb.auth.getSession().catch(() => {}); else { clearInterval(reloj); reintentando = false; removeEventListener('online', probar); } };
  const reloj = setInterval(probar, 10000);
  addEventListener('online', probar);
}

/** Arranca las cuentas. cambio('plan'|'perfiles') avisa a la app para que se actualice. */
export async function iniciarCuentas(cambio) {
  if (!CUENTAS.activa) return;
  alCambiar = cambio || alCambiar;
  const btn = document.getElementById('cuentaBtn');
  if (btn) { btn.hidden = false; btn.onclick = abrirCuenta; btn.classList.add('cuenta-btnfoto'); }
  try { await cargarSupabase(); } catch { console.warn('Sin conexión: cuentas no disponibles'); return; }
  // Lo que trae la dirección al volver de un correo o de Google (Supabase la limpia al leerla).
  const vuelta = new URLSearchParams(location.hash.slice(1)), consulta = new URLSearchParams(location.search);
  if (vuelta.get('type') === 'recovery' && vuelta.has('access_token')) marcarClave(true);
  const falloVuelta = vuelta.get('error_code') || vuelta.get('error') || (consulta.has('error_description') && consulta.get('error')) || '';
  if (falloVuelta) history.replaceState(null, '', location.pathname);
  pendiente = haySesionGuardada();
  sb = window.supabase.createClient(CUENTAS.url, CUENTAS.clave, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });
  crearVentana(); pintarVentana();
  // Promoción del día (se enciende y apaga en Supabase: ajuste pro_libre_hasta).
  // Con mala conexión no se espera más de 4 s: la sesión no debe depender de esto.
  try { const r = await Promise.race([sb.rpc('promo_activa'), new Promise(ok => setTimeout(ok, 4000))]); promo = !!r && !r.error && r.data === true; } catch { promo = false; }
  if (promo && CUENTAS.cobro) {
    if (planInicial() !== 'pro') { escribir(K_PLAN, 'pro'); alCambiar('plan'); }
    avisoPromo();
  }
  const parametros = new URLSearchParams(location.search), vueltaDePago = parametros.has('pago');
  let cuponPorEnlace = (parametros.get('cupon') || '').trim().toUpperCase().slice(0, 30);
  if (cuponPorEnlace) { escribir(K_CUPON, cuponPorEnlace); history.replaceState(null, '', location.pathname + location.hash); }
  sb.auth.onAuthStateChange((ev, s) => {
    // Sin conexión no se puede renovar la sesión, pero sigue guardada: no es lo mismo que haber salido.
    if (!s && ev !== 'SIGNED_OUT' && haySesionGuardada()) { pendiente = true; pintarVentana(); reintentarSesion(); return; }
    pendiente = false;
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
        const d = document.getElementById('cuentaDlg');
        if (faltaAceptar()) { if (!d.open) abrirCuenta(); return; }   // sigue en aceptarTerminos()
        if (pideClave() && !d.open) abrirCuenta();
        await trasEntrar(ev === 'SIGNED_IN');
      }, 0);
    }
  });
  if (falloVuelta && !haySesionGuardada()) {
    abrirCuenta();
    document.getElementById('cuentaNota').textContent = /otp|expired/i.test(falloVuelta)
      ? 'Ese enlace ya venció o ya se usó. Entra con tu contraseña o pide otro.' : 'No se completó la entrada. Inténtalo de nuevo o entra con tu correo.';
  }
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
