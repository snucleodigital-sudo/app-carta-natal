/* ===== servicios.html: servicios extra, detrás del enlace discreto «¿Te quedaste con dudas?» =====
   Informe de carta astral, una pregunta, consulta astrológica y lectura de tarot.
   Aquí no se cobra nada: se guarda lo que la persona pide (supabase/migrations/029) y se le responde por correo.
   Al cambiar este archivo, cambia su nombre en servicios.html, solicitudes.html y sw.js. */
// Precios en pesos mexicanos, decididos por Lorena (2026-12-30). También los usa solicitudes.html.
export const SERVICIOS = {
  informe: { titulo: 'Informe de carta astral', precio: 555, detalle: 'Llega a tu correo e incluye la respuesta a 3 preguntas tuyas.',
    natal: true, pregunta: 'Tus 3 preguntas (opcional)', boton: 'Pedir mi informe' },
  pregunta: { titulo: 'Una pregunta', precio: 333, detalle: 'Luciérnaga responde una duda concreta sobre tu carta.',
    natal: true, pregunta: 'Tu pregunta', obligatoria: true, boton: 'Enviar mi pregunta' },
  consulta: { titulo: 'Consulta astrológica', precio: 1500, detalle: 'Una hora con Luciérnaga para hablar de tu carta y resolver tus dudas.',
    pregunta: '¿Qué te gustaría consultar?', obligatoria: true, boton: 'Pedir mi consulta' },
  tarot: { titulo: 'Lectura de tarot', precio: 1500, detalle: 'Una hora con Luciérnaga. Incluye tu consulta numerológica.',
    pregunta: '¿Qué te gustaría consultar? (opcional)', boton: 'Pedir mi lectura' },
};
export const pesos = n => `$${n.toLocaleString('es-MX')} MXN`;
const ESTILO = `
.sv-op{list-style:none;margin:0 auto;padding:0;max-width:720px;border-bottom:1px solid var(--line)}
.sv-op button{display:grid;grid-template-columns:1fr auto;gap:4px 16px;align-items:baseline;width:100%;padding:18px 4px;border:0;border-top:1px solid var(--line);background:none;color:var(--fg);font:inherit;text-align:left;cursor:pointer}
.sv-op b{font:400 25px/1.1 var(--f-display)}
.sv-op i{font-style:normal;font-weight:700;color:var(--accent);white-space:nowrap}
.sv-op small{font-size:15px;line-height:1.45;color:var(--muted)}
.sv-op u{font-size:14px;color:var(--accent);text-underline-offset:3px;justify-self:end}
.sv-op button:hover b{color:var(--accent)}
.sv-dlg form{display:grid;gap:14px;margin-top:10px}
.sv-dlg p{margin:0;line-height:1.5}.sv-dlg .tj-cab{align-items:flex-start;gap:12px}
.sv-dlg label:not(.tj-casilla){display:grid;gap:6px;font-size:14px;color:var(--muted)}
.sv-dlg input:not([type=checkbox]),.sv-dlg textarea{box-sizing:border-box;width:100%;min-width:0;min-height:46px;padding:10px 12px;font:inherit;font-size:16px;color:var(--fg);background:var(--field);border:1px solid var(--line);border-radius:3px;color-scheme:dark}
.sv-dlg textarea{min-height:110px;resize:vertical}
.sv-dlg [aria-invalid]{border-color:var(--terracota)!important}
.sv-dos{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.sv-dlg .tj-casilla{line-height:1.4}.sv-dlg .tj-casilla input{flex:none}
.sv-dlg a{color:var(--accent)}
.sv-dlg .btn{min-height:48px;padding:12px 22px;border:0;font-family:var(--f-text);cursor:pointer}.sv-dlg .btn:disabled{opacity:.6;cursor:wait}
.sv-pago{padding:12px 14px;border-left:2px solid var(--dorado);background:rgba(242,201,126,.07);font-size:14px}
.sv-err{color:var(--terracota);font-weight:700}.sv-err:empty{display:none}
.sv-miel{position:absolute;left:-9999px}
.sv-fin{display:grid;gap:14px;padding:16px 0 4px}.sv-fin h3{font:400 28px/1.1 var(--f-display);margin:0}`;

/** lista: el <ul> de la página. sb: cliente de Supabase. carta: {nombre, fecha, hora, sinHora, lugar} de la última carta, o null. */
export function iniciarServicios({ lista, sb, carta }) {
  const st = document.createElement('style'); st.textContent = ESTILO; document.head.appendChild(st);
  lista.className = 'sv-op';
  lista.innerHTML = Object.entries(SERVICIOS).map(([k, x]) => `<li><button type="button" data-t="${k}"><b>${x.titulo}</b><i>${pesos(x.precio)}</i><small>${x.detalle}</small><u>Pedir</u></button></li>`).join('');
  lista.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) abrir(b.dataset.t, carta, sb); });
}

