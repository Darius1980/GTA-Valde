"""Zonas del suelo de la base nueva (nuevo/) sacadas de la ortofoto: tierra, hierba, monte, bosque y agua,
y la vegetación que se levanta encima (árboles en el bosque, matas y algún árbol suelto en el monte).
- Tierra/hierba/monte/bosque: el mapa que ya hace tools/landcover.py (suelo_full.jpg y suelo_center.jpg).
- Agua: píxeles oscuros y azulados de la ortofoto en manchas grandes (embalse, charcas).
- Nada de vegetación sobre calles y caminos de OSM ni dentro de las casas del Catastro.
Salida en public/nuevo/datos: zonas.jpg, zonas_centro.jpg, agua.png y vegetacion.bin
(registros de 6 bytes: x y z en decímetros int16, tamaño uint8 en décimas de m, tipo uint8: 0 roble, 1 pino, 2 mata).
Uso: python tools/nuevo_zonas.py (después de tools/nuevo_datos.py)"""
import json, os, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC = "public/world/valde"; OUT = "public/nuevo/datos"
w = json.load(open(os.path.join(SRC, "world.json"))); HALF = w["half"]
rng = np.random.default_rng(7)
shutil.copy(os.path.join(SRC, "suelo_full.jpg"), os.path.join(OUT, "zonas.jpg"))
shutil.copy(os.path.join(SRC, "suelo_center.jpg"), os.path.join(OUT, "zonas_centro.jpg"))

# --- agua (1 px = 3,5 m)
N = 1024
o = np.asarray(Image.open(os.path.join(SRC, "ortho.jpg")).convert("RGB").resize((N, N), Image.BILINEAR), np.float32) / 255
R, G, B = o[..., 0], o[..., 1], o[..., 2]; V = (R + G + B) / 3
m = ((B - G > 0.012) & (B - R > 0.035) & (V < 0.26)).astype(np.uint8) * 255
mi = Image.fromarray(m).filter(ImageFilter.GaussianBlur(3))
agua = (np.asarray(mi) > 150).astype(np.uint8) * 255         # solo manchas grandes
agua = np.asarray(Image.fromarray(agua).filter(ImageFilter.GaussianBlur(1.2)))
Image.fromarray(agua).save(os.path.join(OUT, "agua.png"))
print("agua:", round((agua > 127).mean() * 100, 1), "% del mapa")

# --- máscara de sitios libres (1 px = 1 m): fuera de calles y casas
M = int(2 * HALF)
libre = Image.new("L", (M, M), 255); d = ImageDraw.Draw(libre)
px = lambda x, z: (x + HALF, z + HALF)
for r in w["roads"]:
    d.line([px(*p) for p in r["p"]], fill=0, width=max(2, int(round(r["w"] + 2))))
for b in w["buildings"]:
    d.polygon([px(*p) for p in b["p"]], fill=0, outline=0)
libre = np.asarray(libre.filter(ImageFilter.MinFilter(3))) > 127

# --- pesos de cada zona en cualquier punto (de la foto de 3,6 km, con la del casco encima)
def pesos(f, b, n):
    a = np.asarray(Image.open(os.path.join(SRC, f)).convert("RGB").resize((n, n), Image.BILINEAR), np.float32) / 255
    return a, b
zf, bf = pesos("suelo_full.jpg", w["ortho"]["full"]["bounds"], 2048)
zc, bc = pesos("suelo_center.jpg", w["ortho"]["center"]["bounds"], 1200)
bos = 1 - zf.sum(-1).clip(0, 1)
# bosque grande y cerrado (pinares de repoblación) frente a robles sueltos: bosque medio a ~40 m
bos40 = np.asarray(Image.fromarray((bos * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(12)), np.float32) / 255
# verdor medio a ~15 m: los pinares son verde oscuro apagado; las alisedas y fresnedas del río, verde vivo
S_ = R + G + B + 1e-4; exg = (2 * G - R - B) / S_
exg15 = np.asarray(Image.fromarray(((exg + 0.3) * 400).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)).resize((2048, 2048), Image.BILINEAR), np.float32) / 400 - 0.3
aguaF = np.asarray(Image.fromarray(agua).resize((2048, 2048), Image.BILINEAR), np.float32) / 255
def zona(x, z):
    """(tierra, hierba, monte, bosque, bosque40, agua, verdor) en arrays de puntos"""
    u = ((x - bf[0]) / (bf[2] - bf[0]) * 2047).round().astype(int).clip(0, 2047)
    v = ((z - bf[3]) / (bf[1] - bf[3]) * 2047).round().astype(int).clip(0, 2047)
    # fila 0 = arriba = norte (z = -HALF)
    t = zf[v, u].copy(); bb = bos[v, u].copy()
    # el casco con su propia foto
    inC = (x > bc[0]) & (x < bc[2]) & (z > bc[3]) & (z < bc[1])
    uc = ((x[inC] - bc[0]) / (bc[2] - bc[0]) * 1199).astype(int).clip(0, 1199)
    vc = ((z[inC] - bc[3]) / (bc[1] - bc[3]) * 1199).astype(int).clip(0, 1199)
    t[inC] = zc[vc, uc]; bb[inC] = 1 - zc[vc, uc].sum(-1).clip(0, 1)
    return t[:, 0], t[:, 1], t[:, 2], bb, bos40[v, u], aguaF[v, u], exg15[v, u]

# --- puntos candidatos en rejilla de 2,5 m con un poco de desorden
S = 2.5
g = np.arange(-HALF + S / 2, HALF, S)
X, Z = np.meshgrid(g, g); X = (X + rng.uniform(-1, 1, X.shape) * S * 0.45).ravel(); Z = (Z + rng.uniform(-1, 1, Z.shape) * S * 0.45).ravel()
ti, hi, mo, bo, b40, ag, ex = zona(X, Z)
ok = libre[(Z + HALF).astype(int).clip(0, M - 1), (X + HALF).astype(int).clip(0, M - 1)] & (ag < 0.3) & (np.abs(X) < HALF - 10) & (np.abs(Z) < HALF - 10)
r = rng.random(X.size)
# árboles: casi uno cada 3,5 m en bosque cerrado; alguno suelto en el monte y en los prados
p_arbol = 0.5 * np.clip((bo - 0.25) / 0.6, 0, 1) ** 1.3 + 0.025 * mo + 0.004 * hi
arbol = ok & (r < p_arbol)
pino = arbol & (b40 > 0.45) & (ex < 0.05) & (rng.random(X.size) < 0.85)
# matas (escobas, brezo, piornos) en el monte
r2 = rng.random(X.size)
mata = ok & ~arbol & (r2 < 0.28 * np.clip((mo - 0.2) / 0.6, 0, 1))
tipo = np.where(pino, 1, 0)
tam_arbol = np.where(pino, rng.uniform(9, 15, X.size), rng.uniform(4.5, 9, X.size))
tam_mata = rng.uniform(0.6, 1.6, X.size)
sel = arbol | mata
rec = np.zeros(sel.sum(), dtype=[("x", "<i2"), ("z", "<i2"), ("t", "u1"), ("k", "u1")])
rec["x"] = np.round(X[sel] * 10); rec["z"] = np.round(Z[sel] * 10)
rec["t"] = np.round(np.where(arbol, tam_arbol, tam_mata)[sel] * 10).clip(1, 255)
rec["k"] = np.where(arbol, tipo, 2)[sel]
rec.tofile(os.path.join(OUT, "vegetacion.bin"))
print("robles", int((arbol & ~pino).sum()), "pinos", int(pino.sum()), "matas", int(mata.sum()))
