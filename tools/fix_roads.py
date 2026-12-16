#!/usr/bin/env python3
"""(3.3.17) aplica tools/road_fixes.json a outer.json: en la carretera con ese nombre que pasa por "from" y "to" (a menos
de 15 m de dos de sus vértices), cambia lo de en medio por "via". Uso: python3 tools/fix_roads.py [mapa]
(después de build_outer.py / road_tags.py / clear_roads.py y antes de build_signs.py)"""
import json, math, os, sys

MAP = sys.argv[1] if len(sys.argv) > 1 else "valde"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "world", MAP)
F = json.load(open(os.path.join(ROOT, "tools", "road_fixes.json")))["fixes"]
outer = json.load(open(os.path.join(OUT, "outer.json")))
n = 0
for fx in F:
    for r in outer["roads"]:
        if r.get("name") != fx["name"]: continue
        P = r["p"]
        def near(q): k = min(range(len(P)), key=lambda i: math.hypot(P[i][0] - q[0], P[i][1] - q[1])); return k, math.hypot(P[k][0] - q[0], P[k][1] - q[1])
        (a, da), (b, db) = near(fx["from"]), near(fx["to"])
        if da > 15 or db > 15 or a == b: continue
        via = [list(v) for v in fx["via"]]
        if a > b: a, b = b, a; via = via[::-1]
        r["p"] = P[:a + 1] + via + P[b:]; n += 1
json.dump(outer, open(os.path.join(OUT, "outer.json"), "w"), separators=(",", ":"))
print(f"tramos corregidos: {n}")
