# Emisoras para la radio del coche, a partir de la lista de TDTChannels (data/radio/radio.json):
# generalistas, musicales y las de Castilla y León, solo por https (mp3/aac directos primero; HLS al final, que solo suena en Safari)
import json
d = json.load(open('data/radio/radio.json'))
out = []
for c in d['countries']:
    for a in c['ambits']:
        if a['name'] not in ('Populares', 'Musicales', 'Castilla y León'): continue
        for ch in a['channels']:
            urls = [o['url'] for o in ch['options'] if o['format'] in ('mp3', 'aac', 'stream', 'm3u8') and o['url'].startswith('https://')]
            urls.sort(key=lambda u: u.split('?')[0].endswith('.m3u8'))  # el HLS solo lo reproduce Safari: al final
            if urls: out.append({'n': ch['name'], 'g': {'Populares': 'gen', 'Musicales': 'mus'}.get(a['name'], 'cyl'), 'u': urls[:3]})
json.dump(out, open('public/world/valde/radio.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), [s['n'] for s in out])
