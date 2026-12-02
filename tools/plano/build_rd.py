# (2.6) DATA.rd del plano: carreteras, calles y caminos del juego (world.json + outer.json), simplificados a 0,8 m.
# [código (1 carretera, 2 calle, 3 camino, 4 senda), ancho, x0, z0, x1, z1, ...]. Uso: python3 tools/plano/build_rd.py > rd.json
# Al montar el plano: DATA (sacado del artifact publicado) + DATA.rd = esto; head.html + <script>const DATA = …; app.js </script>
import json, math, sys
def dp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1e-9
    i_max, d_max = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dz * (pts[i][0] - a[0]) - dx * (pts[i][1] - a[1])) / L
        if d > d_max: i_max, d_max = i, d
    return dp(pts[:i_max + 1], eps)[:-1] + dp(pts[i_max:], eps) if d_max > eps else [a, b]
MAJ = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}
ST = {'residential', 'living_street', 'unclassified', 'service', 'pedestrian'}
out, seen = [], set()
for f in ['public/world/valde/world.json', 'public/world/valde/outer.json']:
    for r in json.load(open(f))['roads']:
        k = r.get('k'); code = 1 if k in MAJ else 2 if k in ST else 3 if k == 'track' else 4
        p = [[round(x, 1), round(z, 1)] for x, z in r['p']]
        key = (code, tuple(map(tuple, p[:2])), tuple(p[-1]))
        if key in seen: continue
        seen.add(key); p = dp(p, 0.8)
        out.append([code, round(r.get('w', 4), 1)] + [c for q in p for c in q])
json.dump(out, sys.stdout, separators=(',', ':'))
