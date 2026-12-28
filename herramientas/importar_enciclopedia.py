#!/usr/bin/env python3
"""Pasa la lista de la enciclopedia (Excel) a la app.

Uso:  python3 herramientas/importar_enciclopedia.py [RUTA/lista-enciclopedia.xlsx [RUTA/textos-numerologia.xlsx]]

Los textos de numerología van en su propio Excel (mismas columnas) y en su propio
archivo, data/numerologia.json, para que esa página no cargue toda la enciclopedia.
Sus textos Pro se suman a data/enciclopedia-pro.json, como los demás.

Lee cada pestaña del Excel y escribe data/enciclopedia.json con:
  - el título y la versión gratuita de cada tema que ya tenga texto,
  - qué temas tienen ya versión Pro escrita (solo la marca, no el texto),
  - qué temas son "Solo Pro".

Además escribe data/enciclopedia-pro.json con los textos de la versión Pro.
La app solo lo carga si PLANES.actual es 'pro' (index.html). Ojo: cualquier
archivo subido al hosting lo puede descargar cualquiera; cuando haya cuentas
Pro de verdad, este archivo debe servirse desde el servidor solo a quien pague.

Una celda cuenta como texto si no es uno de los estados (Pendiente, Existe,
Parcial, No aplica). La dirección (columna "Dirección en la app") es la clave:
si cambias una en el Excel, la app tiene que calcular la misma.
"""
import json
import sys
from pathlib import Path

import openpyxl

ESTADOS = {"pendiente", "existe", "parcial", "no aplica", ""}
PESTANAS = ["Piezas", "Escenas", "Personaje en energía", "Personaje en escenario",
            "Encuentros (aspectos)", "Dignidades y energías", "Retorno solar", "Aspectos del retorno", "Clima colectivo", "En tu carta"]
PESTANAS_NUM = ["1 Los números", "2 Los lugares", "3 Combinaciones (opcional)"]


def es_texto(v):
    # También se saltan las notas que empiezan por «No aplica» (aspectos que no existen en el cielo)
    return isinstance(v, str) and v.strip().lower() not in ESTADOS and not v.strip().lower().startswith("no aplica")


def leer(xlsx, pestanas):
    """Devuelve (temas para la app, textos Pro, resumen) de las pestañas indicadas."""
    wb = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    temas, pro_textos, total, con_gratis, con_pro = {}, {}, 0, 0, 0
    for nombre in pestanas:
        if nombre not in wb.sheetnames:  # "Aspectos del retorno" antes iba dentro de "Retorno solar"
            continue
        ws = wb[nombre]
        filas = ws.iter_rows(min_row=1, values_only=True)
        cab = [str(c or "").strip() for c in next(filas)]
        col = {k: cab.index(k) for k in ("Dirección en la app", "Disponible en",
                                          "Versión gratuita (breve)", "Versión Pro (extendida)")}
        titulo_col = 1  # "Tema" o "Escena"
        for f in filas:
            ruta = f[col["Dirección en la app"]]
            if not ruta:
                continue
            total += 1
            gratis = f[col["Versión gratuita (breve)"]]
            pro = f[col["Versión Pro (extendida)"]]
            solo_pro = str(f[col["Disponible en"]] or "").strip().lower() == "solo pro"
            t = {}
            if es_texto(gratis) and not solo_pro:
                t["g"] = gratis.strip()
                con_gratis += 1
            if es_texto(pro):
                t["p"] = 1
                pro_textos[str(ruta).strip()] = pro.strip()
                con_pro += 1
            if solo_pro:
                t["s"] = 1
            if t:
                t["t"] = str(f[titulo_col]).strip()
                temas[str(ruta).strip()] = t
    return temas, pro_textos, f"{total} temas leídos · {con_gratis} con versión gratuita · {con_pro} con versión Pro"


def escribir(ruta, temas):
    Path(ruta).write_text(json.dumps({"version": 1, "temas": temas}, ensure_ascii=False, separators=(",", ":")),
                          encoding="utf-8")


def main(xlsx, xlsx_num, data):
    temas, pro, resumen = leer(xlsx, PESTANAS)
    escribir(data / "enciclopedia.json", temas)
    print("Enciclopedia:", resumen)
    if Path(xlsx_num).exists():
        temas_num, pro_num, resumen = leer(xlsx_num, PESTANAS_NUM)
        escribir(data / "numerologia.json", temas_num)
        pro.update(pro_num)
        print("Numerología:", resumen)
    else:
        print("Numerología: no se encontró", xlsx_num, "(data/numerologia.json queda como estaba)")
    escribir(data / "enciclopedia-pro.json", pro)


if __name__ == "__main__":
    archivos = Path("/mnt/project-files")
    main(sys.argv[1] if len(sys.argv) > 1 else archivos / "enciclopedia/lista-enciclopedia.xlsx",
         sys.argv[2] if len(sys.argv) > 2 else archivos / "numerologia/textos-numerologia.xlsx",
         Path(__file__).resolve().parent.parent / "data")
