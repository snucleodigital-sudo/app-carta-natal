// Aviso de AdMob cuando alguien termina un anuncio con recompensa (verificación en el servidor, «SSV»).
// Google llama a esta dirección con GET y una firma; si la firma es buena, se cobra la ficha (SQL 031).
// Dirección para poner en AdMob > bloque de anuncios con recompensa > Verificación del lado del servidor:
//   https://bodwcqgqqiuprrlxlxbb.supabase.co/functions/v1/anuncio-visto
// Se publica SIN «Verify JWT» (quien llama es Google, no la app).
// La app manda el id de la ficha en custom_data (pedir_ficha).
import { createClient } from "npm:@supabase/supabase-js@2";

function clave(nombre: string, antigua: string): string {
  try { const ks = JSON.parse(Deno.env.get(nombre) ?? "{}"); const k = ks.default ?? Object.values(ks)[0]; if (k) return k as string; } catch (_) { /* sigue */ }
  return Deno.env.get(antigua)!;
}
const LLAVES_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json";
let llaves: Map<string, CryptoKey> | null = null, llavesHora = 0;

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

async function llave(id: string): Promise<CryptoKey | undefined> {
  if (!llaves || Date.now() - llavesHora > 6 * 3600e3 || !llaves.has(id)) {
    const r = await fetch(LLAVES_URL);
    const j = await r.json() as { keys: Array<{ keyId: number; base64: string }> };
    llaves = new Map();
    for (const k of j.keys) {
      llaves.set(String(k.keyId), await crypto.subtle.importKey("spki", b64(k.base64), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]));
    }
    llavesHora = Date.now();
  }
  return llaves.get(id);
}

// La firma de Google viene en DER; WebCrypto la quiere como r||s de 32 bytes cada uno.
function derARaw(der: Uint8Array): Uint8Array {
  let i = 2; if (der[1] & 0x80) i += der[1] & 0x7f;
  const parte = () => { i++; const n = der[i++]; let v = der.slice(i, i + n); i += n; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const r = parte(), s = parte(); const out = new Uint8Array(64); out.set(r); out.set(s, 32); return out;
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const consulta = u.search.slice(1);
  const corte = consulta.indexOf("&signature=");
  if (corte < 0) return new Response("sin firma", { status: 400 });   // AdMob también llama sin firma al guardar la dirección
  const p = u.searchParams;
  const firma = p.get("signature") ?? "", keyId = p.get("key_id") ?? "";
  try {
    const k = await llave(keyId);
    if (!k) return new Response("llave desconocida", { status: 400 });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, derARaw(b64(firma)), new TextEncoder().encode(consulta.slice(0, corte)));
    if (!ok) return new Response("firma inválida", { status: 403 });
  } catch (e) { console.error("verificar", e); return new Response("error", { status: 500 }); }

  const ficha = p.get("custom_data") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(ficha)) return new Response("ok");   // anuncio de prueba sin ficha: nada que cobrar
  const db = createClient(Deno.env.get("SUPABASE_URL")!, clave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
  const { data, error } = await db.rpc("otorgar_ficha", { ficha, origen_anuncio: "admob", transaccion_anuncio: p.get("transaction_id") });
  if (error) { console.error("otorgar", error); return new Response("error", { status: 500 }); }
  console.log("ficha", ficha, data ? "cobrada" : "ya estaba");
  return new Response("ok");
});
