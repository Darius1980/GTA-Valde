"""Descarga las parcelas del Catastro (INSPIRE CadastralParcel) alrededor de los pueblos de la comarca.
Se usan para los campos de cultivo: la forma real de cada finca; qué hay sembrado se decide luego con la ortofoto
(tools/build_campos.py). Guarda data/<mapa>/parcelas.json: [[referencia, área m², [x, z, x, z, ...]], ...] en metros
locales del mapa (x este, z sur), solo el contorno exterior y solo fincas de 600 m² o más.
uso: python tools/fetch_parcelas.py valde"""
import json, math, os, re, sys, time, urllib.parse, urllib.request
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
CFG = json.load(open(os.path.join(ROOT, "tools", "maps.json")))[NAME]
OUT = os.path.join(ROOT, "data", NAME, "parcelas.json")
UA = {"User-Agent": "GTA-Valde/0.1 (github.com/Darius1980/GTA-Valde)"}
HALF = CFG.get("outer_half", 10000)
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
cx, cy = to_utm.transform(CFG["lon"], CFG["lat"])

T = 1000
# (3.3.64) «grande»: los pueblos del mapa grande (96 × 80 km) fuera del cuadro de 20 km que ya está bajado, repartidos
# en SHARD / NSHARD trozos para bajarlos a la vez (cada uno a data/<mapa>/parcelas_g<SHARD>.json)
GRANDE = os.environ.get("GRANDE") == "1"
if GRANDE:
    SHARD, NSHARD = int(os.environ.get("SHARD", "0")), int(os.environ.get("NSHARD", "1"))
    OUT = os.path.join(ROOT, "data", NAME, f"parcelas_g{SHARD}.json")
    O = json.load(open(os.path.join(ROOT, "public", "world", NAME, "outer.json")))
    R = {"city": 3500, "town": 2600, "village": 1800, "hamlet": 1300}
    places = [(p["c"][0], -p["c"][1], R[p["kind"]]) for p in O["places"] if p.get("kind") in R]
    x0, x1, z0, z1 = O["box"]
    cand = set()
    for px, py, r in places:
        for i in range(int((px - r) // T), int((px + r) // T) + 1):
            for j in range(int((py - r) // T), int((py + r) // T) + 1):
                if -HALF <= i * T and (i + 1) * T <= HALF and -HALF <= j * T and (j + 1) * T <= HALF: continue  # ya bajado
                if math.hypot((i + 0.5) * T - px, (j + 0.5) * T - py) < r + 300: cand.add((i, j))
    tiles = sorted(cand)
    tiles = [t for k, t in enumerate(tiles) if k % NSHARD == SHARD]
    BUDGET = float(os.environ.get("BUDGET_MIN", "320")) * 60
else:
    osm = json.load(open(os.path.join(ROOT, "data", NAME, "outer", "osm.json")))["elements"]
    places = [(0.0, 0.0, 3200)]
    for e in osm:
        if e["type"] == "node" and e.get("tags", {}).get("place") in ("village", "town", "hamlet"):
            x, y = to_utm.transform(e["lon"], e["lat"])
            if abs(x - cx) < HALF and abs(y - cy) < HALF: places.append((x - cx, y - cy, 2200))
    tiles = []
    for i in range(-HALF // T, HALF // T):
        for j in range(-HALF // T, HALF // T):
            mx, my = (i + 0.5) * T, (j + 0.5) * T
            if any(math.hypot(mx - px, my - py) < r for px, py, r in places): tiles.append((i, j))
print(len(places), "pueblos,", len(tiles), "teselas de 1 km", flush=True)

T0 = time.time(); BUDGET = BUDGET if GRANDE else 75 * 60  # pasado este tiempo se guarda lo que haya
def get(url):
    for a in range(6 if GRANDE else 2):  # (3.3.66) el Catastro corta conexiones si se le pide mucho a la vez: se espera más cada vez
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read().decode("utf-8", "replace")
        except Exception as e:
            print("fallo", e, flush=True); time.sleep(3 if not GRANDE else 5 * 2 ** a)
    return ""

base = "https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx?"
FEAT = re.compile(r"<cp:CadastralParcel\b.*?</cp:CadastralParcel>", re.S)
out, seen = [], set()
def fetch(bx, by, s, depth=0):
    q = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": "CP.CadastralParcel",
         "srsName": "EPSG::25830", "bbox": f"{bx:.1f},{by:.1f},{bx + s:.1f},{by + s:.1f}"}
    txt = get(base + urllib.parse.urlencode(q))
    if not txt: return 0
    if "ExceptionReport" in txt[:3000]:
        print("excepción", bx, by, s, txt[:300].replace("\n", " "), flush=True)
        if depth < 2:
            h = s / 2
            for a in range(2):
                for b in range(2): fetch(bx + a * h, by + b * h, h, depth + 1)
        return 0
    n = 0
    for f in FEAT.findall(txt):
        ref = re.search(r"<cp:nationalCadastralReference>([^<]+)<", f)
        ref = ref.group(1) if ref else ""
        if ref in seen: continue
        area = re.search(r"<cp:areaValue[^>]*>([\d.]+)<", f)
        area = float(area.group(1)) if area else 0
        if area < 600: continue
        pl = re.search(r"<gml:exterior>.*?<gml:posList[^>]*>([^<]+)<", f, re.S)
        if not pl: continue
        v = [float(t) for t in pl.group(1).split()]
        xy = []
        for k in range(0, len(v) - 1, 2): xy += [round(v[k] - cx, 1), round(-(v[k + 1] - cy), 1)]
        seen.add(ref); out.append([ref, round(area), xy]); n += 1
    return n

tiles.sort(key=lambda t: math.hypot(t[0] + 0.5, t[1] + 0.5))  # primero lo de cerca de Val
if GRANDE and os.path.exists(OUT):  # (3.3.66) segunda pasada: se sigue con lo ya bajado y solo se piden las teselas que salieron vacías
    out = json.load(open(OUT)); seen = {r[0] for r in out}; cnt = {}
    for ref, area, xy in out:
        n_ = len(xy) // 2; mx = sum(xy[0::2]) / n_; my = -sum(xy[1::2]) / n_
        k_ = (int(mx // T), int(my // T)); cnt[k_] = cnt.get(k_, 0) + 1
    tiles = [t for t in tiles if cnt.get(t, 0) < 3]
    print("ya bajadas", len(out), "parcelas; faltan", len(tiles), "teselas", flush=True)
for k, (i, j) in enumerate(tiles):
    t1 = time.time(); n = fetch(cx + i * T, cy + j * T, T)
    print(k, "/", len(tiles), (i, j), n, "total", len(out), f"{time.time() - t1:.0f} s", flush=True)
    if k % 10 == 9: json.dump(out, open(OUT, "w"), separators=(",", ":"))
    if time.time() - T0 > BUDGET: print("se acaba el tiempo: se guarda lo que hay", flush=True); break
json.dump(out, open(OUT, "w"), separators=(",", ":"))
print("parcelas:", len(out), os.path.getsize(OUT) // 1024, "KB")
