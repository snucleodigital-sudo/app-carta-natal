/* Fecha en tres casillas (día, mes y año) en lugar del calendario del teléfono, que obliga a
   pasar mes por mes para llegar a una fecha de nacimiento.
   El <input type="date"> original se queda oculto y sigue siendo «la fecha»: el resto de la app
   lee y escribe su .value (AAAA-MM-DD) y escucha sus eventos como siempre. */
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const CSS = `
.fecha3{display:grid;grid-template-columns:minmax(0,3.2em) minmax(0,1fr) minmax(0,4.6em);gap:8px}
.fecha3 input,.fecha3 select{width:100%;min-width:0;background-color:var(--field);border:1px solid var(--line);border-radius:3px;padding:11px 8px;min-height:44px;font:inherit;font-size:16px;color:inherit}
.fecha3 input{text-align:center}
.fecha3 select{appearance:none;-webkit-appearance:none;padding-right:26px;text-overflow:ellipsis;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%238C7A6A' stroke-width='1.6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 9px center;background-size:11px}`;

/** Convierte el <input type="date"> en tres casillas. */
export function fechaEnPartes(input) {
  if (!document.getElementById('fecha3css')) {
    const s = document.createElement('style'); s.id = 'fecha3css'; s.textContent = CSS; document.head.appendChild(s);
  }
  const etiqueta = document.querySelector(`label[for="${input.id}"]`), nombre = etiqueta.textContent;
  etiqueta.id = input.id + 'Lbl';
  const caja = document.createElement('div');
  caja.className = 'fecha3'; caja.setAttribute('role', 'group'); caja.setAttribute('aria-labelledby', etiqueta.id);
  const casilla = (sufijo, ejemplo, largo) => {
    const i = document.createElement('input');
    Object.assign(i, { type: 'text', inputMode: 'numeric', placeholder: ejemplo, maxLength: largo, autocomplete: 'off', id: input.id + sufijo });
    i.setAttribute('aria-label', `${sufijo === 'Dia' ? 'Día' : 'Año'}, ${nombre.toLowerCase()}`);
    return i;
  };
  const dia = casilla('Dia', 'Día', 2), anio = casilla('Anio', 'Año', 4);
  const mes = document.createElement('select');
  mes.id = input.id + 'Mes'; mes.setAttribute('aria-label', `Mes, ${nombre.toLowerCase()}`);
  mes.append(new Option('Mes', ''), ...MESES.map((m, i) => new Option(m, String(i + 1))));
  caja.append(dia, mes, anio);
  input.after(caja); input.hidden = true; input.required = false;
  etiqueta.htmlFor = dia.id;

  const nativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const repartir = iso => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    anio.value = m ? m[1] : ''; mes.value = m ? String(+m[2]) : ''; dia.value = m ? String(+m[3]) : '';
  };
  // Fecha completa y real (el 31 de febrero no vale); si no, ''.
  const juntar = () => {
    const d = +dia.value, me = +mes.value, a = +anio.value;
    if (!/^\d{4}$/.test(anio.value) || !me || !d) return '';
    const f = new Date(Date.UTC(2000, 0, 1)); f.setUTCFullYear(a, me - 1, d);
    if (f.getUTCMonth() !== me - 1 || f.getUTCDate() !== d) return '';
    return `${anio.value}-${String(me).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  Object.defineProperty(input, 'value', {
    configurable: true,
    get() { return nativo.get.call(input); },
    set(v) { nativo.set.call(input, v); repartir(nativo.get.call(input)); },
  });
  input.focus = o => (!dia.value ? dia : !mes.value ? mes : !anio.value ? anio : dia).focus(o);
  /** Qué falta o qué está mal, en palabras; '' si la fecha está bien. */
  input.problema = () => {
    if (nativo.get.call(input)) return '';
    if (!dia.value && !mes.value && !anio.value) return `Falta la ${nombre.toLowerCase()}.`;
    if (!dia.value) return 'Falta el día.';
    if (!mes.value) return 'Falta el mes.';
    if (!/^\d{4}$/.test(anio.value)) return anio.value ? 'Escribe el año con sus cuatro cifras, por ejemplo 1990.' : 'Falta el año.';
    return 'Esa fecha no existe. Revisa el día y el mes.';
  };
  const cambio = tipo => {
    nativo.set.call(input, juntar());
    input.dispatchEvent(new Event(tipo, { bubbles: true }));
  };
  for (const c of [dia, anio]) c.addEventListener('input', e => { e.stopPropagation(); c.value = c.value.replace(/\D/g, ''); cambio('input'); });
  mes.addEventListener('input', e => { e.stopPropagation(); cambio('input'); });
  for (const c of [dia, mes, anio]) c.addEventListener('change', e => { e.stopPropagation(); cambio('change'); });
  input.form?.addEventListener('reset', () => setTimeout(() => repartir('')));
  repartir(nativo.get.call(input));   // por si el navegador ya traía una fecha
}
