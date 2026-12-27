// Reporte de la carta en PDF: compra única, reporte incluido en Pro anual y una corrección gratis.
// El PDF se arma en el teléfono; aquí solo se cobra y se decide quién recibe los textos.
// Acciones (POST con sesión): comprar · incluido · corregir · revisar.
// Mercado Pago avisa a esta misma dirección con ?aviso=1 (no hace falta configurar otro webhook).
// Publicar con «Verify JWT» desactivado: la función comprueba la sesión por su cuenta.
// Secretos: MP_ACCESS_TOKEN (cobros reales) y MP_ACCESS_TOKEN_PRUEBA (vendedor de prueba).
// Opcional: MP_PAYER_EMAIL_PRUEBA (correo del comprador de prueba).
import { createClient } from "npm:@supabase/supabase-js@2";
import { huella, limpiarCarta, mismoNombre, rutasValidas } from "./validar.ts";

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
const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
const tokenMP = (prueba: boolean) => Deno.env.get(prueba ? "MP_ACCESS_TOKEN_PRUEBA" : "MP_ACCESS_TOKEN");
const MARCA = "reporte|";

type Pago = { id?: number | string; status?: string; status_detail?: string; external_reference?: string; transaction_amount?: number; currency_id?: string };
/** Estado del pago en Mercado Pago → estado del reporte. */
function estadoDe(p: Pago): string {
  if (p.status === "approved") return "pagado";
  if (p.status === "refunded" || p.status === "charged_back") return "devuelto";
  if (p.status === "rejected" || p.status === "cancelled") return "rechazado";
  return "pendiente"; // pending, in_process, authorized, in_mediation
}
function explicar(p: Pago): string {
  const d = String(p.status_detail ?? "");
  if (d.includes("security_code")) return "Revisa el código de seguridad de la tarjeta.";
  if (d.includes("date")) return "Revisa la fecha de vencimiento de la tarjeta.";
  if (d.includes("card_number")) return "Revisa el número de la tarjeta.";
  if (d.includes("insufficient")) return "La tarjeta no tiene saldo suficiente.";
  if (d.includes("call_for_authorize")) return "Tu banco pide que autorices el pago. Llámale y vuelve a intentarlo.";
  return "El banco rechazó la tarjeta. No se te cobró. Prueba con otra.";
}
/** Guarda lo que dice Mercado Pago. Solo si el pago corresponde a ese reporte, en monto y moneda. */
async function anotar(p: Pago, prueba: boolean): Promise<string | null> {
  const ref = String(p.external_reference ?? "");
  if (!p.id || !ref.startsWith(MARCA)) return null;
  const id = ref.slice(MARCA.length);
  const { data: r } = await db.from("reportes").select("id,precio,prueba,estado,mp_pago").eq("id", id).maybeSingle();
  if (!r || r.prueba !== prueba) return null;
  let estado = estadoDe(p);
  if (estado === "pagado" && (Number(p.transaction_amount) < Number(r.precio) || p.currency_id !== "MXN")) {
    console.error("monto distinto", id, p.transaction_amount, p.currency_id); return null;
  }
  // Un aviso atrasado no puede quitar lo ya pagado; solo una devolución.
  if (r.estado === "pagado" && estado !== "devuelto") estado = "pagado";
  if (r.estado === "devuelto") estado = "devuelto";
  const { error } = await db.from("reportes").update({ estado, mp_pago: String(p.id), actualizado: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
  return estado;
}
const pedirPago = (id: string, prueba: boolean): Promise<Pago | null> =>
  fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${tokenMP(prueba)}` } })
    .then((r) => (r.ok ? r.json() : null));

/** Aviso de Mercado Pago: no se cree lo que dice, se vuelve a preguntar con la clave secreta. */
async function aviso(req: Request, url: URL): Promise<Response> {
  const c = await req.json().catch(() => ({} as Record<string, unknown>));
  const tipo = String(c.type ?? c.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  const id = String((c.data as Record<string, unknown> | undefined)?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (tipo !== "payment" || !/^\d+$/.test(id)) return new Response("ok");
  const prueba = url.searchParams.get("prueba") === "1";
  if (!tokenMP(prueba)) return new Response("ok");
  try { const p = await pedirPago(id, prueba); if (p) await anotar(p, prueba); }
  catch (e) { console.error("aviso", e); return new Response("error", { status: 500 }); } // Mercado Pago lo reintenta
  return new Response("ok");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (url.searchParams.get("aviso") === "1") return aviso(req, url);

  const supa = createClient(URL_SB, clave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supa.auth.getUser();
  if (!user?.email) return json({ error: "Inicia sesión primero" }, 401);
  const b = await req.json().catch(() => ({}));
  const prueba = b.prueba === true;

  // Preguntar por un pago que quedó en revisión (sirve aunque la venta se haya apagado).
  if (b.accion === "revisar") {
    const { data } = await db.from("reportes").select("id,mp_pago,prueba,creado").eq("user_id", user.id).eq("estado", "pendiente").limit(5);
    for (const r of data ?? []) {
      if (!tokenMP(r.prueba)) continue;
      if (r.mp_pago) { const p = await pedirPago(r.mp_pago, r.prueba); if (p) await anotar(p, r.prueba); continue; }
      // Se cortó la conexión al cobrar: se busca el pago por la referencia del reporte.
      const s = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(MARCA + r.id)}`, { headers: { Authorization: `Bearer ${tokenMP(r.prueba)}` } });
      if (!s.ok) continue;
      const p = ((await s.json()).results ?? []).find((x: Pago) => x.external_reference === MARCA + r.id);
      if (p) await anotar(p, r.prueba);
      else if (Date.now() - Date.parse(r.creado) > 36e5) await db.from("reportes").update({ estado: "rechazado" }).eq("id", r.id).is("mp_pago", null);
    }
    return json({ ok: true });
  }

  const carta = limpiarCarta(b.carta);
  if (!carta || !rutasValidas(b.rutas)) return json({ error: "Revisa los datos de la carta. El reporte necesita la hora de nacimiento." }, 400);
  const marca = huella(carta), rutas = b.rutas as string[];

  // Corregir fecha, hora o lugar: una vez, con el mismo nombre.
  if (b.accion === "corregir") {
    const { data: r } = await db.from("reportes").select("id,carta,correcciones").eq("id", String(b.id ?? "")).eq("user_id", user.id).eq("estado", "pagado").maybeSingle();
    if (!r) return json({ error: "No encontramos ese reporte." }, 404);
    if (r.correcciones > 0) return json({ error: "Este reporte ya usó su corrección gratis." }, 409);
    if (!mismoNombre(r.carta.nombre, carta.nombre)) return json({ error: "La corrección es para la misma persona: el nombre tiene que ser igual." }, 409);
    const { data: hecho, error } = await db.from("reportes")
      .update({ carta, huella: marca, rutas, correcciones: 1, actualizado: new Date().toISOString() })
      .eq("id", r.id).eq("correcciones", 0).select("id");
    if (error || !hecho?.length) return json({ error: "No se pudo corregir. Inténtalo de nuevo." }, 500);
    return json({ ok: true, id: r.id, estado: "pagado" });
  }

  // ¿Se puede vender? En modo prueba, solo administradoras; en cielo, solo cuando reporte_activo = 'si'.
  const { data: aj } = await db.from("ajustes").select("clave,valor").in("clave", ["reporte_activo", "reporte_precio"]);
  const ajuste = Object.fromEntries((aj ?? []).map((x) => [x.clave, x.valor]));
  if (prueba) {
    const { data: admin } = await supa.rpc("es_admin");
    if (admin !== true || ajuste.reporte_activo === "no") return json({ error: "La compra de prueba es solo para administradoras." }, 403);
  } else if (ajuste.reporte_activo !== "si") return json({ error: "El reporte todavía no está a la venta." }, 403);

  // La misma carta no se cobra dos veces.
  const { data: ya } = await db.from("reportes").select("id,estado").eq("user_id", user.id).eq("huella", marca).eq("prueba", prueba).in("estado", ["pagado", "pendiente"]).limit(1);
  if (ya?.length) return json({ ok: true, id: ya[0].id, estado: ya[0].estado, repetido: true });

  // Reporte incluido en Pro anual (uno por año pagado).
  if (b.accion === "incluido") {
    const { data: s } = await db.from("suscripciones").select("plan,estado,pagado_hasta").eq("user_id", user.id).maybeSingle();
    // Quien canceló la renovación conserva lo que ya pagó, también el reporte.
    const anual = s?.plan === "anual" && ["authorized", "cancelled"].includes(s.estado) && s.pagado_hasta && new Date(s.pagado_hasta) > new Date();
    if (!anual && !prueba) {
      return json({ error: "El reporte incluido es parte de Pro anual." }, 403);
    }
    const { data, error } = await db.from("reportes").insert({
      user_id: user.id, carta, huella: marca, rutas, estado: "pagado", origen: "anual", periodo: String(anual ? s!.pagado_hasta : new Date().toISOString()).slice(0, 10), prueba,
    }).select("id").single();
    if (error) return json({ error: error.code === "23505" ? "Ya usaste el reporte incluido de este año." : "No se pudo crear el reporte." }, error.code === "23505" ? 409 : 500);
    return json({ ok: true, id: data.id, estado: "pagado" });
  }

  if (b.accion !== "comprar") return json({ error: "Acción desconocida" }, 400);
  if (typeof b.token !== "string" || !b.token || typeof b.metodo !== "string") return json({ error: "Faltan los datos de la tarjeta" }, 400);
  const token = tokenMP(prueba), precio = Number(ajuste.reporte_precio);
  if (!token || !(precio > 0)) return json({ error: "Falta configurar Mercado Pago" }, 500);

  const { data: fila, error: eFila } = await db.from("reportes")
    .insert({ user_id: user.id, carta, huella: marca, rutas, origen: "compra", precio, prueba }).select("id").single();
  if (eFila) { console.error("crear", eFila); return json({ error: "No se pudo empezar la compra. No se te cobró." }, 500); }

  const correo = typeof b.correo === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.correo) ? b.correo : user.email;
  let r: Response;
  try {
    r = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Idempotency-Key": fila.id },
      body: JSON.stringify({
        transaction_amount: precio, token: b.token, installments: 1, payment_method_id: b.metodo,
        ...(b.emisor ? { issuer_id: String(b.emisor) } : {}),
        description: "Tu carta natal, el reporte (PDF)", statement_descriptor: "NUCLEO ASTRO",
        external_reference: MARCA + fila.id,
        notification_url: `${URL_SB}/functions/v1/reporte?aviso=1${prueba ? "&prueba=1" : ""}`,
        payer: { email: prueba ? Deno.env.get("MP_PAYER_EMAIL_PRUEBA") || correo : correo },
      }),
    });
  } catch (e) {
    // Sin respuesta no se sabe si cobró: el aviso de Mercado Pago lo resolverá.
    console.error("sin respuesta de MP", e);
    return json({ ok: true, id: fila.id, estado: "pendiente" });
  }
  const p = await r.json().catch(() => ({})) as Pago;
  if (!r.ok || !p.id) {
    console.error("Mercado Pago respondió", r.status, JSON.stringify(p));
    if (r.status >= 500) return json({ ok: true, id: fila.id, estado: "pendiente" });
    await db.from("reportes").update({ estado: "rechazado" }).eq("id", fila.id);
    return json({ error: "Mercado Pago no pudo hacer el cobro. Vuelve a escribir la tarjeta o prueba con otra." }, 502);
  }
  const estado = await anotar(p, prueba).catch((e) => { console.error("anotar", e); return null; });
  if (estado === "rechazado") return json({ error: explicar(p) }, 402);
  return json({ ok: true, id: fila.id, estado: estado ?? "pendiente" });
});
