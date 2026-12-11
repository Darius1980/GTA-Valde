#!/usr/bin/env python3
# (3.3.7, Darío: «colocar en los pueblos los locales y establecimientos principales con sus coordenadas»)
# Negocios y servicios de OSM (data/<mapa>/outer/poi.json, lo pide fetch_outer.py) -> public/world/<mapa>/comercios.json
# Para cada uno: tipo (letrero, color y escaparate), nombre, y la puerta en la fachada del edificio del Catastro que
# mira a la calle más cercana (como facadeDoor en interiors.js). Va por teselas de 1 km: el juego los monta al acercarse.
import json, math, os, sys, glob
from collections import defaultdict
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else "valde"
D = os.path.join(ROOT, "data", NAME); OUT = os.path.join(ROOT, "public", "world", NAME)
meta = json.load(open(os.path.join(D, "meta.json"))); cx, cy = meta["utm"]
to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
def loc(lon, lat): e, n = to_utm.transform(lon, lat); return (e - cx, -(n - cy))

# --- tipo de cada cosa: (tipo del letrero, nombre si no tiene)
SHOP = {
    "supermarket": ("super", "Supermercado"), "convenience": ("tienda", "Tienda"), "general": ("tienda", "Tienda"),
    "variety_store": ("tienda", "Bazar"), "kiosk": ("kiosco", "Kiosco"), "bakery": ("panaderia", "Panadería"),
    "pastry": ("panaderia", "Pastelería"), "confectionery": ("panaderia", "Confitería"), "butcher": ("carniceria", "Carnicería"),
    "seafood": ("pescaderia", "Pescadería"), "greengrocer": ("fruteria", "Frutería"), "hardware": ("ferreteria", "Ferretería"),
    "doityourself": ("ferreteria", "Bricolaje"), "clothes": ("ropa", "Moda"), "shoes": ("zapateria", "Zapatería"),
    "boutique": ("ropa", "Boutique"), "fashion_accessories": ("ropa", "Complementos"), "hairdresser": ("peluqueria", "Peluquería"),
    "beauty": ("peluqueria", "Estética"), "car_repair": ("taller", "Taller"), "tyres": ("taller", "Neumáticos"),
    "car": ("coches", "Concesionario"), "motorcycle": ("coches", "Motos"), "car_parts": ("taller", "Recambios"),
    "books": ("libreria", "Librería"), "stationery": ("libreria", "Papelería"), "newsagent": ("kiosco", "Prensa"),
    "tobacco": ("estanco", "Estanco"), "lottery": ("loteria", "Lotería"), "florist": ("floristeria", "Floristería"),
    "optician": ("optica", "Óptica"), "computer": ("informatica", "Informática"), "electronics": ("informatica", "Electrónica"),
    "mobile_phone": ("informatica", "Telefonía"), "furniture": ("muebles", "Muebles"), "interior_decoration": ("muebles", "Decoración"),
    "laundry": ("lavanderia", "Lavandería"), "dry_cleaning": ("lavanderia", "Tintorería"), "funeral_directors": ("funeraria", "Funeraria"),
    "sports": ("deporte", "Deportes"), "bicycle": ("deporte", "Bicicletas"), "travel_agency": ("oficina", "Viajes"),
    "pet": ("veterinario", "Mascotas"), "agrarian": ("agro", "Agrícola"), "farm": ("agro", "Productos de la tierra"),
    "wine": ("bodega", "Vinos"), "alcohol": ("bodega", "Bodega"), "deli": ("tienda", "Ultramarinos"), "chemist": ("tienda", "Droguería"),
    "gift": ("tienda", "Regalos"), "jewelry": ("tienda", "Joyería"), "toys": ("tienda", "Juguetes"), "mall": ("super", "Centro comercial"),
    "department_store": ("super", "Grandes almacenes"), "craft": ("tienda", "Artesanía"), "garden_centre": ("floristeria", "Vivero"),
    "cheese": ("tienda", "Quesería"), "copyshop": ("libreria", "Copistería"), "photo": ("foto", "Fotografía"),
    "estate_agent": ("oficina", "Inmobiliaria"), "medical_supply": ("farmacia", "Ortopedia"), "hearing_aids": ("optica", "Audífonos"),
}
AMEN = {
    "bar": ("bar", "Bar"), "pub": ("bar", "Bar"), "cafe": ("cafe", "Cafetería"), "restaurant": ("restaurante", "Restaurante"),
    "fast_food": ("restaurante", "Comida rápida"), "ice_cream": ("cafe", "Heladería"), "nightclub": ("bar", "Discoteca"),
    "pharmacy": ("farmacia", "Farmacia"), "bank": ("banco", "Banco"), "post_office": ("correos", "Correos"),
    "police": ("policia", "Guardia Civil"), "townhall": ("ayuntamiento", "Ayuntamiento"), "school": ("colegio", "Colegio"),
    "kindergarten": ("colegio", "Escuela infantil"), "doctors": ("salud", "Consultorio médico"), "clinic": ("salud", "Centro de salud"),
    "hospital": ("salud", "Hospital"), "dentist": ("salud", "Clínica dental"), "veterinary": ("veterinario", "Veterinario"),
    "library": ("libreria", "Biblioteca"), "cinema": ("cine", "Cine"), "theatre": ("cine", "Teatro"), "car_wash": ("taller", "Lavadero"),
    "bus_station": ("oficina", "Estación de autobuses"), "fire_station": ("policia", "Bomberos"), "courthouse": ("ayuntamiento", "Juzgado"),
    "community_centre": ("ayuntamiento", "Centro cultural"), "marketplace": ("super", "Mercado"),
}
TOUR = {"hotel": ("hotel", "Hotel"), "hostel": ("hotel", "Albergue"), "guest_house": ("hotel", "Casa rural"), "motel": ("hotel", "Motel"),
        "apartment": ("hotel", "Apartamentos"), "museum": ("museo", "Museo"), "camp_site": ("hotel", "Camping")}
