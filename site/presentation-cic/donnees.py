#!/usr/bin/env python3
"""Trésorerie mensuelle du Cowork de l'IA, scénarios prudent et central, tirée du classeur du Drive.

Le classeur ne garde le journal mensuel que du scénario affiché : on en fait deux copies (cellule
Hypothèses!B4 à 1 puis 2), LibreOffice les recalcule comme le fait outils/build_classeur.py, et on relit la
colonne « Trésorerie fin de mois » de l'onglet Journal. Les points bas sont recoupés avec l'onglet Scénarios
(valeurs recollées) : un écart arrête le script.

Usage : python3 site/presentation-cic/donnees.py  → site/presentation-cic/donnees.js
"""
import json, subprocess, tempfile
from pathlib import Path
import openpyxl

CLASSEUR = "otomata-shared:strategy/bp-2026/Cowork de l'IA — prévisionnel.xlsx"
SORTIE = Path(__file__).resolve().parent / "donnees.js"   # chargé par visuels.html (file:// interdit fetch)
SCEN = {"prudent": 1, "central": 2}

with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    # rclone plutôt que le montage : le fuse a déjà servi un .xlsx tronqué (« not a zip file »)
    subprocess.run(["rclone", "copyto", CLASSEUR, str(t / "src.xlsx")], check=True)
    for nom, s in SCEN.items():
        wb = openpyxl.load_workbook(t / "src.xlsx")
        wb["Hypothèses"]["B4"] = s
        wb.calculation.fullCalcOnLoad = True
        wb.save(t / f"{nom}.xlsx")
    subprocess.run(["soffice", f"-env:UserInstallation=file://{t}/lo", "--headless", "--calc", "--convert-to", "xlsx",
                    "--outdir", str(t / "rc")] + [str(t / f"{n}.xlsx") for n in SCEN],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600)
    src = openpyxl.load_workbook(t / "src.xlsx", data_only=True)
    sc = {r[0]: r[1:] for r in src["Scénarios"].iter_rows(values_only=True) if r[0]}
    out = {"source": "classeur « Cowork de l'IA — prévisionnel », onglet Journal, recalculé par scénario",
           "ouverture": round(src["Plan de financement"]["B" + str(next(
               c.row for c in src["Plan de financement"]["A"] if c.value and "Trésorerie" in str(c.value) and "ouverture" in str(c.value)))].value)}
    for nom in SCEN:
        ws = openpyxl.load_workbook(t / "rc" / f"{nom}.xlsx", data_only=True)["Journal"]
        hdr = [c.value for c in ws[4]]
        j = hdr.index("Trésorerie fin de mois")
        rows = [r for r in ws.iter_rows(min_row=5, max_row=40, values_only=True)]
        out["mois"] = [r[0].strftime("%Y-%m") for r in rows]
        out[nom] = [round(r[j]) for r in rows]
        a1 = out[nom][:12]
        col = {"prudent": 0, "central": 3}[nom]
        attendu = round(sc["Point bas de trésorerie de l'année"][col])
        if round(min(a1)) != attendu:
            raise SystemExit(f"{nom} : point bas année 1 {min(a1)} ≠ onglet Scénarios {attendu}")
SORTIE.write_text("window.DONNEES = " + json.dumps(out, ensure_ascii=False, indent=1) + ";\n")
print(SORTIE, out["ouverture"], min(out["prudent"]), min(out["central"]))
