/*
 * Motor de cálculo libre (licencia MIT) para la carta natal.
 * Sustituye a Swiss Ephemeris con la misma forma de uso que tenía la app
 * (julday, calc_ut, houses, solcross_ut, version), así el resto del código no cambia.
 *
 * Posiciones: Astronomy Engine (MIT, Don Cross) — VSOP87/Pluto integrado, Luna de Brown/ILE.
 * Nodo verdadero: nodo osculador calculado a partir de la órbita instantánea de la Luna.
 * Quirón: tabla propia (quiron.js) generada desde JPL Horizons (datos públicos de la NASA).
 * Casas: Placidus, Porfirio y signos enteros, fórmulas clásicas.
 */
import * as A from './astronomy.min.js';
import { quironHelio } from './quiron.js';

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const nrm = x => ((x % 360) + 360) % 360;
const J2000 = 2451545.0;
const tiempo = jd => A.MakeTime(jd - J2000); // jd en tiempo universal

// ΔT (diferencia entre el tiempo de los relojes y el de la rotación de la Tierra).
// Hasta 2005: modelo de Espenak y Meeus (NASA). 2005–2026: valores observados por el IERS.
// Después de 2026 nadie lo sabe con certeza: curva suave a partir del valor actual (estimado).
const DT_OBS = [[2005, 64.69], [2008, 65.46], [2010, 66.07], [2012, 66.60], [2014, 67.28], [2016, 68.10],
  [2018, 68.97], [2020, 69.36], [2022, 69.20], [2024, 69.18], [2026, 69.10]];
function deltaT(ut) {
  const y = 2000 + (ut + 0.5) / 365.25; // año aproximado
  if (y < 2005) return A.DeltaT_EspenakMeeus(ut);
  if (y >= 2026) { const t = y - 2026; return 69.10 + 0.1645 * t + 0.00216 * t * t; }
  for (let i = 1; i < DT_OBS.length; i++) if (y <= DT_OBS[i][0]) {
    const [y0, v0] = DT_OBS[i - 1], [y1, v1] = DT_OBS[i]; return v0 + (v1 - v0) * (y - y0) / (y1 - y0); }
  return 69.10;
}
A.SetDeltaTFunction(deltaT);

const CUERPO = { 0: A.Body.Sun, 2: A.Body.Mercury, 3: A.Body.Venus, 4: A.Body.Mars, 5: A.Body.Jupiter,
  6: A.Body.Saturn, 7: A.Body.Uranus, 8: A.Body.Neptune, 9: A.Body.Pluto };

// Longitud y latitud eclípticas aparentes (equinoccio verdadero de la fecha) y distancia
function posicion(jd, id) {
  const t = tiempo(jd);
  if (id === 1) { const m = A.EclipticGeoMoon(t); return [nrm(m.lon), m.lat, m.dist]; }
  if (id === 10 || id === 11) return [nodo(jd, id === 11), 0, 0.00257];
  if (id === 15) return quiron(jd);
  const b = CUERPO[id];
  if (b === undefined) throw new Error('Cuerpo no disponible en el motor libre: ' + id);
  const e = A.Ecliptic(A.GeoVector(b, t, true));
  return [nrm(e.elon), e.elat, Math.hypot(e.vec.x, e.vec.y, e.vec.z)];
}

// Quirón: posición heliocéntrica de la tabla, vista desde la Tierra con corrección de tiempo de luz
function quiron(jd) {
  const t = tiempo(jd);
  const tierra = A.HelioVector(A.Body.Earth, t);
  let q = quironHelio(t.tt), lt = 0;
  for (let k = 0; k < 2; k++) {
    const d = Math.hypot(q[0] - tierra.x, q[1] - tierra.y, q[2] - tierra.z);
    lt = d / A.C_AUDAY; q = quironHelio(t.tt - lt);
  }
  let v = new A.Vector(q[0] - tierra.x, q[1] - tierra.y, q[2] - tierra.z, t);
  // Aberración anual (aproximación: velocidad de la Tierra)
  const ve = A.HelioState(A.Body.Earth, t);
  const d = v.Length();
  v = new A.Vector(v.x + ve.vx * d / A.C_AUDAY, v.y + ve.vy * d / A.C_AUDAY, v.z + ve.vz * d / A.C_AUDAY, t);
  const e = A.Ecliptic(v);
  return [nrm(e.elon), e.elat, d];
}

// Nodo lunar: verdadero = nodo osculador (plano instantáneo de la órbita); medio = fórmula de Meeus
function nodo(jd, verdadero) {
  if (!verdadero) {
    const t = tiempo(jd), T = t.tt / 36525;
    return nrm(A.e_tilt(t).dpsi / 3600 + 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441 - T * T * T * T / 60616000);
  }
  const dt = 0.0001;
  const p = x => { const m = A.EclipticGeoMoon(tiempo(x)); const c = Math.cos(m.lat * RAD) * m.dist;
    return [c * Math.cos(m.lon * RAD), c * Math.sin(m.lon * RAD), m.dist * Math.sin(m.lat * RAD)]; };
  const r = p(jd), a = p(jd - dt), b = p(jd + dt);
  const v = [(b[0] - a[0]) / (2 * dt), (b[1] - a[1]) / (2 * dt), (b[2] - a[2]) / (2 * dt)];
  const h = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]];
  return nrm(Math.atan2(h[0], -h[1]) * DEG);
}

