"""Mapa de suelo sacado de la ortofoto: cuánto hay en cada sitio de tierra, hierba, monte (brezo, escobas, matas) y bosque.
Cada píxel se describe por su brillo, su verdor, lo rojizo, lo moteado (a 2 m) y el brillo y verdor de alrededor (8 m),
y se compara con 10 tipos de suelo sacados por k-medias de la ortofoto del pueblo y etiquetados a mano mirándola.
Sale un JPEG RGB (4:4:4): R tierra, G hierba, B monte; bosque = 255 - R - G - B.
uso: python3 tools/landcover.py valde [carpeta del plano]  (con carpeta, también suelo_vis_*.jpg en los colores del pincel del plano)"""
import sys, json, numpy as np
from PIL import Image, ImageFilter

C = np.array([[0.3903, 0.0344, 0.0167, 0.1131, 0.3828, 0.0331], [0.2902, 0.0371, -0.025, 0.0845, 0.3165, 0.0314], [0.6719, -0.0026, 0.048, 0.1175, 0.5489, 0.0005],
              [0.352, 0.0804, 0.0141, 0.0472, 0.3552, 0.0697], [0.4091, 0.0312, 0.0241, 0.0343, 0.4102, 0.0326], [0.5558, -0.0373, 0.0979, 0.1593, 0.5271, -0.008],
              [0.3027, 0.1403, 0.0009, 0.0386, 0.3104, 0.1176], [0.2254, 0.0152, -0.0644, 0.0469, 0.28, 0.0358], [0.5461, 0.0116, 0.0527, 0.1545, 0.4513, 0.0289],
              [0.3834, -0.0026, 0.0249, 0.1772, 0.4883, 0.0034]])
SD = np.array([0.1204, 0.0487, 0.0401, 0.0539, 0.0834, 0.0356])
# 0 tierra, 1 hierba, 2 monte, 3 bosque
LAB = [2, 2, 0, 1, 1, 0, 1, 3, 0, 0]  # 0 orilla moteada→monte, 1 brezal→monte, 2 claro→tierra, 3/4/6 prados, 5 rojizo→tierra, 7 copas oscuras→bosque, 8 caminos, 9 eras

