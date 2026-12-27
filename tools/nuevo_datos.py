"""Datos de la base nueva (carpeta nuevo/): relieve IGN, casas del Catastro, calles de OSM y ortofoto PNOA de Val de Santa María.
Sale de lo que ya genera tools/build_world.py (public/world/valde), pero se copia aparte para que el juego
nuevo no dependa de los cambios del juego de siempre.  Uso: python tools/nuevo_datos.py"""
import json, os, shutil
SRC = "public/world/valde"; OUT = "public/nuevo/datos"
os.makedirs(OUT, exist_ok=True)
w = json.load(open(os.path.join(SRC, "world.json")))
# relieve: el MDT del IGN remuestreado a una rejilla de 4 m (bicúbica), en binario: uint16 en cm sobre la cota mínima,
# filas de norte a sur. Si ya se ha bajado el MDT en decimales (data/nuevo, tools/nuevo_fetch.py) se usa ese.
import numpy as np, tifffile
from PIL import Image
def blur(a, s):
    r = int(s * 3); k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); a = np.pad(a, r, mode="edge")
    a = np.apply_along_axis(lambda v: np.convolve(v, k, "valid"), 0, a)
    return np.apply_along_axis(lambda v: np.convolve(v, k, "valid"), 1, a)
HALF = w["half"]; CELDA = 4; N = int(2 * HALF / CELDA)
fino = [p for p in ("data/nuevo/mdt02.tif", "data/nuevo/mdt05.tif") if os.path.exists(p)]
dem = tifffile.imread(fino[0] if fino else "data/valde/mdt.tif").astype(np.float32)
entero = np.allclose(dem, np.round(dem))
# el MDT del WCS viene en metros enteros: sin suavizar salen escalones de 1 m en las laderas
dem = blur(dem, 1.1 if entero else 0.5).astype(np.float32)
src = 2 * HALF / dem.shape[0]
y0 = float(np.round(dem[dem.shape[0] // 2, dem.shape[1] // 2]))
hm = np.asarray(Image.fromarray(np.ascontiguousarray(dem - y0, dtype=np.float32)).resize((N, N), Image.BICUBIC), dtype=np.float32)
lo = float(np.floor(hm.min()))
q = np.clip(np.round((hm - lo) * 100), 0, 65535).astype("<u2")
q.tofile(os.path.join(OUT, "relieve.bin"))
rel = {"n": N, "celda": CELDA, "origen": -HALF + CELDA / 2, "min": lo, "cota_plaza": y0, "fuente": (fino[0] if fino else "MDT05 enteros") + f" ({src:g} m)"}
json.dump(rel, open(os.path.join(OUT, "relieve.json"), "w"))
# casas: huella (x este, z sur, en metros desde el centro del pueblo), plantas, uso y referencia catastral
casas = [{"p": b["p"], "f": b.get("f") or 1, "u": b.get("use"), "id": b.get("id")} for b in w["buildings"]]
json.dump({"casas": casas, "iglesia": w.get("church"), "salida": w["plaza"]["start"]}, open(os.path.join(OUT, "casas.json"), "w"), separators=(",", ":"))
# calles y carreteras de OpenStreetMap (ya filtradas y ajustadas por build_world): tipo OSM, ancho, firme, eje
calles = [{k: r[k] for k in ("k", "w", "s", "p", "name", "ref", "bridge", "lines") if r.get(k) is not None} for r in w["roads"]]
json.dump(calles, open(os.path.join(OUT, "calles.json"), "w"), separators=(",", ":"))
# ortofotos: la de 3,6 km y la del casco (600 m a 0,25 m/píxel)
for o, name in ((w["ortho"]["full"], "ortofoto.jpg"), (w["ortho"]["center"], "ortofoto_centro.jpg")):
    shutil.copy(os.path.join(SRC, o["file"]), os.path.join(OUT, name))
json.dump({"ortofoto": w["ortho"]["full"]["bounds"], "ortofoto_centro": w["ortho"]["center"]["bounds"], "mitad": w["half"]},
          open(os.path.join(OUT, "mapa.json"), "w"))
print(len(casas), "casas;", len(calles), "calles;", N, "x", N, "alturas a", CELDA, "m;", rel["fuente"])
