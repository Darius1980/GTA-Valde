"""Junta lo que Darío dibujó en el plano (base de datos del artefacto, guardada en data/valde/plano)
en public/world/valde/plano.json, que el juego aplica al cargar."""
import glob, json, os, sys
m = sys.argv[1] if len(sys.argv) > 1 else 'valde'
src = f'data/{m}/plano'
docs = lambda c: [json.load(open(f)) for f in sorted(glob.glob(f'{src}/{c}/*.json'))]
gone = {os.path.basename(f)[:-5] for f in glob.glob(f'{src}/quitar_tapia/*.json')}
key = lambda w: 'w%d_%d_%d_%d' % (round(w['p'][0][0] * 10), round(w['p'][0][1] * 10), round(w['p'][-1][0] * 10), round(w['p'][-1][1] * 10))
todas = (docs('ajuste') and any(d.get('todas') for d in docs('ajuste')))
foto = json.load(open(f'{src}/ajuste/foto.json')) if os.path.exists(f'{src}/ajuste/foto.json') else {}
auto = json.load(open(f'{src}/plano_data.json'))['w']
lines = [] if todas else [{'kind': 'ruin' if w['r'] else 'wall', 'xy': [v for p in w['p'] for v in p]} for w in auto if key(w) not in gone]
tr = sorted(docs('trazos'), key=lambda d: d.get('at', 0))
out = {
    'foto': {k: foto.get(k, d) for k, d in (('dx', 0), ('dz', 0), ('scale', 1), ('rot', 0))},
    'quitar': [{'id': d['id'], 'c': [d['cx'], d['cz']]} for d in docs('quitar')],
    'formas': [{'id': d['id'], 'c': [d['cx'], d['cz']], 'xy': d['xy']} for d in docs('forma')],
    'estilos': [{'id': d['id'], 'c': [d['cx'], d['cz']], 'estilo': d['estilo']} for d in docs('estilo') if d.get('estilo') in ('piedra', 'adobe', 'ladrillo', 'bloque')],
    'lineas': lines + [{'kind': d['kind'], 'xy': d['xy'], 'mat': d.get('mat', 'piedra'), 'alto': d.get('alto', 'media')} for d in tr if d['kind'] in ('wall', 'ruin')],
    'rocas': [{'xy': d['xy'], 'alto': d.get('alto', 'media')} for d in tr if d['kind'] == 'rocks'],
    'edificios': [{'xy': d['xy'], 'f': d.get('floors') or 1, **({'estilo': d['estilo']} if d.get('estilo') in ('piedra', 'adobe', 'ladrillo', 'bloque') else {})} for d in tr if d['kind'] == 'building'],
    'arboledas': [d['xy'] for d in tr if d['kind'] == 'grove'],
    'claros': [d['xy'] for d in tr if d['kind'] == 'clear'],
    'setos': [{'xy': d['xy'], 'alto': d.get('alto', 'media')} for d in tr if d['kind'] == 'seto' and len(d.get('xy', [])) >= 4],  # (3.2.21) muro de arbustos recortados
    'vallas': [{'xy': d['xy'], 'alto': d.get('alto', 'media')} for d in tr if d['kind'] == 'valla' and len(d.get('xy', [])) >= 4],  # malla de alambre trenzado
    'arbustos': [{'xy': d['xy'], 'alto': d.get('alto', 'media')} for d in tr if d['kind'] == 'arbustos' and len(d.get('xy', [])) >= 6],
    'suelo': [{'mat': d.get('mat', 'tierra'), 'r': d.get('r', 2), 'xy': d['xy']} for d in tr if d['kind'] == 'suelo'],
    'niveles': [{'xy': d['xy'], 'dh': d.get('dh', 0), 'talud': d.get('talud', 'medio')} for d in tr if d['kind'] == 'nivel'],
    'molinos': [d['xy'][:2] for d in tr if d['kind'] == 'molino' and len(d.get('xy', [])) >= 2],
    'puentes': [{'xy': d['xy'], 'alto': d.get('alto', 'auto')} for d in tr if d['kind'] == 'puente' and len(d.get('xy', [])) >= 4],
    'entradas': [{'ref': str(d['ref']), 'xy': d['xy'][:2]} for d in tr if d['kind'] == 'entrada' and d.get('ref') and len(d.get('xy', [])) >= 2],
    'venta': [{'xy': d['xy'][:2], 'tipo': d.get('tipo') if d.get('tipo') in ('casa', 'local', 'garaje', 'no') else 'casa', 'precio': max(50, min(100000, int(d.get('precio') or 2500))), **({'ref': str(d['ref'])} if d.get('ref') else {})} for d in tr if d['kind'] == 'venta' and len(d.get('xy', [])) >= 2],
    'sitios': {str(d['ref']): d['xy'][:2] + ([round(float(d['h']), 4)] if isinstance(d.get('h'), (int, float)) else []) for d in sorted((d for d in tr if d['kind'] == 'sitio' and d.get('ref') and len(d.get('xy', [])) >= 2), key=lambda d: d.get('at', 0))},  # (3.1.18) edificios del juego movidos
    'negocios': [{'xy': d['xy'][:2], 'name': str(d.get('name', 'Negocio'))[:40], 'tipo': d.get('tipo', 'otro')} for d in tr if d['kind'] == 'negocio' and len(d.get('xy', [])) >= 2],
}
prev = json.load(open(f'public/world/{m}/plano.json')) if os.path.exists(f'public/world/{m}/plano.json') else {}
if 'aerodromo' in prev: out['aerodromo'] = prev['aerodromo']  # lo pone tools/find_airfield.py
json.dump(out, open(f'public/world/{m}/plano.json', 'w'), separators=(',', ':'))
print({k: len(v) for k, v in out.items() if isinstance(v, list)}, out['foto'])
