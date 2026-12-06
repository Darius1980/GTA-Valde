"""(3.1.18) Tras regenerar plano.json desde la web: sube la versión (3.1.18 -> 3.1.19) y apunta en las novedades
qué ha cambiado en el mapa, contando lo que hay de más o de menos en plano.json respecto a la versión anterior.
Uso: python3 tools/plano/bump.py <plano.json anterior>"""
import datetime, json, re, sys
old = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else {}
new = json.load(open('public/world/valde/plano.json'))
N = {'edificios': ('edificio nuevo', 'edificios nuevos'), 'formas': ('casa retocada', 'casas retocadas'), 'quitar': ('casa quitada', 'casas quitadas'),
     'estilos': ('casa con su estilo', 'casas con su estilo'), 'lineas': ('tapia o ruina', 'tapias y ruinas'), 'rocas': ('zona de rocas', 'zonas de rocas'),
     'arboledas': ('zona de árboles', 'zonas de árboles'), 'setos': ('seto', 'setos'), 'vallas': ('valla de alambre', 'vallas de alambre'), 'arbustos': ('zona de arbustos', 'zonas de arbustos'), 'suelo': ('trazo de suelo', 'trazos de suelo'), 'niveles': ('desnivel', 'desniveles'),
     'molinos': ('molino', 'molinos'), 'puentes': ('puente', 'puentes'), 'negocios': ('negocio', 'negocios'), 'venta': ('casa o local en venta', 'casas y locales en venta')}
partes = []
for k, (s, p) in N.items():
    a, b = len(old.get(k) or []), len(new.get(k) or [])
    if b > a: partes.append(f'{b - a} {s if b - a == 1 else p} más')
    elif b < a: partes.append(f'{a - b} {s if a - b == 1 else p} menos')
txt = '🗺️ Mapa actualizado desde el plano' + (': ' + ', '.join(partes) if partes else ' (retoques de casas, tapias y zonas)')
f = 'src/novedades.js'; s = open(f, encoding='utf-8').read()
v = re.search(r"\{ v: '(\d+)\.(\d+)\.(\d+)'", s); nv = f'{v[1]}.{v[2]}.{int(v[3]) + 1}'
hoy = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=1))).strftime('%d/%m/%Y')
entry = "  { v: '%s', fecha: '%s', cambios: [\n    %s,\n  ] },\n" % (nv, hoy, json.dumps(txt, ensure_ascii=False).replace("'", "\\'").replace('"', "'", 1)[::-1].replace('"', "'", 1)[::-1])
s = s.replace('export const NOVEDADES = [\n', 'export const NOVEDADES = [\n' + entry, 1)
open(f, 'w', encoding='utf-8').write(s); print(nv, txt)
