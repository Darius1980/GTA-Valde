"""Terreno de la base nueva (nuevo/): sobre el relieve real del IGN (relieve.bin de tools/nuevo_datos.py) pone
1) ruido de varias capas (fBm, de 256 m a 8 m) para el detalle que el MDT de 5 m suavizado no tiene, más fuerte en las laderas;
2) erosión hidráulica con gotas de lluvia que bajan por el relieve de verdad y abren regueros y vaguadas;
3) el embalse: vaso excavado bajo el nivel del agua (sacado de la ortofoto: agua.png) con orillas en pendiente.
Ni el ruido ni la erosión tocan el pueblo, las calles y caminos ni el agua. Sale relieve.bin (otra vez) y agua.json.
Uso: python tools/nuevo_datos.py && python tools/nuevo_zonas.py && python tools/nuevo_terreno.py"""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
OUT = "public/nuevo/datos"; SRC = "public/world/valde"
meta = json.load(open(os.path.join(OUT, "relieve.json")))
n, c, o = meta["n"], meta["celda"], meta["origen"]
H = np.fromfile(os.path.join(OUT, "relieve.bin"), "<u2").reshape(n, n).astype(np.float64) / 100 + meta["min"]
H0 = H.copy(); rng = np.random.default_rng(3)
w = json.load(open(os.path.join(SRC, "world.json")))
cel = lambda x, z: ((x - o) / c, (z - o) / c)  # (col, fila) en la rejilla

# --- dónde se puede tocar el suelo: lejos de casas, calles y agua
im = Image.new("L", (n, n), 0); d = ImageDraw.Draw(im)
for b in w["buildings"]: d.polygon([cel(*p) for p in b["p"]], fill=255)
casas = np.asarray(im) > 0
im = Image.new("L", (n, n), 0); d = ImageDraw.Draw(im)
for r in w["roads"]: d.line([cel(*p) for p in r["p"]], fill=255, width=max(1, int(round((r["w"] + 4) / c))))
calles = np.asarray(im) > 0
agua = np.asarray(Image.open(os.path.join(OUT, "agua.png")).resize((n, n), Image.BILINEAR), np.float64) / 255 > 0.5
dc = nd.distance_transform_edt(~casas) * c; dr = nd.distance_transform_edt(~calles) * c; da = nd.distance_transform_edt(~agua) * c
libre = np.clip((dc - 25) / 40, 0, 1) * np.clip((dr - 2) / 14, 0, 1) * np.clip((da - 4) / 12, 0, 1)
libre = nd.gaussian_filter(libre, 1.5)

# --- 1) ruido fBm: capas de ruido suave de 256 m a 8 m
def capa(lado_m, amp):
    k = max(2, int(round(n * c / lado_m)) + 3)
    g = rng.standard_normal((k, k))
    return nd.zoom(g, n / (k - 3), order=3, mode="grid-wrap")[:n, :n] * amp
ruido = sum(capa(l, a) for l, a in [(256, 0.9), (128, 0.55), (64, 0.32), (32, 0.18), (16, 0.1), (8, 0.05)])
gy, gx = np.gradient(H, c); pend = np.hypot(gx, gy)
ruido *= (0.45 + np.clip(pend / 0.25, 0, 1.2))  # más relieve menudo en las laderas que en los llanos
H = H + ruido * libre

