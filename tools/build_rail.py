"""Línea de alta velocidad (y otras vías) del entorno: data/<mapa>/outer/rail.json (OSM) →
public/world/<mapa>/rail.json con cada vía como una polilínea cada 10 m con su altura de carril
(perfil suavizado del terreno; recta entre estribos en puentes y viaductos y entre bocas en los túneles)."""
import json, math, os, sys
from pyproj import Transformer
m = sys.argv[1] if len(sys.argv) > 1 else 'valde'
D = f'data/{m}'; OUT = f'public/world/{m}'
meta = json.load(open(f'{D}/meta.json')); cx, cy = meta['utm']
T = Transformer.from_crs(4326, 25830, always_xy=True)
def loc(lat, lon): e, n = T.transform(lon, lat); return (e - cx, -(n - cy))
w = json.load(open(f'{OUT}/world.json'))['terrain']; th = json.load(open(f'{OUT}/terrain.json'))
o = json.load(open(f'{OUT}/outer.json')); ot = o['terrain']
IH = [v * th['scale'] for v in th['h']]
if ot.get('bin'):  # (3.3) relieve lejano en binario (int16 dm, filas en diferencias)
    import gzip, numpy as np
    ONX, ONZ = ot['nx'], ot['nz']
    q = np.frombuffer(gzip.open(f"{OUT}/{ot['bin']}").read(), '<i2').reshape(ONZ, ONX).astype(np.int32)
    OH = (np.cumsum(q, 0) * ot['scale']).ravel().tolist()
else:
    oh = json.load(open(f'{OUT}/terrain_outer.json')); OH = [v * oh['scale'] for v in oh['h']]; ONX = ONZ = ot['n']
E = -w['origin'][0]; HALF = o['half'] - 60
BOX = o.get('box') or [-o['half'], o['half'], -o['half'], o['half']]
def inbox(x, z, pad=60): return BOX[0] + pad < x < BOX[1] - pad and BOX[2] + pad < z < BOX[3] - pad
def bil(h, n, cell, ox, oz, x, z, nz=None):
    fx = min(max((x - ox) / cell, 0), n - 1.0001); fz = min(max((z - oz) / cell, 0), (nz or n) - 1.0001)
    i, j = int(fx), int(fz); u, v = fx - i, fz - j
    return (h[j*n+i]*(1-u) + h[j*n+i+1]*u)*(1-v) + (h[(j+1)*n+i]*(1-u) + h[(j+1)*n+i+1]*u)*v
def ground(x, z):
    hi = bil(IH, w['n'], w['cell'], w['origin'][0], w['origin'][1], x, z)
    ho = bil(OH, ONX, ot['cell'], ot['origin'][0], ot['origin'][1], x, z, ONZ)
    mm = max(abs(x), abs(z))
    if mm <= E - 150: return hi
    if mm >= E: return ho
    t = (mm - (E - 150)) / 150; k = t * t * (3 - 2 * t); return hi + (ho - hi) * k

d = json.load(open(f'{D}/outer/rail.json')); els = d['elements']
nodes = {e['id']: e for e in els if e['type'] == 'node'}
ways = [e for e in els if e['type'] == 'way' and e['tags'].get('railway') == 'rail'
        and e['tags'].get('service') not in ('siding', 'crossover', 'yard', 'spur')]  # (3.1.11) los apartaderos sueltos de OSM, no: cada estación lleva su vía de cruce
# encadenar las vías por sus nodos extremos (cada vía de la doble es una cadena)
by_end = {}
for wy in ways: by_end.setdefault(wy['nodes'][0], []).append(wy); by_end.setdefault(wy['nodes'][-1], []).append(wy)
used = set(); chains = []
for wy in ways:
    if wy['id'] in used: continue
    used.add(wy['id']); seq = [(wy, False)]
    for forward in (True, False):  # alargar por un extremo y por el otro
        while True:
            last, rev = seq[-1] if forward else seq[0]
            nid = (last['nodes'][0] if rev else last['nodes'][-1]) if forward else (last['nodes'][-1] if rev else last['nodes'][0])
            nxt = [x for x in by_end.get(nid, []) if x['id'] not in used and x['tags'].get('name') == wy['tags'].get('name')]
            if not nxt: break
            x = nxt[0]; used.add(x['id'])
            if forward: seq.append((x, x['nodes'][-1] == nid))
            else: seq.insert(0, (x, x['nodes'][0] == nid))
    chains.append(seq)