function abrir(tipo, c, sb) {
  const T = SERVICIOS[tipo], d = document.createElement('dialog');
  d.className = 'tj sv-dlg'; d.setAttribute('aria-labelledby', 'svdTit');
  const nacimiento = `<div class="sv-dos"><label>Fecha de nacimiento<input type="date" name="fecha" min="1800-01-01" max="2399-12-31" required></label>
      <label>Hora<input type="time" name="hora"></label></div>
      <label class="tj-casilla"><input type="checkbox" name="sinHora"> No sé la hora</label>
      <label>Lugar de nacimiento<input type="text" name="lugar" maxlength="120" placeholder="Ciudad y país" required></label>`;
  const pregunta = `<label>${T.pregunta}<textarea name="mensaje" maxlength="1000"${T.obligatoria ? ' required' : ''}></textarea></label>`;
  d.innerHTML = `<div class="tj-cab"><h2 id="svdTit">${T.titulo}</h2><button type="button" class="tj-x" aria-label="Cerrar">×</button></div>
    <form novalidate><p>${T.detalle}</p>
      <label>Nombre<input type="text" name="nombre" maxlength="80" autocomplete="name" required></label>
      <label>Correo<input type="email" name="correo" maxlength="120" autocomplete="email" inputmode="email" required></label>
      ${T.natal ? nacimiento : ''}${pregunta}
      <label class="sv-miel" aria-hidden="true">No llenar<input type="text" name="web" tabindex="-1" autocomplete="off"></label>
      <p class="sv-pago"><b>${pesos(T.precio)}.</b> Ahora no se te cobra nada: te escribimos para confirmar y darte la forma de pago.</p>
      <label class="tj-casilla"><input type="checkbox" name="acepto" required><span>Acepto el <a href="./privacidad.html" target="_blank" rel="noopener">aviso de privacidad</a></span></label>
      <p class="sv-err" role="alert"></p>
      <button class="btn" type="submit">${T.boton}</button></form>`;
  const f = d.querySelector('form'), campo = n => f.elements[n], err = d.querySelector('.sv-err'), enviar = f.querySelector('[type=submit]');
  if (c) {
    campo('nombre').value = (c.nombre || '').slice(0, 80);
    if (T.natal) { campo('fecha').value = c.fecha || ''; campo('lugar').value = (c.lugar || '').slice(0, 120); campo('hora').value = c.sinHora ? '' : c.hora || ''; campo('sinHora').checked = !!c.sinHora; }
  }
  if (T.natal) { const s = campo('sinHora'), h = campo('hora'); (s.onchange = () => { h.disabled = s.checked; if (s.checked) h.value = ''; })(); }
  sb.auth.getSession().then(({ data }) => { const m = data?.session?.user?.email; if (m && !campo('correo').value) campo('correo').value = m; }).catch(() => {});

  const fallo = (txt, n) => {
    err.textContent = txt; if (!n) return;
    const x = campo(n); x.setAttribute('aria-invalid', 'true'); x.focus(); x.addEventListener('input', () => { x.removeAttribute('aria-invalid'); err.textContent = ''; }, { once: true });
  };
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = ''; f.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    const v = n => campo(n)?.value.trim() || '';
    if (!v('nombre')) return fallo('Escribe tu nombre.', 'nombre');
    if (!/^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]{2,}$/.test(v('correo'))) return fallo('Revisa tu correo: ahí te vamos a responder.', 'correo');
    if (T.natal) {
      if (!v('fecha') || !campo('fecha').validity.valid) return fallo('Elige tu fecha de nacimiento.', 'fecha');
      if (!v('hora') && !campo('sinHora').checked) return fallo('Escribe la hora o marca «No sé la hora».', 'hora');
      if (!v('lugar')) return fallo('Escribe tu lugar de nacimiento.', 'lugar');
    }
    if (T.obligatoria && !v('mensaje')) return fallo(tipo === 'pregunta' ? 'Escribe tu pregunta.' : 'Cuéntanos en una línea qué te gustaría consultar.', 'mensaje');
    if (!campo('acepto').checked) return fallo('Para enviarla, acepta el aviso de privacidad.', 'acepto');
    if (v('web')) return terminar();   // casilla invisible: solo la llenan los robots
    enviar.disabled = true; enviar.textContent = 'Enviando…';
    try {
      const datos = { tipo, nombre: v('nombre'), correo: v('correo'), mensaje: v('mensaje'), fecha: v('fecha'), hora: v('hora'), lugar: v('lugar') };
      const { data: id, error } = await sb.rpc('solicitar', { datos });
      if (error || !id) throw error || new Error('sin respuesta');
      // Aviso por correo a Núcleo Astrológico. Si falla, la solicitud ya quedó guardada en el panel.
      fetch('./aviso-solicitud.php', { method: 'POST', keepalive: true, body: new URLSearchParams({ id }) }).catch(() => {});
      terminar(v('correo'));
    } catch (e2) {
      console.warn('solicitud', e2); enviar.disabled = false; enviar.textContent = T.boton;
      const m = e2?.message || '';
      fallo(m === 'limite' ? 'Ya recibimos varias solicitudes hoy. Inténtalo mañana o escríbenos a hola@nucleodigital.studio.'
        : m === 'datos' ? 'Revisa los datos: algo no tiene el formato esperado.'
        : 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.');
    }
  };
  function terminar(correo = '') {
    const fin = document.createElement('div'); fin.className = 'sv-fin'; fin.tabIndex = -1;
    fin.innerHTML = '<h3></h3><p></p><button type="button" class="btn">Listo</button>';
    fin.querySelector('h3').textContent = 'Recibimos tu solicitud';
    fin.querySelector('p').textContent = `Te escribiremos${correo ? ` a ${correo}` : ''} para confirmar y darte la forma de pago. Si no ves nuestro correo, revisa la carpeta de spam.`;
    fin.querySelector('button').onclick = () => d.close(); f.replaceWith(fin); fin.focus();
  }
  d.querySelector('.tj-x').onclick = () => d.close();
  d.onclose = () => d.remove();   // tocar fuera no cierra: se perdería lo escrito
  document.body.appendChild(d); d.showModal();
}
