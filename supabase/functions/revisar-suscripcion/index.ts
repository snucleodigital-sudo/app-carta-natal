// La persona que ha iniciado sesión pide revisar su suscripción: se pregunta a Mercado Pago
// por sus suscripciones (por external_reference = "<id>|mensual" o "<id>|anual") y se guarda
// el estado en "suscripciones". Sirve al volver del pago y al abrir la app, aunque el aviso
// (webhook) de Mercado Pago no haya llegado. Secretos: MP_ACCESS_TOKEN.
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const supa = createClient(url, clave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supa.auth.getUser();
  if (!user) return json({ error: "Inicia sesión primero" }, 401);

  const token = Deno.env.get("MP_ACCESS_TOKEN")!;
  let mejor: Record<string, unknown> | null = null;
  for (const plan of ["mensual", "anual"]) {
    const r = await fetch(`https://api.mercadopago.com/preapproval/search?external_reference=${encodeURIComponent(`${user.id}|${plan}`)}&limit=20`,
      { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) { console.error("búsqueda MP", r.status, await r.text()); continue; }
    const { results = [] } = await r.json();
    for (const p of results) {
      // Mercado Pago puede devolver suscripciones de otros planes: solo cuentan las de esta persona y este plan.
      if (p.external_reference !== `${user.id}|${plan}`) continue;
      // Gana la autorizada; si no hay, la más reciente.
      const a = p.status === "authorized", b = mejor?.status === "authorized";
      if (!mejor || (a && !b) || (a === b && String(p.last_modified ?? "") > String(mejor.last_modified ?? ""))) mejor = { ...p, plan };
    }
  }
  if (!mejor) return json({ pro: false, estado: null });

  const db = createClient(url, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
  const fila: Record<string, unknown> = {
    user_id: user.id, mp_id: mejor.id, plan: mejor.plan, estado: mejor.status ?? "pending",
    actualizado: new Date().toISOString(),
  };
  if (mejor.status === "authorized") fila.pagado_hasta = mejor.next_payment_date ?? null;
  const { error } = await db.from("suscripciones").upsert(fila, { onConflict: "user_id" });
  if (error) { console.error("guardar", error); return json({ error: "No se pudo guardar" }, 500); }
  return json({ pro: mejor.status === "authorized", estado: mejor.status });
});
