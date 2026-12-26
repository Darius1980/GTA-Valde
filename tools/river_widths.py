"""(3.3.92, Darío en Vega de Tera: «el río Tera se ha quedado en nada, debería ser más ancho») los ríos de OSM sin
ancho (width) salían todos de 9 m. Aquí los ríos grandes de la comarca llevan su ancho de verdad (aprox., medido en la
ortofoto) donde no hay lámina de orilla. Cada cauce de outer.json se busca en OSM por su punto medio (a menos de 6 m).
Uso: python3 tools/river_widths.py [mapa]   (después de build_outer.py)"""
import json, math, os, sys
from collections import defaultdict
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
D = os.path.join(ROOT, "data", NAME); OUT = os.path.join(ROOT, "public", "world", NAME)
meta = json.load(open(os.path.join(D, "meta.json"))); cx, cy = meta["utm"]
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
def loc(lon, lat): e, n = to_utm.transform(lon, lat); return (e - cx, -(n - cy))
WIDTH = {"Río Tera": 30, "Río Esla": 45, "Río Órbigo": 30, "Río Duero": 60, "Río Duero - Rio Douro": 60, "Río Aliste": 14,
         "Río Eria": 16, "Río Castrón": 9, "Rio Maçãs": 14, "Rio Maçãs / Río Manzanas": 14, "Río Manzanas": 14, "Rio Sabor": 14,
         "Río Valderaduey": 12, "Río Negro": 12, "Río Salado": 8, "Río La Rivera": 8, "Río Mena": 8}
els = json.load(open(os.path.join(D, "outer", "water.json")))["elements"]
nodes = {e["id"]: e for e in els if e["type"] == "node"}
G = 50; grid = defaultdict(list)
for w in els:
    t = w.get("tags", {}) if w["type"] == "way" else {}
    if t.get("waterway") != "river" or t.get("width") or t.get("name") not in WIDTH: continue
    P = [loc(nodes[i]["lon"], nodes[i]["lat"]) for i in w["nodes"] if i in nodes]
    for a, b in zip(P, P[1:]):
        for gx in range(int(min(a[0], b[0]) // G), int(max(a[0], b[0]) // G) + 1):
            for gz in range(int(min(a[1], b[1]) // G), int(max(a[1], b[1]) // G) + 1): grid[(gx, gz)].append((a, b, WIDTH[t["name"]]))
def near(x, z):
    best, bd = None, 6
    for a, b, wd in grid.get((int(x // G), int(z // G)), ()):
        dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1e-9; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L))
        d = math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
        if d < bd: bd, best = d, wd
    return best
f = os.path.join(OUT, "outer.json"); O = json.load(open(f)); n = 0
for rv in O["water"]["rivers"]:
    if rv.get("k") != "river" or rv["w"] != 9: continue
    P = rv["p"]; m = P[len(P) // 2] if len(P) > 2 else [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]
    wd = near(*m)
    if wd and wd != rv["w"]: rv["w"] = wd; n += 1
json.dump(O, open(f, "w"), separators=(",", ":"), ensure_ascii=False)
print("cauces con su ancho:", n)
