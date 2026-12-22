"""(3.3) Señales de tráfico del mapa: public/world/<mapa>/senales.json
- E / F: entrada y fin de poblado (S-500 / S-510) en cada vía que entra en un pueblo (radio sacado de sus casas)
- D: cartel de dirección antes de cada cruce de carreteras: por cada salida, flecha, el pueblo siguiente y el grande
  más cercano por esa salida, con sus km (por la red de carreteras) y la matrícula de la vía; azul en autovías
- S: salida de autovía (OSM destination / destination:ref / junction:ref en el ramal)
- A: entrada a la autovía (3.3.22): al principio del ramal, matrícula de la autovía y pueblos a los que lleva
- R: placa con la matrícula de la vía (N-631, ZA-912…) cada ~3 km y después de cada cruce
Cada señal: [tipo, x, z, rumbo (hacia donde mira su cara), ...]. Se ejecuta después de build_outer.py y road_tags.py.
uso: python3 tools/build_signs.py [mapa]"""
import glob, heapq, json, math, os, sys
from collections import defaultdict

NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "world", NAME)
O = json.load(open(os.path.join(OUT, "outer.json"))); W = json.load(open(os.path.join(OUT, "world.json")))
E = W.get("half", 1796)
roads = [r for r in W["roads"] if r.get("p") and len(r["p"]) > 1] + [r for r in O["roads"] if len(r["p"]) > 1]
MAIN = {"motorway": 0.8, "trunk": 0.85, "primary": 0.9, "secondary": 0.95, "tertiary": 1.0, "unclassified": 1.15,
        "motorway_link": 1, "trunk_link": 1, "primary_link": 1, "secondary_link": 1, "tertiary_link": 1}
SIGNED = {"motorway", "trunk", "primary", "secondary", "tertiary"}  # cruces con cartel: al menos dos de estas
ENTRY = {"trunk", "primary", "secondary", "tertiary", "unclassified"}

# ---- pueblos y su radio (el 85 % de las casas de alrededor)
blds = [b["p"][0] for g in O.get("groups", []) for b in g.get("b", [])] + [b["p"][0] for b in W.get("buildings", [])]
for f in glob.glob(os.path.join(OUT, "outer_t", "*.json")):
    blds += [b["p"][0] for b in json.load(open(f)).get("b", [])]
