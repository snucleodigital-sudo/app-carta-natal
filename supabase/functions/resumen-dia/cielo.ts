// Lo que pasa en el cielo un día, calculado en el servidor (Astronomy Engine, el mismo motor que la app).
// No depende de nada que mande el teléfono: así nadie puede cambiar el resumen que ven todos.
// deno-lint-ignore-file no-explicit-any
const SIGNOS = ["Aries", "Tauro", "Géminis", "Cáncer", "Leo", "Virgo", "Libra", "Escorpio", "Sagitario", "Capricornio", "Acuario", "Piscis"];
const FASES = ["Luna nueva", "Luna creciente", "Cuarto creciente", "Luna gibosa creciente", "Luna llena", "Luna diseminante", "Cuarto menguante", "Luna balsámica"];
const ASPECTOS: [number, string][] = [[0, "Conjunción"], [60, "Sextil"], [90, "Cuadratura"], [120, "Trígono"], [150, "Quincuncio"], [180, "Oposición"]];
const PLANETAS: [string, string][] = [["Sol", "Sun"], ["Mercurio", "Mercury"], ["Venus", "Venus"], ["Marte", "Mars"], ["Júpiter", "Jupiter"],
  ["Saturno", "Saturn"], ["Urano", "Uranus"], ["Neptuno", "Neptune"], ["Plutón", "Pluto"]];
const RAPIDOS = ["Sol", "Mercurio", "Venus", "Marte"];
const HORA = 3600e3, DIA = 24 * HORA;
const nrm = (x: number) => ((x % 360) + 360) % 360;
const dif = (a: number, b: number) => nrm(a - b + 180) - 180;
const signo = (lon: number) => Math.floor(nrm(lon) / 30);
export const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Tema = { ruta: string; titulo: string };

