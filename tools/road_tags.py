"""(3.2.41) Pone en las vías del juego (world.json y outer.json) datos de OSM que antes no se guardaban:
ref (N-631, ZA-912…), ms (velocidad máxima, si OSM la tiene), ow (sentido único).

Uso: python3 tools/road_tags.py [mapa]
Cada vía del juego se busca en OSM por su punto medio: la vía de OSM del mismo tipo que pasa a menos de 4 m.
"""
import json, math, os, sys
from collections import defaultdict
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
D = os.path.join(ROOT, "data", NAME); OUT = os.path.join(ROOT, "public", "world", NAME)
meta = json.load(open(os.path.join(D, "meta.json"))); cx, cy = meta["utm"]
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
def loc(lon, lat): e, n = to_utm.transform(lon, lat); return (e - cx, -(n - cy))

import glob
ways, seen = [], set()
# (3.3) el entorno lejano viene en trozos (outer/osm_<a>_<b>.json); cada vía, una vez
for f in [os.path.join(D, "osm.json")] + (sorted(glob.glob(os.path.join(D, "outer", "osm_*.json"))) or [os.path.join(D, "outer", "osm.json")]):
    els = json.load(open(f))["elements"]; nodes = {e["id"]: e for e in els if e["type"] == "node"}
    for w in els:
        if w["type"] == "way":
            if w["id"] in seen: continue
            seen.add(w["id"])
        t = w.get("tags", {}) if w["type"] == "way" else {}
        if not t.get("highway"): continue
        P = [loc(nodes[i]["lon"], nodes[i]["lat"]) for i in w["nodes"] if i in nodes]
        if len(P) > 1: ways.append((t, P))
G = 100; grid = defaultdict(list)
for k, (t, P) in enumerate(ways):
    for a, b in zip(P, P[1:]):
        n = max(1, int(math.dist(a, b) / G) + 1)
        for s in range(n + 1):
            x = a[0] + (b[0] - a[0]) * s / n; z = a[1] + (b[1] - a[1]) * s / n
            grid[(int(x // G), int(z // G))].append(k)
def segd(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1e-9
    u = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L))
    return math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dz)
def match(r):
    P = r["p"]; i = (len(P) - 1) // 2; m = ((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2)
    best, bd = None, 4.0
    for k in set(grid[(int(m[0] // G), int(m[1] // G))]):
        t, Q = ways[k]
        d = min(segd(m, a, b) for a, b in zip(Q, Q[1:]))
        if t.get("highway") != r["k"]: d += 1.5
        if d < bd: best, bd = t, d
    return best
def ms(v):
    try: return int(str(v).split()[0])
    except Exception: return None
for fn in ("world.json", "outer.json"):
    p = os.path.join(OUT, fn); d = json.load(open(p)); hit = 0
    for r in d["roads"]:
        if r.get("rotonda"): continue
        t = match(r)
        for k in ("ref", "ms", "ow"): r.pop(k, None)
        if not t: continue
        hit += 1
        if t.get("ref"): r["ref"] = t["ref"]
        if ms(t.get("maxspeed")): r["ms"] = ms(t["maxspeed"])
        if t.get("oneway") in ("yes", "1", "true") or t.get("junction") == "roundabout": r["ow"] = 1
        if not r.get("name") and t.get("name"): r["name"] = t["name"]
    json.dump(d, open(p, "w"), separators=(",", ":"))
    print(fn, "vías", len(d["roads"]), "encontradas", hit, "ref", sum(1 for r in d["roads"] if r.get("ref")), "ms", sum(1 for r in d["roads"] if r.get("ms")), "ow", sum(1 for r in d["roads"] if r.get("ow")))
