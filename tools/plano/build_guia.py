"""(3.1.19, Darío) Guía del plano para colaboradores: public/plano/guia.html, con los iconos de head.html y las capturas
de public/plano/guia/*.jpg (se rehacen con Playwright contra un plano local; ver el hilo). Uso: python3 tools/plano/build_guia.py"""
import os, re, html
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
head = open(os.path.join(here, 'head.html'), encoding='utf-8').read()
def icon(bid):
    m = re.search(r'<button id="%s"[^>]*>(<svg.*?</svg>)' % bid, head, re.S)
    return m.group(1) if m else ''
D = 'solo Admin'
TOOLS = [
    ('Muros', [('bWall', 'Tapia', 'Toca punto a punto, de la esquina de una casa a la siguiente, y pulsa «Guardar línea». Elige piedra regular, irregular o bloques, y si es baja, media o alta.', ''),
               ('bRuin', 'Ruina', 'Igual que la tapia, pero sale como muro derruido, con el remate desigual.', ''),
               ('bRock', 'Rocas naturales', 'Dibuja el contorno de un berrocal o de unas piedras y elige su altura.', '')]),
    ('Casas', [('bBld', 'Edificio nuevo', 'Toca sus esquinas y pulsa Guardar. Elige las plantas y el estilo (piedra, adobe, ladrillo o bloque).', ''),
               ('bShape', 'Ajustar casa', 'Toca una casa del Catastro y arrastra sus esquinas azules para que coincida con la foto. Dentro de la casa la arrastras entera.', ''),
               ('bGone', 'Quitar casa', 'Toca una casa que ya no existe y desaparece del juego. Vuelve a tocarla para recuperarla.', '')]),
    ('Árboles', [('bTree', 'Poner árboles', 'Dibuja una zona y el juego la llena de árboles.', ''),
                 ('bUntree', 'Quitar árboles', 'Dibuja una zona y el juego quita los árboles que hay dentro.', '')]),
    ('Terreno', [('bPaint', 'Pincel de suelo', 'Pinta tierra, hierba, monte, bosque o grava arrastrando el dedo. Elige el tamaño del pincel.', ''),
                 ('bNivel', 'Desnivel y talud', 'Dibuja una zona y di cuántos metros sube o baja (0 = aplanar) y cómo de suave es el talud.', ''),
                 ('bMolino', 'Molino eólico', 'Un toque pone un aerogenerador.', D),
                 ('bPuente', 'Puente', 'Dibuja el puente de orilla a orilla, o toca uno del juego para cambiar su altura.', ''),
                 ('bNegocio', 'Negocio', 'Escribe el nombre, elige el tipo y toca la puerta. Si es nuevo, el Admin lo revisa.', ''),
                 ('bVenta', 'En venta', 'Pone casas, locales o garajes a la venta con su precio.', D)]),
    ('Revisar', [('bDel', 'Editar lo mío', 'Toca algo que hayas dibujado para cambiarlo o borrarlo. El Admin también mueve y gira aquí los edificios del juego.', ''),
                 ('bUnwall', 'Quitar tapia del juego', 'Toca una tapia de las que pone el juego (blancas discontinuas) para quitarla.', ''),
                 ('bPhoto', 'Mover foto', 'Ajusta la foto aérea para que encaje con las casas.', D)]),
    ('Historial', [('bUndo', 'Deshacer', 'Deshace lo último (también Ctrl + Z).', ''), ('bRedo', 'Rehacer', 'Vuelve a hacer lo deshecho (Ctrl + Y).', ''),
                   ('bReset', 'Empezar de cero', 'Borra todo lo dibujado.', D)]),
]
rows = []
for grp, ts in TOOLS:
    rows.append(f'<tr class="g"><th colspan="3">{grp}</th></tr>')
    for bid, name, desc, who in ts:
        rows.append(f'<tr{" class=d" if who else ""}><td class="ic">{icon(bid)}</td><td><b>{html.escape(name)}</b>{"<span class=tag>solo Admin</span>" if who else ""}</td><td>{html.escape(desc)}</td></tr>')
