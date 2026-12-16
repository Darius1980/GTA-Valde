"""Entorno lejano (radio de 10 km) del mapa: public/world/<mapa>/outer.json y ortho_outer.jpg.

Uso: python3 tools/build_outer.py <mapa>     (después de tools/build_world.py; luego tools/road_tags.py, que pone ref y velocidad a las vías)
Mismo sistema local que world.json; las alturas son relativas a la misma base.
"""
import glob, json, math, os, re, sys
import numpy as np
import tifffile
from PIL import Image, ImageDraw
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
CFG = json.load(open(os.path.join(ROOT, "tools", "maps.json")))[NAME]
D = os.path.join(ROOT, "data", NAME); DO = os.path.join(D, "outer"); OUT = os.path.join(ROOT, "public", "world", NAME)
meta = json.load(open(os.path.join(D, "meta.json")))
cx, cy = meta["utm"]; INNER = meta["half"]
om = json.load(open(os.path.join(DO, "meta.json"))); HALF = om["half"]
# (3.3) rectángulo del entorno [x0, x1, z0, z1] en metros del juego (z hacia el sur); OLD = el cuadrado de 22 km de antes:
# lo de dentro (edificios y encinas) va en outer.json como siempre; lo de fuera, por teselas que el juego pide al acercarse
BOX = om.get("box") or [-HALF, HALF, -HALF, HALF]; OLD = 22000
BX0, BX1, BZ0, BZ1 = BOX
inbox = lambda x, z: BX0 <= x <= BX1 and BZ0 <= z <= BZ1
world = json.load(open(os.path.join(OUT, "world.json")))
BASE = world["terrain"]["base"]
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
def loc(e, n): return [round(e - cx, 1), round(-(n - cy), 1)]

# ---------------- relieve: rejilla de 40 m ----------------
# (3.3) el MDT viene en 2 x 2 trozos (mdt_<a>_<b>.tif, a hacia el este, b hacia el norte) que cubren el rectángulo a partes iguales
x0u, x1u, y0u, y1u = cx + BX0, cx + BX1, cy - BZ1, cy - BZ0
mdts = {}
for f in glob.glob(os.path.join(DO, "mdt_*.tif")):
    a_, b_ = map(int, os.path.basename(f)[4:-4].split("_"))
    d_ = tifffile.imread(f).astype(np.float32)
    if d_.ndim == 3: d_ = d_[..., 0]
    mdts[(a_, b_)] = d_
if not mdts:  # datos de antes: un solo mdt.tif del cuadrado
    d_ = tifffile.imread(os.path.join(DO, "mdt.tif")).astype(np.float32); mdts[(0, 0)] = d_[..., 0] if d_.ndim == 3 else d_
NA_ = max(a_ for a_, _ in mdts) + 1; NB_ = max(b_ for _, b_ in mdts) + 1
def dem_at(E_, N_):
    """altura del MDT (bilineal) en coordenadas UTM; NaN donde no hay dato (Portugal en el MDT español)"""
    out = np.full(E_.shape, np.nan, np.float32)
    for (a_, b_), d_ in mdts.items():
        ex0, ex1 = x0u + (x1u - x0u) * a_ / NA_, x0u + (x1u - x0u) * (a_ + 1) / NA_
        ny0, ny1 = y0u + (y1u - y0u) * b_ / NB_, y0u + (y1u - y0u) * (b_ + 1) / NB_
        m = (E_ >= ex0) & (E_ <= ex1) & (N_ >= ny0) & (N_ <= ny1)
        if not m.any(): continue
        r_, c_ = d_.shape  # fila 0 = norte
        fi = np.clip((E_[m] - ex0) / (ex1 - ex0) * c_ - 0.5, 0, c_ - 1.001); fj = np.clip((ny1 - N_[m]) / (ny1 - ny0) * r_ - 0.5, 0, r_ - 1.001)
        i0 = fi.astype(int); j0 = fj.astype(int); u = fi - i0; v = fj - j0
        out[m] = (d_[j0, i0] * (1 - u) + d_[j0, i0 + 1] * u) * (1 - v) + (d_[j0 + 1, i0] * (1 - u) + d_[j0 + 1, i0 + 1] * u) * v
    return out
# La rejilla lejana tiene líneas justo en el borde del terreno del pueblo (±E), así los dos encajan sin grietas
E = -world["terrain"]["origin"][0]; M = 90; CELL = 2 * E / M
kx0, kx1, kz0, kz1 = (math.ceil((-BX0 - E) / CELL), math.ceil((BX1 - E) / CELL), math.ceil((-BZ0 - E) / CELL), math.ceil((BZ1 - E) / CELL))
nx, nz = M + kx0 + kx1 + 1, M + kz0 + kz1 + 1; ox, oz = -E - kx0 * CELL, -E - kz0 * CELL
n = nx; o = ox  # (compatibilidad con lo de abajo que aún habla de cuadrado)
XS, ZS = np.meshgrid(ox + np.arange(nx) * CELL, oz + np.arange(nz) * CELL)
g = dem_at(cx + XS, cy - ZS)
bad = np.isnan(g) | (g <= 1)  # sin dato (fuera de España en el MDT del IGN): se rellena con el vecino válido más cercano
if bad.any():
    from scipy import ndimage
    idx = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
    g = g[tuple(idx)]
