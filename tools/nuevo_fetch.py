"""Base nueva (carpeta nuevo/): baja del IGN el MDT con decimales para un mallado fino del terreno.
El de data/valde/mdt.tif viene en metros enteros (escalones de 1 m). Se prueba el MDT de 2 m (LiDAR) y el de 5 m;
se guarda en data/nuevo/mdt02.tif / mdt05.tif solo si trae decimales. Corre en GitHub Actions (nuevo-fetch.yml):
desde el entorno de Claude no se llega al IGN.  Después: python tools/nuevo_datos.py"""
import io, json, os, re, urllib.parse, urllib.request
import numpy as np, tifffile
meta = json.load(open("data/valde/meta.json")); cx, cy = meta["utm"]; H = meta["half"]
x0, x1, y0, y1 = cx - H, cx + H, cy - H, cy + H
os.makedirs("data/nuevo", exist_ok=True)
BASE = "https://servicios.idee.es/wcs-inspire/mdt?"
def get(u):
    req = urllib.request.Request(u, headers={"User-Agent": "gta-valde-nuevo"})
    return urllib.request.urlopen(req, timeout=300).read()
try:
    cap = get(BASE + "SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCapabilities").decode("utf8", "replace")
    ids = sorted(set(re.findall(r"<wcs:CoverageId>([^<]+)<", cap)))
    print("coberturas:", ids)
except Exception as e:
    print("capabilities fail", e); ids = []
cands = [i for i in ids if i.startswith("Elevacion25830")] or ["Elevacion25830_2", "Elevacion25830_5"]
for cov in sorted(cands, key=lambda c: float(re.sub(r"[^0-9.]", "", c.split("_")[-1]) or 99)):
    res = re.sub(r"[^0-9.]", "", cov.split("_")[-1])
    if res not in ("1", "2", "5"): continue
    for fmt in ("image/tiff", "image/x-aaigrid"):
        u = BASE + urllib.parse.urlencode({"SERVICE": "WCS", "VERSION": "2.0.1", "REQUEST": "GetCoverage", "CoverageId": cov,
            "FORMAT": fmt, "SUBSET": [f"x({x0},{x1})", f"y({y0},{y1})"]}, doseq=True)
        try:
            b = get(u)
            if fmt == "image/tiff": a = tifffile.imread(io.BytesIO(b)).astype(np.float32)
            else:
                lines = b.decode().splitlines(); hdr = {l.split()[0].lower(): l.split()[1] for l in lines[:6]}
                a = np.loadtxt(lines[6:], dtype=np.float32)
            dec = not np.allclose(a, np.round(a))
            print(cov, fmt, a.shape, a.dtype, "min", a.min(), "max", a.max(), "decimales" if dec else "enteros")
            if dec:
                out = f"data/nuevo/mdt{int(float(res)):02d}.tif"; tifffile.imwrite(out, a); print("guardado", out); break
        except Exception as e:
            print("fail", cov, fmt, e)
