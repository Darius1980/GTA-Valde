"""Campos de cultivo del juego: de las fincas del Catastro (data/<mapa>/parcelas.json, tools/fetch_parcelas.py) se quedan
las que en la ortofoto se ven labradas o de prado (lisas, sin árboles ni matorral, sin casas dentro) y se les pone un
cultivo según el color: tierra clara o dorada → cereal (centeno, trigo, cebada) maduro o rastrojo; verde liso → cereal
verde, alfalfa o prado; las fincas pequeñas junto a los pueblos, patatas.
Sale public/world/<mapa>/campos.json: [{r: referencia, a: m², p: [x, z, ...], c: cultivo (índice de CODES en
src/campos.js), s: crecimiento 0..1}].
uso: python3 tools/build_campos.py valde [--ver carpeta]   (con --ver, imágenes de comprobación)"""
import sys, json, math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

Image.MAX_IMAGE_PIXELS = None
M = sys.argv[1] if len(sys.argv) > 1 else 'valde'
VER = sys.argv[sys.argv.index('--ver') + 1] if '--ver' in sys.argv else None
D = f'public/world/{M}/'
CODES = ['centeno', 'trigo', 'cebada', 'patata', 'alfalfa', 'rastrojo', 'barbecho', 'prado']
O = json.load(open(D + 'outer.json')); W = json.load(open(D + 'world.json'))
mid = O['mid']; T, N, X0, Z0 = mid['tile'], mid['n'], mid['x0'], mid['z0']
PX = 2.0  # m por píxel del mosaico de trabajo

# mosaico de la ortofoto media (2 m/px) y de su mapa de suelo, en memoria
S = int(T / PX)
ortho = np.zeros((N * S, N * S, 3), np.uint8); suelo = np.zeros((N * S, N * S, 3), np.uint8)
for i in range(N):
    for j in range(N):
        f = D + mid['file'].format(i=i, j=j)
        if os.path.exists(f): ortho[j * S:(j + 1) * S, i * S:(i + 1) * S] = np.asarray(Image.open(f).convert('RGB').resize((S, S), Image.BILINEAR))
        f = D + mid['suelo'].format(i=i, j=j)
        if os.path.exists(f): suelo[j * S:(j + 1) * S, i * S:(i + 1) * S] = np.asarray(Image.open(f).convert('RGB').resize((S, S), Image.BILINEAR))
# el mapa de Val tiene foto mejor (ortho.jpg, 3,6 km): se pega encima
of = W['ortho']['full']; b = of['bounds']; sz = int((b[2] - b[0]) / PX)
i0, j0 = int((b[0] - X0) / PX), int((b[3] - Z0) / PX)
ortho[j0:j0 + sz, i0:i0 + sz] = np.asarray(Image.open(D + of['file']).convert('RGB').resize((sz, sz), Image.LANCZOS))
if os.path.exists(D + 'suelo_full.jpg'): suelo[j0:j0 + sz, i0:i0 + sz] = np.asarray(Image.open(D + 'suelo_full.jpg').convert('RGB').resize((sz, sz), Image.BILINEAR))
print('mosaico', ortho.shape, flush=True)

f32 = ortho.astype(np.float32) / 255
V = f32.mean(-1); R, G, B = f32[..., 0], f32[..., 1], f32[..., 2]
EXG = (2 * G - R - B) / (R + G + B + 1e-4)
WARM = (R - B) / (R + G + B + 1e-4)
def box(a, r):  # media en una ventana (2r+1)² con integral
    c = np.pad(a, ((r + 1, r), (r + 1, r)), mode='edge').cumsum(0).cumsum(1)
    return (c[2 * r + 1:, 2 * r + 1:] - c[:-2 * r - 1, 2 * r + 1:] - c[2 * r + 1:, :-2 * r - 1] + c[:-2 * r - 1, :-2 * r - 1]) / (2 * r + 1) ** 2