LEIS = {"sports_centre": ("deporte", "Polideportivo"), "fitness_centre": ("deporte", "Gimnasio"), "stadium": ("deporte", "Estadio")}

def classify(t):
    if t.get("shop") in ("vacant", "no", "yes") and not t.get("name"): return None
    if t.get("shop") == "vacant": return None
    for key, tab in (("amenity", AMEN), ("shop", SHOP), ("tourism", TOUR), ("leisure", LEIS)):
        v = t.get(key)
        if v in tab: return tab[v]
    if t.get("shop") and t.get("name"): return ("tienda", "Tienda")
    if t.get("craft") and t.get("name"): return ("taller" if t["craft"] in ("carpenter", "joiner", "metal_construction", "electrician", "plumber") else "tienda", "Taller")
    if t.get("office") and t.get("name") and t["office"] not in ("political_party", "association", "religion", "ngo"): return ("oficina", "Oficina")
    return None

def nice_name(t, tipo, dflt):
    n = (t.get("name") or t.get("brand") or "").strip()
    if tipo == "banco" and t.get("brand") and t.get("name") and len(t["name"]) > 28: n = t["brand"]
    if not n:
        if tipo in ("bar", "cafe", "restaurante", "tienda", "super", "panaderia", "carniceria", "peluqueria", "taller", "oficina"):
            n = dflt  # sin nombre: el genérico, pero solo de lo que se ve en cualquier pueblo
        elif tipo in ("farmacia", "correos", "policia", "ayuntamiento", "salud", "colegio", "banco"): n = dflt
        else: return None
    n = " ".join(n.split())
    return n if len(n) <= 40 else n[:38].rstrip() + "…"

# --- máscara de España, edificios y calles
O = json.load(open(os.path.join(OUT, "outer.json")))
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
    if x < B[0] + 50 or x > B[1] - 50 or z < B[2] + 50 or z > B[3] - 50: return False
    if not mask: return True
    i, j = round((x - ox) / cell), round((z - oz) / cell)
    return 0 <= i < tn and 0 <= j < tnz and mask[j][i] == 1

