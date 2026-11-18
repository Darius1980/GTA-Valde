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
o = json.load(open(f'{OUT}/outer.json')); ot = o['terrain']; oh = json.load(open(f'{OUT}/terrain_outer.json'))
IH = [v * th['scale'] for v in th['h']]; OH = [v * oh['scale'] for v in oh['h']]
E = -w['origin'][0]; HALF = o['half'] - 60
def bil(h, n, cell, ox, oz, x, z):
    fx = min(max((x - ox) / cell, 0), n - 1.0001); fz = min(max((z - oz) / cell, 0), n - 1.0001)
    i, j = int(fx), int(fz); u, v = fx - i, fz - j
    return (h[j*n+i]*(1-u) + h[j*n+i+1]*u)*(1-v) + (h[(j+1)*n+i]*(1-u) + h[(j+1)*n+i+1]*u)*v
def ground(x, z):
    hi = bil(IH, w['n'], w['cell'], w['origin'][0], w['origin'][1], x, z)
    ho = bil(OH, ot['n'], ot['cell'], ot['origin'][0], ot['origin'][1], x, z)
    mm = max(abs(x), abs(z))
    if mm <= E - 150: return hi
    if mm >= E: return ho
    t = (mm - (E - 150)) / 150; k = t * t * (3 - 2 * t); return hi + (ho - hi) * k

d = json.load(open(f'{D}/outer/rail.json')); els = d['elements']
nodes = {e['id']: e for e in els if e['type'] == 'node'}
ways = [e for e in els if e['type'] == 'way' and e['tags'].get('railway') == 'rail']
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
    keep = [i for i, (x, z) in enumerate(S) if abs(x) < HALF and abs(z) < HALF]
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
for t in tracks: print(t['name'][:40], len(t['p']), 'pendiente max %', t['gmax'], 'puente', t['f'].count('b') * 10, 'm túnel', t['f'].count('t') * 10, 'm')
json.dump({'tracks': tracks}, open(f'{OUT}/rail.json', 'w'), separators=(',', ':'))
