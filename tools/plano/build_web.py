"""(3.1.18) Monta el plano para la web de Darío: public/plano/index.html = head.html + web.js + DATA + app.js.
DATA (casas, calles, puentes, pueblos...) se toma del index.html que ya hay, o del archivo que se le pase
(un index.html del artefacto antiguo o un data.json).  Uso: python3 tools/plano/build_web.py [origen]"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
out = os.path.join(root, 'public', 'plano', 'index.html')
src = sys.argv[1] if len(sys.argv) > 1 else out
raw = open(src, encoding='utf-8').read()
if src.endswith('.json'): data = json.loads(raw)
else:
    i = raw.index('const DATA = ') + len('const DATA = '); j = raw.index(';\n', i); data = json.loads(raw[i:j])
edp = os.path.join(root, 'data', 'valde', 'plano_ed.json')  # edificios del juego (tools/plano/dump_ed.cjs)
if os.path.exists(edp): data['ed'] = json.load(open(edp, encoding='utf-8'))
rd = lambda n: open(os.path.join(here, n), encoding='utf-8').read()
html = ('<!doctype html>\n<html lang="es"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex">\n'
        + rd('head.html')
        + "<script>window.PLANO_TILES = '../world/valde/';</script>\n<script>\n" + rd('web.js') + '</script>\n'
        + '<script>\nconst DATA = ' + json.dumps(data, separators=(',', ':'), ensure_ascii=False).replace('<', '\\u003c') + ';\n'
        + rd('app.js') + '</script>\n</html>\n')
open(out, 'w', encoding='utf-8').write(html)
print(out, len(html), {k: len(v) for k, v in data.items() if hasattr(v, '__len__')})
