"""Descarga los datos del entorno lejano de un mapa: un rectángulo alrededor del pueblo ("outer_box" de tools/maps.json:
[x0, x1, z0, z1] en metros del juego, x hacia el este y z hacia el sur; desde la 3.3 llega a Puebla de Sanabria, Benavente
y Zamora) o, si no lo hay, un cuadrado de radio "outer_half" (22 km desde la 2.10, antes 10 km).

Uso: python tools/fetch_outer.py <mapa>

- OpenStreetMap: carreteras y caminos, edificios y nombres de los pueblos.
- IGN MDT 25 m: relieve.
- IGN PNOA: ortofoto de todo el cuadrado.
- Catastro: edificios de los pueblos de alrededor (1,5 km en torno a cada uno).
Se guarda en data/<mapa>/outer/; lo ya descargado no se repite (salvo con --force).
"""
import glob, json, math, os, sys, time, urllib.parse, urllib.request
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1]
CFG = json.load(open(os.path.join(ROOT, "tools", "maps.json")))[NAME]
OUT = os.path.join(ROOT, "data", NAME, "outer")
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "GTA-Valde/0.1 (github.com/Darius1980/GTA-Valde)"}
HALF = CFG.get("outer_half", 10000); INNER = CFG.get("half", 1800)
BOX = CFG.get("outer_box") or [-HALF, HALF, -HALF, HALF]  # x0, x1, z0, z1 (juego: z hacia el sur)
have = lambda f: os.path.exists(os.path.join(OUT, f)) and "--force" not in sys.argv  # lo ya descargado no se repite


