/* ===== Respuestas modelo del panel (solicitudes.html) =====
   Cada texto se arma con los datos de la solicitud y con lo que Luciérnaga escribe en los campos.
   Lo que falta sale como hueco para que el correo no se pueda abrir sin completarlo.
   Al cambiar este archivo, cambia su nombre en solicitudes.html. */
const FIRMA = 'Con cariño,\nLuciérnaga\nTarotista y astróloga · Núcleo Astrológico';
const fechaLarga = f => new Date(f + 'T12:00:00Z').toLocaleDateString('es-MX', { dateStyle: 'long', timeZone: 'UTC' });
export const nacimiento = s => `${fechaLarga(s.fecha)}, ${s.hora ? `${s.hora} h` : 'hora desconocida'}, ${s.lugar}`;

// recordar: se guarda en este aparato para la próxima respuesta del mismo servicio
export const CAMPOS = {
  pago: { rotulo: 'Link o datos de pago (opcional)', opcional: true, recordar: true },
  plazo: { rotulo: 'Plazo de entrega', hueco: 'plazo', ejemplo: '5 días hábiles', recordar: true },
  medio: { rotulo: '¿Por dónde será?', hueco: 'medio', valor: 'videollamada', recordar: true },
  horarios: { rotulo: 'Horarios que ofreces, uno por línea (hora del centro de México)', hueco: 'horarios', lineas: true, ejemplo: 'Jueves 21 de enero, 5:00 p. m.' },
  entrega: { rotulo: 'Fecha límite de entrega', hueco: 'fecha de entrega', ejemplo: 'el viernes 22 de enero' },
  cita: { rotulo: 'Día y hora de la cita (hora del centro de México)', hueco: 'día y hora', ejemplo: 'el jueves 21 de enero a las 5:00 p. m.' },
  enlace: { rotulo: 'Enlace para conectarse', hueco: 'enlace' },
};

// Sin link de pago todavía: el correo sale igual y dice que la forma de pago llega después.
const pagar = (v, aqui) => v.pago ? `${aqui}\n${v.pago}` : 'En un siguiente correo te envío la forma de pago.';
const cita = (asunto, abre, pide) => ({ asunto, campos: ['medio', 'horarios', 'pago'],
  texto: (s, v) => `${abre(v)}\n\nTengo estos horarios disponibles (hora del centro de México):\n${v.horarios}\n\nDime cuál prefieres y ${pide} ${v.pago ? pagar(v, 'Tu lugar queda reservado al hacer tu pago aquí:') : `${pagar(v)} Tu lugar queda reservado al hacer tu pago.`}\n\nDespués te envío la confirmación y el enlace para conectarnos.${s.tipo === 'tarot' && !s.mensaje ? '\n\nSi ya sabes qué tema quieres mirar, cuéntamelo también.' : ''}` });
const PRIMERA = {
  informe: { asunto: 'Tu informe de carta astral', campos: ['pago', 'plazo'],
    texto: (s, v) => `¡Gracias por tu solicitud! Tu informe de carta astral cuesta ${v.precio} e incluye la respuesta a 3 preguntas tuyas.\n\n${pagar(v, 'Para empezar, haz tu pago aquí:')}\n\n${s.mensaje ? `Esto es lo que me preguntaste:\n${s.mensaje}\n\nSi quieres cambiar o completar tus 3 preguntas, responde a este correo.` : `${v.pago ? 'Después' : 'Mientras tanto'}, responde a este correo con tus 3 preguntas.`} Revisa también que tus datos de nacimiento sean correctos: ${nacimiento(s)}.\n\nRecibirás tu informe en este correo en un plazo de ${v.plazo} a partir de tu pago.` },
  pregunta: { asunto: 'Tu pregunta sobre tu carta', campos: ['pago', 'plazo'],
    texto: (s, v) => `¡Gracias por escribir! Ya leí tu pregunta y con gusto la reviso con tu carta:\n${s.mensaje}\n\nEl costo es de ${v.precio}. ${pagar(v, 'Puedes hacer tu pago aquí:')}\n\nPara responderte bien, revisa que tus datos de nacimiento sean correctos: ${nacimiento(s)}.\n\nTe enviaré la respuesta a este correo en un plazo de ${v.plazo} a partir de tu pago.` },
  consulta: cita('Agendemos tu consulta astrológica', v => `¡Gracias por tu interés! La consulta dura 1 hora, es por ${v.medio} y cuesta ${v.precio}.`,
    'envíame tu fecha, hora y lugar de nacimiento.'),
  tarot: cita('Agendemos tu lectura de tarot', v => `¡Gracias por tu interés! La lectura dura 1 hora, es por ${v.medio}, incluye tu consulta numerológica y cuesta ${v.precio}.`,
    'envíame tu nombre completo y tu fecha de nacimiento para preparar tu numerología.'),
};
const entrega = (asunto, que) => ({ asunto, campos: ['entrega'], texto: (s, v) => `Recibí tu pago, ¡muchas gracias! ${que} llegará a este correo a más tardar ${v.entrega}.` });
const vernos = asunto => ({ asunto, campos: ['cita', 'enlace'], texto: (s, v) => `Recibí tu pago, ¡muchas gracias! Nos vemos ${v.cita} (hora del centro de México), en este enlace:\n${v.enlace}` });
const PAGADO = {
  informe: entrega('Recibí tu pago: tu informe está en camino', 'Tu informe'),
  pregunta: entrega('Recibí tu pago: tu respuesta está en camino', 'Mi respuesta'),
  consulta: vernos('Tu consulta astrológica está confirmada'),
  tarot: vernos('Tu lectura de tarot está confirmada'),
};
export const modelo = (tipo, pagado) => (pagado ? PAGADO : PRIMERA)[tipo];

/** Trozos del correo: texto normal o {hueco}. valores: lo escrito en los campos. */
export function armar(s, pagado, valores, precio) {
  const m = modelo(s.tipo, pagado), v = { precio };
  for (const c of m.campos) {
    const x = (valores[c] || '').trim();
    v[c] = !x && CAMPOS[c].opcional ? '' : !x ? `\u0001${CAMPOS[c].hueco}\u0001` : CAMPOS[c].lineas ? x.split(/\n+/).map(l => `- ${l.trim()}`).join('\n') : x;
  }
  const texto = `Hola, ${s.nombre}:\n\n${m.texto(s, v)}\n\n${FIRMA}`;
  return texto.split('\u0001').map((t, i) => i % 2 ? { hueco: t } : t);
}