print("mdt: sin dato", round(float(bad.mean()) * 100, 1), "%")
# (3.3, Darío: «el mapa acaba en la frontera») donde el MDT español no tiene dato es Portugal: ahí no hay carreteras, casas ni
# encinas, y el juego no deja pasar (máscara de 40 m en outer.json: "spain", filas en RLE)
SPAIN = ~bad
_bf = os.path.join(DO, "border.json")
if os.path.exists(_bf):  # la raya de verdad (OSM admin_level 2): se pinta como muro y se rellena desde Valde
    from scipy import ndimage
    from pyproj import Transformer
    _tu = Transformer.from_crs(4326, 25830, always_xy=True)
    wall = np.zeros((nz, nx), bool)
    for w_ in json.load(open(_bf)).get("elements", []):
        gm = w_.get("geometry") or []
        pts = [(_tu.transform(q["lon"], q["lat"])) for q in gm]
        for (e0, n0), (e1, n1) in zip(pts, pts[1:]):
            x0_, z0_, x1_, z1_ = e0 - cx, cy - n0, e1 - cx, cy - n1
            k = max(2, int(math.hypot(x1_ - x0_, z1_ - z0_) / (CELL * 0.4)))
            for t_ in np.linspace(0, 1, k):
                i = int(round((x0_ + (x1_ - x0_) * t_ - ox) / CELL)); j = int(round((z0_ + (z1_ - z0_) * t_ - oz) / CELL))
                if 0 <= i < nx and 0 <= j < nz: wall[j, i] = True
    if wall.any():
        wall = ndimage.binary_dilation(wall)
        lab, _ = ndimage.label(~wall)
        home = lab[int(round(-oz / CELL)), int(round(-ox / CELL))]
        side = (lab == home) | (wall & ndimage.binary_dilation(lab == home))
        SPAIN = side & ~bad
        print("frontera OSM: Portugal", round(float((~side).mean()) * 100, 1), "% de la rejilla")
def spain(x, z):
    i = int(round((x - ox) / CELL)); j = int(round((z - oz) / CELL))
    return 0 <= i < nx and 0 <= j < nz and bool(SPAIN[j, i])
def rle(row):
    out, cur, k = [], True, 0
    for v in row:
        if bool(v) == cur: k += 1
        else: out.append(k); cur = not cur; k = 1
    out.append(k); return out
spain_rle = [rle(SPAIN[j]) for j in range(nz)] if bad.any() else None
heights = g - BASE
# (3.3) binario: int16 en decímetros, cada fila como diferencias con la anterior, y comprimido con gzip (el juego lo abre con DecompressionStream)
import gzip
hq = np.round(heights / 0.1).astype(np.int32); assert hq.min() > -32768 and hq.max() < 32767
dq = hq.copy(); dq[1:] -= hq[:-1]; dq[:, 1:] = dq[:, 1:]  # filas en diferencias
with gzip.open(os.path.join(OUT, "terrain_outer.bin.gz"), "wb", 9) as f_: f_.write(dq.astype("<i2").tobytes())
terrain = {"n": nx, "nx": nx, "nz": nz, "cell": CELL, "origin": [ox, oz], "edge": E, "bin": "terrain_outer.bin.gz", "scale": 0.1}
print("rejilla lejana", nx, "x", nz, "celda", round(CELL, 2), "m")

# ---------------- ortofoto de conjunto: 4096 px de ancho ----------------
T = 2048; TH = int(round(T * (BZ1 - BZ0) / (BX1 - BX0))); img = Image.new("RGB", (2 * T, 2 * TH), (120, 110, 90))
for i in range(2):
    for j in range(2):
        p = os.path.join(DO, f"ortho_{i}_{j}.jpg")
        if os.path.exists(p):
            try: img.paste(Image.open(p).convert("RGB").resize((T, TH)), (i * T, (1 - j) * TH))
            except Exception as e: print("ortho", p, e)
if bad.any():  # (3.3) Portugal: campo neutro
    a_ = np.asarray(img).astype(np.float32); H_, W_ = a_.shape[:2]
    ii = np.clip(((BX0 + (np.arange(W_) + 0.5) * (BX1 - BX0) / W_) - ox) / CELL, 0, nx - 1).round().astype(int)
    jj = np.clip(((BZ0 + (np.arange(H_) + 0.5) * (BZ1 - BZ0) / H_) - oz) / CELL, 0, nz - 1).round().astype(int)
    msk = SPAIN[np.ix_(jj, ii)]; a_[~msk] = [118, 112, 84]; img = Image.fromarray(a_.astype(np.uint8))
img.save(os.path.join(OUT, "ortho_outer.jpg"), quality=84)
ortho = {"file": "ortho_outer.jpg", "bounds": [BX0, BZ1, BX1, BZ0]}

