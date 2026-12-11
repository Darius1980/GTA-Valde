#!/usr/bin/env python3
"""(3.3.8, reportes de Darío en Zamora: «las estaciones parecen cárceles» y «hay casas por medio de las vías») revisa los
edificios del Catastro junto a las vías de rail.json:
- las marquesinas de los andenes (largas y estrechas, pegadas a la vía o encima) el Catastro las da como un edificio
  más, y salían como un muro de piedra de 140 m con ventanas: se marcan con "cn": 1 y el juego las hace marquesina
  abierta (pilares y tejadillo);
- cualquier otro edificio por el que pase el eje de la vía (fuera de puentes y túneles) se quita.

Uso: python3 tools/clear_rail.py [mapa]   (después de build_rail.py; toca outer.json y las teselas outer_t/)
"""
import glob, json, math, os, sys

MAP = sys.argv[1] if len(sys.argv) > 1 else "valde"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "world", MAP)
C = 50.0
rail = json.load(open(os.path.join(OUT, "rail.json")))
pts = {}
for t in rail["tracks"]:
    P, f = t["p"], t.get("f", "")
    for k in range(len(P) - 1):
        if k < len(f) and f[k] in "bt": continue
        a, b = P[k], P[k + 1]; n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 2))
        for i in range(n + 1):
            x, z = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n
            pts.setdefault((int(x // C), int(z // C)), []).append((x, z))


def inside(x, z, poly):
    c = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c


def near_rail(P):
    xs = [p[0] for p in P]; zs = [p[1] for p in P]; best, hit = 1e9, False
    for i in range(int((min(xs) - 15) // C), int((max(xs) + 15) // C) + 1):
        for j in range(int((min(zs) - 15) // C), int((max(zs) + 15) // C) + 1):
            for (x, z) in pts.get((i, j), ()):
                if not (min(xs) - 15 <= x <= max(xs) + 15 and min(zs) - 15 <= z <= max(zs) + 15): continue
                if min(xs) <= x <= max(xs) and min(zs) <= z <= max(zs) and inside(x, z, P): hit = True
                for q in P: best = min(best, math.hypot(q[0] - x, q[1] - z))
    return hit, best


def obb(P):  # largo y ancho del rectángulo mínimo
    best = None
    for i in range(len(P)):
        a, b = P[i], P[i - 1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz)
        if L < 1: continue
        ux, uz = dx / L, dz / L; us = [p[0] * ux + p[1] * uz for p in P]; vs = [-p[0] * uz + p[1] * ux for p in P]
        w, h = max(us) - min(us), max(vs) - min(vs)
        if best is None or w * h < best[0] * best[1]: best = (w, h)
    return (max(best), min(best)) if best else (0, 0)


stats = {"cn": 0, "drop": 0}


def overlaps(P, Q):  # la mitad o más de P (puntos de su contorno metidos un 20 % hacia dentro) cae dentro de Q
    cx = sum(p[0] for p in P) / len(P); cz = sum(p[1] for p in P) / len(P); S = [(cx, cz)]
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        for t in (0, 0.5): x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; S.append((cx + (x - cx) * 0.8, cz + (z - cz) * 0.8))
    return sum(inside(x, z, Q) for x, z in S) * 2 >= len(S)


def fix(bs):
    keep, ch, cns = [], False, []
    for b in bs:
        if b.get("cn"):  # dos marquesinas casi iguales (el Catastro repite alguna como «agrario»): se queda una
            if any(overlaps(b["p"], q) or overlaps(q, b["p"]) for q in cns): stats["drop"] += 1; ch = True; continue
            cns.append(b["p"]); keep.append(b); continue
        hit, d = near_rail(b["p"])
        if not hit and d > 12: keep.append(b); continue
        L, W = obb(b["p"])
        if L >= 25 and W <= 14 and L / max(W, 0.1) >= 3.5 and (b.get("f") or 1) <= 1:
            if any(overlaps(b["p"], q) or overlaps(q, b["p"]) for q in cns): stats["drop"] += 1; ch = True; continue
            b["cn"] = 1; stats["cn"] += 1; ch = True; cns.append(b["p"]); keep.append(b)
        elif hit: stats["drop"] += 1; ch = True
        else: keep.append(b)
    return keep, ch


outer = json.load(open(os.path.join(OUT, "outer.json")))
oc = False
for g in outer["groups"]:
    g["b"], ch = fix(g["b"]); oc |= ch
if oc: json.dump(outer, open(os.path.join(OUT, "outer.json"), "w"), separators=(",", ":"))
nf = 0
for f in glob.glob(os.path.join(OUT, "outer_t", "*.json")):
    d = json.load(open(f))
    d["b"], ch = fix(d.get("b", []))
    if ch: nf += 1; json.dump(d, open(f, "w"), separators=(",", ":"))
print(f"marquesinas: {stats['cn']}, edificios quitados de encima de la vía: {stats['drop']} ({nf} teselas, outer.json {'tocado' if oc else 'igual'})")
