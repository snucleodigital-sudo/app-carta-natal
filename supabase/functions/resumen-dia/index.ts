// «Resumen del día»: un texto breve sobre el clima astrológico de una fecha, igual para todas las personas.
// La primera vez que alguien abre la app ese día, esta función calcula el cielo, junta los textos de la
// enciclopedia que le corresponden y Claude Sonnet 5.5 los resume. Queda guardado en resumen_dia (SQL 030)
// y ya no se vuelve a pedir: una llamada a la IA por día, sin gastar preguntas de nadie.
//
// Recibe solo { fecha: 'AAAA-MM-DD' } (el día de quien abre la app). Publicar con «Verify JWT» desactivado.
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import * as A from "npm:astronomy-engine@2.1.19";
import { cieloDelDia } from "./cielo.ts";

const MODELO = "claude-sonnet-5-5", PRECIO = [2, 10]; // dólares por millón de tokens (entrada, salida), dic-2026
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
function clave(nombre: string, antigua: string): string {
  try { const ks = JSON.parse(Deno.env.get(nombre) ?? "{}"); const k = ks.default ?? Object.values(ks)[0]; if (k) return k as string; } catch (_) { /* sigue */ }
  return Deno.env.get(antigua)!;
}

const INSTRUCCIONES = `Escribes el «Resumen del día» de la app Núcleo Astrológico: un texto breve sobre el clima astrológico de hoy, el mismo para todas las personas que abren la app.

Reglas:
- Usa SOLO lo que dicen los textos de la enciclopedia Núcleo que vienen en <temas>. No añadas significados propios ni de otras fuentes. <cielo> dice qué pasa hoy; no lo interpretes por tu cuenta.
- Teje una sola idea del día, no una lista: parte de la Luna y súmale lo más propio de hoy (un eclipse, una Luna nueva o llena, un cambio de signo o el encuentro más exacto). Lo que dura semanas, solo de paso y si aporta. No hace falta nombrarlo todo.
- Es el ambiente colectivo: habla de «hoy», «el ambiente», «puede sentirse». No digas nada sobre la carta de quien lee.
- Español de México, de tú, cálido y claro, para alguien que no sabe astrología. Sin tecnicismos ni grados ni horas exactas. No supongas el género de quien lee.
- Habla de tendencias y posibilidades, nunca de destino ni de hechos concretos. Nada de salud, dinero ni asuntos legales como consejo, ni de muerte o enfermedades. Tampoco asustes: lo tenso se cuenta como algo que se puede cuidar.
- Resume con tus palabras; no copies frases completas de los textos.

Devuelve:
- titulo: una frase corta que resuma el día (máximo 45 caracteres, sin punto final, sin nombres de planetas).
- resumen: 2 párrafos cortos separados por una línea en blanco, de 80 a 110 palabras en total. Puedes marcar con **negritas** una o dos cosas del cielo (p. ej. **Luna en Aries**). Sin títulos ni listas.
- consejo: una sola frase práctica y sencilla para hoy (máximo 110 caracteres).
- fuentes: las direcciones (ruta) de los temas que usaste, de la más a la menos importante (máximo 4).`;
const ESQUEMA = {
  type: "object",
  properties: { titulo: { type: "string" }, resumen: { type: "string" }, consejo: { type: "string" }, fuentes: { type: "array", items: { type: "string" } } },
  required: ["titulo", "resumen", "consejo", "fuentes"], additionalProperties: false,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let fecha = "";
  try { fecha = String((await req.json())?.fecha ?? ""); } catch { /* vacía */ }
  // Solo el día de hoy en algún lugar del mundo (de UTC−12 a UTC+14): no se pueden pedir otras fechas.
  const dia = (h: number) => new Date(Date.now() + h * 3600e3).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < dia(-12) || fecha > dia(14)) return json({ error: "Fecha no disponible." }, 400);

  const url = Deno.env.get("SUPABASE_URL")!;
  const supa = createClient(url, clave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const db = createClient(url, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
  // ¿Ya está escrito, o está apagado para esta persona?
  const { data: hay, error: eHay } = await supa.rpc("resumen_de", { f: fecha });
  if (eHay) { console.error("resumen_de", eHay); return json({ error: "No disponible." }, 500); }
  if (!hay || !hay.falta) return json(hay ?? { apagado: true });
  const { data: turno, error: eTurno } = await db.rpc("resumen_tomar", { f: fecha });
  if (eTurno) { console.error("resumen_tomar", eTurno); return json({ error: "No disponible." }, 500); }
  if (!turno) return json({ falta: true }); // otra petición lo está escribiendo

  let gasto = 0;
  try {
    const { datos, temas } = cieloDelDia(A, fecha);
    const { data: textos, error } = await db.from("textos_pro").select("ruta,texto").in("ruta", temas.map((t) => t.ruta));
    if (error) throw error;
    const porRuta = new Map((textos ?? []).map((r) => [r.ruta, typeof r.texto === "string" ? r.texto : JSON.stringify(r.texto)]));
    const usados = temas.filter((t) => porRuta.has(t.ruta));
    if (!usados.length) throw new Error("sin textos para " + fecha);
    const ia = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
    const m = await ia.messages.create({
      model: MODELO, max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } },
      system: INSTRUCCIONES,
      messages: [{ role: "user", content: `<cielo>\n${datos.join("\n")}\n</cielo>\n\n<temas>\n${usados.map((t) => `<tema ruta="${t.ruta}" titulo="${t.titulo}">\n${porRuta.get(t.ruta)}\n</tema>`).join("\n\n")}\n</temas>` }],
    } as Anthropic.MessageCreateParamsNonStreaming);
    gasto = (m.usage.input_tokens * PRECIO[0] + m.usage.output_tokens * PRECIO[1]) / 1e6;
    const s = JSON.parse(m.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("") || "{}");
    const limpio = (x: unknown, max: number) => String(x ?? "").replace(/[<>]/g, "").trim().slice(0, max);
    const titulo = limpio(s.titulo, 80), resumen = limpio(s.resumen, 1500), consejo = limpio(s.consejo, 200);
    if (m.stop_reason !== "end_turn" || !titulo || resumen.length < 150) throw new Error("respuesta incompleta: " + m.stop_reason);
    const pedidas: string[] = Array.isArray(s.fuentes) ? s.fuentes : [];
    let fuentes = usados.filter((t) => pedidas.includes(t.ruta)).slice(0, 4);
    if (!fuentes.length) fuentes = usados.slice(0, 2);
    await guardar({ titulo, resumen, consejo, fuentes, modelo: m.model });
    return json({ fecha, titulo, resumen, consejo, fuentes });
  } catch (e) {
    console.error("resumen-dia", fecha, e);
    if (gasto) await guardar({}).catch((x) => console.error("anotar gasto", x));
    return json({ error: "No se pudo preparar el resumen." }, 502);
  }

  async function guardar(campos: Record<string, unknown>) {
    const { data } = await db.from("resumen_dia").select("costo_usd").eq("fecha", fecha).single();
    const { error } = await db.from("resumen_dia").update({ ...campos, costo_usd: (Number(data?.costo_usd ?? 0) + gasto).toFixed(5) }).eq("fecha", fecha);
    if (error) throw error;
  }
});