def get(url, data=None, timeout=300):
    req = urllib.request.Request(url, data=data, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


_last = [time.time()]
def checkpoint(force=False):
    """(2.10) en GitHub Actions, sube lo descargado cada 15 minutos: si la descarga se corta, lo ya bajado no se pierde."""
    if not os.environ.get("GITHUB_ACTIONS") or (not force and time.time() - _last[0] < 900): return
    _last[0] = time.time()
    import subprocess
    sh = lambda *c: subprocess.run(list(c), cwd=ROOT, capture_output=True, text=True)
    sh("git", "config", "user.name", "github-actions[bot]"); sh("git", "config", "user.email", "github-actions[bot]@users.noreply.github.com")
    sh("git", "add", "data")
    if sh("git", "commit", "-m", "data: map extract (parcial)").returncode: return
    for _ in range(3):
        sh("git", "pull", "--rebase", "-X", "theirs")
        if not sh("git", "push").returncode: print("parcial subido", flush=True); return


def save(name, blob):
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(blob)
    print(f"{name}: {len(blob)} bytes", flush=True)
    checkpoint()


to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
to_geo = Transformer.from_crs(25830, 4326, always_xy=True)
cx, cy = to_utm.transform(CFG["lon"], CFG["lat"])
# rectángulo en UTM: este = cx + x; norte = cy - z
x0, x1, y0, y1 = cx + BOX[0], cx + BOX[1], cy - BOX[3], cy - BOX[2]
lon0, lat0 = to_geo.transform(x0, y0)
lon1, lat1 = to_geo.transform(x1, y1)
inbox = lambda e, n: x0 <= e <= x1 and y0 <= n <= y1
# (2.10) si el cuadrado ha crecido (de 10 a 20 km de radio), lo que depende de él se vuelve a pedir; las teselas medias
# de 2 km se renombran en lugar de descargarlas otra vez. (3.3) Igual si pasa de cuadrado a rectángulo: la tesela i
# cuenta hacia el este desde x0 y la j hacia el norte desde el borde sur (y0)
try:
    _om = json.load(open(os.path.join(OUT, "meta.json"))); _h = _om.get("half", HALF)
    OLD = _om.get("box") or [-_h, _h, -_h, _h]
except Exception: OLD = BOX
if OLD != BOX:
    for f in ["osm.json", "water.json", "rail.json", "mdt.tif"] + glob.glob(os.path.join(OUT, "mdt_*.tif")) + [f"ortho_{i}_{j}.jpg" for i in range(2) for j in range(2)]:
        f = os.path.join(OUT, os.path.basename(f))
        if os.path.exists(f): os.remove(f)
    si, sj = int((OLD[0] - BOX[0]) // 2000), int((BOX[3] - OLD[3]) // 2000); old = sorted(glob.glob(os.path.join(OUT, "ortho_m_*.jpg")))
    tmp = []
    for f in old:
        i, j = map(int, os.path.basename(f)[8:-4].split("_")); t = os.path.join(OUT, f"_tmp_m_{i + si}_{j + sj}.jpg"); os.rename(f, t); tmp.append(t)
    for t in tmp: os.rename(t, t.replace("_tmp_m_", "ortho_m_"))
    for f in glob.glob(os.path.join(OUT, "suelo_m_*")): os.remove(f)
    print("entorno de", OLD, "a", BOX, ": teselas medias desplazadas", si, sj, flush=True)
save("meta.json", json.dumps({"utm": [cx, cy], "half": max(abs(v) for v in BOX), "box": BOX, "bbox_geo": [lat0, lon0, lat1, lon1]}, indent=1).encode())

# --- OpenStreetMap: vías, edificios y lugares. (3.3) Por trozos de unos 24 km (osm_<a>_<b>.json): de una vez, con
# Zamora y Benavente dentro, Overpass no termina; build_outer.py los junta
OT = 24000
NA, NB = max(1, math.ceil((x1 - x0) / OT)), max(1, math.ceil((y1 - y0) / OT))
def bbox_of(a, b):
    ex0, ny0 = x0 + (x1 - x0) * a / NA, y0 + (y1 - y0) * b / NB
    ex1, ny1 = x0 + (x1 - x0) * (a + 1) / NA, y0 + (y1 - y0) * (b + 1) / NB
    la0, lo0 = to_geo.transform(ex0, ny0)[::-1]; la1, lo1 = to_geo.transform(ex1, ny1)[::-1]
    return f"{min(la0, la1)},{min(lo0, lo1)},{max(la0, la1)},{max(lo0, lo1)}"
def overpass(q, fname):
    for attempt in range(4):
      ok = False
      for ep in ["https://overpass-api.de/api/interpreter",
                 "https://overpass.private.coffee/api/interpreter",
                 "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
                 "https://overpass.kumi.systems/api/interpreter"]:
          try:
              blob = get(ep, urllib.parse.urlencode({"data": q}).encode(), timeout=900)
              json.loads(blob)
              save(fname, blob); ok = True; break
          except Exception as e:
              print("overpass fail", ep, e, flush=True)
      if ok: break
      time.sleep(30)
for a in range(NA):
    for b in range(NB):
        bb = bbox_of(a, b)
        q = (f"[out:json][timeout:900];(way({bb})[highway];way({bb})[building];way({bb})[waterway~\"^(river|stream)$\"];"
             f"node({bb})[place~\"^(city|town|village|hamlet|isolated_dwelling|locality)$\"];);out body;>;out skel qt;")
        if not have(f"osm_{a}_{b}.json"): overpass(q, f"osm_{a}_{b}.json")
bb = f"{lat0},{lon0},{lat1},{lon1}"
# agua: embalses, lagunas y cauces (con su anchura de orilla a orilla cuando está mapeada)
qw = (f"[out:json][timeout:900];(way({bb})[natural=water];relation({bb})[natural=water];way({bb})[waterway=riverbank];"
      f"relation({bb})[waterway=riverbank];way({bb})[landuse=reservoir];relation({bb})[landuse=reservoir];"
      f"way({bb})[waterway~\"^(river|stream|canal)$\"];);out body;>;out skel qt;")
if not have("water.json"): overpass(qw, "water.json")
# ferrocarril (la línea de alta velocidad a Galicia y la de Zamora), con puentes, viaductos y túneles
qr = (f"[out:json][timeout:900];(way({bb})[railway~\"^(rail|construction)$\"];);out body;>;out skel qt;")
if not have("rail.json"): overpass(qr, "rail.json")
# (3.3) la raya con Portugal (límite de país): build_outer.py corta el mapa por ella
qb = f"[out:json][timeout:300];way({bb})[boundary=administrative][admin_level=2];out geom;"
if not have("border.json"): overpass(qb, "border.json")
# (3.3.7) negocios y servicios con sus coordenadas (bares, tiendas, farmacias, bancos, hoteles…), para ponerlos en los pueblos
qp = (f"[out:json][timeout:900];(nwr({bb})[shop];nwr({bb})[amenity~\"^(bar|cafe|pub|restaurant|fast_food|ice_cream|pharmacy|bank|"
      f"fuel|post_office|police|townhall|school|kindergarten|doctors|clinic|hospital|dentist|veterinary|library|marketplace|cinema|"
      f"theatre|nightclub|car_wash|bus_station|taxi|fire_station|courthouse|community_centre|social_facility|place_of_worship)$\"];"
      f"nwr({bb})[tourism~\"^(hotel|hostel|guest_house|motel|museum|camp_site|apartment|attraction|information)$\"];"
      f"nwr({bb})[craft];nwr({bb})[office];nwr({bb})[leisure~\"^(sports_centre|fitness_centre|swimming_pool|stadium)$\"];);out center tags;")
if not have("poi.json"): overpass(qp, "poi.json")
def osm_all():
    els, seen = [], set()
    for f in sorted(glob.glob(os.path.join(OUT, "osm_*.json"))) or [os.path.join(OUT, "osm.json")]:
        try:
            for e in json.load(open(f))["elements"]:
                k = (e["type"], e["id"])
                if k not in seen: seen.add(k); els.append(e)
        except Exception: pass
    return els

# --- MDT 25 m. (3.3) En 2 x 2 trozos (mdt_<a>_<b>.tif, a hacia el este y b hacia el norte): el rectángulo tiene casi 100 km
for a in range(2):
    for b in range(2):
        f = f"mdt_{a}_{b}.tif"
        if have(f): continue
        ex0, ex1 = x0 + (x1 - x0) * a / 2, x0 + (x1 - x0) * (a + 1) / 2; ny0, ny1 = y0 + (y1 - y0) * b / 2, y0 + (y1 - y0) * (b + 1) / 2
        for cov in ["Elevacion25830_25", "Elevacion25830_5"]:
            wcs = "https://servicios.idee.es/wcs-inspire/mdt?" + urllib.parse.urlencode({
                "SERVICE": "WCS", "VERSION": "2.0.1", "REQUEST": "GetCoverage",
                "CoverageId": cov, "FORMAT": "image/tiff",
                "SUBSET": [f"x({ex0},{ex1})", f"y({ny0},{ny1})"],
                **({"SCALESIZE": f"x({int((ex1 - ex0) / 25)}),y({int((ny1 - ny0) / 25)})"} if cov.endswith("_5") else {})}, doseq=True)
            try:
                blob = get(wcs, timeout=900)
                if blob[:2] in (b"II", b"MM"): save(f, blob); break
                print("mdt not tiff", cov, blob[:400], flush=True)
            except Exception as e:
                print("mdt fail", cov, e, flush=True)

# --- Ortofoto de conjunto (4 teselas de 2048 px de ancho, i hacia el este y j hacia el norte)
QW, QH = (x1 - x0) / 2, (y1 - y0) / 2
for i in range(2):
    for j in range(2):
        bx0, by0 = x0 + i * QW, y0 + j * QH
        url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
            "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
            "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{bx0},{by0},{bx0 + QW},{by0 + QH}",
            "WIDTH": 2048, "HEIGHT": int(round(2048 * QH / QW)), "FORMAT": "image/jpeg"})
        for k in range(0 if have(f"ortho_{i}_{j}.jpg") else 3):
            try:
                save(f"ortho_{i}_{j}.jpg", get(url)); break
            except Exception as e:
                print("pnoa fail", i, j, e, flush=True); time.sleep(10)