# ---------------- OSM ----------------
inner_ids = {e["id"] for e in json.load(open(os.path.join(D, "osm.json")))["elements"] if e["type"] == "way"}
osm, _seen = [], set()  # (3.3) OSM por trozos (osm_<a>_<b>.json) o, en datos de antes, osm.json
for f_ in sorted(glob.glob(os.path.join(DO, "osm_*.json"))) or [os.path.join(DO, "osm.json")]:
    for e in json.load(open(f_))["elements"]:
        if (e["type"], e["id"]) not in _seen: _seen.add((e["type"], e["id"])); osm.append(e)
nodes = {e["id"]: e for e in osm if e["type"] == "node"}
def way_pts(w):
    return [loc(*to_utm.transform(nodes[i]["lon"], nodes[i]["lat"])) for i in w["nodes"] if i in nodes]

def simplify(P, eps):
    if len(P) < 3: return P
    a, b = np.array(P[0]), np.array(P[-1]); ab = b - a; L = np.hypot(*ab) or 1e-9
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in P[1:-1]]
    k = int(np.argmax(d)) + 1
    if d[k - 1] < eps: return [P[0], P[-1]]
    return simplify(P[:k + 1], eps)[:-1] + simplify(P[k:], eps)

def simplify_ring(P, eps):
    # anillo cerrado: se simplifica en dos mitades (con primer y último punto iguales la recta base no existe)
    if P and P[0] == P[-1]: P = P[:-1]
    if len(P) < 6: return P
    m = len(P) // 2
    return simplify(P[:m + 1], eps)[:-1] + simplify(P[m:] + [P[0]], eps)[:-1]

def simplify_way(P, eps):
    # (3.3.20) una vía cerrada (rotonda, calle en anillo): con simplify() los extremos iguales dejaban solo [P0, P0] y la
    # rotonda desaparecía (168 vías en todo el mapa: cruces de Puebla de Sanabria cortados)
    if len(P) > 3 and P[0] == P[-1]: R = simplify_ring(P, eps); return R + [R[0]]
    return simplify(P, eps)

ROADS = {"trunk": (7.5, "asphalt"), "primary": (7, "asphalt"), "secondary": (6.5, "asphalt"), "tertiary": (6, "asphalt"),
         "unclassified": (5, "asphalt"), "residential": (5, "asphalt"), "living_street": (4, "asphalt"), "service": (3.5, "dirt"),
         "track": (3, "dirt"), "primary_link": (5, "asphalt"), "secondary_link": (5, "asphalt"), "tertiary_link": (5, "asphalt"),
         "motorway": (11, "asphalt"), "motorway_link": (6, "asphalt"), "trunk_link": (6, "asphalt")}
rs = CFG.get("road_scale", 1)
roads, places, rivers = [], [], []
inside_inner = lambda p: abs(p[0]) < INNER - 5 and abs(p[1]) < INNER - 5
for w in (e for e in osm if e["type"] == "way"):
    t = w.get("tags", {})
    if t.get("waterway"): continue
    hw = t.get("highway")
    if hw not in ROADS or w["id"] in inner_ids or t.get("tunnel") == "yes": continue
    P = way_pts(w)
    if len(P) < 2 or all(inside_inner(p) for p in P): continue
    wd, s = ROADS[hw]; surf = t.get("surface")
    if surf == "asphalt": s = "asphalt"
    elif surf in ("concrete", "paving_stones", "sett", "paved"): s = "concrete"
    elif surf in ("unpaved", "gravel", "dirt", "ground", "compacted", "grass"): s = "dirt"
    if hw == "track" and t.get("tracktype") == "grade5": continue
    if hw not in ("trunk", "primary", "secondary", "motorway"): wd = round(wd * rs, 2)
    r = {"k": hw, "w": wd, "s": s, "p": simplify_way(P, 0.6 if s != "dirt" else 1.5)}
    if hw in ("trunk", "primary", "secondary", "motorway"): r["lines"] = True
    if t.get("name"): r["name"] = t["name"]
    # (3.3) lo que pone en los carteles (destinos, matrícula de destino y flechas por carril), para las señales y el GPS
    for k_, kk in (("destination", "dst"), ("destination:ref", "dref"), ("turn:lanes", "tl"), ("destination:lanes", "dl"), ("junction:ref", "jref")):
        if t.get(k_): r[kk] = t[k_][:120]
    if t.get("bridge") in ("yes", "viaduct"): r["bridge"] = True
    roads.append(r)
for e in osm:
    if e["type"] == "node" and e.get("tags", {}).get("place") and e["tags"].get("name"):
        x, z = loc(*to_utm.transform(e["lon"], e["lat"]))
        if inbox(x, z) and math.hypot(x, z) > 600 and spain(x, z):
            places.append({"name": e["tags"]["name"], "kind": e["tags"]["place"], "c": [x, z]})
# (3.3) las vías se cortan en la raya con Portugal
if spain_rle:
    cutr = []
    for r in roads:
        run = []
        for q in r["p"]:
            if spain(*q): run.append(q)
            else:
                if len(run) > 1: cutr.append({**r, "p": run})
                run = []
        if len(run) > 1: cutr.append({**r, "p": run})
    print("vias cortadas en la frontera:", len(roads), "->", len(cutr)); roads = cutr
