"""Busca una pista de avionetas junto a cada pueblo de alrededor (el sitio más llano, sin casas, carreteras ni agua)
con el terreno lejano (rejilla de 40 m) y la guarda en public/world/<mapa>/aerodromos.json."""
import json, math, sys
m = sys.argv[1] if len(sys.argv) > 1 else 'valde'
O = json.load(open(f'public/world/{m}/outer.json')); T = json.load(open(f'public/world/{m}/terrain_outer.json'))
n, cell, (ox, oz) = O['terrain']['n'], O['terrain']['cell'], O['terrain']['origin']
H = [v * T['scale'] for v in T['h']]
def hgt(x, z):
    fx, fz = (x - ox) / cell, (z - oz) / cell; i, j = min(n - 2, max(0, int(fx))), min(n - 2, max(0, int(fz))); u, v = fx - i, fz - j
    a, b, c, d = H[j*n+i], H[j*n+i+1], H[(j+1)*n+i], H[(j+1)*n+i+1]
    return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
G = {}
def add(x, z, k): G.setdefault((int(x // 20), int(z // 20)), []).append((x, z, k))
def line(P, k, step):
    for a, c in zip(P, P[1:]):
        L = math.dist(a, c); s = max(1, int(L / step))
        for t in range(s + 1): add(a[0] + (c[0]-a[0])*t/s, a[1] + (c[1]-a[1])*t/s, k)
for g in O['groups']:
    for b in g['b']:
        for p in b['p']: add(p[0], p[1], 'b')
for r in O['roads']:
    if r['k'] != 'track': line(r['p'], 'r', 5)
for r in O['water']['rivers']: line(r['p'] if isinstance(r, dict) else r, 'w', 10)
for w in O['water']['polys']: line(w['p'] + w['p'][:1], 'w', 10)
def clear(x, z, rb, rr):
    for i in range(int((x - 60)//20), int((x + 60)//20) + 1):
        for j in range(int((z - 60)//20), int((z + 60)//20) + 1):
            for px, pz, k in G.get((i, j), ()):
                d = math.hypot(px - x, pz - z)
                if (k == 'b' and d < rb) or (k in 'rw' and d < rr): return False
    return True
L, HW, out = 420, 12, []
for pl in O['places']:
    if pl['kind'] not in ('village', 'town'): continue
    cx, cz = pl['c']; best = None
    for R in range(500, 1500, 50):
        for deg in range(0, 360, 10):
            a = math.radians(deg); mx, mz = cx + R*math.cos(a), cz + R*math.sin(a)
            if max(abs(mx), abs(mz)) > 9500 or max(abs(mx), abs(mz)) < 2200: continue
            for hd in range(0, 180, 15):
                ux, uz = math.cos(math.radians(hd)), math.sin(math.radians(hd))
                ax, az, bx, bz = mx - ux*L/2, mz - uz*L/2, mx + ux*L/2, mz + uz*L/2
                ha, hb = hgt(ax, az), hgt(bx, bz)
                if abs(hb - ha) / L > 0.03: continue
                dev = 0
                for t in range(0, 22):
                    s = t / 21; x, z = ax + (bx-ax)*s, az + (bz-az)*s; base = ha + (hb-ha)*s
                    for o in (-HW - 40, 0, HW + 40): dev = max(dev, abs(hgt(x - uz*o, z + ux*o) - base))
                score = dev + R * 0.003
                if best and score >= best[0]: continue
                if not all(clear(ax + (bx-ax)*t/14, az + (bz-az)*t/14, 60, HW + 45) for t in range(15)): continue
                best = (score, dev, R, [round(ax, 1), round(az, 1)], [round(bx, 1), round(bz, 1)])
    print(pl['name'], best and [round(best[1], 1), best[2]])
    if best and best[1] < 6: out.append({'name': pl['name'], 'a': best[3], 'b': best[4], 'w': 2 * HW})
json.dump(out, open(f'public/world/{m}/aerodromos.json', 'w'), ensure_ascii=False, separators=(',', ':'))