# --- 2) erosión hidráulica (gotas, en lotes vectorizados)
def erosion(H, gotas=240000, lote=6000, pasos=60):
    INER, KCAP, MINCAP, KDEP, KERO, EVAP, G = 0.3, 4.0, 0.01, 0.2, 0.08, 0.04, 9.8
    for _ in range(gotas // lote):
        Hf = H.ravel()
        x = rng.uniform(1, n - 2, lote); y = rng.uniform(1, n - 2, lote)
        dx = np.zeros(lote); dy = np.zeros(lote); vel = np.ones(lote); agua_ = np.ones(lote); sed = np.zeros(lote); viva = np.ones(lote, bool)
        def alt(x, y):
            i = np.clip(x.astype(int), 0, n - 2); j = np.clip(y.astype(int), 0, n - 2); u = x - i; v = y - j
            a, b, cc, dd = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
            h = a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + dd * u * v
            gx_ = (b - a) * (1 - v) + (dd - cc) * v; gy_ = (cc - a) * (1 - u) + (dd - b) * u
            return h, gx_, gy_, i, j, u, v
        for _ in range(pasos):
            h, gx_, gy_, i, j, u, v = alt(x, y)
            dx = dx * INER - gx_ * (1 - INER); dy = dy * INER - gy_ * (1 - INER)
            L = np.hypot(dx, dy); viva &= L > 1e-6; L[L < 1e-6] = 1; dx /= L; dy /= L
            nx_, ny_ = x + dx, y + dy
            viva &= (nx_ > 1) & (nx_ < n - 2) & (ny_ > 1) & (ny_ < n - 2)
            nx_ = np.clip(nx_, 1, n - 2.001); ny_ = np.clip(ny_, 1, n - 2.001)
            h2 = alt(nx_, ny_)[0]; dh = h2 - h
            cap = np.maximum(-dh * vel * agua_ * KCAP, MINCAP)
            dep = np.where(dh > 0, np.minimum(dh, sed), np.where(sed > cap, (sed - cap) * KDEP, 0))
            ero = np.where((dh <= 0) & (sed <= cap), np.minimum((cap - sed) * KERO, -dh), 0)
            k0 = j * n + i
            ero = ero * libre.ravel()[k0]                     # sin erosión en el pueblo, calles y agua
            cambio = np.clip(dep - ero, -0.05, 0.05) * viva; sed = sed - cambio
            for kk, wgt in ((k0, (1 - u) * (1 - v)), (k0 + 1, u * (1 - v)), (k0 + n, (1 - u) * v), (k0 + n + 1, u * v)):
                Hf += np.bincount(kk, weights=cambio * wgt, minlength=n * n)
            H = Hf.reshape(n, n)
            vel = np.minimum(3, np.sqrt(np.maximum(0, vel * vel - dh * G * 0.25))); agua_ *= (1 - EVAP); x, y = nx_, ny_
            if not viva.any(): break
    return H
H = erosion(H)

# --- 3) embalse: nivel del agua y vaso excavado
info = {"nivel": None}
lab, nl = nd.label(agua)
if nl:
    grande = np.isin(lab, [k + 1 for k, s in enumerate(nd.sum(agua, lab, range(1, nl + 1))) if s * c * c > 20000])  # charcas > 2 ha
    if grande.any():
        dentro = nd.binary_erosion(grande, iterations=3)
        nivel = float(np.percentile(H0[dentro if dentro.any() else grande], 50))
        dist = nd.distance_transform_edt(grande) * c                    # m hasta la orilla, por dentro
        fondo = nivel - np.minimum(16, 0.4 + dist * 0.16)
        Hc = np.where(grande, np.minimum(H, fondo), H)
        # orilla: lo de fuera que quede por debajo del agua sube un poco para no inundar; la pendiente se suaviza
        fuera = nd.distance_transform_edt(~grande) * c
        Hc = np.where(~grande & (fuera < 12) & (Hc < nivel + 0.25), np.maximum(Hc, nivel + 0.25 * np.clip(fuera / 12, 0, 1)), Hc)
        borde = (fuera < 16) | (grande & (dist < 16))
        Hs = nd.gaussian_filter(Hc, 1.2); H = np.where(borde, Hs, Hc)
        js, is_ = np.where(nd.binary_dilation(grande, iterations=4))
        info = {"nivel": round(nivel, 2), "caja": [round(o + is_.min() * c, 1), round(o + js.min() * c, 1), round(o + is_.max() * c, 1), round(o + js.max() * c, 1)],
                "ha": round(float(grande.sum() * c * c / 1e4), 1)}
json.dump(info, open(os.path.join(OUT, "agua.json"), "w"))

dif = H - H0
print("ruido+erosión: cambio medio", round(float(np.abs(dif[libre > 0.5]).mean()), 2), "m, máx", round(float(np.abs(dif[libre > 0.5]).max()), 2), "m; embalse", info)
lo = float(np.floor(H.min()))
np.clip(np.round((H - lo) * 100), 0, 65535).astype("<u2").tofile(os.path.join(OUT, "relieve.bin"))
meta["min"] = lo; meta["proceso"] = "fBm 256-8 m + erosión hidráulica 240k gotas + embalse"
json.dump(meta, open(os.path.join(OUT, "relieve.json"), "w"))
