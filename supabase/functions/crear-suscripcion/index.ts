// Crea la suscripción Pro con la tarjeta que la persona escribió en el formulario de Mercado Pago
// dentro de la app (Card Payment Brick). El formulario entrega un "token" de un solo uso: la app
// nunca ve ni guarda el número de tarjeta. Así nadie tiene que entrar a su cuenta de Mercado Pago
// y no importa con qué correo tenga (o no) cuenta allí.
// Secretos en Supabase: MP_ACCESS_TOKEN (de prueba o de producción).
// Opcionales: PRECIO_MENSUAL (79), PRECIO_ANUAL (599), MP_PAYER_EMAIL_PRUEBA (solo pruebas:
// correo del comprador de prueba; con credenciales de prueba Mercado Pago no acepta otro correo).
import { createClient } from "npm:@supabase/supabase-js@2";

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

// Mensajes de Mercado Pago traducidos a algo que se entienda.
function explicar(mp: Record<string, unknown>): string {
  const m = JSON.stringify(mp).toLowerCase();
  if (m.includes("cvv")) return "Revisa el código de seguridad de la tarjeta.";
  if (m.includes("insufficient")) return "La tarjeta no tiene saldo suficiente.";
  if (m.includes("rejected") || m.includes("declined") || m.includes("cc_rejected")) return "El banco rechazó la tarjeta. Prueba con otra.";
  if (m.includes("card_token") || m.includes("token")) return "Los datos de la tarjeta caducaron. Vuelve a escribirlos.";
  return "Mercado Pago no pudo activar la suscripción. Inténtalo de nuevo o con otra tarjeta.";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const supa = createClient(url, clave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supa.auth.getUser();
  if (!user?.email) return json({ error: "Inicia sesión primero" }, 401);

  const { plan, token: cardToken, correo } = await req.json().catch(() => ({}));
  if (typeof cardToken !== "string" || !cardToken) return json({ error: "Faltan los datos de la tarjeta" }, 400);
  const anual = plan === "anual";
  const precio = Number(Deno.env.get(anual ? "PRECIO_ANUAL" : "PRECIO_MENSUAL") ?? (anual ? 599 : 79));
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) return json({ error: "Falta configurar Mercado Pago" }, 500);

  const correoPagador = typeof correo === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo) ? correo : user.email;
  const crear = (email: string) => fetch("https://api.mercadopago.com/preapproval", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`, "Content-Type": "application/json",
      "X-Idempotency-Key": `${cardToken}-${email}`,          // si se repite la petición, no se cobra dos veces
    },
    body: JSON.stringify({
      reason: anual ? "Núcleo Astrológico Pro (anual)" : "Núcleo Astrológico Pro (mensual)",
      external_reference: `${user.id}|${anual ? "anual" : "mensual"}`,
      payer_email: email,
      card_token_id: cardToken,
      back_url: "https://cielo.nucleodigital.studio/",
      status: "authorized",
      auto_recurring: {
        frequency: anual ? 12 : 1,
        frequency_type: "months",
        transaction_amount: precio,
        currency_id: "MXN",
      },
    }),
  }).then(async (r) => ({ ok: r.ok, status: r.status, mp: await r.json().catch(() => ({})) }));

  // En pruebas Mercado Pago exige que quien paga sea su comprador de prueba (si no, CC_VAL_433).
  // MP_PAYER_EMAIL_PRUEBA se borra al pasar a producción.
  const res = await crear(Deno.env.get("MP_PAYER_EMAIL_PRUEBA") || correoPagador);
  if (!res.ok || !res.mp?.id) {
    console.error("Mercado Pago respondió", res.status, JSON.stringify(res.mp));
    return json({ error: explicar(res.mp), detalle: res.mp?.message ?? null }, 502);
  }
  const pre = res.mp;

  // Se guarda ya (sin esperar el aviso de Mercado Pago).
  const db = createClient(url, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
  const fila: Record<string, unknown> = {
    user_id: user.id, mp_id: pre.id, plan: anual ? "anual" : "mensual",
    estado: pre.status ?? "pending", actualizado: new Date().toISOString(),
  };
  if (pre.status === "authorized") fila.pagado_hasta = pre.next_payment_date ?? null;
  const { error } = await db.from("suscripciones").upsert(fila, { onConflict: "user_id" });
  if (error) console.error("guardar", error);

  return json({ ok: true, estado: pre.status, pro: pre.status === "authorized" });
});
