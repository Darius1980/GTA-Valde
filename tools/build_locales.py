#!/usr/bin/env python3
# (3.3.12, Darío: «poner locales en venta en todos los pueblos, en los pequeños 5 y en los grandes 10, 15, 20»)
# Locales vacíos en venta de los pueblos de fuera del cuadrado viejo de 22 km (dentro los elige casas.js al cargar, con
# los edificios que ya tiene en memoria). Aquí los edificios van por teselas que el juego solo baja al acercarse, así que
# se eligen aquí: casa de la calle (uso residencial, que dé a una calle a menos de 12 m) con la puerta como doorOf de
# casas.js (en la pared que mira a la calle, a 0,8 m hacia fuera). Salida: public/world/<mapa>/locales.json
#   {"p": [nombre del pueblo...], "l": [[id, i pueblo, x, z, rumbo, [pared x0,z0,x1,z1], precio], ...]}
# Correr después de build_poi.py (no pone locales donde ya hay un comercio de verdad).
import json, math, os, sys, glob
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
OUT = os.path.join(ROOT, "public", "world", NAME)

# cuántos en cada sitio: 5 en los pueblos; en las villas y ciudades más (lo mismo que BIG en casas.js para los de dentro)
BIG = {"Zamora": 20, "Benavente": 15, "Puebla de Sanabria": 10, "Villaralbo": 10, "San Cristóbal de Entreviñas": 10,
       "Santa Cristina de la Polvorosa": 10, "Alcañices": 10, "Coreses": 10}
RADIO = {5: 220, 10: 420, 15: 800, 20: 1300}  # hasta dónde se buscan desde el centro del pueblo
PRICE_K = {"city": 1.6, "town": 1.3}

O = json.load(open(os.path.join(OUT, "outer.json")))
OLD = O.get("old") or 1e12
T = O["terrain"]; tn, tnz, cell, (ox, oz) = T.get("nx") or T["n"], T.get("nz") or T["n"], T["cell"], T["origin"]
mask = None
if O.get("spain"):
    mask = [bytearray(tn) for _ in range(tnz)]
    for j, row in enumerate(O["spain"]):
        k, v = 0, 1
        for ln in row:
            if v:
                for i in range(k, min(tn, k + ln)): mask[j][i] = 1
            k += ln; v ^= 1
B = O["box"]
def inside(x, z):
    if x < B[0] + 300 or x > B[1] - 300 or z < B[2] + 300 or z > B[3] - 300: return False
    if not mask: return True
    i, j = round((x - ox) / cell), round((z - oz) / cell)
    return 0 <= i < tn and 0 <= j < tnz and mask[j][i] == 1