fig = lambda f, cap: f'<figure><img src="guia/{f}.jpg" alt="{html.escape(cap)}" loading="lazy"><figcaption>{cap}</figcaption></figure>'
page = f'''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Guía del plano de Val de Santa María</title>
<style>
:root {{ --bg:#f3f1ec; --panel:#fffdf8; --fg:#2a2620; --muted:#6d665b; --line:#d9d2c4; --acc:#e8a33a; --ok:#2e9e5b; --dar:#8e24aa; }}
* {{ box-sizing: border-box; }}
body {{ margin:0; background:var(--bg); color:var(--fg); font:16px/1.55 "Source Sans 3", system-ui, sans-serif; }}
header {{ background:#2a2620; color:#fff; padding:28px 20px 24px; }}
header .in, main {{ max-width:920px; margin:0 auto; }}
header h1 {{ margin:0 0 6px; font-size:28px; }} header p {{ margin:0; color:#e9e2d3; }}
header a.btn {{ display:inline-block; margin-top:14px; background:var(--acc); color:#2a2620; font-weight:700; padding:9px 16px; border-radius:8px; text-decoration:none; }}
nav {{ background:var(--panel); border-bottom:1px solid var(--line); position:sticky; top:0; z-index:2; }}
nav .in {{ max-width:920px; margin:0 auto; display:flex; gap:4px; overflow-x:auto; padding:8px 12px; }}
nav a {{ white-space:nowrap; color:var(--fg); text-decoration:none; padding:5px 10px; border-radius:6px; font-size:14px; }} nav a:hover {{ background:var(--bg); }}
main {{ padding:8px 20px 60px; }}
section {{ background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:20px 22px; margin:22px 0; }}
h2 {{ margin:0 0 10px; font-size:22px; display:flex; align-items:center; gap:10px; }}
h2 .n {{ background:var(--acc); color:#2a2620; width:30px; height:30px; border-radius:50%; display:inline-grid; place-items:center; font-size:16px; flex:none; }}
h3 {{ margin:18px 0 6px; font-size:17px; }}
figure {{ margin:14px 0; }} figure img {{ width:100%; border:1px solid var(--line); border-radius:8px; display:block; }}
figcaption {{ color:var(--muted); font-size:14px; margin-top:5px; }}
.two {{ display:grid; grid-template-columns: 1fr 260px; gap:18px; align-items:start; }} @media (max-width:700px) {{ .two {{ grid-template-columns:1fr; }} }}
ol.steps {{ counter-reset:s; list-style:none; padding:0; }} ol.steps li {{ counter-increment:s; position:relative; padding:4px 0 8px 40px; }}
ol.steps li::before {{ content:counter(s); position:absolute; left:0; top:4px; width:28px; height:28px; border-radius:50%; background:var(--fg); color:#fff; display:grid; place-items:center; font-weight:700; font-size:14px; }}
table {{ width:100%; border-collapse:collapse; font-size:15px; }} td, th {{ border-bottom:1px solid var(--line); padding:7px 6px; vertical-align:middle; text-align:left; }}
tr.g th {{ background:var(--bg); font-size:13px; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); }}
td.ic {{ width:46px; }} td.ic svg {{ width:30px; height:30px; padding:4px; border:1px solid var(--line); border-radius:6px; background:#fff; display:block; }}
tr.d td {{ color:var(--muted); }} .tag {{ margin-left:6px; font-size:12px; background:var(--dar); color:#fff; border-radius:10px; padding:1px 8px; white-space:nowrap; }}
.tip {{ background:#fff6e0; border-left:4px solid var(--acc); padding:10px 14px; border-radius:6px; margin:12px 0; }}
.ok {{ background:#e8f6ee; border-left:4px solid var(--ok); padding:10px 14px; border-radius:6px; margin:12px 0; }}
.chips span {{ display:inline-block; border:1px solid var(--line); background:#fff; border-radius:16px; padding:3px 10px; margin:3px 4px 3px 0; font-size:14px; }}
kbd {{ border:1px solid var(--line); border-bottom-width:2px; border-radius:4px; padding:0 5px; background:#fff; font-size:13px; }}
</style></head><body>
<header><div class="in"><h1>Guía del plano de Val de Santa María</h1><p>Cómo ayudar a que el juego GTA Valde se parezca a tu pueblo: tapias, casas, árboles, negocios… sin instalar nada y sin cuenta.</p>
<a class="btn" href="./">Abrir el plano →</a></div></header>
<nav><div class="in"><a href="#que">Qué es</a><a href="#mover">Moverse</a><a href="#zona">Pedir zona</a><a href="#dibujar">Dibujar</a><a href="#herr">Herramientas</a><a href="#negocios">Negocios</a><a href="#editar">Corregir</a><a href="#movil">En el móvil</a><a href="#dario">Para el Admin</a></div></nav>
<main>
<section id="que"><h2><span class="n">1</span>Qué es el plano</h2>
<p>Es la foto aérea de la comarca con las casas del Catastro, las calles y todo lo que pone el juego. Lo que dibujas aquí (una tapia, una casa que falta, un bar…) pasa al juego cuando el Admin pulsa <b>«Generar el juego»</b>. Al volver a entrar en el juego, los jugadores lo ven.</p>
<p>Cualquiera puede mirar el plano. Para cambiar algo hay que <b>pedir una zona</b>, normalmente tu pueblo. Dentro de tu zona puedes dibujar; fuera, no.</p>
{fig('2-leyenda', 'La leyenda (arriba a la derecha) explica cada color. Desde ahí también se ocultan las carreteras o los edificios del juego.')}
</section>
<section id="mover"><h2><span class="n">2</span>Moverse por el mapa</h2>
<div class="chips"><span>🖱️ Arrastrar: mover</span><span>🖱️ Rueda: acercar y alejar</span><span>🤏 Dos dedos: acercar y alejar en el móvil</span><span>👆 Pasar el ratón: qué es cada cosa</span></div>
<p>Al alejarte ves <b>toda la comarca</b> con el nombre de cada pueblo. Las casas de los pueblos lejanos se cargan solas la primera vez que te alejas.</p>
{fig('3-mapa', 'El mapa completo: 44 km de lado, con los 103 pueblos y sus casas.')}
<p>Los iconos redondos son edificios que pone el propio juego: gasolineras ⛽, concesionario 🚗, depósito 🚛, Agro Valde 🌱, la Cooperativa 🌾 (almacén de grano), aeródromos ✈️, estaciones 🚉, bares 🍺 y tiendas 🛒. Las chinchetas naranjas son los negocios que se han puesto en el plano.</p>
</section>
<section id="zona"><h2><span class="n">3</span>Pedir una zona</h2>
<ol class="steps"><li>Abre el plano. Arriba escribe <b>tu nombre</b> y elige en la lista <b>el pueblo que quieres ajustar</b>. Si no está, elige «Otra zona» y explícala.</li>
<li>Pulsa <b>«Pedir una zona»</b>. El Admin recibe el aviso y te da la zona de tu pueblo.</li>
<li>Vuelve a abrir el plano <b>en el mismo navegador</b>: tu zona aparece en <span style="color:var(--ok);font-weight:700">verde</span>. Si quieres usar otro móvil u ordenador, pídele al Admin tu <b>enlace personal</b>.</li></ol>
{fig('1-pedir', 'Tu nombre, tu pueblo y «Pedir una zona».')}
{fig('4-zona', 'Con la zona dada: el círculo verde es lo que puedes cambiar. Arriba aparece «Avisar al Admin».')}
<div class="tip">El plano te recuerda en este navegador. No borres los datos del navegador o tendrás que usar tu enlace personal.</div>
</section>
<section id="dibujar"><h2><span class="n">4</span>Dibujar: una tapia paso a paso</h2>
<ol class="steps"><li>Acércate mucho, hasta ver bien las casas y las tapias en la foto.</li>
<li>Pulsa la herramienta <b>Tapia</b> (abajo, en «Muros»).</li>
<li>Toca punto a punto por donde va la tapia, de la esquina de una casa a la de la siguiente.</li>
<li>Elige el material y la altura, y pulsa <b>«Guardar línea»</b>. Queda guardada al momento.</li></ol>
{fig('5-tapia', 'Una tapia a medio dibujar: cada toque añade un punto; los puntos se pueden arrastrar antes de guardar.')}
<div class="ok">Todo se guarda solo y lo ven los demás al momento. Si te equivocas, <b>Deshacer</b> o <kbd>Ctrl</kbd>+<kbd>Z</kbd>.</div>
</section>
<section id="herr"><h2><span class="n">5</span>Las herramientas</h2>
<p>Están en la barra de abajo, por grupos. Las marcadas <span class="tag">solo Admin</span> no aparecen a los colaboradores.</p>
<table>{''.join(rows)}</table>
</section>
<section id="negocios"><h2><span class="n">6</span>Proponer un negocio</h2>
<p>Bares, tiendas, panaderías, talleres… Con un negocio en el plano, el juego pone su cartel y hay repartos y viajes en taxi hasta él.</p>
<ol class="steps"><li>Pulsa <b>Negocio</b> (en «Terreno»).</li><li>Escribe el nombre y elige el tipo.</li><li>Toca justo en la puerta del negocio.</li></ol>
{fig('6-negocio', 'Negocio: nombre, tipo y un toque en la puerta.')}
</section>
<section id="editar"><h2><span class="n">7</span>Corregir y avisar</h2>
<p>Con <b>Editar lo mío</b> (el lápiz) tocas algo que has dibujado para cambiar su tipo, material o altura, moverlo o borrarlo. Con <b>Ajustar casa</b> corriges las casas del Catastro que no encajan con la foto, y con <b>Quitar casa</b> quitas las que ya no existen.</p>
<p>Cuando termines, pulsa <b>«Avisar al Admin»</b>. El Admin lo revisa y genera el juego.</p>
</section>
<section id="movil"><h2><span class="n">8</span>En el móvil</h2>
<div class="two"><div><p>Funciona igual: un dedo mueve el mapa y dos dedos acercan. La barra de herramientas se desliza hacia los lados. Para dibujar con precisión, acerca mucho el mapa antes de tocar.</p>
<p>La leyenda se pliega tocando «Leyenda».</p></div>{fig('10-movil', 'El plano en un móvil.')}</div>
</section>
<section id="dario"><h2><span class="n">9</span>Para el Admin</h2>
<h3>Entrar</h3><p>Pulsa <b>«Entrar»</b> y escribe la contraseña del panel de administración.</p>
{fig('9-cabecera', 'Ya dentro: «Generar el juego», «Colaboradores» y «Salir».')}
<h3>Dar zonas y enlaces</h3><p>En <b>Colaboradores</b> ves quién pide zona y para qué pueblo. «Darle zona» dibuja la zona del pueblo solo; la puedes retocar antes de guardar. «Enlace» copia el enlace personal de cada uno para que entre desde otro aparato. En «Avisos» ves quién ha terminado.</p>
{fig('8-colaboradores', 'El panel de colaboradores.')}
<h3>Mover y girar los edificios del juego</h3><p>En <b>Editar lo mío</b>, toca una gasolinera, el concesionario, el depósito, Agro Valde, la Cooperativa o el taller. Arrástralo con el dedo o el ratón, gíralo con el <b>asa azul ↻</b> (se queda fijo cada 15°) o con la barra de giro, y pulsa <b>Guardar</b>. «Volver a su sitio» lo devuelve a donde lo pone el juego.</p>
{fig('7-mover', 'El concesionario cogido para moverlo: la flecha amarilla sale de su sitio original y el asa azul sirve para girarlo.')}
<h3>Generar el juego</h3><p><b>«Generar el juego»</b> pasa todo lo del plano al juego y lo publica en unos minutos (en GitHub, sin gastar nada de Claude). La primera vez te pide el código de GitHub.</p>
</section>
</main></body></html>
'''
open(os.path.join(root, 'public', 'plano', 'guia.html'), 'w', encoding='utf-8').write(page)
print('ok', len(page))