tracks = []
for seq in chains:
    P, F = [], []  # puntos y tipo de tramo (n normal, b puente/viaducto, t túnel)
    for wy, rev in seq:
        ids = wy['nodes'][::-1] if rev else wy['nodes']; t = wy['tags']
        f = 't' if t.get('tunnel') in ('yes', 'building_passage') else 'b' if t.get('bridge') in ('yes', 'viaduct') else 'n'
        pts = [loc(nodes[i]['lat'], nodes[i]['lon']) for i in ids if i in nodes]
        if P: pts = pts[1:]
        for p in pts: P.append(p); F.append(f)
    # remuestreo cada 5 m
    S, SF = [], []
    for i in range(len(P) - 1):
        (ax, az), (bx, bz) = P[i], P[i + 1]; L = math.hypot(bx - ax, bz - az); k = max(1, int(L / 5))
        for s in range(k): S.append((ax + (bx - ax) * s / k, az + (bz - az) * s / k)); SF.append(F[i + 1])
    S.append(P[-1]); SF.append(F[-1])
    keep = [i for i, (x, z) in enumerate(S) if inbox(x, z)]
    if len(keep) < 60: continue
    S = [S[i] for i in range(keep[0], keep[-1] + 1)]; SF = [SF[i] for i in range(keep[0], keep[-1] + 1)]
    G = [ground(x, z) for x, z in S]; Y = G[:]
    i = 0
    while i < len(S):  # puentes y túneles: recta entre sus extremos
        if SF[i] == 'n': i += 1; continue
        j = i
        while j < len(S) and SF[j] == SF[i]: j += 1
        a, b = max(0, i - 1), min(len(S) - 1, j)
        for k in range(a, b + 1): Y[k] = G[a] + (G[b] - G[a]) * (k - a) / max(1, b - a)
        i = j
    # suavizado largo (curvas de acuerdo de una línea de alta velocidad)
    for _ in range(3):
        R = 30; Z = []
        for k in range(len(Y)):
            lo, hi = max(0, k - R), min(len(Y), k + R + 1); Z.append(sum(Y[lo:hi]) / (hi - lo))
        Y = Z
    out = [[round(S[k][0], 1), round(S[k][1], 1), round(Y[k] + 0.6, 2)] for k in range(0, len(S), 2)]
    fl = ''.join(SF[k] for k in range(0, len(S), 2))
    tracks.append({'name': seq[0][0]['tags'].get('name', ''), 'hs': seq[0][0]['tags'].get('highspeed') == 'yes' or 'Alta Velocidad' in seq[0][0]['tags'].get('name', ''), 'p': out, 'f': fl,
                   'gmax': round(max(abs(out[k + 1][2] - out[k][2]) / 10 for k in range(len(out) - 1)) * 100, 2)})
# la convencional (Zamora – Puebla de Sanabria – Galicia) viene en varios trozos con nombres distintos: se une en una sola
# vía cuando los extremos casi se tocan, de NE (Zamora) a O (Puebla de Sanabria)
def join(tracks, hs=False, loose=False):
    while True:
        conv = [t for t in tracks if t['hs'] == hs and (t['name'] or (loose and len(t['p']) < 200))]  # (3.3) luego, los trozos cortos sin nombre (empalmes)
        for a in conv:
            for b in conv:
                if a is b: continue
                for ra in (False, True):
                    for rb in (False, True):
                        pa = a['p'][::-1] if ra else a['p']; pb = b['p'][::-1] if rb else b['p']
                        if math.hypot(pa[-1][0] - pb[0][0], pa[-1][1] - pb[0][1]) < 30:
                            fa = a['f'][::-1] if ra else a['f']; fb = b['f'][::-1] if rb else b['f']
                            print('  une', a['name'][:30], len(a['p']), 'con', b['name'][:30] or '(sin nombre)', len(b['p'])) if os.environ.get('RAILDBG') else None
                            a['p'] = pa + pb; a['f'] = fa + fb; a['gmax'] = max(a['gmax'], b['gmax']); tracks.remove(b); break
                    else: continue
                    break
                else: continue
                break
            else: continue
            break
        else: return