G = 100
def cen(P): return (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
def area(P): return abs(sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))) / 2
bgrid = defaultdict(list)
def addb(b):
    P = b.get("p")
    if not P or len(P) < 3 or b.get("use") != "res": return
    c = cen(P); bgrid[(int(c[0] // G), int(c[1] // G))].append((c, P))
for g in O["groups"]:
    for b in g["b"]: addb(b)
for f in glob.glob(os.path.join(OUT, "outer_t", "*.json")):
    for b in json.load(open(f)).get("b", []): addb(b)
BAD = ("track", "path", "footway", "cycleway", "steps", "motorway", "motorway_link", "trunk", "trunk_link", "service")
rgrid = defaultdict(list)
for r in O["roads"]:
    if r.get("k") in BAD or r.get("bridge") or r.get("tunnel"): continue
    P = r["p"]
    for a, b in zip(P, P[1:]):
        n = max(1, int(math.dist(a, b) / G) + 1); seen = set()
        for s in range(n + 1):
            key = (int((a[0] + (b[0] - a[0]) * s / n) // G), int((a[1] + (b[1] - a[1]) * s / n) // G))
            if key not in seen: seen.add(key); rgrid[key].append((a, b))
def near(grid, x, z, r):
    out = []
    for i in range(int((x - r) // G), int((x + r) // G) + 1):
        for j in range(int((z - r) // G), int((z + r) // G) + 1): out += grid.get((i, j), [])
    return out

# puertas de los comercios de verdad (comercios.json) y negocios del plano: ahí no
busy = defaultdict(list)
try:
    for rows in json.load(open(os.path.join(OUT, "comercios.json")))["t"].values():
        for r in rows: busy[(int(r[2] // G), int(r[3] // G))].append((r[2], r[3]))
except FileNotFoundError: pass

def door_of(P):
    """como doorOf de casas.js: el punto de la calle más cerca del centro, y en la pared que da a él la puerta"""
    cx, cz = cen(P); bd = 9 + math.sqrt(area(P)); best = None
    for a, b in {(tuple(a), tuple(b)) for a, b in near(rgrid, cx, cz, bd)}:
        dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1
        t = max(0, min(1, ((cx - a[0]) * dx + (cz - a[1]) * dz) / L2)); x, z = a[0] + dx * t, a[1] + dz * t
        d = math.hypot(x - cx, z - cz)
        if d < bd: bd, best = d, (x, z)
    if not best: return None
    q, qd = None, 1e9
    for i in range(len(P)):
        (ax, az), (bx, bz) = P[i], P[(i + 1) % len(P)]; ex, ez = bx - ax, bz - az; L2 = ex * ex + ez * ez or 1
        t = max(0.2, min(0.8, ((best[0] - ax) * ex + (best[1] - az) * ez) / L2)); x, z = ax + ex * t, az + ez * t
        d = math.hypot(best[0] - x, best[1] - z)
        if d < qd:
            qd = d; nx, nz = ez, -ex; l = math.hypot(nx, nz) or 1; nx /= l; nz /= l
            if (x - cx) * nx + (z - cz) * nz < 0: nx, nz = -nx, -nz
            q = (x, z, nx, nz, (ax, az, bx, bz), math.sqrt(L2))
    if not q or qd > 12 or q[5] < 3.5: return None  # que dé a la calle y que la pared quepa la puerta y el cartel
    x, z, nx, nz, wall, _ = q
    return (x + nx * 0.8, z + nz * 0.8, math.atan2(nx, nz), wall)

def fnv(s):
    h = 2166136261
    for ch in s.encode("utf-8"): h = ((h ^ ch) * 16777619) & 0xFFFFFFFF
    return h
def rng(seed):
    s = seed or 1
    while True:
        s = (s * 1664525 + 1013904223) & 0xFFFFFFFF; yield s / 4294967296

names, rows, stats, placed = [], [], defaultdict(int), []
for pl in O["places"]:
    if pl["kind"] not in ("village", "town", "hamlet", "city"): continue
    px, pz = pl["c"]
    if max(abs(px), abs(pz)) <= OLD - 300: continue  # los de dentro, casas.js
    if not inside(px, pz): stats["fuera"] += 1; continue
    n = BIG.get(pl["name"], 5); R = RADIO[n]; gap = 30 if n <= 10 else 45
    cand = [(c, P) for c, P in near(bgrid, px, pz, R) if math.hypot(c[0] - px, c[1] - pz) <= R and 60 < area(P) < (1500 if n > 10 else 400)]
    if not cand: stats["sin casas"] += 1; continue
    n = min(n, max(1, len(cand) // 3))  # en una aldea de 6 casas no van 5 locales
    r = rng(fnv("local" + pl["name"])); cand = sorted(cand, key=lambda o: (next(r), o[0]))
    got, pi = 0, None
    for c, P in cand[:max(60, n * 12)]:
        if got >= n: break
        if any(math.hypot(c[0] - a, c[1] - b) < gap for a, b in placed): continue
        d = door_of(P)
        if not d: continue
        x, z, h, wall = d
        if any(math.hypot(x - a, z - b) < 8 for a, b in near(busy, x, z, 10)): stats["comercio al lado"] += 1; continue
        if pi is None: names.append(pl["name"]); pi = len(names) - 1
        k = PRICE_K.get(pl["kind"], 1)
        price = int(round(min(5000, max(2500, area(P) * 25)) * k / 100) * 100)
        lid = "x" + format(fnv(pl["name"] + f"{round(x)},{round(z)}"), "x")
        rows.append([lid, pi, round(x, 2), round(z, 2), round(h, 4), [round(v, 2) for v in wall], price])
        placed.append(c); got += 1
    stats["pueblos"] += 1 if got else 0; stats[f"n{got}"] += 1

json.dump({"p": names, "l": rows}, open(os.path.join(OUT, "locales.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print("locales:", len(rows), "en", len(names), "pueblos;", dict(sorted(stats.items())))
print("locales.json", os.path.getsize(os.path.join(OUT, "locales.json")) // 1024, "KB")