# (2.10, reporte de Darío) rotondas donde un cruce de OSM queda hecho un lío: se cortan las vías en el círculo, lo de dentro
# se quita y el anillo se pone en arcos que acaban justo donde llega cada vía (así el tráfico enlaza)
for ro in CFG.get("rotondas", []):
    (rcx, rcz), RR = ro["c"], ro["r"]; ins = lambda q: math.hypot(q[0] - rcx, q[1] - rcz) < RR
    def cut(a, b):  # punto del círculo entre a (fuera) y b (dentro)
        lo, hi = 0.0, 1.0
        for _ in range(30):
            m = (lo + hi) / 2; q = (a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m)
            if ins(q): hi = m
            else: lo = m
        return [round(a[0] + (b[0] - a[0]) * lo, 1), round(a[1] + (b[1] - a[1]) * lo, 1)]
    out, att = [], []
    for r in roads:
        P = r["p"]
        if not any(ins(q) for q in P) and not any(ins(((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2)) for i in range(len(P) - 1)):
            out.append(r); continue
        run = []
        for i, q in enumerate(P):
            if not ins(q):
                if not run and i > 0 and ins(P[i - 1]): c = cut(q, P[i - 1]); run.append(c); att.append(c)
                run.append(q)
            elif run:
                c = cut(P[i - 1], q); run.append(c); att.append(c)
                if len(run) > 1: out.append({**r, "p": run})
                run = []
        if len(run) > 1: out.append({**r, "p": run})
    roads[:] = out
    ang = sorted({round(math.atan2(q[1] - rcz, q[0] - rcx), 4): q for q in att}.items())
    w = ro.get("w", 7)
    for k in range(len(ang)):
        a0, q0 = ang[k]; a1, q1 = ang[(k + 1) % len(ang)]
        if a1 <= a0: a1 += 2 * math.pi
        nseg = max(2, int((a1 - a0) * RR / 6)); arc = [q0] + [[round(rcx + RR * math.cos(a0 + (a1 - a0) * t / nseg), 1), round(rcz + RR * math.sin(a0 + (a1 - a0) * t / nseg), 1)] for t in range(1, nseg)] + [q1]
        roads.append({"k": "primary", "w": w, "s": "asphalt", "p": arc, "rotonda": True})
    print("rotonda", ro["c"], "entradas", len(ang))
print("vias:", len(roads), "km:", round(sum(sum(math.dist(r["p"][i], r["p"][i + 1]) for i in range(len(r["p"]) - 1)) for r in roads) / 1000), "pueblos:", [p["name"] for p in places])

# ---------------- agua: embalses y lagunas (polígonos) y cauces (cintas) ----------------
def Hg(x, z):  # altura del relieve lejano (rejilla) en coordenadas del juego
    fx = min(nx - 1.001, max(0, (x - ox) / CELL)); fz = min(nz - 1.001, max(0, (z - oz) / CELL))
    i, j = int(fx), int(fz); u, v = fx - i, fz - j
    return float((heights[j, i] * (1 - u) + heights[j, i + 1] * u) * (1 - v) + (heights[j + 1, i] * (1 - u) + heights[j + 1, i + 1] * u) * v)
def area(pts): return sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))) / 2
water = {"polys": [], "rivers": []}
wp = os.path.join(DO, "water.json")
if os.path.exists(wp):
    wel = json.load(open(wp))["elements"]
    nodes.update({e["id"]: e for e in wel if e["type"] == "node"})
    ways = {e["id"]: e for e in wel if e["type"] == "way"}
    def rings_of(rel, role):
        segs = [way_pts(ways[m["ref"]]) for m in rel.get("members", []) if m["type"] == "way" and m.get("role", "outer") == role and m["ref"] in ways]
        segs = [s_ for s_ in segs if len(s_) > 1]; out = []
        while segs:
            ring = segs.pop(0)
            while math.dist(ring[0], ring[-1]) > 0.5:
                for k, s_ in enumerate(segs):
                    if math.dist(s_[0], ring[-1]) < 0.5: ring += s_[1:]; break
                    if math.dist(s_[-1], ring[-1]) < 0.5: ring += s_[::-1][1:]; break
                else: break
                segs.pop(k)
            out.append(ring)
        return out
    def add_poly(outer, holes):
        P = simplify_ring(outer, 1.0)
        if len(P) < 3 or abs(area(P)) < 150: return
        # el nivel del agua: lo más bajo de la orilla según el relieve
        hs = sorted(Hg(*q) for q in densify(P + [P[0]], 20))
        y = hs[max(0, len(hs) // 10)]
        water["polys"].append({"p": P, "h": [simplify_ring(hh, 1.0) for hh in holes if len(hh) > 3], "y": round(y, 2)})
    def densify(P, st):
        out = []
        for a_, b_ in zip(P, P[1:]):
            k = max(1, int(math.dist(a_, b_) / st))
            out += [[a_[0] + (b_[0] - a_[0]) * t / k, a_[1] + (b_[1] - a_[1]) * t / k] for t in range(k)]
        return out + [P[-1]]
    in_rel = set()
    for e in wel:
        t = e.get("tags", {})
        if e["type"] == "relation" and (t.get("natural") == "water" or t.get("waterway") == "riverbank" or t.get("landuse") == "reservoir"):
            for m in e.get("members", []): in_rel.add(m["ref"])
            for r_ in rings_of(e, "outer"): add_poly(r_, rings_of(e, "inner"))
    for e in ways.values():
        t = e.get("tags", {})
        if e["id"] in in_rel and not t.get("natural"): continue
        if t.get("natural") == "water" or t.get("waterway") == "riverbank" or t.get("landuse") == "reservoir":
            P = way_pts(e)
            if len(P) > 3 and math.dist(P[0], P[-1]) < 1: add_poly(P, [])
        elif t.get("waterway") in ("river", "stream", "canal") and t.get("tunnel") != "culvert":
            P = simplify(way_pts(e), 2)
            if len(P) < 2: continue
            wd = t.get("width", "")
            try: wd = float(wd.replace(",", ".").split()[0])
            except Exception: wd = {"river": 9, "canal": 4, "stream": 2.2}[t["waterway"]]
            water["rivers"].append({"p": P, "w": round(min(max(wd, 1.5), 40), 1), "k": t["waterway"]})
# (3.3.6, Darío: «el río que pasa por Zamora parece un riachuelo») las láminas grandes y alargadas (el Duero, el Esla, el Tera
# como polígono de orilla) llevaban una sola altura de agua para decenas de km: casi todo quedaba bajo el relieve y solo
# se veía la línea del cauce de 9 m. Se trocean en cuadros de 1 km, cada uno con el nivel de su orilla, y se recortan a la caja
try:
    from shapely.geometry import Polygon, box as sbox
    from shapely.validation import make_valid
    split = []
    for w in water["polys"]:
        xs = [q[0] for q in w["p"]]; zs = [q[1] for q in w["p"]]
        if max(max(xs) - min(xs), max(zs) - min(zs)) < 1500: split.append(w); continue
        g = make_valid(Polygon(w["p"], [hh for hh in w.get("h", []) if len(hh) > 3]))
        S_ = 1000
        for i in range(int(min(xs) // S_), int(max(xs) // S_) + 1):
            for j in range(int(min(zs) // S_), int(max(zs) // S_) + 1):
                c = g.intersection(sbox(max(i * S_, BX0), max(j * S_, BZ0), min((i + 1) * S_, BX1), min((j + 1) * S_, BZ1)))
                for pg in getattr(c, "geoms", [c]):
                    if pg.geom_type != "Polygon" or pg.area < 150: continue
                    ext = [list(map(lambda v: round(v, 1), q)) for q in pg.exterior.coords[:-1]]
                    hs = sorted(Hg(*q) for q in densify(ext + [ext[0]], 20))
                    split.append({"p": ext, "h": [[list(map(lambda v: round(v, 1), q)) for q in r.coords[:-1]] for r in pg.interiors], "y": round(hs[max(0, len(hs) // 10)], 2)})
    print("agua: láminas troceadas", len(water["polys"]), "→", len(split)); water["polys"] = split
except ImportError: print("sin shapely: las láminas grandes no se trocean (pip install shapely)")
if spain_rle:  # (3.3) solo lo de este lado de la raya (basta con que un punto lo esté: el Duero hace de raya)
    water["polys"] = [w for w in water["polys"] if any(spain(*q) for q in w["p"][::max(1, len(w["p"]) // 40)])]
    rv2 = []
    for rv in water["rivers"]:
        run = []
        for q in rv["p"]:
            if spain(*q): run.append(q)
            else:
                if len(run) > 1: rv2.append({**rv, "p": run})
                run = []
        if len(run) > 1: rv2.append({**rv, "p": run})
    water["rivers"] = rv2
print("agua:", len(water["polys"]), "laminas,", len(water["rivers"]), "cauces")

# ---------------- edificios: Catastro de los pueblos + OSM ----------------
def parse_gml(path):
    txt = open(path, encoding="latin-1").read()
    for m in re.finditer(r"<gml:featureMember>(.*?)</gml:featureMember>", txt, re.S):
        f = m.group(1)
        gid = re.search(r'gml:id="([^"]+)"', f).group(1)
        rings = re.findall(r"<gml:exterior>.*?<gml:posList[^>]*>([^<]+)</gml:posList>", f, re.S)
        floors = re.search(r"numberOfFloorsAboveGround>(\d+)<", f)
        use = re.search(r"currentUse>([^<]+)<", f)
        yield gid, rings, int(floors.group(1)) if floors else None, use.group(1) if use else None
def area(pts): return sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))) / 2
def clean(pts):
    if pts and pts[0] == pts[-1]: pts = pts[:-1]
    out = []
    for q in pts:
        if not out or math.dist(out[-1], q) > 0.3: out.append(q)
    if len(out) >= 3 and math.dist(out[0], out[-1]) < 0.3: out.pop()
    out = simplify_ring(out, 0.25)
    return out if len(out) >= 3 and abs(area(out)) >= 6 else None
uses = {}
for p in glob.glob(os.path.join(DO, "cb_*.gml")):
    for gid, _, _, use in parse_gml(p): uses[gid.replace("ES.SDGC.BU.", "")] = use
blds, seen, rej = [], set(), {"forma": 0, "pueblo": 0}
for p in glob.glob(os.path.join(DO, "cbp_*.gml")):
    for gid, rings, fl, _ in parse_gml(p):
        if gid in seen or not fl: continue
        seen.add(gid)
        ref = gid.replace("ES.SDGC.BU.", "").split("_part")[0]; use = uses.get(ref) or ""
        for ring in rings[:1]:
            v = list(map(float, ring.split()))
            pts = clean([loc(v[i], v[i + 1]) for i in range(0, len(v), 2)])
            if not pts: rej["forma"] += 1; continue
            if any(inside_inner(q) for q in pts): rej["pueblo"] += 1; continue
            # (2.9.3, reporte) parcelas enormes como la de la presa del Tera (290 m, con las tuberías) salían como un muro con tejado
            if max(math.dist(a, b) for a in pts for b in pts) > 200: rej["forma"] += 1; continue
            blds.append({"p": pts, "f": min(fl, 3), "use": "res" if use.startswith("1_") else "pub" if use.startswith("4_") else "agr"})
cat = len(blds)
cgrid = {}
for b in blds:
    c = np.mean(b["p"], axis=0); cgrid.setdefault((int(c[0] // 30), int(c[1] // 30)), []).append(c)
for w in (e for e in osm if e["type"] == "way" and "building" in e.get("tags", {})):
    pts = clean(way_pts(w))
    if not pts or any(inside_inner(q) for q in pts) or not inbox(*pts[0]) or not spain(*pts[0]): continue
    c = np.mean(pts, axis=0); gi, gj = int(c[0] // 30), int(c[1] // 30)
    if any(math.dist(c, q) < 12 for a in (-1, 0, 1) for b in (-1, 0, 1) for q in cgrid.get((gi + a, gj + b), [])): continue
    t = w["tags"]; lv = t.get("building:levels", "")
    blds.append({"p": pts, "f": int(lv) if lv.isdigit() else 1, "use": "res" if t["building"] in ("house", "residential", "detached") else "agr"})
print("edificios:", cat, "catastro +", len(blds) - cat, "osm; descartados", rej)
# agrupados en teselas de 1 km para recortarlos por distancia en el juego. (3.3) Solo los del cuadrado de 22 km de antes van en
# outer.json (casas en venta, gasolineras, botijos… salen de ellos); los de fuera, en las teselas que se piden al acercarse
inold = lambda x, z: abs(x) < OLD and abs(z) < OLD
groups, ext_b = {}, {}
for b in blds:
    c = np.mean(b["p"], axis=0)
    if inold(c[0], c[1]): groups.setdefault((int(c[0] // 1000), int(c[1] // 1000)), []).append(b)
    else: ext_b.setdefault((int(c[0] // 2000), int(c[1] // 2000)), []).append(b)
bgroups = [{"c": [k[0] * 1000 + 500, k[1] * 1000 + 500], "b": v} for k, v in groups.items()]

# ---------------- encinas a partir de la ortofoto ----------------
# (2.10) con el mundo de 22 km: dentro de 10 km se buscan en un mosaico de las teselas medias (~5 m/px, como antes) y
# en el anillo de fuera, en un mosaico más basto (~11 m/px), con su propio tope. (3.3) Fuera del cuadrado de 22 km, en cada
# tesela media de 2 km (~5 m/px), con un tope por tesela; van a las teselas que se cargan al acercarse
def bkey(P):
    xs_ = [q[0] for q in P]; zs_ = [q[1] for q in P]
    return range(int(min(xs_) // 2000), int(max(xs_) // 2000) + 1), range(int(min(zs_) // 2000), int(max(zs_) // 2000) + 1)
FEAT = {}
def addf(kind, P, extra):
    ri, rj = bkey(P)
    for i in ri:
        for j in rj: FEAT.setdefault((i, j), []).append((kind, P, extra))
for b in blds: addf("poly", b["p"], 0)
for wpoly in water["polys"]: addf("poly", wpoly["p"], 0)
for rv in water["rivers"]: addf("line", rv["p"], rv["w"] + 2)
for r in roads: addf("line", r["p"], r["w"] + 4)
def find_trees(img, bx0, bz0, mpp, keep, maxt, seed):
    a = np.asarray(img).astype(np.float32); SH, SW = a.shape[:2]
    R, G, B = a[..., 0], a[..., 1], a[..., 2]; lum = (R + G + B) / 3
    mask = (lum < 80) & (G >= R * 0.92) & (G > B * 1.0)
    def box(x, r):
        c = np.cumsum(np.cumsum(np.pad(x, ((r + 1, r), (r + 1, r))), 0), 1)
        return (c[2 * r + 1:, 2 * r + 1:] - c[:-2 * r - 1, 2 * r + 1:] - c[2 * r + 1:, :-2 * r - 1] + c[:-2 * r - 1, :-2 * r - 1]) / (2 * r + 1) ** 2
    dens = box(mask.astype(np.float32), 1)
    blk = Image.new("L", (SW, SH), 0); dr = ImageDraw.Draw(blk)
    px = lambda q: ((q[0] - bx0) / mpp, (q[1] - bz0) / mpp)
    seen_ = set()
    for i in range(int(bx0 // 2000), int((bx0 + SW * mpp) // 2000) + 1):
        for j in range(int(bz0 // 2000), int((bz0 + SH * mpp) // 2000) + 1):
            for kind, P, w_ in FEAT.get((i, j), []):
                if id(P) in seen_: continue
                seen_.add(id(P))
                if kind == "poly": dr.polygon([px(q) for q in P], fill=255)
                else: dr.line([px(q) for q in P], fill=255, width=max(2, int(w_ / mpp)))
    blk = np.asarray(blk) > 0
    rng = np.random.default_rng(seed)
    cand = np.argwhere((dens > 0.5) & ~blk); rng.shuffle(cand)
    out, occ, SP = [], set(), 8.0
    for j, i in cand:
        x = (i + 0.5) * mpp + bx0 + rng.uniform(-2, 2); z = (j + 0.5) * mpp + bz0 + rng.uniform(-2, 2)
        if math.hypot(x, z) < INNER - 100 and abs(x) < INNER and abs(z) < INNER: continue
        if not keep(x, z): continue
        k = (int(x // SP), int(z // SP))
        if k in occ: continue
        occ.add(k); out.append([round(x, 1), round(z, 1), round(float(np.clip(0.9 + dens[j, i] * 0.5 + rng.normal(0, 0.15), 0.7, 1.6)), 2)])
        if len(out) >= maxt: break
    return out
NMZ_ = int(round((BZ1 - BZ0) / 2000))
def mid_file(gi, gj):  # tesela media por índices del juego (i hacia el este desde BX0, j hacia el sur desde BZ0)
    return os.path.join(DO, f"ortho_m_{gi}_{NMZ_ - 1 - gj}.jpg")
def mosaic(x0_, z0_, size, px_):
    """mosaico de las teselas medias del cuadrado [x0_, x0_ + size] x [z0_, z0_ + size] a px_ píxeles de lado"""
    N_ = int(size // 2000); TP = px_ // N_; im = Image.new("RGB", (TP * N_, TP * N_), (120, 110, 90))
    for a_ in range(N_):
        for b_ in range(N_):
            f = mid_file(int((x0_ - BX0) // 2000) + a_, int((z0_ - BZ0) // 2000) + b_)
            if os.path.exists(f):
                try: im.paste(Image.open(f).convert("RGB").resize((TP, TP)), (a_ * TP, b_ * TP))
                except Exception as e: print("mosaico", f, e)
    return im, size / (TP * N_)
IN = 10000
inner_img, mpp_ = mosaic(-IN, -IN, 2 * IN, 4096)
trees = find_trees(inner_img, -IN, -IN, mpp_, lambda x, z: True, CFG.get("outer_trees", 150000), 7)
ring_img, mpp_ = mosaic(-OLD, -OLD, 2 * OLD, 4004)
trees += find_trees(ring_img, -OLD, -OLD, mpp_, lambda x, z: max(abs(x), abs(z)) >= IN, CFG.get("outer_trees_ring", 90000), 8)
print("encinas del cuadrado de 22 km:", len(trees))
ext_t = {}
for gi in range(int(round((BX1 - BX0) / 2000))):
    for gj in range(NMZ_):
        tx0, tz0 = BX0 + gi * 2000, BZ0 + gj * 2000
        if inold(tx0 + 1000, tz0 + 1000): continue
        f = mid_file(gi, gj)
        if not os.path.exists(f): continue
        im = Image.open(f).convert("RGB").resize((400, 400))
        a_ = np.asarray(im).astype(np.float32)
        if (a_.mean(axis=2) > 245).mean() > 0.3 or (a_.mean(axis=2) < 8).mean() > 0.3: continue  # sin foto (fuera de España)
        tl = find_trees(im, tx0, tz0, 5.0, lambda x, z: not inold(x, z), CFG.get("outer_trees_tile", 300), 1000 + gi * 97 + gj)
        for tr in tl: ext_t.setdefault((int(tr[0] // 2000), int(tr[1] // 2000)), []).append(tr)
print("encinas de fuera:", sum(len(v) for v in ext_t.values()))

# ortofotos de detalle de cada pueblo: casco a 0,5 m/px (1 km) si está; si no, 1,6 km a 0,8 m/px
detail = []
try: RX = json.load(open(os.path.join(DO, "casco_x.json")))
except Exception: RX = {}
DR = {"city": 3000, "town": 1500}
ids_ = sorted({int(re.search(r"ortho_[vw]_(\d+)", f).group(1)) for f in glob.glob(os.path.join(DO, "ortho_[vw]_*.jpg"))})
for nid in ids_:
    nd = nodes.get(nid)
    if not nd: continue
    f, R = os.path.join(DO, f"ortho_v_{nid}.jpg"), 800
    fw = os.path.join(DO, f"ortho_w_{nid}.jpg")
    if os.path.exists(fw): f, R = fw, DR.get(nd.get("tags", {}).get("place"), 500)
    fx = os.path.join(DO, f"ortho_x_{nid}.jpg")  # 0,25 m/px, del tamaño del pueblo (casco_x.json)
    if os.path.exists(fx) and str(nid) in RX: f, R = fx, RX[str(nid)]
    if not os.path.exists(f): continue
    x, z = loc(*to_utm.transform(nd["lon"], nd["lat"]))
    if not inbox(x, z) or not spain(x, z): continue
    try: im = Image.open(f).convert("RGB")
    except Exception as e: print("detalle", f, e); continue
    name = os.path.basename(f); im.save(os.path.join(OUT, name), quality=80 if "ortho_x_" not in name else 82)
    detail.append({"file": name, "bounds": [x - R, z + R, x + R, z - R], "c": [x, z]})
print("ortofotos de detalle:", len(detail))
# ortofoto media (~2 m/px): teselas de 2 km; en los datos j cuenta hacia el norte desde el borde sur y en el juego hacia el sur desde z0
mid = None
MT = 2000; NMX, NMZ = int(round((BX1 - BX0) / MT)), int(round((BZ1 - BZ0) / MT)); have_m = 0
for i in range(NMX):
    for j in range(NMZ):
        f = os.path.join(DO, f"ortho_m_{i}_{j}.jpg")
        if not os.path.exists(f): continue
        try: im = Image.open(f).convert("RGB")
        except Exception as e: print("media", f, e); continue
        if spain_rle:  # (3.3) lo que cae en Portugal (sin foto del PNOA), campo neutro con algo de ruido
            gx0, gz0 = BX0 + i * MT, BZ0 + (NMZ - 1 - j) * MT; S_ = im.size[0]
            ii = np.clip(((gx0 + (np.arange(S_) + 0.5) * MT / S_) - ox) / CELL, 0, nx - 1).round().astype(int)
            jj = np.clip(((gz0 + (np.arange(S_) + 0.5) * MT / S_) - oz) / CELL, 0, nz - 1).round().astype(int)
            msk = SPAIN[np.ix_(jj, ii)]
            if not msk.all():
                a_ = np.asarray(im).astype(np.float32); rng_ = np.random.default_rng(i * 1000 + j)
                fill = np.array([118, 112, 84], np.float32) + rng_.normal(0, 7, (S_, S_, 1))
                a_[~msk] = fill[~msk]; im = Image.fromarray(np.clip(a_, 0, 255).astype(np.uint8))
        im.save(os.path.join(OUT, f"ortho_m_{i}_{NMZ - 1 - j}.jpg"), quality=78); have_m += 1
if have_m: mid = {"tile": MT, "n": NMX, "nx": NMX, "nz": NMZ, "x0": BX0, "z0": BZ0, "file": "ortho_m_{i}_{j}.jpg"}
print("ortofoto media:", have_m, "teselas")
# (2.10) en el anillo nuevo (más allá de 10,5 km) fuera las pistas y sendas: eran 3.250 km y casi doblaban la memoria del
# juego (grafo de rutas, rejillas); se siguen viendo en la foto aérea
roads = [r for r in roads if not (r["k"] in ("track", "path", "footway", "bridleway", "cycleway", "steps") and max(max(abs(p[0]), abs(p[1])) for p in r["p"]) > 10500)]
# (3.3) teselas de fuera del cuadrado de 22 km: edificios y encinas, que el juego pide al acercarse (outer_t/<i>_<j>.json)
TD = os.path.join(OUT, "outer_t"); os.makedirs(TD, exist_ok=True)
for f in glob.glob(os.path.join(TD, "*.json")): os.remove(f)
keys = sorted(set(ext_b) | set(ext_t))
for k in keys:
    json.dump({"b": ext_b.get(k, []), "trees": ext_t.get(k, [])}, open(os.path.join(TD, f"{k[0]}_{k[1]}.json"), "w"), separators=(",", ":"))
print("teselas de fuera:", len(keys), "edificios", sum(len(v) for v in ext_b.values()))
out = {"half": HALF, "box": BOX, "old": OLD, "detail": detail, "mid": mid, "terrain": terrain, "ortho": ortho, "roads": roads, "water": water, "groups": bgroups, "trees": trees,
       "places": places, "ext": {"tile": 2000, "dir": "outer_t/", "keys": [list(k) for k in keys]}, "spain": spain_rle}
json.dump(out, open(os.path.join(OUT, "outer.json"), "w"), separators=(",", ":"))
for f in ("outer.json", "terrain_outer.bin.gz", "ortho_outer.jpg"):
    print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, "KB")
