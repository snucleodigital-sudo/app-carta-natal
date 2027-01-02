// La persona borra su cuenta desde «Mi cuenta» (lo exigen Google Play y App Store).
// 1) Si tiene suscripción de Mercado Pago activa, la cancela para que no se le siga cobrando.
// 2) Borra su foto de perfil. 3) Borra el usuario: sus cartas, diario, suscripción, etc. se borran
//    solas (todas las tablas tienen «on delete cascade»). Mercado Pago conserva sus propios
//    registros de pago, que son los que pide la ley fiscal. Secretos: MP_ACCESS_TOKEN.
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
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const supa = createClient(url, clave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supa.auth.getUser();
  if (!user) return json({ error: "Inicia sesión primero" }, 401);

  const db = createClient(url, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));

  // 1) Cancelar la suscripción de Mercado Pago, si sigue activa.
  const { data: sus } = await db.from("suscripciones").select("mp_id,estado").eq("user_id", user.id).maybeSingle();
  if (sus?.mp_id && sus.estado !== "cancelled") {
    const r = await fetch(`https://api.mercadopago.com/preapproval/${sus.mp_id}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    if (!r.ok) {
      console.error("borrar-cuenta: cancelar MP", r.status, await r.text().catch(() => ""));
      return json({ error: "No pudimos cancelar tu suscripción, así que no borramos la cuenta. Inténtalo de nuevo." }, 502);
    }
  }

  // 2) Foto de perfil (carpeta con su id en «avatares»).
  const { data: fotos } = await db.storage.from("avatares").list(user.id);
  if (fotos?.length) await db.storage.from("avatares").remove(fotos.map((f) => `${user.id}/${f.name}`));

  // 3) El usuario y, en cascada, todos sus datos.
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) { console.error("borrar-cuenta: deleteUser", error.message); return json({ error: "No se pudo borrar la cuenta. Inténtalo de nuevo." }, 500); }
  return json({ ok: true });
});
