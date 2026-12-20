// Recibe los avisos (webhooks) de Mercado Pago cuando una suscripción cambia o se cobra,
// pregunta a Mercado Pago el estado real y lo guarda en la tabla "suscripciones".
// No se fía del contenido del aviso: siempre vuelve a consultar a Mercado Pago con el Access Token.
// Desplegar con "Verify JWT" desactivado (Mercado Pago no envía sesión de Supabase).
// Secretos: MP_ACCESS_TOKEN.
import { createClient } from "npm:@supabase/supabase-js@2";

function claveSecreta(): string {
  try { const ks = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); const k = ks.default ?? Object.values(ks)[0]; if (k) return k as string; } catch (_) { /* sigue */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

const ok = () => new Response("ok", { status: 200 });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const cuerpo = await req.json().catch(() => ({} as Record<string, unknown>));
  // Mercado Pago manda el tipo y el id en el cuerpo o en la dirección, según el tipo de aviso.
  const tipo = String(cuerpo.type ?? cuerpo.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  const id = String((cuerpo.data as Record<string, unknown> | undefined)?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (!id) return ok();

  const token = Deno.env.get("MP_ACCESS_TOKEN")!;
  const mp = (ruta: string) => fetch(`https://api.mercadopago.com${ruta}`, { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => (r.ok ? r.json() : null));

  // Llegar al id de la suscripción (preapproval) según el aviso.
  let preId: string | null = null;
  if (tipo.includes("preapproval") && !tipo.includes("authorized_payment")) preId = id;
  else if (tipo.includes("authorized_payment")) preId = (await mp(`/authorized_payments/${id}`))?.preapproval_id ?? null;
  if (!preId) return ok(); // otros avisos (pagos sueltos, etc.) no cambian Pro

  const pre = await mp(`/preapproval/${preId}`);
  if (!pre?.external_reference) return ok();
  const [userId, plan] = String(pre.external_reference).split("|");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return ok();

  // Pro dura hasta el siguiente cobro; si cancela, conserva lo ya pagado.
  const pagadoHasta = pre.next_payment_date ?? null;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, claveSecreta());
  const { error } = await db.from("suscripciones").upsert({
    user_id: userId,
    mp_id: pre.id,
    plan: plan ?? null,
    estado: pre.status ?? "pending",
    pagado_hasta: pre.status === "authorized" ? pagadoHasta : undefined,
    actualizado: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) { console.error("No se pudo guardar", error); return new Response("error", { status: 500 }); }
  return ok();
});