def blur(x, r):
    lo, hi = float(x.min()), float(x.max())
    i = Image.fromarray(((x - lo) / (hi - lo + 1e-6) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(i, np.float32) / 255 * (hi - lo) + lo

def classify(img, px_m):
    a = np.asarray(img.convert('RGB'), np.float32) / 255
    R, G, B = a[..., 0], a[..., 1], a[..., 2]; S = R + G + B + 1e-4; V = S / 3
    exg, warm = (2 * G - R - B) / S, (R - B) / S
    r1, r2, r8 = max(0.6, 1 / px_m), max(0.6, 2 / px_m), 8 / px_m
    m1, m2 = blur(V, r2), blur(V * V, r2)
    F = np.stack([blur(V, r1), blur(exg, r1), blur(warm, r1), np.sqrt(np.clip(m2 - m1 * m1, 0, None)), blur(V, r8), blur(exg, r8)], -1)
    Z = F / SD; Cz = C / SD
    w4 = np.zeros(F.shape[:2] + (4,), np.float32)
    for i in range(0, F.shape[0], 256):
        d = ((Z[i:i + 256, :, None, :] - Cz[None, None]) ** 2).sum(-1)
        p = np.exp(-(d - d.min(-1, keepdims=True)) / 1.5)  # reparto suave entre los tipos cercanos
        for k, l in enumerate(LAB): w4[i:i + 256, :, l] += p[..., k]
    w4 /= w4.sum(-1, keepdims=True)
    for k in range(4): w4[..., k] = blur(w4[..., k], max(0.6, 0.8 / px_m))
    return w4 / (w4.sum(-1, keepdims=True) + 1e-6)

def _mid(job):
    """una tesela media: (fichero, salida, lado de la tesela en m, px de salida)"""
    f, out, tile, px = job
    im = Image.open(f); a = np.asarray(im.convert('RGB'))
    if a.std() < 2: return 0  # (3.3) en blanco (Portugal, sin foto del PNOA)
    w = classify(im, tile / im.size[0])
    Image.fromarray((w[..., :3] * 255 + 0.5).clip(0, 255).astype(np.uint8)).resize((px, px), Image.BILINEAR).save(out, quality=88 if px > 256 else 82, subsampling=0)
    return 1

def _det(job):
    f, out, b, px = job
    img = Image.open(f); img = img.resize((min(2048, img.size[0]),) * 2, Image.LANCZOS); w = classify(img, (b[2] - b[0]) / img.size[0])
    Image.fromarray((w[..., :3] * 255 + 0.5).clip(0, 255).astype(np.uint8)).resize((px, px), Image.BILINEAR).save(out, quality=88, subsampling=0)
    return 1

def outer(D):
    """La comarca: cada tesela de la ortofoto media (2 km) y el centro de cada pueblo; apunta los mapas en outer.json.
    (3.3) Con la caja de 96 x 80 km: rejilla nx x nz, fuera del cuadrado de 22 km a 256 px (memoria y descarga), en paralelo"""
    import os
    from multiprocessing import Pool
    O = json.load(open(D + 'outer.json'))
    m = O.get('mid'); OLD = O.get('old', 1e9); jobs = []
    if m:
        nx, nz = m.get('nx', m['n']), m.get('nz', m['n'])
        for i in range(nx):
            for j in range(nz):
                f = D + m['file'].format(i=i, j=j)
                if not os.path.exists(f): continue
                cx, cz = m['x0'] + (i + 0.5) * m['tile'], m['z0'] + (j + 0.5) * m['tile']
                jobs.append((f, D + f'suelo_m_{i}_{j}.jpg', m['tile'], 512 if max(abs(cx), abs(cz)) < OLD else 256))
    djobs = []
    for d in O.get('detail', []):
        d['suelo'] = d['file'].replace('ortho_', 'suelo_')
        djobs.append((D + d['file'], D + d['suelo'], d['bounds'], 1024 if max(abs(d['c'][0]), abs(d['c'][1])) < OLD else 512))
    with Pool() as P:
        nm = sum(P.map(_mid, jobs, chunksize=8)); nd = sum(P.map(_det, djobs, chunksize=4))
    if m: m['suelo'] = 'suelo_m_{i}_{j}.jpg'
    json.dump(O, open(D + 'outer.json', 'w'), separators=(',', ':'))
    print('comarca:', nm, 'teselas y', nd, 'pueblos')

if __name__ == '__main__':
    m = sys.argv[1] if len(sys.argv) > 1 else 'valde'; D = f'public/world/{m}/'
    W = json.load(open(D + 'world.json'))
    for key, work, size, name in [('full', 2048, 2048, 'suelo_full.jpg'), ('center', 1200, 1200, 'suelo_center.jpg')]:
        o = W['ortho'][key]; b = o['bounds']
        img = Image.open(D + o['file']).resize((work, work), Image.LANCZOS)
        w = classify(img, (b[2] - b[0]) / work)
        Image.fromarray((w[..., :3] * 255 + 0.5).clip(0, 255).astype(np.uint8)).resize((size, size), Image.BILINEAR).save(D + name, quality=90, subsampling=0)  # 4:4:4: sin mezclar canales
        if len(sys.argv) > 2:  # para ver en el plano, en los colores del pincel
            cols = np.array([[176, 140, 98], [96, 150, 60], [138, 122, 74], [47, 90, 42]], np.float32)
            Image.fromarray((w @ cols).clip(0, 255).astype(np.uint8)).save(f"{sys.argv[2]}/suelo_vis_{key}.jpg", quality=80)
        print(name, size, 'px', round((b[2] - b[0]) / size, 2), 'm/px · tierra/hierba/monte/bosque', w.reshape(-1, 4).mean(0).round(3))
    if __import__('os').path.exists(D + 'outer.json'): outer(D)
