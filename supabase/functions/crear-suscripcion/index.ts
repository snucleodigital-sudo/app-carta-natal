// Crea una suscripción Pro en Mercado Pago para la persona que ha iniciado sesión
// y devuelve el enlace de pago (init_point). Secretos necesarios en Supabase:
//   MP_ACCESS_TOKEN  (Access Token de Mercado Pago, de prueba o de producción)
// Opcionales: PRECIO_MENSUAL (79), PRECIO_ANUAL (599), APP_URL (a dónde vuelve tras pagar).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Clave pública del proyecto (nueva "publishable" o, si no, la antigua "anon").
function clavePublica(): string {
  try { const ks = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}"); const k = ks.default ?? Object.values(ks)[0]; if (k) return k as string; } catch (_) { /* sigue */ }
  return Deno.env.get("SUPABASE_ANON_KEY")!;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  // ¿Quién lo pide? Se comprueba con la sesión de Supabase.
  const supa = createClient(Deno.env.get("SUPABASE_URL")!, clavePublica(), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supa.auth.getUser();
  if (!user?.email) return json({ error: "Inicia sesión primero" }, 401);

  const { plan, volver } = await req.json().catch(() => ({}));
  const anual = plan === "anual";
  const precio = Number(Deno.env.get(anual ? "PRECIO_ANUAL" : "PRECIO_MENSUAL") ?? (anual ? 599 : 79));
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) return json({ error: "Falta configurar Mercado Pago" }, 500);

  // A dónde vuelve la persona tras pagar: la página desde la que vino (si es https) o APP_URL.
  const backUrl = typeof volver === "string" && /^https:\/\//.test(volver)
    ? volver : (Deno.env.get("APP_URL") ?? "https://cielo.nucleodigital.studio/");

  const r = await fetch("https://api.mercadopago.com/preapproval", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      reason: anual ? "Núcleo Astrológico Pro (anual)" : "Núcleo Astrológico Pro (mensual)",
      external_reference: `${user.id}|${anual ? "anual" : "mensual"}`,
      payer_email: Deno.env.get("MP_PAYER_EMAIL_PRUEBA") || user.email,
      back_url: backUrl,
      status: "pending",
      auto_recurring: {
        frequency: anual ? 12 : 1,
        frequency_type: "months",
        transaction_amount: precio,
        currency_id: "MXN",
      },
    }),
  });
  const mp = await r.json();
  if (!r.ok || !mp.init_point) {
    console.error("Mercado Pago respondió", r.status, JSON.stringify(mp));
    return json({ error: "Mercado Pago no pudo crear la suscripción", detalle: mp?.message ?? null }, 502);
  }
  return json({ url: mp.init_point, id: mp.id });
});