# --- Ortofoto del plano editable (radio de 4 km, ~2 m/px): 4 teselas de 4 km y 2048 px
PH = 4000
for i in range(2):
    for j in range(2):
        f = f"ortho_p_{i}_{j}.jpg"
        if have(f): continue
        bx0, by0 = cx - PH + i * PH, cy - PH + j * PH
        url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
            "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
            "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{bx0},{by0},{bx0 + PH},{by0 + PH}",
            "WIDTH": 2048, "HEIGHT": 2048, "FORMAT": "image/jpeg"})
        for k in range(3):
            try: save(f, get(url)); break
            except Exception as e: print("pnoa plano fail", i, j, e, flush=True); time.sleep(10)

# --- Pueblos del rectángulo (sin el propio pueblo): (id, este, norte, tipo). Las ciudades y villas llevan foto y Catastro más grandes
_osm = osm_all()
vill = []
for e in _osm:
    if e["type"] == "node" and e.get("tags", {}).get("place") in ("village", "town", "hamlet", "city"):
        e_, n_ = to_utm.transform(e["lon"], e["lat"])
        if inbox(e_, n_) and math.hypot(e_ - cx, n_ - cy) > 1200: vill.append((e["id"], e_, n_, e["tags"]["place"]))
print("pueblos en el entorno:", len(vill), "(villas y ciudades:", [e.get("tags", {}).get("name") for e in _osm if e["type"] == "node" and e.get("tags", {}).get("place") in ("town", "city")], ")", flush=True)
near = lambda e_, n_, R: max(abs(e_ - cx), abs(n_ - cy)) < R
TOWNS = [(e_, n_) for _, e_, n_, t in vill if t in ("town", "city")]

