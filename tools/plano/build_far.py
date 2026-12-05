"""(3.1.19, Darío: «el mapa completo, que aparezcan todos los pueblos») Casas de los pueblos que no van en DATA.b
(outer.json del juego; sobre todo las de más allá de 10,5 km) para el plano de la web: public/plano/casas_lejos.json = [[plantas, x0, z0, x1, z1, ...], ...].
El plano las carga aparte (no van en DATA) y les pone id 'o' y su centro, como a las de cerca: se pueden quitar o retocar.
Uso: python3 tools/plano/build_far.py"""
import json, os
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
o = json.load(open(os.path.join(root, 'public', 'world', 'valde', 'outer.json')))
raw = open(os.path.join(root, 'public', 'plano', 'index.html'), encoding='utf-8').read(); i = raw.index('const DATA = ') + 13
have = {}  # las que ya van en DATA.b (id 'o'), por celdas de 10 m
for b in json.loads(raw[i:raw.index(';\n', i)])['b']:
    if b.get('id') == 'o': have.setdefault((int(b['c'][0] // 10), int(b['c'][1] // 10)), []).append(b['c'])
def known(cx, cz):
    k = (int(cx // 10), int(cz // 10))
    return any(abs(c[0] - cx) < 1.5 and abs(c[1] - cz) < 1.5 for dx in (-1, 0, 1) for dz in (-1, 0, 1) for c in have.get((k[0] + dx, k[1] + dz), []))
out = []
for g in o['groups']:
    for b in g['b']:
        p = b['p']; cx = sum(q[0] for q in p) / len(p); cz = sum(q[1] for q in p) / len(p)
        if known(cx, cz): continue  # esa ya va en DATA.b
        out.append([b.get('f') or 1] + [round(v, 1) for q in p for v in q])
dst = os.path.join(root, 'public', 'plano', 'casas_lejos.json')
json.dump(out, open(dst, 'w'), separators=(',', ':'))
print(dst, len(out), os.path.getsize(dst))
