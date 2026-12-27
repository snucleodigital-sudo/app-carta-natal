// Comprueba que los temas pedidos caben en UNA carta: así nadie compra un reporte y se lleva
// media enciclopedia. No recalcula la carta; solo limita la forma y la cantidad.
const S = "aries|tauro|geminis|cancer|leo|virgo|libra|escorpio|sagitario|capricornio|acuario|piscis";
const P = "sol|luna|mercurio|venus|marte|jupiter|saturno|urano|neptuno|pluton|nodo-norte|quiron";
const A = "conjuncion|sextil|cuadratura|trigono|quincuncio|oposicion";
const FORMAS: [string, RegExp, number][] = [
  // tipo, forma, cuántos temas por planeta (o en total)
  ["escena", new RegExp(`^/escena/(${P})-en-(?:${S})-casa-(?:[1-9]|1[0-2])$`), 1],
  ["energia", new RegExp(`^/(${P}|ascendente|medio-cielo)-en-(?:${S})$`), 1],
  ["escenario", new RegExp(`^/(${P})-en-casa-(?:[1-9]|1[0-2])$`), 1],
];
const ENCUENTRO = new RegExp(`^/(?:${P})-(?:${A})-(?:${P}|ascendente|medio-cielo)$`);
const BALANCE = /^\/(?:predominio|falta)-(?:fuego|tierra|aire|agua|cardinal|fijo|mutable)$/;

export function rutasValidas(rutas: unknown): rutas is string[] {
  if (!Array.isArray(rutas) || rutas.length < 10 || rutas.length > 50) return false;
  if (new Set(rutas).size !== rutas.length) return false;
  const vistos = new Map<string, number>(); let encuentros = 0, balance = 0;
  for (const r of rutas) {
    if (typeof r !== "string") return false;
    if (ENCUENTRO.test(r)) { if (++encuentros > 10) return false; continue; }
    if (BALANCE.test(r)) { if (++balance > 7) return false; continue; }
    const f = FORMAS.find(([, re]) => re.test(r));
    if (!f) return false;
    const k = `${f[0]}|${r.match(f[1])![1]}`, n = (vistos.get(k) ?? 0) + 1;
    if (n > f[2]) return false;
    vistos.set(k, n);
  }
  return true;
}

export type Carta = { nombre: string; fecha: string; hora: string; lugar: Record<string, unknown>; offsetManual: number | null };
/** Deja solo los datos que hacen falta, o null si algo no cuadra. */
export function limpiarCarta(c: unknown): Carta | null {
  const x = c as Record<string, unknown> | null, l = x?.lugar as Record<string, unknown> | undefined;
  if (!x || !l || x.sinHora) return null;
  if (typeof x.fecha !== "string" || !/^\d{4}-\d\d-\d\d$/.test(x.fecha)) return null;
  if (typeof x.hora !== "string" || !/^\d\d:\d\d$/.test(x.hora)) return null;
  if (typeof l.lat !== "number" || typeof l.lon !== "number" || Math.abs(l.lat) > 90 || Math.abs(l.lon) > 180) return null;
  if (typeof l.tz !== "string" || l.tz.length > 60) return null;
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const off = x.offsetManual;
  return {
    nombre: t(x.nombre, 60), fecha: x.fecha, hora: x.hora,
    lugar: { name: t(l.name, 120), admin: t(l.admin, 120), cc: t(l.cc, 4), lat: l.lat, lon: l.lon, tz: l.tz },
    offsetManual: typeof off === "number" && Math.abs(off) <= 50400 ? off : null,
  };
}
const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const mismoNombre = (a: string, b: string) => plano(a) === plano(b);
export const huella = (c: Carta) =>
  [plano(c.nombre), c.fecha, c.hora, (c.lugar.lat as number).toFixed(3), (c.lugar.lon as number).toFixed(3), c.offsetManual ?? ""].join("|");
