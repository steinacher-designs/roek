#!/usr/bin/env python3
"""Kürzt den Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut, CC BY 4.0) auf die in FUEL gezeigten Werte.
Aufruf: python3 scripts/fuel-daten.py BLS_4_0_Daten_2025_DE.xlsx"""
import json, sys, pathlib, openpyxl
root = pathlib.Path(__file__).resolve().parent.parent
want = ['ENERCC ', 'PROT625 ', 'CHO ', 'FAT ', 'FIBT ', 'SUGAR ', 'FASAT ', 'NACL ']  # kcal, Eiweiß, Kohlenhydrate, Fett, Ballaststoffe, Zucker, gesättigt, Salz
it = openpyxl.load_workbook(sys.argv[1], read_only=True).worksheets[0].iter_rows(values_only=True); head = next(it)
idx = [next(i for i, h in enumerate(head) if h and h.startswith(w) and '100g]' in h) for w in want]
def val(x):
    if isinstance(x, (int, float)): return round(x, 0 if x >= 100 else 1 if x >= 1 else 2)
    if isinstance(x, str) and x.startswith(('<', 'TR')): return 0   # unter der Nachweisgrenze oder Spuren
    return None                                                     # keine Angabe bleibt keine Angabe
def tidy(v): return int(v) if isinstance(v, float) and v == int(v) else v
rows = [[r[0], r[1]] + [tidy(val(r[i])) for i in idx] for r in it if r[0]]
(root / 'public/fuel').mkdir(exist_ok=True)
(root / 'public/fuel/bls.json').write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')))
by = {r[0]: r for r in rows}; out = {}; bad = []
for l in (root / 'src/fuel/data/zutaten.txt').read_text().strip().split('\n'):
    code = l.split('|')[2]
    if not code: continue
    if code not in by: bad.append(l); continue
    out[code] = by[code][1:]
if bad: sys.exit('Ohne Eintrag: ' + ', '.join(bad))
(root / 'src/fuel/data/werte.json').write_text('{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in sorted(out.items())) + '\n}\n')
print(len(rows), 'Lebensmittel,', len(out), 'für Rezepte')
