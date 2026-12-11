#!/usr/bin/env python3
"""(3.3.3, reporte de Darío junto a Valdemerilla: «una pedazo casa en medio de la vía») quita de outer.json y de las
teselas outer_t/ los edificios del Catastro por los que pasa el eje de una carretera principal (casas y naves
derribadas para la autovía que el Catastro aún tiene, o mal casadas con el trazado de OSM), y las encinas plantadas
en la calzada.

Uso: python3 tools/clear_roads.py [mapa]   (después de build_outer.py y road_tags.py; no toca las calles de los pueblos)
"""
import glob, json, math, os, sys

MAP = sys.argv[1] if len(sys.argv) > 1 else "valde"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "world", MAP)
MAIN = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link"}
C = 50.0  # rejilla de búsqueda (m)

outer = json.load(open(os.path.join(OUT, "outer.json")))
pts, segs = {}, {}
for r in outer["roads"]:
    if r.get("k") not in MAIN or r.get("bridge") or r.get("tunnel"): continue
    hw = (r.get("w") or 6) / 2
    P = r["p"]
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]; L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / 2))
        for k in range(n + 1):
            x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
            pts.setdefault((int(x // C), int(z // C)), []).append((x, z))
        for key in {(int(a[0] // C), int(a[1] // C)), (int(b[0] // C), int(b[1] // C))}:
            segs.setdefault(key, []).append((a, b, hw))


def inside(x, z, poly):
    c = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c


def on_road(b):
    P = b["p"]; xs = [p[0] for p in P]; zs = [p[1] for p in P]
    for i in range(int(min(xs) // C), int(max(xs) // C) + 1):
        for j in range(int(min(zs) // C), int(max(zs) // C) + 1):
            for (x, z) in pts.get((i, j), ()):
                if min(xs) <= x <= max(xs) and min(zs) <= z <= max(zs) and inside(x, z, P): return True
    return False


def tree_on_road(t):
    x, z = t[0], t[1]
    for (a, b, hw) in segs.get((int(x // C), int(z // C)), ()):
        dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1e-9
        u = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L))
        if math.hypot(x - a[0] - dx * u, z - a[1] - dz * u) < hw + 0.5: return True
    return False


nb = nt = 0
for g in outer["groups"]:
    keep = [b for b in g["b"] if not on_road(b)]; nb += len(g["b"]) - len(keep); g["b"] = keep
keep = [t for t in outer["trees"] if not tree_on_road(t)]; nt += len(outer["trees"]) - len(keep); outer["trees"] = keep
json.dump(outer, open(os.path.join(OUT, "outer.json"), "w"), separators=(",", ":"))
nf = 0
for f in glob.glob(os.path.join(OUT, "outer_t", "*.json")):
    d = json.load(open(f))
    b = [x for x in d.get("b", []) if not on_road(x)]; t = [x for x in d.get("trees", []) if not tree_on_road(x)]
    if len(b) != len(d.get("b", [])) or len(t) != len(d.get("trees", [])):
        nb += len(d["b"]) - len(b); nt += len(d.get("trees", [])) - len(t); d["b"], d["trees"] = b, t; nf += 1
        json.dump(d, open(f, "w"), separators=(",", ":"))
print(f"quitados: {nb} edificios y {nt} árboles sobre carreteras ({nf} teselas tocadas)")