join(tracks); join(tracks, False, True); join(tracks, True)  # (3.3) el AVE también viene en trozos (Olmedo-Zamora-Galicia / -Santiago)
reg = max((t for t in tracks if not t['hs'] and t['name']), key=lambda t: len(t['p']), default=None)
if reg:
    if reg['p'][0][1] < reg['p'][-1][1]: reg['p'].reverse(); reg['f'] = reg['f'][::-1]  # empieza por el lado de Zamora (NE)
    reg['reg'] = True; reg['name'] = 'Línea Zamora - Puebla de Sanabria - A Coruña'
    P = reg['p']; acc = [0.0]
    for k in range(1, len(P)): acc.append(acc[-1] + math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]))
    # estaciones y apeaderos: los edificios de estación de OSM junto a la vía; sin nombre, el del pueblo más cercano
    import glob
    osm = [e for f in (sorted(glob.glob(f'{D}/outer/osm_*.json')) or [f'{D}/outer/osm.json']) for e in json.load(open(f))['elements']]; on = {e['id']: e for e in osm if e['type'] == 'node'}
    places = [p for p in o['places'] if p['kind'] in ('village', 'hamlet', 'town', 'city')]
    st = []
    for e in osm:
        tg = e.get('tags', {})
        if e['type'] != 'way' or tg.get('building') != 'train_station': continue
        ns = [on[i] for i in e['nodes'] if i in on]
        if not ns: continue
        x, z = loc(sum(n['lat'] for n in ns) / len(ns), sum(n['lon'] for n in ns) / len(ns))
        if not inbox(x, z, 300): continue
        k = min(range(len(P)), key=lambda k: (P[k][0] - x) ** 2 + (P[k][1] - z) ** 2); d = math.hypot(P[k][0] - x, P[k][1] - z)
        big = tg.get('name', '').startswith('Estación de')  # (3.3) la de Zamora queda a unos 500 m del principio de la vía (playa de vías)
        if d > (650 if big else 150): continue
        k2 = min(k + 1, len(P) - 1); k1 = max(0, k2 - 1); tx, tz = P[k2][0] - P[k1][0], P[k2][1] - P[k1][1]; l = math.hypot(tx, tz) or 1
        side = 1 if ((x - P[k][0]) * -tz + (z - P[k][1]) * tx) / l > 0 else -1  # +1: a la izquierda del avance (normal (-dz, dx))
        name = tg.get('name', '').replace('Apeadero de ', '').replace('Estación de ', '')
        if not name: name = min(places, key=lambda p: math.hypot(p['c'][0] - x, p['c'][1] - z))['name']
        st.append({'name': name, 's': round(max(acc[k], 160), 1), 'side': side, 'd': d, 'x': round(x), 'z': round(z)})
    st.sort(key=lambda a: (a['d'], -len(a['name'])))
    keep = []
    for a in st:
        if any(abs(a['s'] - b['s']) < 400 or a['name'] == b['name'] for b in keep): continue
        keep.append(a)
    keep.sort(key=lambda a: a['s'])
    for a in keep:  # el andén, al lado del edificio salvo que allí haya otra vía (apartadero): entonces al otro lado
        a.pop('d'); k = min(range(len(P)), key=lambda q: abs(acc[q] - a['s'])); k0, k1 = max(0, k - 1), min(len(P) - 1, k + 1)
        tx, tz = P[k1][0] - P[k0][0], P[k1][1] - P[k0][1]; l = math.hypot(tx, tz) or 1; n = (-tz / l, tx / l)
        for t in tracks:
            if t is reg: continue
            q = min(t['p'], key=lambda q: (q[0] - P[k][0]) ** 2 + (q[1] - P[k][1]) ** 2); lat = (q[0] - P[k][0]) * n[0] + (q[1] - P[k][1]) * n[1]
            if math.hypot(q[0] - P[k][0], q[1] - P[k][1]) < 15 and abs(lat) < 7.5 and lat * a['side'] > 0: a['side'] = -a['side']; break
    reg['stations'] = keep
    print('estaciones', [(a['name'], a['s'], a['side']) for a in keep], 'longitud', round(acc[-1]))
tracks.sort(key=lambda t: (not t['hs'], -len(t['p'])))  # (3.3) las dos vías largas del AVE primero: el juego las toma como la doble vía
tracks = [t for t in tracks if not t['hs'] or len(t['p']) > 600]  # trozos sueltos del AVE (playa de vías de Zamora, el borde) fuera
for t in tracks: print(t['name'][:40], len(t['p']), 'pendiente max %', t['gmax'], 'puente', t['f'].count('b') * 10, 'm túnel', t['f'].count('t') * 10, 'm')
json.dump({'tracks': tracks}, open(f'{OUT}/rail.json', 'w'), separators=(',', ':'))