bg = defaultdict(list)
for c in blds: bg[(int(c[0] // 200), int(c[1] // 200))].append(c)
DEF = {"hamlet": 350, "village": 700, "town": 1600, "city": 3200}
places = [p for p in O["places"] if p["kind"] in DEF]
places.append({"name": W.get("title", "Valde"), "kind": "village", "c": (W.get("plaza") or {}).get("start") or W.get("spawn") or [0, 0]})
for p in places:
    R0 = DEF[p["kind"]]; cx, cz = p["c"]; ds = []
    for i in range(int((cx - R0) // 200), int((cx + R0) // 200) + 1):
        for j in range(int((cz - R0) // 200), int((cz + R0) // 200) + 1):
            for c in bg.get((i, j), ()):
                d = math.hypot(c[0] - cx, c[1] - cz)
                if d < R0: ds.append(d)
    ds.sort()
    p["r"] = max(120, min(R0, (ds[int(len(ds) * 0.85)] if len(ds) >= 6 else 150) + 40))

# ---- red de carreteras (sin calles de pueblo): nodos en los vértices
nid, X, Z, adj = {}, [], [], []
def node(q):
    k = (round(q[0] * 2), round(q[1] * 2))
    if k not in nid: nid[k] = len(X); X.append(q[0]); Z.append(q[1]); adj.append([])
    return nid[k]
edges = []  # (a, b, carretera)
for r in roads:
    if r["k"] not in MAIN or r.get("rotonda"): continue
    ids = [node(q) for q in r["p"]]
    for a, b in zip(ids, ids[1:]):
        if a == b: continue
        w = math.hypot(X[b] - X[a], Z[b] - Z[a])
        adj[a].append((b, w * MAIN[r["k"]], w, r)); adj[b].append((a, w * MAIN[r["k"]], w, r))
N = len(X)
grid = defaultdict(list)
for n in range(N): grid[(int(X[n] // 100), int(Z[n] // 100))].append(n)
def near(x, z, R):
    best, bd = -1, R; g = int(R // 100) + 1
    for i in range(int(x // 100) - g, int(x // 100) + g + 1):
        for j in range(int(z // 100) - g, int(z // 100) + g + 1):
            for n in grid.get((i, j), ()):
                d = math.hypot(X[n] - x, Z[n] - z)
                if d < bd and any(e[3]["k"] in SIGNED or e[3]["k"] == "unclassified" for e in adj[n]): best, bd = n, d
    return best
pnode = {}
for p in places:
    n = near(p["c"][0], p["c"][1], max(300, p["r"]))
    if n >= 0: pnode.setdefault(n, []).append(p)

def dests(j, first, maxd=45000):
    """por la salida j→first: el primer pueblo que se cruza y el grande (villa o ciudad) más cercano, con km"""
    dist = {j: 0.0, first[0]: first[2]}; h = [(first[1], first[0], first[2])]; seen = {j}; near_, big = None, None
    cost = {first[0]: first[1]}
    while h:
        c, n, d = heapq.heappop(h)
        if n in seen: continue
        seen.add(n)
        for p in pnode.get(n, ()):
            if math.hypot(p["c"][0] - X[j], p["c"][1] - Z[j]) < p["r"]: continue  # el pueblo en el que está el cruce
            if near_ is None: near_ = (p, d)
            if big is None and p["kind"] in ("town", "city"): big = (p, d)
        if big or d > maxd or (near_ and d > 25000): break
        for m, wc, wl, r in adj[n]:
            if m in seen: continue
            nc = c + wc
            if nc < cost.get(m, 1e18): cost[m] = nc; dist[m] = d + wl; heapq.heappush(h, (nc, m, d + wl))
    return near_, big

signs = []
def side_pt(x, z, dx, dz, off):  # a la derecha de quien va en (dx, dz)
    L = math.hypot(dx, dz) or 1; return (x + -dz / L * off, z + dx / L * off)
def face(dx, dz):  # rumbo de la cara: mira a quien viene en (dx, dz)
    return round(math.atan2(-dx, -dz), 3)
def walk_back(n, m, dist):
    """punto a 'dist' m de n por la vía n→m (y la dirección de quien llega a n desde allí)"""
    prev, cur, acc = n, m, 0.0
    while True:
        L = math.hypot(X[cur] - X[prev], Z[cur] - Z[prev])
        if acc + L >= dist or len(adj[cur]) != 2:
            t = min(1, (dist - acc) / (L or 1)); x = X[prev] + (X[cur] - X[prev]) * t; z = Z[prev] + (Z[cur] - Z[prev]) * t
            return x, z, X[prev] - X[cur], Z[prev] - Z[cur]
        acc += L; nxt = [e[0] for e in adj[cur] if e[0] != prev]
        if not nxt: return X[cur], Z[cur], X[prev] - X[cur], Z[prev] - Z[cur]
        prev, cur = cur, nxt[0]

# ---- (3.3.22, Darío: «las entradas a la autovía, que indiquen a qué pueblos van») cada ramal de entrada (el que sale de
# una carretera y se mete en la autovía): la matrícula de la autovía y las villas/ciudades a las que lleva en ese sentido
# (OSM destination si lo tiene; si no, las que hay junto a la autovía aguas abajo, la siguiente y una ciudad más lejos)
K2 = lambda q: (round(q[0] * 2), round(q[1] * 2))
MW = {"motorway", "trunk"}
mw_at, link_from, mw_from = defaultdict(list), defaultdict(list), defaultdict(list)
for r in roads:
    if r["k"] in MW:
        for i, q in enumerate(r["p"]): mw_at[K2(q)].append((r, i))
        mw_from[K2(r["p"][0])].append(r)
    elif r["k"] in ("motorway_link", "trunk_link"): link_from[K2(r["p"][0])].append(r)
link_end = {K2(r["p"][-1]) for rs in link_from.values() for r in rs}
plain_pts = {K2(q) for r in roads if not r["k"].endswith("_link") and r["k"] not in MW for q in (r["p"][0], r["p"][-1])} | \
    {K2(q) for r in roads if not r["k"].endswith("_link") and r["k"] not in MW and r["k"] in MAIN for q in r["p"]}
BIGP = [p for p in places if p["kind"] in ("town", "city")]
mw_g = defaultdict(list)
for k_, rs_ in mw_from.items():
    for r_ in rs_: mw_g[(int(r_["p"][0][0] // 50), int(r_["p"][0][1] // 50))].append(r_)
def mw_near(q, seen, R=40):  # la autovía sigue en otro tramo que no empieza justo en el mismo punto (cambio de autovía, enlace)
    out = []
    for i in range(int(q[0] // 50) - 1, int(q[0] // 50) + 2):
        for j in range(int(q[1] // 50) - 1, int(q[1] // 50) + 2):
            out += [r for r in mw_g.get((i, j), ()) if id(r) not in seen and math.hypot(r["p"][0][0] - q[0], r["p"][0][1] - q[1]) < R]
    return out
def downstream(r, i, maxd=150000):
    """pueblos grandes junto a la calzada r desde el vértice i en el sentido del tráfico: [(pueblo, m)]"""
    found, acc, seen = [], 0.0, set()
    while r is not None and acc < maxd:
        seen.add(id(r)); P = r["p"]
        for k in range(i, len(P) - 1):
            a, b = P[k], P[k + 1]; acc += math.hypot(b[0] - a[0], b[1] - a[1])
            for p in BIGP:
                if p in [f[0] for f in found]: continue
                if math.hypot(p["c"][0] - b[0], p["c"][1] - b[1]) < max(4000, p["r"] + 2500): found.append((p, acc))
        nx = [q for q in mw_from.get(K2(P[-1]), []) if id(q) not in seen and (q.get("ref") or "") .split(";")[0] == (r.get("ref") or "").split(";")[0]] or \
             [q for q in mw_from.get(K2(P[-1]), []) if id(q) not in seen] or mw_near(P[-1], seen)
        if not nx:  # se acaba la autovía (enlace con otra): los pueblos grandes a menos de 9 km del final
            for p in BIGP:
                if p not in [f[0] for f in found] and math.hypot(p["c"][0] - P[-1][0], p["c"][1] - P[-1][1]) < 9000:
                    found.append((p, acc + math.hypot(p["c"][0] - P[-1][0], p["c"][1] - P[-1][1])))
        r, i = (nx[0], 0) if nx else (None, 0)
    return found
def downstream_refs(r):
    seen = set()
    while r is not None and id(r) not in seen:
        seen.add(id(r))
        if r.get("ref"): yield r["ref"]
        nx = mw_from.get(K2(r["p"][-1])); r = nx[0] if nx else None
RAMP = {}  # id(primer tramo del ramal) → (matrícula, [(nombre, m desde el principio del ramal)], primer tramo)
for k0, rs in link_from.items():
    if k0 in mw_at or (k0 in link_end and k0 not in plain_pts): continue  # no es el principio de un ramal de entrada (sale de una carretera)
    for r0 in rs:
        # por los tramos del ramal (puede partirse en dos) hasta la autovía, a lo ancho y como mucho 4 km
        q, best, seenr = [(r0, 0.0, r0.get("dst"))], None, set()
        while q and not best:
            r, L, dst = q.pop(0)
            if id(r) in seenr: continue
            seenr.add(id(r)); L += sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(r["p"], r["p"][1:])); dst = dst or r.get("dst")
            end = K2(r["p"][-1])
            if end in mw_at: best = (r, L, dst); break
            if L < 4000: q += [(n, L, dst) for n in link_from.get(end, [])]
        if not best: continue
        r, L, dst = best
        cand = sorted(mw_at[K2(r["p"][-1])], key=lambda t: (t[1] >= len(t[0]["p"]) - 1, t[0]["k"] != "motorway"))
        mr, mi = cand[0]; ref = next((c[0].get("ref") for c in cand if c[0].get("ref")), None) or (r.get("dref") or "")
        if not ref:  # el tramo de la autovía sin matrícula: la de los tramos de al lado
            for t in downstream_refs(mr): ref = t; break
        ref = ref.split(";")[0]
        if not ref.startswith(("A-", "AP-", "N-")): ref = ref or ""
        if dst:
            names = [(n.strip(), None) for n in dst.replace(",", ";").split(";") if n.strip() and not n.strip().startswith(("A-", "E-", "N-"))][:3]
            ds = {p["name"]: m for p, m in downstream(mr, mi)}
            names = [(n, L + ds[n] if n in ds else None) for n, _ in names]
        else:
            f = [t for t in downstream(mr, mi) if t[1] > 3000 and math.hypot(t[0]["c"][0] - r0["p"][0][0], t[0]["c"][1] - r0["p"][0][1]) > t[0]["r"] + 1500]
            first = f[0] if f else None; city = next((t for t in f if t[0]["kind"] == "city" and t is not first), None)
            names = [(t[0]["name"], L + t[1]) for t in (first, city) if t]
        if names: RAMP[id(r0)] = (ref, names, r0)
print("ramales de entrada con destino:", len(RAMP))
for ref, names, r0 in RAMP.values():  # el cartel al empezar el ramal, para quien entra
    P = r0["p"]; ax, az = P[0]; bx, bz = P[1]; L = math.hypot(bx - ax, bz - az) or 1; t = min(1, 25 / L)
    x, z = ax + (bx - ax) * t, az + (bz - az) * t; dx, dz = bx - ax, bz - az
    px, pz = side_pt(x, z, dx, dz, (r0.get("w") or 5) / 2 + 2.4)
    signs.append(["A", round(px, 1), round(pz, 1), face(dx, dz), ref, [[n, max(1, round(m / 1000)) if m else 0] for n, m in names]])

# ---- carteles en los cruces
# (3.3.3, Darío: «son un poco confusas») cada pueblo sale solo por la salida por la que de verdad se va antes (un camino
# más corto global desde el cruce), con sus km de verdad; la flecha, por el rumbo de la salida a 30 m del cruce; sin
# carteles dentro de las villas y ciudades ni carteles que solo dicen «recto», y uno solo por cruce y sentido.
def ang(dx, dz): return math.atan2(dx, -dz)
def from_junction(j, maxd=45000, ow_in=False):
    """camino más corto desde el cruce j: para cada pueblo, (índice de la salida, km)"""
    best = {}; dist = {j: 0.0}; cost = {j: 0.0}; ex = {j: -1}; h = [(0.0, j)]; seen = set()
    while h:
        c, n = heapq.heappop(h)
        if n in seen: continue
        seen.add(n); d = dist[n]
        if d > maxd: break
        if n != j:
            for p in pnode.get(n, ()):
                if p["name"] in best or math.hypot(p["c"][0] - X[j], p["c"][1] - Z[j]) < p["r"]: continue
                best[p["name"]] = (ex[n], d, p)
        for i, (m, wc, wl, r) in enumerate(adj[n]):
            if m in seen: continue
            if ow_in and n == j and r.get("ow") and r["k"].endswith("_link") and K2(r["p"][-1]) == K2((X[j], Z[j])): continue  # (3.3.63) no se sale por un ramal de sentido único que llega
            nc = c + wc
            if nc < cost.get(m, 1e18): cost[m] = nc; dist[m] = d + wl; ex[m] = i if n == j else ex[n]; heapq.heappush(h, (nc, m))
    return best
IN_BIG = [p for p in places if p["kind"] in ("town", "city")]
def in_big(x, z): return any(math.hypot(x - p["c"][0], z - p["c"][1]) < p["r"] for p in IN_BIG)
done_j = set()
for j in range(N):
    br = [e for e in adj[j]]
    if len(br) < 3: continue
    kinds = [e[3]["k"] for e in br]
    ramp = any(id(e[3]) in RAMP and K2(e[3]["p"][0]) == K2((X[j], Z[j])) for e in br)
    old_rule = sum(k in SIGNED for k in kinds) >= 2 or (sum(k in SIGNED for k in kinds) >= 1 and "unclassified" in kinds) \
        or (ramp and sum(k in SIGNED or k == "unclassified" for k in kinds) >= 1)
    if sum(k in SIGNED for k in kinds) < 2 and not (sum(k in SIGNED for k in kinds) >= 1 and sum(k in ("unclassified",) for k in kinds) >= 1) \
            and not (ramp and sum(k in SIGNED or k == "unclassified" for k in kinds) >= 1) \
            and not (any(k.endswith("_link") for k in kinds) and "unclassified" in kinds): continue  # (3.3.63, Darío en Junquera de Tera) camino que se mete en los ramales de una nacional
    # (3.3.15) los nodos dobles de un mismo cruce ya no se saltan: cada uno ve sus propios ramales (en N-631 / ZA-912 uno
    # tenía el ramal de los que suben y otro el de los que bajan); los carteles repetidos los quita la comprobación de abajo
    if in_big(X[j], Z[j]): continue
    n0 = len(signs)  # (3.3.15, reporte de Darío en el cruce N-631 / ZA-912 de Valde) solo cuenta como hecho si pone algún cartel:
    best = from_junction(j, ow_in=not old_rule)  # un nodo del mismo cruce sin carteles (p. ej. el de las dos calzadas de la ZA-912) tapaba al bueno
    per = defaultdict(list)  # salida → [(km, pueblo)]
    for nm, (i, d, p) in best.items(): per[i].append((d, p))
    outs = []
    for i, e in enumerate(br):
        L = sorted(per.get(i, []), key=lambda t: t[0]); dl = []
        near_ = next((t for t in L if t[0] < 25000), None); big = next((t for t in L if t[1]["kind"] in ("town", "city")), None)
        for t in (near_, big):
            if t and t not in dl: dl.append(t)
        ax, az, _, _ = walk_back(j, e[0], 30)
        outs.append((e, dl, ang(ax - X[j], az - Z[j])))
    for e, _, ae in outs:  # un cartel para quien llega por cada rama
        r = e[3]
        if r["k"] not in SIGNED and r["k"] != "unclassified": continue
        if r.get("ow") and r["p"][0] == [X[j], Z[j]]: continue
        x, z, dx, dz = walk_back(j, e[0], 70 if r["k"] in ("motorway", "trunk") else 45)
        a0 = ae + math.pi; rows = []  # rumbo con el que se llega al cruce (los últimos 30 m)
        for e2, dl, a in outs:
            if e2 is e: continue
            turn = (a - a0 + math.pi) % (2 * math.pi) - math.pi
            if abs(turn) > 2.7: continue  # volver por donde vienes
            arrow = "s" if abs(turn) < 0.5 else "r" if turn > 0 else "l"
            if not old_rule and e2[3].get("ow") and e2[3]["k"].endswith("_link") and K2(e2[3]["p"][-1]) == K2((X[j], Z[j])): continue  # (3.3.63) ramal de sentido único que llega al cruce: por ahí no se sale
            ref = e2[3].get("ref", "")
            if not ref and e2[3]["k"].endswith("_link"):  # (3.3.63) ramal sin matrícula: la de la carretera a la que lleva
                q = e2[3]["p"][-1] if K2(e2[3]["p"][0]) == K2((X[j], Z[j])) else e2[3]["p"][0]
                ref = next((t[0].get("ref") for t in mw_at.get(K2(q), ()) if t[0].get("ref")), "") or ""
            if id(e2[3]) in RAMP and K2(e2[3]["p"][0]) == K2((X[j], Z[j])):  # ramal de entrada a la autovía: su matrícula y sus destinos
                mref, names, _ = RAMP[id(e2[3])]
                for nm, m in names[:2]: rows.append([arrow, nm, max(1, round(m / 1000)) if m else 0, mref])
                continue
            for d, p in dl: rows.append([arrow, p["name"], max(1, round(d / 1000)), ref.split(";")[0] if ref else ""])
        if not rows or all(rw[0] == "s" for rw in rows): continue
        rows.sort(key=lambda rw: ("lsr".index(rw[0]), rw[2]))
        blue = r["k"] in ("motorway", "motorway_link") or str(r.get("ref", "")).startswith(("A-", "AP-"))  # azul en autovías; blanco en las convencionales
        px, pz = side_pt(x, z, dx, dz, (r.get("w") or 6) / 2 + 2.2); hd = face(dx, dz)
        same = lambda o: abs((o[3] - hd + math.pi) % (2 * math.pi) - math.pi) < 0.8 and (math.hypot(o[1] - px, o[2] - pz) < 40 or (math.hypot(o[1] - px, o[2] - pz) < 150 and {w[1] for w in o[5]} >= {w[1] for w in rows[:4]}))
        if any(o[0] == "D" and same(o) for o in signs): continue  # (3.3.15) y el mismo cartel otra vez a menos de 150 m
        signs.append(["D", round(px, 1), round(pz, 1), hd, "b" if blue else "w", rows[:4]])
    if len(signs) > n0: done_j.add(j)

# ---- salidas de autovía: el ramal con destination
for r in roads:
    if not r.get("dst") or not r["k"].endswith("_link"): continue
    a, b = r["p"][0], r["p"][1]
    n = nid.get((round(a[0] * 2), round(a[1] * 2)))
    main = [e for e in adj[n] if e[3]["k"] in ("motorway", "trunk")] if n is not None else []
    if not main: continue
    def upstream(e):  # el vecino por el que llega el tráfico (en la calzada de sentido único, el vértice de antes)
        P = e[3]["p"]; ids = [nid.get((round(q[0] * 2), round(q[1] * 2))) for q in P]
        if n in ids and e[0] in ids: return ids.index(e[0]) < ids.index(n)
        return False
    up = [e for e in main if upstream(e)]
    if not up: continue
    best = up[0]
    x, z, dx, dz = walk_back(n, best[0], 300)
    px, pz = side_pt(x, z, dx, dz, (best[3].get("w") or 10) / 2 + 3)
    signs.append(["S", round(px, 1), round(pz, 1), face(dx, dz), r.get("jref", ""), r["dst"].replace(";", " · "), r.get("dref", "")])

# ---- entrada y fin de poblado: donde cada vía corta el radio del pueblo
for p in places:
    cx, cz = p["c"]; R = p["r"]; nm = p["name"]
    for r in roads:
        if r["k"] not in ENTRY: continue
        P = r["p"]; x0 = min(q[0] for q in P); x1 = max(q[0] for q in P); z0 = min(q[1] for q in P); z1 = max(q[1] for q in P)
        if x1 < cx - R or x0 > cx + R or z1 < cz - R or z0 > cz + R: continue
        for (ax, az), (bx, bz) in zip(P, P[1:]):
            da, db = math.hypot(ax - cx, az - cz), math.hypot(bx - cx, bz - cz)
            if (da < R) == (db < R): continue
            t = (R - da) / (db - da); x = ax + (bx - ax) * t; z = az + (bz - az) * t
            dx, dz = (bx - ax, bz - az) if db < R else (ax - bx, az - bz)  # sentido hacia dentro
            if r["k"] == "residential" and R > 600: continue  # en las villas, las calles no
            off = (r.get("w") or 6) / 2 + 1.6
            px, pz = side_pt(x, z, dx, dz, off); signs.append(["E", round(px, 1), round(pz, 1), face(dx, dz), nm])
            if not r.get("ow"):
                qx, qz = side_pt(x, z, -dx, -dz, off); signs.append(["F", round(qx, 1), round(qz, 1), face(-dx, -dz), nm])
# dos entradas del mismo pueblo a menos de 25 m (vías partidas): una
seen, out = [], []
for s in signs:
    if s[0] in "EF" and any(o[0] == s[0] and o[4] == s[4] and math.hypot(o[1] - s[1], o[2] - s[2]) < 25 for o in seen): continue
    seen.append(s) if s[0] in "EF" else None; out.append(s)
signs = out

# ---- placas con la matrícula: cada 3 km por la vía, a la derecha, en los dos sentidos
for r in roads:
    ref = r.get("ref")
    if not ref or r["k"] not in SIGNED: continue
    P = r["p"]; acc, nxt = 0.0, 400.0
    for (ax, az), (bx, bz) in zip(P, P[1:]):
        L = math.hypot(bx - ax, bz - az)
        while acc + L >= nxt:
            t = (nxt - acc) / L; x = ax + (bx - ax) * t; z = az + (bz - az) * t; dx, dz = bx - ax, bz - az
            for s_ in ((1,) if r.get("ow") else (1, -1)):
                px, pz = side_pt(x, z, dx * s_, dz * s_, (r.get("w") or 6) / 2 + 1.6)
                signs.append(["R", round(px, 1), round(pz, 1), face(dx * s_, dz * s_), ref.split(";")[0]])
            nxt += 3000
        acc += L

# (3.3.3, Darío: «hay muchas señales en medio de la carretera») el panel entero, fuera de todas las calzadas (de esta
# vía y de las de al lado: ramales, la otra calzada de la autovía, calles del cruce), a 0,8 m del borde
SKW = {"path", "footway", "cycleway", "steps", "pedestrian", "bridleway"}
GC = 25.0; rgrid = defaultdict(list)
for r in roads:
    if r.get("k") in SKW or r.get("tunnel") or r.get("bridge"): continue
    hw = (r.get("w") or 6) / 2; P = r["p"]
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]
        for gi in range(int(min(a[0], b[0]) // GC) - 1, int(max(a[0], b[0]) // GC) + 2):
            for gj in range(int(min(a[1], b[1]) // GC) - 1, int(max(a[1], b[1]) // GC) + 2):
                rgrid[(gi, gj)].append((a, b, hw))
PW = {"E": 1.95, "F": 1.95, "R": 0.75, "D": 3.0, "S": 3.6, "A": 3.0}
moved = 0
for s_ in signs:
    x, z, hd = s_[1], s_[2], s_[3]; w = PW.get(s_[0], 2.0); c, sn = math.cos(hd), math.sin(hd); x0, z0 = x, z
    for _ in range(30):
        best, bx, bz = 0.0, 0.0, 0.0
        for px in (-w / 2, 0, w / 2):
            X, Z = x + c * px, z - sn * px
            for (a, b, hw) in rgrid.get((int(X // GC), int(Z // GC)), ()):
                dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1e-9; t = max(0, min(1, ((X - a[0]) * dx + (Z - a[1]) * dz) / L))
                ex, ez = X - a[0] - dx * t, Z - a[1] - dz * t; d = math.hypot(ex, ez); pen = hw + 0.8 - d
                if pen <= best: continue
                best = pen
                if d > 0.05: bx, bz = ex / d, ez / d
                else: l = math.sqrt(L); bx, bz = -dz / l, dx / l
        if best <= 0: break
        x += bx * (best + 0.05); z += bz * (best + 0.05)
    if best > 0 or math.hypot(x - x0, z - z0) > 25: s_[0] = None; continue  # encajonada entre calzadas: mejor sin cartel
    if (x, z) != (x0, z0): moved += 1; s_[1], s_[2] = round(x, 1), round(z, 1)
print("señales apartadas de la calzada:", moved, "quitadas:", sum(1 for s_ in signs if s_[0] is None))
signs = [s_ for s_ in signs if s_[0] is not None]
json.dump({"s": signs}, open(os.path.join(OUT, "senales.json"), "w"), separators=(",", ":"), ensure_ascii=False)
from collections import Counter
print("señales", Counter(s[0] for s in signs), os.path.getsize(os.path.join(OUT, "senales.json")) // 1024, "KB")
