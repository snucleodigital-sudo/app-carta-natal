// La persona cancela su suscripción Pro desde «Mi cuenta». Mercado Pago deja de cobrar y
// Pro sigue activo hasta el final del periodo ya pagado (pagado_hasta). Secretos: MP_ACCESS_TOKEN.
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

  const db = createClient(url, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
  const { data: sus } = await db.from("suscripciones").select("mp_id,pagado_hasta").eq("user_id", user.id).maybeSingle();
  if (!sus?.mp_id) return json({ error: "No tienes una suscripción activa" }, 404);

  const r = await fetch(`https://api.mercadopago.com/preapproval/${sus.mp_id}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ status: "cancelled" }),
  });
  const mp = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("cancelar MP", r.status, JSON.stringify(mp)); return json({ error: "No se pudo cancelar. Inténtalo de nuevo." }, 502); }

  await db.from("suscripciones").update({ estado: "cancelled", actualizado: new Date().toISOString() }).eq("user_id", user.id);
  return json({ ok: true, hasta: sus.pagado_hasta });
});
