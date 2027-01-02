#!/usr/bin/env python3
"""Pasa los textos del tarot (Excel) a la app.

Uso:  python3 herramientas/importar_tarot.py [RUTA/textos-tarot.xlsx]

Escribe data/tarot.json: por cada carta, el texto gratis al derecho (g) e invertida (gi) y la
marca de cuáles tienen versión Pro (p, pi).
Los textos Pro NO van a la app ni al repositorio: quedan junto al Excel, en
textos-tarot-pro.sql, para ejecutarlo en Supabase (tabla textos_pro). La versión invertida
usa la dirección de la carta terminada en /invertida.
La carta del día aparece en la app cuando los 22 arcanos mayores tienen texto.
"""
import sys
from pathlib import Path

import openpyxl

from importar_enciclopedia import es_texto, escribir

COLUMNAS = {"g": "Versión gratuita (breve)", "p": "Versión Pro (extendida)",
            "gi": "Invertida · Versión gratuita (breve)", "pi": "Invertida · Versión Pro (extendida)"}


def leer(xlsx):
    libro = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    temas, pro = {}, {}
    for hoja in ("Arcanos mayores", "Arcanos menores"):
        filas = libro[hoja].iter_rows(values_only=True)
        cab = [str(c or "").strip() for c in next(filas)]
        for fila in filas:
            f = dict(zip(cab, fila))
            ruta = str(f.get("Dirección en la app") or "").strip()
            if not ruta:
                continue
            textos = {k: f[c].strip() for k, c in COLUMNAS.items() if es_texto(f.get(c))}
            if not textos:
                continue
            temas[ruta] = {"t": str(f["Carta"]).strip(), **{k: textos[k] if k in ("g", "gi") else 1 for k in textos}}
            if "p" in textos:
                pro[ruta] = textos["p"]
            if "pi" in textos:
                pro[ruta + "/invertida"] = textos["pi"]
    return temas, pro


def sql(pro):
    comilla = lambda s: "'" + s.replace("'", "''") + "'"
    filas = ",\n".join(f"({comilla(r)}, {comilla(t)})" for r, t in pro.items())
    return ("-- Textos Pro del tarot. Se ejecuta en Supabase > SQL Editor; se puede repetir.\n"
            f"insert into public.textos_pro (ruta, texto)\nselect ruta, to_jsonb(texto) from (values\n{filas}\n) as v(ruta, texto)\n"
            "on conflict (ruta) do update set texto = excluded.texto;\n\n"
            "select count(*) || ' textos de tarot listos' as resultado from public.textos_pro where ruta like '/tarot/%';\n")


if __name__ == "__main__":
    xlsx = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/tarot/textos-tarot.xlsx")
    temas, pro = leer(xlsx)
    escribir(Path(__file__).resolve().parent.parent / "data" / "tarot.json", temas)
    if pro:
        xlsx.with_name("textos-tarot-pro.sql").write_text(sql(pro), encoding="utf-8")
    print(f"Tarot: {len(temas)} cartas con texto · {sum('gi' in t for t in temas.values())} con invertida · {len(pro)} textos Pro")