G = 60
bgrid = defaultdict(list)
def addb(P):
    if len(P) < 3: return
    xs = [p[0] for p in P]; zs = [p[1] for p in P]
    for i in range(int(min(xs) // G), int(max(xs) // G) + 1):
        for j in range(int(min(zs) // G), int(max(zs) // G) + 1): bgrid[(i, j)].append(P)
for g in O["groups"]:
    for b in g["b"]: addb(b["p"])
for f in glob.glob(os.path.join(OUT, "outer_t", "*.json")):
    for b in json.load(open(f)).get("b", []): addb(b["p"])
W = json.load(open(os.path.join(OUT, "world.json")))
for b in W.get("buildings", []):
    if b.get("p"): addb(b["p"])
rgrid = defaultdict(list)
for r in O["roads"] + W.get("roads", []):
    if r.get("k") in ("track", "path", "motorway", "motorway_link", "footway", "cycleway", "steps"): continue
    P = r["p"]
    for a, b in zip(P, P[1:]):
        n = max(1, int(math.dist(a, b) / G) + 1)
        for s in range(n + 1):
            rgrid[(int((a[0] + (b[0] - a[0]) * s / n) // G), int((a[1] + (b[1] - a[1]) * s / n) // G))].append((a, b))

def near(grid, x, z, r):
    out = []
    for i in range(int((x - r) // G), int((x + r) // G) + 1):
        for j in range(int((z - r) // G), int((z + r) // G) + 1): out += grid.get((i, j), [])
    return out

def front_of(x, z, maxD=45):
    best, bd = None, maxD
    for a, b in near(rgrid, x, z, maxD):
        dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1e-9
        u = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); qx, qz = a[0] + dx * u, a[1] + dz * u
        d = math.hypot(x - qx, z - qz)
        if d < bd: bd, best = d, (qx, qz)
    return best

def pip(P, x, z):
    c = False
    for i in range(len(P)):
        (ax, az), (bx, bz) = P[i], P[i - 1]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax: c = not c
    return c

DOOR_OFF = 0.6  # como interiors.js: el letrero va a 0,54 m de la puerta y el escaparate a 0,6
def facade_door(x, z, fx, fz):
    """como interiors.js facadeDoor: la pared que cruza el rayo punto -> calle más cerca de la calle"""
    dx, dz = fx - x, fz - z; Dd = math.hypot(dx, dz)
    if Dd < 0.5: return None
    ux, uz = dx / Dd, dz / Dd; best, bt = None, -1e9
    for P in {id(P): P for P in near(bgrid, x, z, 40)}.values():
        for i in range(len(P)):
            (ax, az), (bx, bz) = P[i], P[(i + 1) % len(P)]; ex, ez = bx - ax, bz - az; den = dx * ez - dz * ex
            if abs(den) < 1e-9: continue
            t = ((ax - x) * ez - (az - z) * ex) / den; u = ((ax - x) * dz - (az - z) * dx) / den
            if t < -12 / Dd or t > 1 or u < 0 or u > 1: continue
            if t > bt:
                bt = t; nx, nz = ez, -ex; l = math.hypot(nx, nz) or 1; nx /= l; nz /= l
                if nx * ux + nz * uz < 0: nx, nz = -nx, -nz
                best = (x + dx * t + nx * DOOR_OFF, z + dz * t + nz * DOOR_OFF, math.atan2(nx, nz), (ax, az, bx, bz))
    return best

def building_at(x, z, r=25):
    """el edificio que contiene el punto, o el más cercano (para los puntos de OSM que caen en la acera o el patio)"""
    best, bd = None, r
    for P in {id(P): P for P in near(bgrid, x, z, r)}.values():
        if pip(P, x, z): return P, 0
        for i in range(len(P)):
            (ax, az), (bx, bz) = P[i], P[(i + 1) % len(P)]; dx, dz = bx - ax, bz - az; L = dx * dx + dz * dz or 1e-9
            u = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L)); d = math.hypot(x - ax - dx * u, z - az - dz * u)
            if d < bd: bd, best = d, P
    return best, bd

plano = json.load(open(os.path.join(OUT, "plano.json"))) if os.path.exists(os.path.join(OUT, "plano.json")) else {}
mine = [n["xy"] for n in plano.get("negocios", [])]
half = W.get("half", 1000)

els = json.load(open(os.path.join(D, "outer", "poi.json")))["elements"]
seen, out, stats = set(), defaultdict(list), defaultdict(int)
dgrid = defaultdict(list)  # puertas ya puestas
for e in els:
    t = e.get("tags") or {}
    c = classify(t)
    if not c: continue
    tipo, dflt = c; name = nice_name(t, tipo, dflt)
    if not name: continue
    if e["type"] == "node": lon, lat = e["lon"], e["lat"]
    elif e.get("center"): lon, lat = e["center"]["lon"], e["center"]["lat"]
    else: continue
    x, z = loc(lon, lat)
    if not inside(x, z): stats["fuera"] += 1; continue
    if abs(x) < half and abs(z) < half: stats["valde"] += 1; continue  # en Valde mandan los negocios del plano
    if any(math.hypot(x - a, z - b) < 40 for a, b in mine): stats["plano"] += 1; continue
    key = (tipo, name, round(x / 30), round(z / 30))
    if key in seen: stats["repe"] += 1; continue
    seen.add(key)
    P, bd = building_at(x, z)
    if P is not None and bd > 0:  # el punto cae fuera: se mete en el edificio (a 1 m de la pared más cercana)
        cxp = sum(p[0] for p in P) / len(P); czp = sum(p[1] for p in P) / len(P)
        x, z = x + (cxp - x) * 0.5, z + (czp - z) * 0.5
        if not pip(P, x, z): x, z = cxp, czp
    f = front_of(x, z)
    fd = facade_door(x, z, *f) if f and P is not None else None
    if fd:
        dx_, dz_, h, wall = fd
        # dos negocios en el mismo edificio: el segundo se corre por la pared (de 3,5 en 3,5 m) para no taparse
        ax, az, bx, bz = wall; L = math.hypot(bx - ax, bz - az) or 1; tx, tz = (bx - ax) / L, (bz - az) / L
        u0 = (dx_ - ax) * tx + (dz_ - az) * tz; ok = None
        for sh in (0, 3.5, -3.5, 7, -7, 10.5, -10.5):
            u = u0 + sh
            if not (1.3 <= u <= L - 1.3) and sh: continue
            qx, qz = dx_ + tx * sh, dz_ + tz * sh
            if all(math.hypot(qx - a, qz - b) > 3.2 for a, b in near(dgrid, qx, qz, 4)): ok = (qx, qz); break
        if not ok: stats["sin sitio"] += 1; continue
        dx_, dz_ = ok; dgrid[(int(dx_ // G), int(dz_ // G))].append((dx_, dz_))
        row = [tipo, name, round(dx_, 1), round(dz_, 1), round(h, 3), [round(v, 1) for v in wall]]; stats["fachada"] += 1
    else:  # sin fachada: letrero en postes, mirando a la calle si la hay
        h = math.atan2(f[0] - x, f[1] - z) if f and math.dist(f, (x, z)) > 0.5 else 0
        k = max(0, (math.dist(f, (x, z)) - 2.5) / math.dist(f, (x, z))) if f and math.dist(f, (x, z)) > 2.5 else 0
        px, pz = (x + (f[0] - x) * k, z + (f[1] - z) * k) if f else (x, z)
        row = [tipo, name, round(px, 1), round(pz, 1), round(h, 3), None]; stats["postes"] += 1
    if f: row.append([round(f[0], 1), round(f[1], 1)])
    out[f"{math.floor(row[2] / 1000)},{math.floor(row[3] / 1000)}"].append(row)
    stats[tipo] += 1

res = {"tile": 1000, "t": out}
json.dump(res, open(os.path.join(OUT, "comercios.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print("comercios:", sum(len(v) for v in out.values()), "en", len(out), "teselas;", dict(sorted(stats.items(), key=lambda kv: -kv[1])))
print("comercios.json", os.path.getsize(os.path.join(OUT, "comercios.json")) // 1024, "KB")