# --- Ortofoto de detalle (0,8 m/px) de 1,6 km alrededor de cada pueblo: solo los de antes (hasta 22 km); los nuevos usan la fina
for vid, e_, n_, t in vill:
    f = f"ortho_v_{vid}.jpg"
    if have(f) or not near(e_, n_, 22000): continue
    url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
        "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
        "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{e_ - 800},{n_ - 800},{e_ + 800},{n_ + 800}",
        "WIDTH": 2048, "HEIGHT": 2048, "FORMAT": "image/jpeg"})
    for k in range(3):
        try: save(f, get(url)); break
        except Exception as ex: print("pnoa village fail", vid, ex, flush=True); time.sleep(10)

# --- Ortofoto media de todo el entorno: teselas de 2 km (i hacia el este desde x0, j hacia el norte desde y0), se cargan
# por zonas. 1024 px (2 m/px) hasta 10 km del pueblo y a menos de 3 km de una villa o ciudad; el resto, 512 px (4 m/px)
MT = 2000
PXM = lambda bx, by: 1024 if near(bx + MT / 2, by + MT / 2, 10000) or any(max(abs(bx + MT / 2 - te), abs(by + MT / 2 - tn)) < 3000 for te, tn in TOWNS) else 512
for i in range(int(round((x1 - x0) / MT))):
    for j in range(int(round((y1 - y0) / MT))):
        f = f"ortho_m_{i}_{j}.jpg"
        if have(f): continue
        bx0, by0 = x0 + i * MT, y0 + j * MT
        url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
            "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
            "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{bx0},{by0},{bx0 + MT},{by0 + MT}",
            "WIDTH": PXM(bx0, by0), "HEIGHT": PXM(bx0, by0), "FORMAT": "image/jpeg"})
        for k in range(3):
            try: save(f, get(url)); break
            except Exception as e: print("pnoa media fail", i, j, e, flush=True); time.sleep(10)

