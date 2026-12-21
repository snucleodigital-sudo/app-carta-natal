"""Genera lib/motor/quiron.js: posición heliocéntrica de Quirón (ICRF/J2000 ecuatorial, UA)
a partir de los vectores de JPL Horizons (datos públicos de la NASA), comprimidos en
polinomios de Chebyshev por tramos.

Uso: python3 herramientas/generar_quiron.py chiron1.txt chiron2.txt ...
(archivos de texto de Horizons, VECTORS, CENTER=500@10, REF_PLANE=FRAME, CSV, paso 5 d, TDB)
"""
import sys, json
import numpy as np

L = 730.0      # días por tramo
GRADO = 10     # grado del polinomio
ESCALA = 1e8   # coeficientes guardados como enteros (1e-8 UA)

filas = {}
for f in sys.argv[1:]:
    dentro = False
    for linea in open(f):
        if linea.startswith('$$SOE'): dentro = True; continue
        if linea.startswith('$$EOE'): dentro = False; continue
        if dentro:
            p = [x.strip() for x in linea.split(',')]
            filas[float(p[0])] = (float(p[2]), float(p[3]), float(p[4]))
jd = np.array(sorted(filas)); xyz = np.array([filas[t] for t in jd])
J2000 = 2451545.0
t0 = jd[0] - J2000
nseg = int((jd[-1] - jd[0]) // L)
coefs, peor = [], 0.0
for s in range(nseg):
    a = t0 + s * L; b = a + L
    m = (jd - J2000 >= a - 1e-9) & (jd - J2000 <= b + 1e-9)
    x = 2 * (jd[m] - J2000 - a) / L - 1
    for k in range(3):
        c = np.polynomial.chebyshev.chebfit(x, xyz[m, k], GRADO)
        ci = np.round(c * ESCALA).astype(int)
        err = np.abs(np.polynomial.chebyshev.chebval(x, ci / ESCALA) - xyz[m, k]).max()
        peor = max(peor, err)
        coefs.extend(int(v) for v in ci)
fin = t0 + nseg * L
print(f'{nseg} tramos, {len(coefs)} coeficientes, error máximo {peor:.2e} UA', file=sys.stderr)
out = f'''// Quirón (2060 Chiron): posición heliocéntrica, ecuatorial J2000 (ICRF), en UA.
// Generado con herramientas/generar_quiron.py a partir de JPL Horizons (NASA, datos públicos).
// Válido de {2000 + t0/365.25:.0f} a {2000 + fin/365.25:.0f}. Error de ajuste máximo {peor:.1e} UA.
const T0 = {t0}, L = {L}, G = {GRADO}, E = {ESCALA:g}, N = {nseg};
const C = {json.dumps(coefs, separators=(',', ':'))};
export const QUIRON_DESDE = T0, QUIRON_HASTA = T0 + N * L; // días TT desde J2000
export function quironHelio(tt) {{
  if (!(tt >= T0 && tt <= T0 + N * L)) return [NaN, NaN, NaN];
  const s = Math.min(N - 1, Math.floor((tt - T0) / L)), x = 2 * (tt - T0 - s * L) / L - 1;
  const r = [0, 0, 0];
  for (let k = 0; k < 3; k++) {{
    const o = (s * 3 + k) * (G + 1); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = G; i >= 0; i--) {{ b2 = b1; b1 = b0; b0 = 2 * x * b1 - b2 + C[o + i]; }}
    r[k] = (b0 - b1 * x) / E;  // Clenshaw (el término 0 no se divide)
  }}
  return r;
}}
'''
sys.stdout.write(out)
