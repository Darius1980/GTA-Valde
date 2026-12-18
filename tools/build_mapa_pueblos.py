"""(3.3.37) Añade a world/<mapa>/mapa.json lo que hace falta para elegir pueblo ANTES de cargar el mundo:
- villages: [nombre, x, z, tipo] (0 = principal, 1 = villa/ciudad, 2 = pueblo, 3 = aldea), solo los que tienen una calle
  asfaltada a menos de 400 m (igual que Region en el cliente, que es quien luego coloca al jugador)
- spain: la máscara de España en RLE (la de outer.json) y la rejilla donde va (origin, cell, nx, nz), para pintar
  Portugal en gris sin bajar outer.json.
Uso (después de build_outer.py y build_mapa.py): python3 tools/build_mapa_pueblos.py valde"""
import json, os, sys

M = sys.argv[1] if len(sys.argv) > 1 else "valde"
W = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "world", M)
outer = json.load(open(os.path.join(W, "outer.json")))
world = json.load(open(os.path.join(W, "world.json")))
mapa = json.load(open(os.path.join(W, "mapa.json")))
BAD = {"track", "service", "motorway", "motorway_link"}
G = 200
grid = {}
for r in world["roads"] + outer["roads"]:
    if r.get("k") in BAD: continue
    for x, z in r["p"]: grid.setdefault((int(x // G), int(z // G)), []).append((x, z))
def has_road(x, z, R=400):
    gx, gz = int(x // G), int(z // G)
    for a in range(-2, 3):
        for b in range(-2, 3):
            for (px, pz) in grid.get((gx + a, gz + b), ()):
                if (px - x) ** 2 + (pz - z) ** 2 < R * R: return True
    return False
c = world.get("plaza", {}).get("start") or world["spawn"]
vs = [[world["title"], round(c[0]), round(c[1]), 0]]
K = {"town": 1, "city": 1, "village": 2, "hamlet": 3}
for p in outer["places"]:
    k = K.get(p["kind"])
    if k is None or not has_road(*p["c"]): continue
    vs.append([p["name"], round(p["c"][0]), round(p["c"][1]), k])
t = outer["terrain"]
mapa["villages"] = vs
mapa["spain"] = {"rle": outer.get("spain"), "origin": t["origin"], "cell": t["cell"], "nx": t.get("nx") or t["n"], "nz": t.get("nz") or t["n"]}
s = json.dumps(mapa, separators=(",", ":"))
open(os.path.join(W, "mapa.json"), "w").write(s)
print("mapa.json", len(s) // 1024, "KB;", len(vs), "pueblos")