# --- Ortofoto fina del casco de cada pueblo: 1 km a 2048 px (0,5 m/px) hasta 22 km; más lejos, 1024 px (1 m/px).
# Las villas, 3 km, y las ciudades, 6 km, a ~1,5 m/px en 2 x 2 trozos cosidos
from PIL import Image as _Im
import io as _io
def wms_stitched(e_, n_, R, px):
    h = px // 2; full = _Im.new("RGB", (px, px))
    for ox, oy in [(0, 0), (1, 0), (0, 1), (1, 1)]:  # oy 0 = norte (arriba)
        bx0, by1 = e_ - R + ox * R, n_ + R - oy * R
        url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
            "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
            "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{bx0},{by1 - R},{bx0 + R},{by1}",
            "WIDTH": h, "HEIGHT": h, "FORMAT": "image/jpeg"})
        for k in range(3):
            try: full.paste(_Im.open(_io.BytesIO(get(url))).convert("RGB"), (ox * h, oy * h)); break
            except Exception as ex: print("pnoa trozo fail", ex, flush=True); time.sleep(10)
        else: return None
    b = _io.BytesIO(); full.save(b, "JPEG", quality=80); return b.getvalue()
WR = {"city": 3000, "town": 1500}
for vid, e_, n_, t in vill:
    f = f"ortho_w_{vid}.jpg"
    if have(f): continue
    if t in WR:
        blob = wms_stitched(e_, n_, WR[t], 4096 if t == "city" else 2048)
        if blob: save(f, blob)
        continue
    px = 2048 if near(e_, n_, 22000) else 1024
    url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
        "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
        "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{e_ - 500},{n_ - 500},{e_ + 500},{n_ + 500}",
        "WIDTH": px, "HEIGHT": px, "FORMAT": "image/jpeg"})
    for k in range(3):
        try: save(f, get(url)); break
        except Exception as ex: print("pnoa casco fail", vid, ex, flush=True); time.sleep(10)

# --- Ortofoto muy fina (0,25 m/px, como la del centro de Valde) del casco de cada pueblo: el lado sale de casco_x.json
# (lo que ocupan sus casas), y se pide en 4 trozos de hasta 2048 px que se cosen (si falla uno, se reintenta en la siguiente pasada)
try: RX = json.load(open(os.path.join(OUT, "casco_x.json")))
except Exception: RX = {}
for vid, e_, n_, t in vill:
    f = f"ortho_x_{vid}.jpg"; R = RX.get(str(vid))
    if not R or have(f) or math.hypot(e_ - cx, n_ - cy) > 10500: continue  # (2.10) la foto muy fina, solo hasta 10 km
    px = min(4096, int(2 * R / 0.25)) // 2 * 2; h = px // 2; full = _Im.new("RGB", (px, px)); ok = True
    for qi, (ox, oy) in enumerate([(0, 0), (1, 0), (0, 1), (1, 1)]):  # oy 0 = norte (arriba)
        bx0, by1 = e_ - R + ox * R, n_ + R - oy * R
        url = "https://www.ign.es/wms-inspire/pnoa-ma?" + urllib.parse.urlencode({
            "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage",
            "STYLES": "", "CRS": "EPSG:25830", "BBOX": f"{bx0},{by1 - R},{bx0 + R},{by1}",
            "WIDTH": h, "HEIGHT": h, "FORMAT": "image/jpeg"})
        for k in range(3):
            try: full.paste(_Im.open(_io.BytesIO(get(url))).convert("RGB"), (ox * h, oy * h)); break
            except Exception as ex: print("pnoa hd fail", vid, qi, ex, flush=True); time.sleep(10)
        else: ok = False
    if ok: b = _io.BytesIO(); full.save(b, "JPEG", quality=82); save(f, b.getvalue()); print("hd", vid, px, "px", flush=True)