/** A = Astronomy Engine; fecha = 'AAAA-MM-DD'. El día va de 0 a 24 h del centro de México (UTC−6). */
export function cieloDelDia(A: any, fecha: string): { datos: string[]; temas: Tema[] } {
  const ini = Date.parse(fecha + "T06:00:00Z"), medio = ini + DIA / 2, fin = ini + DIA;
  const lon = (n: string, ms: number): number => {
    const t = A.MakeTime(new Date(ms));
    if (n === "Luna") return nrm(A.EclipticGeoMoon(t).lon);
    return nrm(A.Ecliptic(A.GeoVector(A.Body[PLANETAS.find((p) => p[0] === n)![1]], t, true)).elon);
  };
  const vel = (n: string, ms: number) => dif(lon(n, ms + HORA), lon(n, ms));
  // Momento en que cambia algo entre x0 y x1 (bisección), o null si no cambia
  const cambio = (f: (ms: number) => unknown, x0: number, x1: number) => {
    const v0 = f(x0); if (f(x1) === v0) return null;
    for (let k = 0; k < 25; k++) { const m = (x0 + x1) / 2; if (f(m) === v0) x0 = m; else x1 = m; }
    return x1;
  };
  const parte = (ms: number) => { const h = (ms - ini) / HORA; return h < 6 ? "en la madrugada" : h < 12 ? "en la mañana" : h < 19 ? "en la tarde" : "en la noche"; };
  const datos: string[] = [], temas: Tema[] = [];
  const add = (ruta: string, titulo: string) => { if (!temas.some((t) => t.ruta === ruta)) temas.push({ ruta, titulo }); };

  datos.push("Día: " + new Date(medio).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }));
  // 1. La Luna: signo (el del mediodía primero) y cambio de signo
  const sL = signo(lon("Luna", medio));
  add(`/clima/luna-en-${slug(SIGNOS[sL])}`, `Luna en ${SIGNOS[sL]}`);
  const pasa = cambio((x) => signo(lon("Luna", x)), ini, fin);
  if (pasa) {
    const a = signo(lon("Luna", ini)), b = (a + 1) % 12;
    datos.push(`La Luna empieza el día en ${SIGNOS[a]} y ${parte(pasa)} (hora del centro de México) pasa a ${SIGNOS[b]}; la mayor parte del día está en ${SIGNOS[sL]}`);
    const otro = sL === a ? b : a; add(`/clima/luna-en-${slug(SIGNOS[otro])}`, `Luna en ${SIGNOS[otro]}`);
  } else datos.push(`Luna en ${SIGNOS[sL]} todo el día`);
  // 2. Luna nueva o llena exacta ese día (o eclipse); si no, la fase
  const elong = (x: number) => nrm(lon("Luna", x) - lon("Sol", x));
  let exacta = false;
  for (const [ang, nom] of [[0, "Luna nueva"], [180, "Luna llena"]] as [number, string][]) {
    if (!(dif(elong(ini), ang) < 0 && dif(elong(fin), ang) >= 0 && Math.abs(dif(elong(medio), ang)) < 30)) continue;
    const t = cambio((x) => dif(elong(x), ang) < 0, ini, fin)!, s = SIGNOS[signo(lon("Luna", t))];
    const desde = A.MakeTime(new Date(ini - DIA));
    const pico = (ang === 0 ? A.SearchGlobalSolarEclipse(desde) : A.SearchLunarEclipse(desde)).peak.date.getTime();
    const tit = Math.abs(pico - t) < DIA ? `Eclipse ${ang === 0 ? "solar" : "lunar"}` : nom;
    datos.push(`${tit} exacta hoy en ${s}`.replace(/^(Eclipse \w+) exacta/, "$1")); add(`/clima/${slug(tit)}-en-${slug(s)}`, `${tit} en ${s}`); exacta = true;
  }
  if (!exacta) { const f = FASES[Math.floor(elong(medio) / 45) % 8]; datos.push(`Fase: ${f}`); add(`/clima/${slug(f)}`, f); }
  // 3. Cambios de signo y estaciones de los planetas ese día
  const retro: string[] = [];
  for (const [n] of PLANETAS) {
    const t = cambio((x) => signo(lon(n, x)), ini, fin);
    if (t) { const s = SIGNOS[signo(lon(n, t))]; datos.push(`${n} entra hoy en ${s}`); add(`/clima/${slug(n)}-entra-en-${slug(s)}`, `${n} entra en ${s}`); }
    if (n === "Sol") continue;
    const e = cambio((x) => vel(n, x) < 0, ini, fin);
    if (e) { const r = vel(n, fin) < 0; datos.push(`${n} se detiene hoy y ${r ? "pasa a retrógrado" : "retoma directo"}`);
      add(`/clima/${slug(n)}-estacion-${r ? "retrograda" : "directa"}`, `${n} se detiene y ${r ? "pasa a retrógrado" : "retoma directo"}`); }
    else if (vel(n, medio) < 0) retro.push(n);
  }
  // 4. Encuentros casi exactos (≤ 1°): primero los rápidos, que son los propios del día; de los lentos, uno
  const enc: { o: number; rapido: boolean; ruta: string; titulo: string }[] = [];
  const P = PLANETAS.map(([n]) => ({ n, lon: lon(n, medio) }));
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (const [ang, nom] of ASPECTOS) {
    const o = Math.abs(Math.abs(dif(P[i].lon, P[j].lon)) - ang);
    if (o <= 1) enc.push({ o, rapido: RAPIDOS.includes(P[i].n) || RAPIDOS.includes(P[j].n), ruta: `/clima/${slug(P[i].n)}-${slug(nom)}-${slug(P[j].n)}`, titulo: `${P[i].n} ${nom.toLowerCase()} ${P[j].n}` });
  }
  enc.sort((a, b) => a.o - b.o);
  for (const x of [...enc.filter((x) => x.rapido).slice(0, 3), ...enc.filter((x) => !x.rapido).slice(0, 1)]) {
    datos.push(`Encuentro: ${x.titulo} (a ${x.o.toFixed(1)}° de ser exacto${x.rapido ? "" : "; es de fondo, dura semanas"})`); add(x.ruta, x.titulo);
  }
  if (retro.length) datos.push(`Retrógrados (de fondo, duran semanas): ${retro.join(", ")}`);
  return { datos, temas };
}