function calc_ut(jd, id, flags = 256) {
  const p = posicion(jd, id);
  if (!(flags & 256)) return [p[0], p[1], p[2], 0, 0, 0];
  // Velocidad por diferencia hacia delante (grados por día)
  const dt = id === 1 || id === 11 ? 0.005 : 0.02, b = posicion(jd + dt, id);
  let dl = b[0] - p[0]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
  return [p[0], p[1], p[2], dl / dt, (b[1] - p[1]) / dt, (b[2] - p[2]) / dt];
}

/* ===== Casas ===== */
const asinD = x => Math.asin(Math.max(-1, Math.min(1, x))) * DEG;
const lonDesdeAR = (ra, eps) => nrm(Math.atan2(Math.sin(ra * RAD), Math.cos(ra * RAD) * Math.cos(eps * RAD)) * DEG);
function ascendente(armc, lat, eps) {
  const r = armc * RAD, e = eps * RAD;
  return nrm(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(e) + Math.tan(lat * RAD) * Math.sin(e))) * DEG);
}
// Cúspide de Placidus: fracción f del semiarco (diurno si arriba, nocturno si abajo)
function placidus(armc, lat, eps, f, arriba) {
  let ra = arriba ? armc + f * 90 : armc + 180 - f * 90, lon = 0;
  for (let k = 0; k < 100; k++) {
    lon = lonDesdeAR(ra, eps);
    const dec = asinD(Math.sin(eps * RAD) * Math.sin(lon * RAD));
    const x = Math.tan(lat * RAD) * Math.tan(dec * RAD);
    if (Math.abs(x) >= 1) throw new Error('Placidus no se puede calcular en esta latitud');
    const ad = Math.asin(x) * DEG;
    const nuevo = arriba ? armc + f * (90 + ad) : armc + 180 - f * (90 - ad);
    if (Math.abs(nrm(nuevo - ra + 180) - 180) < 1e-9) { ra = nuevo; break; }
    ra = nuevo;
  }
  return lonDesdeAR(ra, eps);
}
function houses(jd, lat, lon, sistema) {
  const t = tiempo(jd);
  const eps = A.e_tilt(t).tobl;
  const armc = nrm(A.SiderealTime(t) * 15 + lon);
  const mc = lonDesdeAR(armc, eps);
  let asc = ascendente(armc, lat, eps);
  const c = new Float64Array(13);
  if (sistema === 'W') {
    const b = Math.floor(asc / 30) * 30; for (let i = 1; i <= 12; i++) c[i] = nrm(b + (i - 1) * 30);
  } else if (sistema === 'O') {
    const q1 = nrm(asc - mc), q2 = 180 - q1; // MC→AC y AC→IC
    c[1] = asc; c[10] = mc; c[11] = nrm(mc + q1 / 3); c[12] = nrm(mc + 2 * q1 / 3);
    c[2] = nrm(asc + q2 / 3); c[3] = nrm(asc + 2 * q2 / 3);
    for (let i = 4; i <= 9; i++) c[i] = nrm(c[i > 6 ? i - 6 : i + 6] + 180);
    c[4] = nrm(mc + 180); c[7] = nrm(asc + 180);
  } else { // Placidus
    if (Math.abs(lat) >= 90 - eps) throw new Error('Placidus no se puede calcular en círculos polares');
    c[1] = asc; c[10] = mc;
    c[11] = placidus(armc, lat, eps, 1 / 3, true); c[12] = placidus(armc, lat, eps, 2 / 3, true);
    c[3] = placidus(armc, lat, eps, 1 / 3, false); c[2] = placidus(armc, lat, eps, 2 / 3, false);
    for (const i of [2, 3, 11, 12, 1, 10]) c[i > 6 ? i - 6 : i + 6] = nrm(c[i] + 180);
  }
  return { cusps: c, ascmc: new Float64Array([asc, mc, armc, 0, 0, 0, 0, 0, 0, 0]) };
}

// Momento (JD UT) en que el Sol vuelve a la longitud dada, buscando desde jd
function solcross_ut(lonSol, jd) {
  const r = A.SearchSunLongitude(lonSol, tiempo(jd), 30);
  return r ? r.ut + J2000 : NaN;
}

// Día juliano UT (calendario gregoriano)
function julday(y, m, d, h) {
  const dt = new Date(0); dt.setUTCFullYear(y, m - 1, d); dt.setUTCHours(0, 0, 0, 0);
  return dt.getTime() / 86400000 + 2440587.5 + h / 24;
}

export default class MotorLibre {
  SEFLG_SWIEPH = 2; SEFLG_SPEED = 256;
  async initSwissEph() {}
  julday(y, m, d, h) { return julday(y, m, d, h); }
  calc_ut(jd, id, flags) { return calc_ut(jd, id, flags); }
  houses(jd, lat, lon, s) { return houses(jd, lat, lon, s); }
  solcross_ut(lon, jd) { return solcross_ut(lon, jd); }
  version() { return 'libre (Astronomy Engine 2.1.19)'; }
}