def catastro_atom(need, T):
    """Descarga por municipio (servicio ATOM del Catastro) y escribe cb_/cbp_<trozo>.gml de los trozos de `need`."""
    import io, re, zipfile
    atom = "https://www.catastro.hacienda.gob.es/INSPIRE/buildings/"
    cell = {}
    for key, (bx, by) in need.items():
        for a in range(int(bx // 1500), int((bx + T) // 1500) + 1):
            for b in range(int(by // 1500), int((by + T) // 1500) + 1): cell.setdefault((a, b), []).append(key)
    def tiles_at(x, y):
        return [k for k in cell.get((int(x // 1500), int(y // 1500)), ()) if need[k][0] <= x < need[k][0] + T and need[k][1] <= y < need[k][1] + T]
    munis = []
    for prov in ("49", "24", "32", "37", "47"):
        txt = None
        for k in range(3):
            try: txt = get(f"{atom}{prov}/ES.SDGC.bu.atom_{prov}.xml", timeout=120).decode("latin-1"); break
            except Exception as e: print("atom feed fail", prov, e, flush=True); time.sleep(20)
        if txt is None: print("atom: sin la provincia", prov, "-> se deja al WFS", flush=True); return
        for ent in re.findall(r"<entry>(.*?)</entry>", txt, re.S):
            href = re.search(r'rel="enclosure" href="([^"]+)"', ent); poly = re.search(r"<georss:polygon>([^<]+)<", ent)
            if not href or not poly: continue
            v = list(map(float, poly.group(1).split())); la, lo = v[0::2], v[1::2]
            cs = [to_utm.transform(x, y) for y in (min(la), max(la)) for x in (min(lo), max(lo))]
            ex = (min(c[0] for c in cs) - 300, max(c[0] for c in cs) + 300, min(c[1] for c in cs) - 300, max(c[1] for c in cs) + 300)
            hit = [k for k, (bx, by) in need.items() if bx < ex[1] and bx + T > ex[0] and by < ex[3] and by + T > ex[2]]
            if hit:
                crs = re.search(r"EPSG/0/(\d+)", ent)
                munis.append((href.group(1), crs.group(1) if crs else "25830", hit))
    print("atom:", len(munis), "municipios tocan los trozos que faltan", flush=True)
    bad = set(); out = {}
    tr29 = Transformer.from_crs(25829, 25830, always_xy=True)
    def fetch(url):
        for k in range(4):
            try:
                blob = get(urllib.parse.quote(url, safe=":/?=&.-_", encoding="latin-1"), timeout=300)
                if blob[:2] == b"PK": return blob
                m = re.search(rb'href="([^"]+\.zip)"', blob)  # el enlace puede ser otro atom con el zip dentro
                if m: url = m.group(1).decode("latin-1"); continue
                raise ValueError("ni zip ni enlace")
            except Exception as e: print("atom zip fail", url, e, flush=True); time.sleep(15 * (k + 1))
        return None
    for n, (url, crs, hit) in enumerate(munis):
        blob = fetch(url)
        if blob is None: bad.update(hit); continue
        try:
            z = zipfile.ZipFile(io.BytesIO(blob))
            for name in z.namelist():
                low = name.lower()
                prefix = "cbp" if low.endswith("buildingpart.gml") else "cb" if low.endswith("building.gml") else None
                if not prefix: continue
                txt = z.read(name).decode("latin-1")
                for m in re.finditer(r"<(gml:featureMember|wfs:member|member)>(.*?)</\1>", txt, re.S):
                    f = m.group(2)
                    pl = re.search(r"<gml:posList[^>]*>([^<]+)<", f)
                    if not pl: continue
                    v = pl.group(1).split()
                    x, y = float(v[0]), float(v[1])
                    if crs == "25829":
                        x, y = tr29.transform(x, y)
                        def rep(mm):
                            w = list(map(float, mm.group(2).split()))
                            q = [c for i in range(0, len(w) - 1, 2) for c in tr29.transform(w[i], w[i + 1])]
                            return mm.group(1) + " ".join(f"{c:.2f}" for c in q) + "<"
                        f = re.sub(r"(<gml:posList[^>]*>)([^<]+)<", rep, f)
                    for k in tiles_at(x, y): out.setdefault((prefix, k), []).append(f)
        except Exception as e: print("atom zip roto", url, e, flush=True); bad.update(hit)
        if n % 10 == 9: print("atom:", n + 1, "/", len(munis), flush=True)
    done = 0
    for key in need:
        if key in bad: continue
        for prefix in ("cb", "cbp"):
            if have(f"{prefix}_{key}.gml"): continue
            body = "".join(f"<gml:featureMember>{f}</gml:featureMember>\n" for f in out.get((prefix, key), ()))
            save(f"{prefix}_{key}.gml", ('<?xml version="1.0" encoding="ISO-8859-1"?>\n<FeatureCollection xmlns:gml="http://www.opengis.net/gml/3.2">\n'
                                          + body + "</FeatureCollection>\n").encode("latin-1"))
        done += 1
    print("atom: escritos", done, "trozos;", len(bad), "quedan para el WFS", flush=True)

# --- Catastro en torno a cada pueblo: 1,5 km los pueblos, 3 km las villas y 6 km las ciudades, en trozos de 750 m
if CFG.get("catastro"):  # (2.10) por pueblo: se piden los trozos que falten
    base = "https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?"
    T = 750; RC = {"city": 3000, "town": 1500}
    # (3.3) el WFS corta las conexiones de GitHub tras unas horas: lo que falte se saca antes de las descargas por
    # municipio del Catastro (ATOM, un zip por municipio con todos sus edificios), repartido en los mismos trozos de 750 m
    need = {}
    for vid, pe, pn, t in vill:
        if abs(pe - cx) < INNER and abs(pn - cy) < INNER: continue
        R = RC.get(t, 750); N = int(2 * R // T)
        for i in range(N):
            for j in range(N):
                bx, by = pe - R + i * T, pn - R + j * T
                key = f"{int(bx // 10)}_{int(by // 10)}"
                if not (have(f"cb_{key}.gml") and have(f"cbp_{key}.gml")): need[key] = (bx, by)
    print("catastro: faltan", len(need), "trozos", flush=True)
    if need and "--sin-atom" not in sys.argv:
        try: catastro_atom(need, T)
        except Exception as e: print("atom fail", e, flush=True)
    fails = [0]
    for vid, pe, pn, t in sorted(vill, key=lambda v: {"city": 0, "town": 1}.get(v[3], 2)):  # ciudades y villas primero
        if abs(pe - cx) < INNER and abs(pn - cy) < INNER: continue
        R = RC.get(t, 750); N = int(2 * R // T)
        for i in range(N):
            for j in range(N):
                bx, by = pe - R + i * T, pn - R + j * T
                key = f"{int(bx // 10)}_{int(by // 10)}"
                for tname, prefix in [("BU.BUILDING", "cb"), ("BU.BUILDINGPART", "cbp")]:
                    if have(f"{prefix}_{key}.gml"): continue
                    params = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": tname,
                              "srsName": "EPSG::25830", "bbox": f"{bx:.1f},{by:.1f},{bx + T:.1f},{by + T:.1f}"}
                    for k in range(4):  # el Catastro corta conexiones si se le pide deprisa: esperar y reintentar
                        try:
                            save(f"{prefix}_{key}.gml", get(base + urllib.parse.urlencode(params), timeout=180))
                            fails[0] = 0; break
                        except Exception as e:
                            fails[0] += 1
                            print("catastro fail", vid, tname, e, flush=True)
                            time.sleep(min(300, 15 * (k + 1) * (1 + fails[0] // 8)))
                    time.sleep(1.5)
                    checkpoint()
checkpoint(True)
