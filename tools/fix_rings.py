"""(3.3.20) Arreglo puntual de outer.json sin rehacer toda la cadena: las vías cerradas (rotondas, calles en anillo) que
build_outer.py dejaba en [P0, P0] se cambian por su anillo simplificado (como hace ya build_outer.simplify_way).

Uso: python3 tools/fix_rings.py <mapa>
"""
import glob, json, os, sys
import numpy as np
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
D = os.path.join(ROOT, "data", NAME); DO = os.path.join(D, "outer"); OUT = os.path.join(ROOT, "public", "world", NAME)
cx, cy = json.load(open(os.path.join(D, "meta.json")))["utm"]
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
def loc(e, n): return [round(e - cx, 1), round(-(n - cy), 1)]

def simplify(P, eps):
    if len(P) < 3: return P
    a, b = np.array(P[0]), np.array(P[-1]); ab = b - a; L = np.hypot(*ab) or 1e-9
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in P[1:-1]]
    k = int(np.argmax(d)) + 1
    if d[k - 1] < eps: return [P[0], P[-1]]
    return simplify(P[:k + 1], eps)[:-1] + simplify(P[k:], eps)
def simplify_ring(P, eps):
    if P and P[0] == P[-1]: P = P[:-1]
    if len(P) < 6: return P
    m = len(P) // 2
    return simplify(P[:m + 1], eps)[:-1] + simplify(P[m:] + [P[0]], eps)[:-1]

path = os.path.join(OUT, "outer.json"); data = json.load(open(path))
bad = {}
for i, r in enumerate(data["roads"]):
    if len(r["p"]) == 2 and r["p"][0] == r["p"][1]: bad.setdefault((r["k"], tuple(r["p"][0])), []).append(i)
print("vías cerradas rotas:", sum(len(v) for v in bad.values()))
osm, seen = [], set()
for f in sorted(glob.glob(os.path.join(DO, "osm_*.json"))) or [os.path.join(DO, "osm.json")]:
    for e in json.load(open(f))["elements"]:
        if (e["type"], e["id"]) not in seen: seen.add((e["type"], e["id"])); osm.append(e)
nodes = {e["id"]: e for e in osm if e["type"] == "node"}
fixed = 0
for w in osm:
    if w["type"] != "way" or w["nodes"][0] != w["nodes"][-1]: continue
    hw = w.get("tags", {}).get("highway")
    P = [loc(*to_utm.transform(nodes[i]["lon"], nodes[i]["lat"])) for i in w["nodes"] if i in nodes]
    if len(P) < 4 or P[0] != P[-1]: continue
    idx = bad.get((hw, tuple(P[0])))
    if not idx: continue
    i = idx.pop(); r = data["roads"][i]
    R = simplify_ring(P, 1.5 if r["s"] == "dirt" else 0.6); r["p"] = R + [R[0]]; fixed += 1
print("arregladas:", fixed)
json.dump(data, open(path, "w"), separators=(",", ":"))
