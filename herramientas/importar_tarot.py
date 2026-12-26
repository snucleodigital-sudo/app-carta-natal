#!/usr/bin/env python3
"""Pasa los textos del tarot (Excel) a la app.

Uso:  python3 herramientas/importar_tarot.py [RUTA/textos-tarot.xlsx]

Escribe data/tarot.json con los textos gratis y la marca de cuáles tienen versión Pro.
Los textos Pro NO van a la app ni al repositorio: quedan en textos-tarot-pro.json, junto
al Excel, para cargarlos en la tabla textos_pro de Supabase (ver supabase/LEEME.md).
La carta del día aparece en la app cuando los 22 arcanos mayores tienen texto.
"""
import sys
from pathlib import Path

from importar_enciclopedia import escribir, leer

if __name__ == "__main__":
    xlsx = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/tarot/textos-tarot.xlsx")
    temas, pro, resumen = leer(xlsx, ["Arcanos mayores", "Arcanos menores"])
    escribir(Path(__file__).resolve().parent.parent / "data" / "tarot.json", temas)
    if pro:
        escribir(xlsx.with_name("textos-tarot-pro.json"), pro)
    print("Tarot:", resumen)
