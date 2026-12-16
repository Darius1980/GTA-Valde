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
def inside(x, z, pad=300):
    if x < B[0] + pad or x > B[1] - pad or z < B[2] + pad or z > B[3] - pad: return False
    if not mask: return True
    i, j = round((x - ox) / cell), round((z - oz) / cell)
    return 0 <= i < tn and 0 <= j < tnz and mask[j][i] == 1

G = 100
def cen(P): return (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
def area(P): return abs(sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))) / 2
bgrid, agrid = defaultdict(list), defaultdict(list)  # casas; y el resto (naves, almacenes), para las aldeas con pocas casas
def addb(b):
    P = b.get("p")
    if not P or len(P) < 3: return
    c = cen(P); (bgrid if b.get("use") == "res" else agrid)[(int(c[0] // G), int(c[1] // G))].append((c, P))
for g in O["groups"]:
    for b in g["b"]: addb(b)
for f in glob.glob(os.path.join(OUT, "outer_t", "*.json")):
    for b in json.load(open(f)).get("b", []): addb(b)
BAD = ("track", "path", "footway", "cycleway", "steps", "motorway", "motorway_link", "trunk", "trunk_link", "service")
rgrid, rgrid2 = defaultdict(list), defaultdict(list)  # (3.3.24) rgrid2: también pistas y calles de servicio, para las aldeas
for r in O["roads"]:
    if r.get("bridge") or r.get("tunnel") or r.get("k") in ("motorway", "motorway_link", "trunk", "trunk_link", "footway", "cycleway", "steps", "path"): continue
    P = r["p"]; main = r.get("k") not in BAD
    for a, b in zip(P, P[1:]):
        n = max(1, int(math.dist(a, b) / G) + 1); seen = set()
        for s in range(n + 1):
            key = (int((a[0] + (b[0] - a[0]) * s / n) // G), int((a[1] + (b[1] - a[1]) * s / n) // G))
            if key not in seen:
                seen.add(key); rgrid2[key].append((a, b))
                if main: rgrid[key].append((a, b))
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

def door_of(P, roads=rgrid, maxw=12):
    """como doorOf de casas.js: el punto de la calle más cerca del centro, y en la pared que da a él la puerta"""
    cx, cz = cen(P); bd = 9 + math.sqrt(area(P)) + (maxw - 12); best = None
    if isinstance(roads, tuple): best, roads, bd = roads, {}, 0  # (3.3.24) aldea sin calles en el mapa: la puerta mira a este punto
    for a, b in {(tuple(a), tuple(b)) for a, b in near(roads, cx, cz, bd)}:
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
    if not q or (qd > maxw and maxw < 999) or q[5] < 3.5: return None  # que dé a la calle y que la pared quepa la puerta y el cartel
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
# (3.3.24) los ya publicados se quedan tal cual (alguno puede estar comprado), aunque cambien las calles del mapa
try: PREV = json.load(open(os.path.join(OUT, "locales.json")))
except FileNotFoundError: PREV = {"p": [], "l": []}
prev = defaultdict(list)
for r in PREV["l"]: prev[PREV["p"][r[1]]].append(r)
def mk_pass(pl, R, cand, n, gap, roads, maxw, got, pi, limit):
    for c, P in cand[:limit]:
        if got >= n: break
        if any(math.hypot(c[0] - a, c[1] - b) < gap for a, b in placed): continue
        d = door_of(P, roads, maxw)
        if not d: continue
        x, z, h, wall = d
        if not inside(x, z, 60): continue
        if any(math.hypot(x - a, z - b) < 8 for a, b in near(busy, x, z, 10)): stats["comercio al lado"] += 1; continue
        if pi is None: names.append(pl["name"]); pi = len(names) - 1
        k = PRICE_K.get(pl["kind"], 1)
        price = int(round(min(5000, max(2500, area(P) * 25)) * k / 100) * 100)
        lid = "x" + format(fnv(pl["name"] + f"{round(x)},{round(z)}"), "x")
        rows.append([lid, pi, round(x, 2), round(z, 2), round(h, 4), [round(v, 2) for v in wall], price])
        placed.append(c); got += 1
    return got, pi

for pl in O["places"]:
    if pl["kind"] not in ("village", "town", "hamlet", "city"): continue
    px, pz = pl["c"]
    if max(abs(px), abs(pz)) <= OLD - 300: continue  # los de dentro, casas.js
    # (3.3.24) el centro puede caer justo fuera del borde (Villaseco del Pan): se mira cada puerta
    if not any(inside(px + dx, pz + dz, 60) for dx, dz in ((0, 0), (300, 0), (-300, 0), (0, 300), (0, -300))): stats["fuera"] += 1; continue
    N = BIG.get(pl["name"], 5); R = RADIO[N]; gap = 30 if N <= 10 else 45
    # 1) como en la 3.3.12 (mismos locales, en el mismo orden: no se pierde ninguno comprado)
    cand = [(c, P) for c, P in near(bgrid, px, pz, R) if math.hypot(c[0] - px, c[1] - pz) <= R and 60 < area(P) < (1500 if N > 10 else 400)]
    r = rng(fnv("local" + pl["name"])); cand = sorted(cand, key=lambda o: (next(r), o[0]))
    if prev.get(pl["name"]) and pl["name"] not in names:
        names.append(pl["name"]); pi = len(names) - 1
        for r0 in prev[pl["name"]]: rows.append([r0[0], pi] + r0[2:]); placed.append((r0[2], r0[3]))
        got = len(prev[pl["name"]])
    else: got, pi = mk_pass(pl, R, cand, N, gap, rgrid, 12, 0, None, max(60, N * 12))
    # 2) (3.3.24, Darío: «hay pueblos sin locales») si faltan: más lejos del centro, casas más pequeñas o más grandes,
    # también naves, y a pistas o calles de servicio
    if got < N:
        R2 = R * 1.8; r2 = rng(fnv("local2" + pl["name"]))
        c2 = [(c, P) for c, P in near(bgrid, px, pz, R2) if math.hypot(c[0] - px, c[1] - pz) <= R2 and 35 < area(P) < 2000]
        c2 = sorted(c2, key=lambda o: (math.hypot(o[0][0] - px, o[0][1] - pz) // 120, next(r2)))
        c3 = sorted([(c, P) for c, P in near(agrid, px, pz, R2) if math.hypot(c[0] - px, c[1] - pz) <= R2 and 35 < area(P) < 2000], key=lambda o: math.hypot(o[0][0] - px, o[0][1] - pz))
        got2, pi = mk_pass(pl, R2, c2, N, 22, rgrid2, 18, got, pi, 400)
        got2, pi = mk_pass(pl, R2, c3, N, 22, rgrid2, 18, got2, pi, 400)
        if got2 < N:  # ni pistas: la puerta, hacia el centro del pueblo (la plaza)
            got2, pi = mk_pass(pl, R2, sorted(c2 + c3, key=lambda o: math.hypot(o[0][0] - px, o[0][1] - pz) // 60), N, 22, (px, pz), 999, got2, pi, 400)
        stats["completados"] += got2 > got; got = got2
    stats["pueblos"] += 1 if got else 0; stats[f"n{got}"] += 1
    if got < N: print("  ", pl["name"], got)

json.dump({"p": names, "l": rows}, open(os.path.join(OUT, "locales.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print("locales:", len(rows), "en", len(names), "pueblos;", dict(sorted(stats.items())))
print("locales.json", os.path.getsize(os.path.join(OUT, "locales.json")) // 1024, "KB")
