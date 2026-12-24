"""(3.3.64, Darío: «parcelar todos los campos de los alrededores de los pueblos y poder adquirirlos, cualquiera»)
Todas las fincas del Catastro de alrededor de los pueblos (data/<mapa>/parcelas*.json, tools/fetch_parcelas.py) que no
son ya campos de cultivo (campos.json): montes con encinas, prados, eriales, huertos... Se pueden comprar en el juego
(src/parcelas.js + granja.js) y sus árboles pasan a ser tuyos.
Se quitan las que tienen casas dentro, las tiras (caminos, arroyos, cunetas) y las enormes.
Sale public/world/<mapa>/parcelas/t_<i>_<j>.json por kilómetro (i = x // 1000, j = z // 1000, por el centro de la
finca): [[id, m², x0, z0, dx, dz, ...]] en medios metros (enteros; el primer punto absoluto y los demás relativos al
anterior), e index.json con las teselas que hay.
uso: python3 tools/build_parcelas.py valde"""
import sys, json, math, os, glob

M = sys.argv[1] if len(sys.argv) > 1 else 'valde'
D = f'public/world/{M}/'
OUT = D + 'parcelas/'
O = json.load(open(D + 'outer.json')); W = json.load(open(D + 'world.json'))
campos = {}  # (las referencias de campos.json son solo los 8 últimos caracteres: se repiten en otros municipios; cuenta también dónde está)
for f in json.load(open(D + 'campos.json')): campos.setdefault(f['r'], []).append((sum(f['p'][0::2]) / (len(f['p']) // 2), sum(f['p'][1::2]) / (len(f['p']) // 2)))
cen = lambda p: (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
houses = [cen(b['p']) for b in W['buildings']] + [cen(b['p']) for g in O['groups'] for b in g.get('b', [])]
for fn in glob.glob(D + 'outer_t/*.json'): houses += [cen(b['p']) for b in json.load(open(fn)).get('b', [])]  # las casas del mapa grande (más allá de 22 km)
hgrid = {}
for x, z in houses: hgrid.setdefault((int(x // 100), int(z // 100)), []).append((x, z))

def inpoly(x, z, p):
    c = False; j = len(p) - 1
    for i in range(len(p)):
        xi, zi = p[i]; xj, zj = p[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi: c = not c
        j = i
    return c
def simplify(p, tol):  # Douglas-Peucker
    if len(p) < 4: return p
    (ax, az), (bx, bz) = p[0], p[-1]; L = math.hypot(bx - ax, bz - az) or 1e-9
    d = [abs((bx - ax) * (q[1] - az) - (bz - az) * (q[0] - ax)) / L for q in p[1:-1]]
    k = max(range(len(d)), key=d.__getitem__) + 1
    if d[k - 1] > tol: return simplify(p[:k + 1], tol)[:-1] + simplify(p[k:], tol)
    return [p[0], p[-1]]

files = sorted(glob.glob(f'data/{M}/parcelas*.json'))
seen, tiles, n, why = set(), {}, 0, {}
for fn in files:
    for ref, area, xy in json.load(open(fn)):
        if ref in seen: continue
        seen.add(ref)
        # (3.3.70, Darío: «los caminos no pueden ser parcelables») en el Catastro de rústica, las parcelas 9000 y más de cada
        # polígono son dominio público: caminos, arroyos, cañadas, carreteras
        if len(ref) == 14 and ref[5].isalpha() and ref[9:].isdigit() and int(ref[9:]) >= 9000: why['camino'] = why.get('camino', 0) + 1; continue
        if area < 600 or area > 600000: why['tamaño'] = why.get('tamaño', 0) + 1; continue
        p = [(xy[k], xy[k + 1]) for k in range(0, len(xy), 2)]
        if ref[-8:] in campos:
            c0 = cen(p)
            if any(math.hypot(c0[0] - a_, c0[1] - b_) < 60 for a_, b_ in campos[ref[-8:]]): why['campo'] = why.get('campo', 0) + 1; continue
        if len(p) > 2 and p[0] == p[-1]: p = p[:-1]
        if len(p) < 3: continue
        per = sum(math.dist(p[i], p[i - 1]) for i in range(len(p)))
        if 4 * math.pi * area / per ** 2 < 0.07: why['tira'] = why.get('tira', 0) + 1; continue
        xs = [q[0] for q in p]; zs = [q[1] for q in p]; c = cen(p)
        gx, gz = int(c[0] // 100), int(c[1] // 100); r = int((max(max(xs) - min(xs), max(zs) - min(zs)) / 2) // 100) + 2; bad = False
        for a_ in range(gx - r, gx + r + 1):
            for b_ in range(gz - r, gz + r + 1):
                for h in hgrid.get((a_, b_), []):
                    if min(xs) <= h[0] <= max(xs) and min(zs) <= h[1] <= max(zs) and inpoly(h[0], h[1], p): bad = True; break
                if bad: break
            if bad: break
        if bad: why['casas'] = why.get('casas', 0) + 1; continue
        q = simplify(p + [p[0]], 0.8)[:-1]
        if len(q) < 3: q = p
        Q = [(round(x * 2), round(z * 2)) for x, z in q]
        flat = [Q[0][0], Q[0][1]]
        for k in range(1, len(Q)): flat += [Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]]
        key = f'{int(c[0] // 1000)}_{int(c[1] // 1000)}'
        tiles.setdefault(key, []).append(['p' + ref[-10:], round(area)] + flat); n += 1
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + 't_*.json'): os.remove(f)
for k, v in tiles.items(): json.dump(v, open(OUT + f't_{k}.json', 'w'), separators=(',', ':'))
json.dump(sorted(tiles), open(OUT + 'index.json', 'w'), separators=(',', ':'))
size = sum(os.path.getsize(f) for f in glob.glob(OUT + '*.json'))
print(f'{len(files)} ficheros, {len(seen)} fincas del Catastro → {n} parcelas en {len(tiles)} teselas, {size // 1024} KB · fuera:', why)