import cv2  # (la suma acumulada en float32 sobre 10.000² píxeles perdía precisión hacia el este y el sur)
m1 = cv2.blur(V, (5, 5)); TEX = np.sqrt(np.clip(cv2.blur(V * V, (5, 5)) - m1 * m1, 0, None))
# nitidez de cada trozo de 1 km (las fotos de cada vuelo son más o menos nítidas): el umbral de «liso» va con ella
BK = int(1000 / PX); NB = TEX.shape[0] // BK
TREF = np.array([[np.median(TEX[j * BK:(j + 1) * BK:3, i * BK:(i + 1) * BK:3]) for i in range(NB)] for j in range(NB)])
TREF0 = float(np.median(TREF[:, :3]))  # el oeste, donde se ajustó el umbral
print('nitidez', TREF.min().round(3), round(TREF0, 3), TREF.max().round(3), flush=True)
SU = suelo.astype(np.float32) / 255  # R tierra, G hierba, B monte; bosque = 1 - suma
DARK = (V < 0.2).astype(np.float32)

# casas (para descartar fincas con edificios: corrales, naves, huertos de casa)
cen = lambda p: (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
houses = [cen(b['p']) for b in W['buildings']] + [cen(b['p']) for g in O['groups'] for b in g.get('b', [])]
hgrid = {}
for x, z in houses: hgrid.setdefault((int(x // 100), int(z // 100)), []).append((x, z))
villages = [(0.0, 0.0)] + [tuple(p['c']) for p in O['places'] if p.get('kind') in ('village', 'town', 'hamlet')]
roads = [r for r in O['roads'] + W['roads'] if r.get('k') in ('primary', 'secondary', 'tertiary', 'trunk', 'motorway', 'unclassified', 'residential')]

def inpoly(x, z, p):
    c = False; j = len(p) - 1
    for i in range(len(p)):
        xi, zi = p[i]; xj, zj = p[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi: c = not c
        j = i
    return c
def simplify(p, tol):  # Douglas-Peucker
    if len(p) < 4: return p
    a, b = np.array(p[0]), np.array(p[-1]); L = np.linalg.norm(b - a) or 1e-9
    d = [abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / L for q in p[1:-1]]
    k = int(np.argmax(d)) + 1
    if d[k - 1] > tol: return simplify(p[:k + 1], tol)[:-1] + simplify(p[k:], tol)
    return [p[0], p[-1]]

par = json.load(open(f'data/{M}/parcelas.json'))
print('fincas del Catastro:', len(par), flush=True)
rnd = random.Random(7)
out, stats = [], {}
for ref, area, xy in par:
    if area < 700 or area > 250000: continue
    p = [(xy[k], xy[k + 1]) for k in range(0, len(xy), 2)]
    if len(p) > 2 and p[0] == p[-1]: p = p[:-1]
    if len(p) < 3: continue
    xs = [q[0] for q in p]; zs = [q[1] for q in p]
    if min(xs) < X0 + 10 or max(xs) > X0 + N * T - 10 or min(zs) < Z0 + 10 or max(zs) > Z0 + N * T - 10: continue
    per = sum(math.dist(p[i], p[i - 1]) for i in range(len(p)))
    comp = 4 * math.pi * area / per ** 2
    if comp < 0.07: continue  # caminos, cunetas, arroyos: tiras largas
    c = cen(p)
    vd = min(math.hypot(c[0] - v[0], c[1] - v[1]) for v in villages)
    if vd < 130: continue
    # ¿casas dentro?
    gx, gz = int(c[0] // 100), int(c[1] // 100); bad = False
    for a_ in range(gx - 3, gx + 4):
        for b_ in range(gz - 3, gz + 4):
            for h in hgrid.get((a_, b_), []):
                if min(xs) <= h[0] <= max(xs) and min(zs) <= h[1] <= max(zs) and inpoly(h[0], h[1], p): bad = True; break
            if bad: break
        if bad: break
    if bad: continue
    # píxeles de dentro (con 2 m de margen a la linde)
    ix0, ix1 = int((min(xs) - X0) / PX), int((max(xs) - X0) / PX) + 1
    iz0, iz1 = int((min(zs) - Z0) / PX), int((max(zs) - Z0) / PX) + 1
    w, h = ix1 - ix0 + 1, iz1 - iz0 + 1
    mk = Image.new('L', (w, h), 0); ImageDraw.Draw(mk).polygon([((x - X0) / PX - ix0, (z - Z0) / PX - iz0) for x, z in p], fill=255)
    mk = np.asarray(mk.filter(ImageFilter.MinFilter(3))) > 0
    if mk.sum() < 40: continue
    sl = (slice(iz0, iz0 + h), slice(ix0, ix0 + w))
    v = V[sl][mk].mean(); tex = TEX[sl][mk].mean(); dark = DARK[sl][mk].mean(); exg = EXG[sl][mk].mean(); warm = WARM[sl][mk].mean()
    su = SU[sl][mk].mean(0); tierra, hierba, monte = su; bosque = max(0, 1 - su.sum())
    vstd = V[sl][mk].std()
    kt = TREF[min(NB - 1, int((c[1] - Z0) / 1000)), min(NB - 1, int((c[0] - X0) / 1000))] / TREF0
    ok = dark < 0.1 and tex < 0.042 * kt and monte + bosque < 0.4 and vstd < 0.085 * max(1, kt * 0.9)
    if not ok: continue
    # cultivo
    green = exg > 0.035 and hierba > tierra
    r = rnd.random()
    if area < 3000 and vd < 600: crop, st = ('patata', 0.8) if r < 0.7 else ('alfalfa', 0.9)
    elif green: crop, st = ('prado', 1) if r < 0.35 else ('centeno', 0.5) if r < 0.6 else ('trigo', 0.5) if r < 0.75 else ('alfalfa', 0.9) if r < 0.9 else ('cebada', 0.55)
    elif v > 0.5 and warm > 0.06: crop, st = ('trigo', 1) if r < 0.35 else ('cebada', 1) if r < 0.55 else ('rastrojo', 1) if r < 0.8 else ('centeno', 1)
    else: crop, st = ('centeno', 1) if r < 0.4 else ('centeno', 0.85) if r < 0.55 else ('barbecho', 1) if r < 0.8 else ('rastrojo', 1)
    stats[crop] = stats.get(crop, 0) + area
    q = simplify(p + [p[0]], 0.8)[:-1]
    if len(q) < 3: q = p
    flat = []
    for x, z in q: flat += [round(x, 1), round(z, 1)]
    out.append({'r': ref[-8:], 'a': round(area), 'p': flat, 'c': CODES.index(crop), 's': st})
json.dump(out, open(D + 'campos.json', 'w'), separators=(',', ':'))
print('campos:', len(out), os.path.getsize(D + 'campos.json') // 1024, 'KB ·', {k: f'{v / 10000:.0f} ha' for k, v in sorted(stats.items(), key=lambda kv: -kv[1])})
if VER:  # comprobación: ortofoto con los campos pintados
    img = Image.fromarray(ortho).resize((N * S // 4,) * 2, Image.BILINEAR); dr = ImageDraw.Draw(img)
    col = {'centeno': (255, 210, 80), 'trigo': (255, 160, 0), 'cebada': (255, 255, 140), 'patata': (120, 60, 200), 'alfalfa': (60, 255, 60), 'rastrojo': (200, 140, 90), 'barbecho': (150, 90, 50), 'prado': (40, 160, 255)}
    for f in out:
        pts = [((f['p'][k] - X0) / PX / 4, (f['p'][k + 1] - Z0) / PX / 4) for k in range(0, len(f['p']), 2)]
        dr.polygon(pts, outline=col[CODES[f['c']]])
    img.save(VER + '/campos_ver.jpg', quality=85)
