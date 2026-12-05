"""(3.1.18) Pasa lo que devuelve plano.php?op=export (la web de Darío) a data/valde/plano/<colección>/<id>.json,
que es lo que lee tools/build_plano.py. plano_data.json (tapias automáticas) no se toca."""
import json, os, re, shutil, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))['cols']
base = 'data/valde/plano'
for col in ('trazos', 'quitar', 'forma', 'estilo', 'quitar_tapia', 'ajuste'):
    p = os.path.join(base, col); shutil.rmtree(p, ignore_errors=True); os.makedirs(p)
    for i, doc in (d.get(col) or {}).items():
        if not re.fullmatch(r'[A-Za-z0-9_\-.~:@+]{1,120}', i) or not isinstance(doc, dict): continue
        json.dump(doc, open(os.path.join(p, i + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print({c: len(d.get(c) or {}) for c in d})
