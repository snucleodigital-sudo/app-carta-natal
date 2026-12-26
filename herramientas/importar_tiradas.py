"""Convierte el Excel de Lorena con el plan de tiradas en data/tiradas.json.

Uso:  python3 herramientas/importar_tiradas.py [RUTA/cielo-tarot-tiradas-plan.xlsx]

- Hoja «Tiradas»: nombre, plan (Gratis/Pro), pregunta de ejemplo, posiciones, enfoque y estado. «Borrador» no se muestra en la app.
- Arcanos: matiz de «Sí / No» (s), lectura en pasado, presente y futuro (f) y en vínculo (v): [al derecho, invertida].
- «Derecho/Invertida (base)» (b) solo se usa en los arcanos mayores cuyo texto de la carta del día habla de «hoy» o «el día».
"""
import json, re, sys, unicodedata
from pathlib import Path
import openpyxl

RAIZ = Path(__file__).resolve().parent.parent
EXCEL = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/tarot/cielo-tarot-tiradas-plan.xlsx")
ERRATAS = {"Compleitud": "Completitud"}
DE_HOY = re.compile(r"\b(hoy|el día)\b", re.I)


def txt(v):
    v = str(v or "").strip()
    for mal, bien in ERRATAS.items():
        v = v.replace(mal, bien)
    return v


def sin_acentos(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))


def filas(hoja):
    f = hoja.iter_rows(values_only=True)
    cab = [txt(c) for c in next(f)]
    return [dict(zip(cab, r)) for r in f if any(r)]


def par(v, carta):
    p = [x.strip() for x in txt(v).split(" / ")]
    if len(p) != 2:
        sys.exit(f"{carta}: se esperaba «derecho / invertida» y dice «{v}»")
    return p


libro = openpyxl.load_workbook(EXCEL, data_only=True)
base = json.loads((RAIZ / "data/tarot.json").read_text())["temas"]

tiradas = []
for f in filas(libro["Tiradas"]):
    if txt(f["Plan"]) not in ("Gratis", "Pro"):
        continue  # fila de totales
    lugares = [x.strip() for x in txt(f["Posiciones (separadas por |)"]).split("|")]
    n = int(f["Cantidad de cartas"])
    if n > 1 and len(lugares) != n:
        sys.exit(f"{f['Nombre en app']}: {n} cartas y {len(lugares)} posiciones")
    tiradas.append({"id": txt(f["ID Tirada"]), "nombre": txt(f["Nombre en app"]), "pro": txt(f["Plan"]) == "Pro",
                    "listo": txt(f["Estado"]) == "Listo", "preg": txt(f["Pregunta ejemplo"]),
                    "lugares": lugares if n > 1 else [""], "nota": txt(f["Guardarraíl / Enfoque ético"])})

cartas = {}
for nombre in ("Arcanos mayores", "Arcanos menores"):
    for f in filas(libro[nombre]):
        carta, ruta = txt(f["Carta"]), sin_acentos(txt(f["Ruta app"]))
        if ruta not in base:
            sys.exit(f"{carta}: la app no tiene {ruta}")
        c = {"s": [txt(f["Matiz Sí/No (Der)"]), txt(f["Matiz Sí/No (Inv)"])]}
        c["v"] = par(f.get("Vínculo / Espejo (Der/Inv)") or f.get("En vínculo (Der/Inv)"), carta)
        if nombre == "Arcanos mayores":
            c["f"] = par(f["Lectura PPF (Der/Inv)"], carta)
            b = [txt(f["Derecho (base)"]) if DE_HOY.search(base[ruta]["g"]) else "",
                 txt(f["Invertida (base)"]) if DE_HOY.search(base[ruta].get("gi", "")) else ""]
            # Se conservan las palabras clave del texto de siempre
            b = [t and "\n".join([t, *base[ruta][k].split("\n")[1:]]) for t, k in zip(b, ("g", "gi"))]
            if any(b):
                c["b"] = b
        cartas[ruta.removeprefix("/tarot/")] = c
if len(cartas) != 78:
    sys.exit(f"Hay {len(cartas)} cartas y deben ser 78")

(RAIZ / "data/tiradas.json").write_text(json.dumps({"tiradas": tiradas, "cartas": cartas}, ensure_ascii=False, separators=(",", ":")) + "\n")
print(len(tiradas), "tiradas,", len(cartas), "cartas; con texto base del plan:", [k for k, c in cartas.items() if "b" in c])
print("Aún hablan de hoy:", [(r, k) for r, t in base.items() for k in ("g", "gi") if DE_HOY.search(t.get(k, "")) and not cartas[r[7:]].get("b", ["", ""])[k == "gi"]])
