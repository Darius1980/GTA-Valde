# Ajustes del proyecto Android generado por Capacitor: horizontal, pantalla completa e icono del juego
import re, shutil, glob, os, sys
A = sys.argv[1]  # carpeta android/
m = f'{A}/app/src/main/AndroidManifest.xml'; s = open(m).read()
s = s.replace('<activity', '<activity android:screenOrientation="sensorLandscape"', 1)
open(m, 'w').write(s)
st = f'{A}/app/src/main/res/values/styles.xml'; s = open(st).read()
s = re.sub(r'(<style name="AppTheme.NoActionBar"[^>]*>)', r'\1\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>', s)
open(st, 'w').write(s)
res = f'{A}/app/src/main/res'
shutil.rmtree(f'{res}/mipmap-anydpi-v26', ignore_errors=True)  # sin icono adaptable: se usa el dibujo completo
for d in glob.glob('tools/icon/res/mipmap-*'):
    dst = f'{res}/{os.path.basename(d)}'; os.makedirs(dst, exist_ok=True)
    for f in glob.glob(d + '/*.png'): shutil.copy(f, dst)
print('ok')
