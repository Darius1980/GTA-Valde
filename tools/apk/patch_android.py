# Ajustes del proyecto Android generado por Capacitor: horizontal, pantalla completa e icono del juego
import re, shutil, glob, os, sys
A = sys.argv[1]  # carpeta android/
m = f'{A}/app/src/main/AndroidManifest.xml'; s = open(m).read()
s = s.replace('<activity', '<activity android:screenOrientation="sensorLandscape" android:hardwareAccelerated="true"', 1)
s = s.replace('<application', '<application android:hardwareAccelerated="true" android:largeHeap="true"', 1)
open(m, 'w').write(s)
st = f'{A}/app/src/main/res/values/styles.xml'; s = open(st).read()
s = re.sub(r'(<style name="AppTheme.NoActionBar"[^>]*>)', r'\1\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>', s)
open(st, 'w').write(s)
res = f'{A}/app/src/main/res'
for d in glob.glob('tools/icon/res/mipmap-*'):
    dst = f'{res}/{os.path.basename(d)}'; os.makedirs(dst, exist_ok=True)
    for f in glob.glob(d + '/*.png'): shutil.copy(f, dst)
# icono adaptable (Android 8+): el dibujo a sangre como primer plano y fondo oscuro, sin el marco blanco del lanzador
os.makedirs(f'{res}/mipmap-anydpi-v26', exist_ok=True)
for n in ('ic_launcher', 'ic_launcher_round'):
    open(f'{res}/mipmap-anydpi-v26/{n}.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n  <background android:drawable="@color/ic_launcher_background"/>\n  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')
open(f'{res}/values/ic_launcher_background.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#2a1410</color></resources>\n')
for f in glob.glob(f'{res}/drawable*/ic_launcher_foreground*') + glob.glob(f'{res}/drawable*/ic_launcher_background*'): os.remove(f)
# pantalla de arranque: la portada de 16:9 recortada a cada tamaño de splash
from PIL import Image
cover = Image.open('public/portada.jpg').convert('RGB')
for f in glob.glob(f'{res}/drawable*/splash.png'):
    w, h = Image.open(f).size; k = max(w / cover.width, h / cover.height)
    im = cover.resize((round(cover.width * k), round(cover.height * k)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2; im.crop((x, y, x + w, y + h)).save(f)
print('ok')
