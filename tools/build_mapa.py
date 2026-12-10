"""(3.3.1) Mapa de salida: carreteras generales, ríos, embalses y comarcas para elegir pueblo en un mapa sencillo.
Lee public/world/<mapa>/outer.json (ya en coordenadas del juego) y tools/comarcas_zamora.txt (municipio | comarca);
la comarca de cada pueblo se saca en el cliente: la de la cabecera de municipio más cercana (campo `seats`).
Uso: python3 tools/build_mapa.py valde  ->  public/world/valde/mapa.json"""
import glob, json, math, os, sys
from pyproj import Transformer

M = sys.argv[1] if len(sys.argv) > 1 else "valde"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.join(ROOT, "public", "world", M)
D = os.path.join(ROOT, "data", M, "outer")
outer = json.load(open(os.path.join(W, "outer.json")))
meta = json.load(open(os.path.join(D, "meta.json")))
cx, cy = meta["utm"]
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
x0, x1, z0, z1 = outer["box"]


def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy) or 1e-9
    i, dm = 0, 0
    for k in range(1, len(pts) - 1):
        d = abs(dy * (pts[k][0] - a[0]) - dx * (pts[k][1] - a[1])) / L
        if d > dm: i, dm = k, d
    if dm <= eps: return [a, b]
    return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)


R = lambda p: [round(p[0] / 10) * 10, round(p[1] / 10) * 10]
# carreteras: autovías, nacionales y comarcales (las «4 carreteras generales» y alguna más fina)
CL = {"motorway": 0, "trunk": 0, "primary": 1, "secondary": 2}
roads = []
for r in outer["roads"]:
    c = CL.get(r["k"])
    if c is None or len(r["p"]) < 2: continue
    p = [R(q) for q in rdp(r["p"], 40)]
    roads.append([c, r.get("ref") or ""] + [v for q in p for v in q])
# ríos (solo los que son río) y embalses/lagos de más de 0,3 km²
def area(p): return abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p)))) / 2
rivers = [[v for q in rdp(r["p"], 50) for v in R(q)] for r in outer["water"]["rivers"] if r.get("k") == "river" and len(r["p"]) > 1]
lakes = [[v for q in rdp(w["p"], 40) for v in R(q)] for w in outer["water"]["polys"] if len(w["p"]) > 2 and area(w["p"]) > 3e5]
# cabeceras de municipio: el nodo de lugar de OSM con el mismo nombre
com, names = {}, []
for line in open(os.path.join(ROOT, "tools", "comarcas_zamora.txt"), encoding="utf-8"):
    if "|" not in line or line.startswith("#"): continue
    m, c = [s.strip() for s in line.split("|")]
    if c not in names: names.append(c)
    com[m.lower()] = names.index(c)
seats, seen = [], set()
for f in glob.glob(os.path.join(D, "osm_*.json")):
    for e in json.load(open(f)).get("elements", []):
        t = e.get("tags", {})
        if e["type"] != "node" or t.get("place") not in ("village", "town", "city") or e["id"] in seen: continue
        n = (t.get("name") or "").lower()
        if n not in com: continue
        seen.add(e["id"])
        x, y = to_utm.transform(e["lon"], e["lat"])
        seats.append([round(x - cx), round(cy - y), com[n]])
print("cabeceras encontradas:", len(seats), "de", len(com))
out = {"box": [x0, x1, z0, z1], "roads": roads, "rivers": rivers, "lakes": lakes, "comarcas": names, "seats": seats}
s = json.dumps(out, separators=(",", ":"))
open(os.path.join(W, "mapa.json"), "w").write(s)
print("mapa.json", len(s) // 1024, "KB;", len(roads), "carreteras,", len(rivers), "ríos,", len(lakes), "embalses")
