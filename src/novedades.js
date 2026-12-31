// Aviso al entrar: el juego está en desarrollo, qué versión es y qué ha cambiado. Al publicar cambios se añade
// una entrada arriba (con un número de versión nuevo). version.json se genera al compilar (vite.config.js) para
// que el juego sepa si en el servidor hay una versión más nueva que la que tiene guardada el navegador.
export const NOVEDADES = [
  { v: '3.3.97', fecha: '31/12/2026', cambios: [
    '✈️ (Darío) Después de estrellarte, la avioneta, el hidroavión o el helicóptero ya no se queda como un «fantasma» en el hangar: si el servidor tardaba en enterarse del choque, el juego podía mover el aparato al último sitio por donde ibas volando y dejar su dibujo en el hangar, así que lo veías allí pero no te podías subir. Ahora se queda de verdad en su sitio y el dibujo siempre está donde está el aparato.',
    '✈️ Al lado de la avioneta o del helicóptero, el aviso de abajo dice «Pulsa 🚪 para subir» en vez del precio de la parcela del aeródromo.',
  ] },
  { v: '3.3.96', fecha: '31/12/2026', cambios: [
    '🚆 (Darío) Más trenes y menos espera: el regional sale cada 15 minutos en cada sentido (antes cada hora). Para que quepan en la vía única hay apartaderos nuevos entre las estaciones lejanas, una segunda vía corta donde el que va hacia Zamora espera un minuto o dos a que pase el de frente. Nunca coinciden dos en el mismo tramo.',
    '🚄 AVE: uno cada 10 minutos en cada sentido (antes cada 15). En Zamora da la vuelta en 2 minutos.',
  ] },
  { v: '3.3.95', fecha: '31/12/2026', cambios: [
    '🛸 (Darío) Volando el dron ya no sale el botón de comprar parcela ni el aviso de finca en venta, aunque tu personaje esté quieto dentro de una parcela: solo aparece cuando vas a pie o en coche.',
    '✈️ (Darío) Lo mismo en la avioneta, el hidroavión y el helicóptero: mientras vas en ellos no sale ninguna acción del suelo (comprar parcela, local o casa, tiendas, bares, carreras…). Solo quedan los avisos del vuelo: bajarte en tierra, encargos, soltar agua de bombero.',
    '🛸 Con el dron en el aire, E ya no te sube sin querer al coche que tengas al lado.',
  ] },
  { v: '3.3.94', fecha: '26/12/2026', cambios: [
    '🌧️ (Darío) El agua que levantan los coches con lluvia es más real: detrás de cada rueda trasera sale una neblina fina que se ensancha y se queda flotando en el aire tras el coche, más larga y espesa cuanto más deprisa va (despacio casi nada), con unas gotitas que salta la rueda. Solo con la carretera mojada: por caminos y campo no sale, y de noche no brilla sola.',
  ] },
  { v: '3.3.93', fecha: '26/12/2026', cambios: [
    '💡 (Darío) El brillo de las luces ya no ciega: el halo de faros, farolas y ventanas es mucho más suave y pequeño, solo en lo que de verdad brilla, y un faro de cara ya no tapa media pantalla. Dentro de casas, bares, tiendas y la iglesia no hay halo.',
  ] },
  { v: '3.3.92', fecha: '26/12/2026', cambios: [
    '🏞️ Río Tera (reporte de Darío en Vega de Tera): ya no es un hilo de 9 m. Ahora mide unos 30 m, como en la foto. Los demás ríos grandes también llevan su ancho de verdad: Esla, Órbigo, Duero, Aliste, Eria, Manzanas, Sabor…',
    '🌉 Puente de la N-631 sobre la A-52 en Rionegro (reporte de Darío): al pie de las rampas, donde la carretera aún va a ras del suelo, ya no sale un pretil en medio del asfalto. Empieza cuando el puente ya ha subido. Vale para todos los pasos elevados.',
  ] },
  { v: '3.3.91', fecha: '25/12/2026', cambios: [
    '🍎 (Darío) Los árboles que plantas en tus fincas (frutales y los demás) ya no son bolas planas: son como los árboles del mapa, con tronco que se abre en ramas, copa llena de hojas y, de lejos, la misma copa sencilla y el mismo paso suave entre una y otra.',
    '🍒 Cada frutal tiene su forma y su verde (el almendro más gris, el nogal grande como un castaño, el peral más alto) y la fruta madura se ve asomando entre las hojas. Se sigue recogiendo igual: a su lado, a pie.',
  ] },
  { v: '3.3.90', fecha: '25/12/2026', cambios: [
    '🌳 (Darío) Fundido entre el árbol de lejos y el de cerca: al acercarte, el árbol detallado aparece poco a poco mientras el sencillo se desvanece, en vez de cambiar de golpe.',
  ] },
  { v: '3.3.89', fecha: '25/12/2026', cambios: [
    '🚤 (Darío) La estela de la lancha ya va bien: la espuma se queda en el agua y se aleja hacia atrás de la popa, en vez de correr hacia la lancha. Al dar gas se ve el remolino de la hélice detrás, y en marcha atrás la estela en V no sale.',
    '🚤 (Darío) La lancha tiene tres marchas, como los coches (Q, botón C o X del mando): 1ª hasta unos 35 km/h, 2ª hasta 65 y 3ª hasta 95 km/h. Antes no pasaba de unos 45. Al frenar baja de marcha sola.',
    '💧 Embalse junto a Valde (reporte de Darío): ya no hay dos niveles de agua con una franja de tierra recta en medio. Los embalses grandes venían partidos en trozos de 1 km, cada uno con su nivel, y la raya del corte no se hundía. Ahora todo el embalse lleva un solo nivel.',
    '🛣️ Mombuey (reporte de Darío): las calles que llegan a una carretera más baja ya no se montan encima de ella como una cuña gris. Van a su altura mientras pisan la calzada y suben desde el borde. Vale para todos los cruces con desnivel.',
  ] },
  { v: '3.3.88', fecha: '25/12/2026', cambios: [
    '🌳 Los árboles se ven igual de lejos que de cerca: el mismo verde y el mismo tamaño de copa, redonda y sin caras planas. Los pinos siguen siendo pinos al acercarte (antes de cerca parecían una bola) y los árboles de fuera del pueblo ya tienen hojas y ramas cuando llegas a su lado, como los del pueblo.',
  ] },
  { v: '3.3.87', fecha: '25/12/2026', cambios: [
    '🚗 (Darío) Al pasar de la vista desde dentro a la de fuera, los asientos y el volante ya no se quedan asomando por la carrocería del coche: el interior solo se ve cuando vas dentro.',
  ] },
  { v: '3.3.86', fecha: '25/12/2026', cambios: [
    '💡 Brillo de las luces: de noche las farolas, los faros, los pilotos y las ventanas encendidas dejan un halo suave alrededor, como en una cámara de verdad. De día solo los destellos fuertes (el sol en el agua o en un cromado). En ordenador, con calidad Media o Alta.',
  ] },
  { v: '3.3.85', fecha: '25/12/2026', cambios: [
    '🌫️ Niebla más real: una bruma pegada al suelo que llena los valles, las vegas y los embalses y se aclara al subir a un alto o al volar. Es más espesa al amanecer y con lluvia, y mirando hacia el sol bajo se ilumina con su color.',
  ] },
  { v: '3.3.84', fecha: '25/12/2026', cambios: [
    '🏷️ (Darío) Los terrenos ya no se compran sin querer con el botón de acción: ahora tienen su propio botón rojo «Comprar». En el ordenador, tecla K; en el móvil, toca el botón; con mando, mantén A un segundo.',
  ] },
  { v: '3.3.83', fecha: '25/12/2026', cambios: [
    '✨ Luz de contorno: el borde de la gente y de la chapa de los coches recoge la luz del cielo, sobre todo a contraluz con el sol bajo. Así se despegan del fondo en vez de parecer recortes planos.',
  ] },
  { v: '3.3.82', fecha: '25/12/2026', cambios: [
    '🌊 Cáusticas: con sol, en el fondo de los embalses y lagunas poco hondos se ve la red de luz que forman las olas, moviéndose. Se apaga al ir más hondo, con nubes y de noche.',
  ] },
  { v: '3.3.81', fecha: '25/12/2026', cambios: [
    '🌱 (Darío) El suelo del campo vuelve a ser como antes de la 3.3.74: las calvas, matas y manchas nuevas quedaban demasiado intensas.',
  ] },
  { v: '3.3.80', fecha: '25/12/2026', cambios: [
    '🛠️ Arreglado (reporte de Darío): en la 3.3.79 en algunos ordenadores no se veía el suelo. El reflejo del cielo en el suelo mojado pedía una textura más de las que admite la tarjeta gráfica. El suelo ya no lleva ese reflejo (las calles y los charcos sí), y de paso la hierba ya no se pone azulada y blanca cuando llueve.',
    '🪨 (Darío) Quitado el relieve de las piedras y rocas de la 3.3.73: fachadas de piedra, tapias, puentes, iglesia y berrocales vuelven a verse como antes.',
  ] },
  { v: '3.3.79', fecha: '25/12/2026', cambios: [
    '🪞 Reflejos de verdad en el agua: los embalses y lagunas reflejan lo que tienen alrededor (orillas, encinas, casas, puentes, coches y el cielo), ondulado por las olas. Antes solo era un color de cielo aproximado.',
    '🌧️ Con lluvia, la calzada mojada y los charcos reflejan los árboles, las casas, los faros y el cielo, más alargado en el asfalto y casi como un espejo en los charcos.',
    '⚙️ Se nota más en ordenador. En el móvil solo con calidad Alta; en Baja se queda el reflejo sencillo de antes para no perder fluidez.',
  ] },
  { v: '3.3.78', fecha: '25/12/2026', cambios: [
    '🌤️ (Darío) Sombras del sol más reales: nítidas donde el objeto toca el suelo (pies, ruedas, el pie de una pared) y cada vez más suaves cuanto más lejos cae la sombra, como la copa de un árbol o el alero de un tejado.',
    '👣 La sombra de la gente, los coches y los bancos ya sale pegada a ellos (antes quedaba un hueco entre los pies y la sombra).',
    '✨ Los bordes de las sombras ya no tiemblan al andar o conducir, y se ve sombra más lejos por delante de ti.',
  ] },
  { v: '3.3.77', fecha: '25/12/2026', cambios: [
    '✨ (Darío) Reflejos de verdad: la chapa de los coches, los cristales, el metal (farolas, vías, avionetas, helicópteros, lanchas, trenes) y las ventanas de las casas reflejan ahora el cielo y el suelo. Antes los coches metalizados se veían grises y apagados.',
    '🧽 Cada superficie tiene su textura de brillo: la pintura con polvo y marcas del lavado, los cristales con gotas secas y huellas, el metal cepillado y rayado, así el reflejo no es un espejo perfecto.',
    '🌧️ Con lluvia, las calles, el suelo y los tejados mojados reflejan el cielo gris. De noche y dentro de las casas los reflejos se apagan.',
  ] },
  { v: '3.3.76', fecha: '25/12/2026', cambios: [
    '🌗 (Darío) Oclusión ambiental: los rincones, el pie de las paredes, los aleros, las tapias y los bajos de los coches llevan ahora una sombra suave de contacto, así casas, coches y objetos tienen más volumen y ya no parecen pegados encima del suelo. Solo en ordenador con calidad Alta (en Auto se quita sola lo primero si el juego va lento); en móvil se ve igual que antes.',
  ] },
  { v: '3.3.75', fecha: '25/12/2026', cambios: [
    '🍃 La luz atraviesa las hojas (Darío): mirando hacia el sol, los árboles ya no son siluetas negras. Las hojas se encienden en verde claro, más en los bordes de la copa, y las que quedan a la sombra de otras siguen oscuras. Igual los setos, los arbustos, los frutales y las espigas de los campos.',
    '⛱️ Telas a contraluz: los toldos de los negocios dejan ver sus rayas desde debajo con el sol encima, y la ropa de las personas se aclara cuando les da el sol por detrás. La piel coge un tono rojizo en las orejas y la nariz a contraluz.',
    '🌲 Arreglado: bajo cada pino de cerca asomaba una «falda» oscura (el piso de abajo de la copa salía por debajo de las hojas).',
  ] },
  { v: '3.3.74', fecha: '25/12/2026', cambios: [
    '🌱 Suelo más real (Darío): el campo ya no es una alfombra verde igual. Salen calvas de tierra, matas más oscuras y más claras, hierba seca y pajiza en unos sitios y verde en otros, piedrecitas en los caminos de tierra y un relieve fino que da sombra con el sol bajo. Los bordes entre prado, tierra y monte son irregulares, como en la realidad, y de lejos hay manchas de luz y humedad. Todo se calcula al vuelo, sin descargar nada más.',
  ] },
  { v: '3.3.73', fecha: '25/12/2026', cambios: [
    '🪨 Piedras y rocas con relieve (normal mapping): en las casas de piedra, las tapias, los puentes y la iglesia las juntas de mortero se hunden y cada piedra sobresale, así que el sol marca sus bordes y sombras. Los berrocales de granito tienen grano y bultos, y su textura ya no sale estirada ni con costuras.',
  ] },
  { v: '3.3.72', fecha: '25/12/2026', cambios: [
    '🌉 Puente de la Estrella (reporte de Darío): la N-631 ya no sube y baja antes del puente (subía 4 m en la curva, bajaba a la orilla y volvía a subir de golpe justo al entrar). Ahora llega en una rampa lisa. Lo mismo en los demás puentes donde pasaba algo parecido.',
  ] },
  { v: '3.3.71', fecha: '24/12/2026', cambios: [
    '🔒 Arreglado (Darío): las parcelas que otros jugadores compraron antes de la 3.3.70 se podían volver a comprar y no se veían sus árboles, porque el servidor no las conocía hasta que su dueño abriera la versión nueva. Ahora el servidor las coge ya de las partidas guardadas, con sus árboles plantados.',
  ] },
  { v: '3.3.70', fecha: '24/12/2026', cambios: [
    '🔒 (Darío) Las parcelas son de quien las compra, para todos los jugadores: nadie más puede comprarlas ni usarlas. Al pasar por la de otro ves su linde en rojo y de quién es; ves lo que ha sembrado y plantado (y la fruta), pero no puedes talar ni recoger nada.',
    '🗺️ Tus parcelas salen marcadas en verde, con toda su área, en el minimapa y en el mapa de la pausa.',
    '🛤️ Los caminos, arroyos y cañadas ya no se pueden comprar: las parcelas están a los lados.',
    '🏷️ Las que compraste antes, quedan a tu nombre en cuanto entres al juego (si otro la compró antes en el servidor, te devuelven el dinero).',
  ] },
  { v: '3.3.69', fecha: '24/12/2026', cambios: [
    '🏷️ Ya están todas las parcelas del Catastro de los pueblos del mapa grande: unas 350.000 en venta (antes faltaban las de algunos pueblos).',
  ] },
  { v: '3.3.68', fecha: '23/12/2026', cambios: [
    '🏷️ Parcelas en venta también en los pueblos del mapa grande, de Sanabria a Zamora: ya son unas 250.000 del Catastro. Igual que en la comarca de Valde, párate dentro de una y verás su linde, qué es y lo que cuesta. Las de algunos pueblos aún se están descargando y llegarán en la próxima versión.',
  ] },
  { v: '3.3.67', fecha: '23/12/2026', cambios: [
    '🍎 (Darío) Frutales para plantar en tus fincas: manzano, peral, cerezo, ciruelo, nogal, almendro, avellano y el castaño. Se compran en las cooperativas y en Agro Valde, como los demás plantones.',
    '🧺 Ya grandes dan fruta (de la normal y de cáscara: castañas, nueces, almendras, avellanas): se ve madura en la copa. A pie, a su lado, «Recoger»; o toda la finca de una vez con una cuadrilla. Vuelve a madurar cada 30–45 min, y en su temporada de verdad da la cosecha entera; fuera de ella, el 40 % (ahora en invierno ninguno está en temporada: las castañas acaban el 15 de diciembre).',
    '💶 La fruta va a tu almacén y se vende en Agro Valde y las cooperativas, o algo más cara en tiendas y fruterías, restaurantes, panaderías y bares. Los frutales también se pueden talar para leña.',
  ] },
  { v: '3.3.66', fecha: '23/12/2026', cambios: [
    '🏷️ (Darío) Ya se puede comprar cualquier parcela de alrededor de los pueblos: más de 43.000 del Catastro, campos, prados y montes. Párate dentro, a pie o con el coche, y verás su linde en amarillo con mojones, su tamaño, qué es y lo que cuesta.',
    '🌳 Los árboles de tu parcela son tuyos: tálalos uno a uno a pie con la nueva motosierra (120 € en Agro Valde) o todos con la pala forestal del tractor. Dan leña para vender.',
    '🌾 En tus parcelas puedes plantar árboles o poner cereal. Si es monte, primero quítale los árboles; luego a arar y sembrar como en cualquier finca.',
  ] },
  { v: '3.3.65', fecha: '23/12/2026', cambios: [
    '✈️ Daños en avionetas, hidroavión y helicópteros (petición de Darío): cada aparato tiene sus zonas de choque (alas, morro y hélice, fuselaje, aleta y estabilizador de cola, tren o flotadores; en el helicóptero rotor, cabina, botalón, cola y patines) y el golpe se ve justo donde ha sido: la chapa se abolla, la punta del ala se dobla, la aleta se tuerce, la hélice o una pala del rotor se curvan. Muy tocado echa humo.',
    '🚗💥✈️ Si chocas con el coche contra un avión o un helicóptero, aunque esté aparcado, el aparato se daña (y tu coche también). Lo mismo entre aparatos: si le das con la avioneta al hidroavión, los dos se llevan el golpe, cada uno en la zona donde ha sido. Un golpe en la punta del ala hace girar al avión aparcado.',
    '🛩️ Los daños cambian cómo vuela: con un ala rota tira hacia ese lado, con la cola tocada el morro baila, con el rotor tocado el helicóptero sube peor y sin rotor de cola se va girando. En el hangar o en su H lo dejan todo como nuevo.',
  ] },
  { v: '3.3.64', fecha: '23/12/2026', cambios: [
    '🚒 Ranking de bomberos (Darío): en Pausa → 🏆 Ranking hay una pestaña nueva «Bomberos» con quién ha apagado más incendios, los incendios más virulentos (los que llegaron a tener más focos ardiendo a la vez), los que se apagaron más rápido y quién ha soltado más agua. Cada incendio sale con quién lo apagó, el pueblo, si fue con avioneta o con helibalde y el día.',
    '🏅 Al apagar un incendio te avisa si ha sido el más grande que has apagado o tu récord de rapidez, y sale en «Lo último en la comarca» para los demás. Los incendios que ya habías apagado cuentan en el total.',
  ] },
  { v: '3.3.63', fecha: '22/12/2026', cambios: [
    '🪧 Junquera de Tera (reporte de Darío): el camino que sale a la N-525 por sus ramales ya tiene cartel de dirección antes del cruce (Rionegro del Puente y Puebla de Sanabria recto, Vega de Tera y Benavente a la derecha). Lo mismo en otros 12 cruces parecidos de la comarca.',
  ] },
  { v: '3.3.62', fecha: '21/12/2026', cambios: [
    '🌉 Montamarta (reporte de Darío): donde el AVE pasa por encima de la N-630, las dos vías van ahora sobre el viaducto (antes una iba por el suelo, debajo del tren).',
    '🛣️ Puente del tren a 4,7 km de Montamarta: la carretera baja y pasa por debajo con gálibo de sobra (antes iba casi pegada al tablero y medio enterrada), y el puente es más largo.',
    '🛣️ Cerca de Cubillos ya no desaparece la N-630: los tramos rectos muy largos se reparten bien por las zonas del mapa.',
    '🏪 Local recién comprado (Darío, Benavente): ahora se ve su puerta y sus escaparates aunque aún no hayas elegido qué negocio abrir. Pasaba en todos los locales de fuera.',
  ] },
  { v: '3.3.61', fecha: '20/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 19 zonas de árboles más, 15 trazos de suelo más, 1 desnivel más',
  ] },
  { v: '3.3.60', fecha: '20/12/2026', cambios: [
    '🧠 Menos memoria (Darío): ahora el juego solo guarda lo que tienes alrededor. Las casas y encinas de toda la comarca ya no se quedan en memoria: se tienen las de unos 3 km a tu alrededor, y según te mueves se sueltan las que dejas atrás y se cargan las que vienen (como en los demás juegos de mundo abierto).',
    '📉 Lo que ya está en la tarjeta gráfica (suelo, calles, casas, puentes, agua, vía) ya no se guarda dos veces, también en los móviles buenos y en el ordenador (antes solo en la versión ligera). Medido: en Valde de 474 a ~386 MB, en Mombuey de 472 a ~383 MB y en Zamora de 595 a ~404 MB.',
    '🌳 Los árboles del pueblo ocupan menos (sus datos van compactos).',
  ] },
  { v: '3.3.59', fecha: '20/12/2026', cambios: [
    '🏪 Arreglado (Darío): al entrar o salir de un bar, una tienda, tu negocio o tu casa, arriba salía «Villar de Farfón» (y en el mapa te ponía allí, y en «Lo último en la comarca» decía que habías llegado a Villar de Farfón). Ahora siempre cuenta el pueblo de la puerta por la que has entrado.',
  ] },
  { v: '3.3.58', fecha: '20/12/2026', cambios: [
    '🛣️ Carreteras al ras del terreno (Darío): el terreno bajo la carretera se rebajaba en zanjas de hasta 80 m de ancho y la carretera quedaba en alto, con caídas a los lados. Ahora solo se ajusta el trozo de terreno que pisa la carretera; las carreteras que iban a más de 1 m del suelo pasan del 22 % al 6 % (las que quedan son sobre todo rampas de puentes).',
    '⛰️ Menos terraplén: la carretera sube menos sobre los baches del terreno y, donde aún va un poco alta, el lateral baja en talud tendido (1:3) en vez de caer de golpe. La N-631 y las demás carreteras que cruzan cerca de Valde ya no se tratan como calles del pueblo (iban hasta 1,5 m por encima).',
    '↪️ Curvas de verdad en las calles: los codos de las calles se redondean con más radio (antes un giro de 90° salía casi en ángulo recto, de 3 m de radio; ahora de 6 a 18 m). Los cruces siguen en ángulo.',
    '📈 Las subidas y bajadas siguen suaves, sin escalones (como en la 3.3.54).',
  ] },
  { v: '3.3.57', fecha: '20/12/2026', cambios: [
    '🏘️ Plazas y triángulos entre calles a nivel (reporte de Darío en la Plaza de la Iglesia de Mombuey: «socavones, rotondas huecas, desniveles imposibles»): las calles van niveladas y el terreno de dentro de una plaza rodeada de calles quedaba hasta metro y medio por debajo, como un hoyo con taludes por todos los lados. Ahora las manzanas pequeñas sin casas que quedan encerradas entre calles se rellenan hasta la altura de las calles de alrededor, y se camina y se conduce por encima.',
    '🛣️ Calles de los pueblos sin terraplenes de más: desde la 3.3.54 las calles de todos los pueblos menos Valde podían rebajar el terreno 1 m en cuadros de 40 m, y cada cuadro bajaba hasta la calle más baja que lo cruza, dejando las demás en alto. Vuelven a 0,5 m como antes.',
  ] },
  { v: '3.3.56', fecha: '20/12/2026', cambios: [
    '💧 Orillas de los embalses en su sitio (Darío): el terreno va en cuadros de 40 m y la ladera de la orilla cortaba el agua hasta 40 m antes del borde de verdad, dejando franjas y cuñas de tierra dentro del agua. Ahora el borde de cada cuadro se ajusta para que el agua llegue justo a la orilla que marca el mapa (franjas de tierra dentro del agua: de unas 2.300 a unas 800 muestras, todas de pocos metros).',
    '🏞️ Embalse de Valparaíso junto a la presa: el trozo pegado a la presa tenía el agua 2,6 m por debajo del fondo y se veía un llano oscuro en lugar de agua. El nivel del agua ya no queda nunca por debajo del agua que trae el propio relieve.',
  ] },
  { v: '3.3.55', fecha: '20/12/2026', cambios: [
    '💧 Embalses con fondo de verdad (Darío, hidroavión en Agavanzal): dentro de los embalses quedaban llanos a ras del agua (el relieve del mapa es la lámina del día en que se tomó), y al ir a cargar agua el avión se posaba en «tierra». Ahora el fondo de todos los embalses y lagunas baja bajo el agua, más hondo hacia el centro (hasta 10 m), así que el agua que ves es agua en toda su extensión: los trozos de suelo falso bajan de unos 5.200 puntos medidos a ninguno (quedan solo las islas de verdad y la orilla). Tampoco hay encinas dentro del agua.',
  ] },
  { v: '3.3.54', fecha: '20/12/2026', cambios: [
    '🛣️ Subidas y bajadas de las carreteras sin escalones (Darío): la rasante se suaviza ahora por metros a lo largo de la carretera (de unos 150 m en la autovía a unos 30 m en las calles), no por puntos. Antes, lejos de Valde y en las curvas, la carretera copiaba los escalones del terreno y cambiaba de pendiente a golpes; los cambios bruscos de pendiente bajan de unos 2.400 a menos de 300 en todo el mapa.',
  ] },
  { v: '3.3.53', fecha: '20/12/2026', cambios: [
    '🌳 Planta árboles en tus fincas: en las cooperativas y en Agro Valde venden plantones de pino, encina, roble, chopo y castaño (de 2 a 4 € cada uno, en lotes de 10, 50 o 250).',
    '✍️ A pie, dentro de tu finca y con plantones, «Plantar aquí»: uno a uno donde quieras, para hacer el dibujo que te guste. Si llevas varias especies, puedes cambiar de una a otra.',
    '🚜 O en filas con el tractor y la plantadora (500 € en Agro Valde): en el menú de la finca, «Plantar árboles», eliges la distancia entre árboles (4, 6 u 8 m) y la especie, y lo haces tú o con el GPS. En el cuadro de la izquierda ves los hoyos que faltan.',
    '🌲 Crecen con el tiempo de verdad (aunque cierres el juego): de plantón con su tubo protector a árbol grande en 40 min (chopo) a 2 h (encina). Ya grandes, con «Limpiar el terreno» los talas y te dan leña.',
  ] },
  { v: '3.3.52', fecha: '20/12/2026', cambios: [
    '🌙 Mira de visión nocturna: cuando se enciende de noche, la retícula del visor también se ve en verde luminoso, como en una mira de verdad, con un punto en el centro. Antes las líneas eran negras y casi no se veían.',
  ] },
  { v: '3.3.51', fecha: '20/12/2026', cambios: [
    '📦 Tu almacén: botón 📦 arriba (o tecla I, o en la pausa). Ves cuántos kilos tienes de cada cosecha y de leña, la caza y la pesca que llevas, tus semillas, tus aperos y tus fincas, con lo que te dan por cada cosa y dónde venderla.',
    '🪵 Talar da madera: cada árbol que quitas al limpiar tu finca deja leña en tu almacén (según lo grande que sea).',
    '🌾 Más sitios para vender: además de la Cooperativa del Tera (Rionegro del Puente) hay cooperativas en Mombuey, Puebla de Sanabria, Alcañices, Ferreras de Abajo, Tábara, Camarzana de Tera, Santibáñez de Vidriales, Carbajales de Alba, Benavente y Zamora. Agro Valde también te compra el grano y la leña. Todas salen en el mapa con su nombre.',
    '🥖 Los comercios te compran lo que usan, un poco mejor pagado pero en poca cantidad cada vez: panaderías (trigo, centeno y leña), restaurantes (patatas y leña), tiendas (patatas, cebada y leña), bares (leña) y carnicerías (alfalfa y cebada). Al entrar llevando algo de eso, te lo preguntan.',
  ] },
  { v: '3.3.50', fecha: '20/12/2026', cambios: [
    '🚜 Aperos de labranza nuevos, más parecidos a los de verdad: pala forestal (cargador frontal con cazo de dientes y garfio), arado de vertedera reversible de 3 cuerpos con su rueda, sembradora de discos con tolva, escalerilla y rodillo, pulverizador con depósito y barras de 12 m abiertas, y cabezal de cosecha con molinete, barra de corte y sinfín.',
    '⚙️ Se mueven al trabajar: gira el molinete y el sinfín del cabezal, giran los discos, las ruedas y el rodillo, y el pulverizador echa el chorro por las boquillas mientras avanzas.',
  ] },
  { v: '3.3.49', fecha: '20/12/2026', cambios: [
    '🗺️ Mientras trabajas tu finca con el tractor sale a la izquierda un cuadro grande con la parcela en zoom: lo ya hecho se pinta de otro color (sembrado en verde, arado en marrón, fumigado en azul, cosechado en pajizo), la línea amarilla es lo que te queda por recorrer y la flecha eres tú. Al limpiar se ven los árboles que quedan. Se quita al acabar o al bajarte.',
  ] },
  { v: '3.3.48', fecha: '19/12/2026', cambios: [
    '📦 Envíos desde tus negocios: en el menú de tu local, «📦 Envíos» enseña los pedidos de tus clientes para casas del pueblo, otros negocios u otros pueblos, con lo que piden y lo que vale.',
    '🚶 Llévalo tú (a pie, en coche, en moto o volando) y al entregarlo a tiempo cobras el pedido y el porte. O 🛵 mándalo con un repartidor: le pagas el porte y cobras el pedido cuando llega.',
    '⭐ Cada 5 minutos hay pedidos nuevos. Cuanto mejor reformado esté el negocio, más pedidos y mejor pagados.',
  ] },
  { v: '3.3.47', fecha: '19/12/2026', cambios: [
    '🚜 Al llegar a tu finca con el tractor (dentro o junto a la linde, también parado en el cartel) y parar, te pregunta «¿Qué quieres hacer?». Antes solo salía si parabas dentro del campo, y en el cartel no salía nada.',
    '🪓 Limpiar el terreno: si hay árboles dentro de tu finca, con la pala forestal (350 € en Agro Valde) los talas y los retiras pasando cerca con el tractor. Una vez talados no vuelven a salir.',
    '💧 Fumigar: con el pulverizador (450 € en Agro Valde) fumigas lo sembrado mientras crece y la cosecha sale un 15 % mayor (y un 25 % más si además la araste).',
    '🛰️ Cada labor (limpiar, arar, sembrar, fumigar, cosechar) la puedes hacer conduciendo tú, con la guía en el mapa, o con el GPS: el tractor va solo haciendo pasadas de ida y vuelta por toda la finca. Si tocas la dirección, tomas tú el control.',
  ] },
  { v: '3.3.46', fecha: '19/12/2026', cambios: [
    '🌳 Los animales que huyen ya no se quedan clavados contra un árbol, una tapia o una casa: lo rodean por el lado bueno y, si por ahí no pasan, prueban por el otro.',
    '🐗 Si le fallas el tiro a un jabalí, se revuelve: el más cercano (a menos de 70 m) viene a por ti a toda velocidad. Si te alcanza te tira al suelo y te quita vida; sigue de largo y vuelve a embestir una vez más. Dispárale mientras viene (de frente es más fácil acertar) o apártate.',
  ] },
  { v: '3.3.45', fecha: '19/12/2026', cambios: [
    '🛎️ Ya puedes comprar en tus propios negocios. Al entrar en uno tuyo (o en su barra o mostrador) te pregunta: «Comprar algo» o «Editar el local». Lo que compras en lo tuyo te sale a mitad de precio.',
    '⚡ En la carta de tu negocio, y en la de los negocios de otros jugadores, ahora pone lo que te da cada cosa: 🍞 hambre, ⚡ energía y ❤️ vida, igual que en los bares y tiendas del pueblo.',
    '💼 Al entrar también ves cuánto te da tu negocio cada día del juego, cómo de reformado está y cuántos clientes tiene.',
  ] },
  { v: '3.3.44', fecha: '19/12/2026', cambios: [
    '📣 «Lo último en la comarca» dice ahora cómo va: «Al día» con cuántas cosas hay, o qué falla si no puede leer el registro del servidor (antes se quedaba vacío sin decir nada). Si una petición se queda colgada, se vuelve a intentar sola.',
  ] },
  { v: '3.3.43', fecha: '19/12/2026', cambios: [
    '🔌 El coche eléctrico se carga solo mientras está guardado en tu garaje: en 20 minutos de juego tiene la batería llena. En el garaje ves cómo va la carga.',
    '🚆 Los puentes y viaductos del tren regional ya tienen tablero, pretiles y pilas. Antes la vía iba flotando en el aire, como en el viaducto de 300 m junto a Robledo.',
    '🌉 Puente de San Francisco (Puebla de Sanabria): el tablero sube poco a poco hacia el pueblo y ya no acaba en una cuesta como un muro (10 m de subida en 12 m). Igual en los demás puentes que acaban al pie de una cuesta.',
    '⭕ Rotondas pequeñas con isleta y bordillo a la altura de la calzada. Antes el centro quedaba hundido y parecía roto, como en la de la Plaza de la Fuente Vieja de Puebla.',
  ] },
  { v: '3.3.42', fecha: '18/12/2026', cambios: [
    '📯 Reclamos de caza en la Armería El Tera: de corzo (35 €), bramador de ciervo (60 €), de jabalí (30 €), de perdiz (25 €) y chilla para zorro (15 €). Se compran una vez y valen para siempre.',
    '🦌 A pie en el monte, lejos del pueblo, pulsa R, 📯 o Y en el mando: suena la llamada y, si hay animales de esa especie cerca y es su hora, contestan y vienen hacia ti hasta quedarse a unos metros, mirando y con menos miedo. Te avisa de por dónde vienen y a qué distancia.',
    '🔥 En el celo del corzo (15 de julio a 15 de agosto) y en la berrea del ciervo (septiembre y octubre) se oyen mucho más lejos. Con varios reclamos, cada llamada usa el siguiente. También sirven para las fotos del álbum.',
  ] },
  { v: '3.3.41', fecha: '18/12/2026', cambios: [
    '🚓 Guardia Civil más tranquila: sus coches ya no corren más que el tuyo, se te echan menos encima, solo te empujan para cruzarte el coche con 4 estrellas, los refuerzos llegan cada 8 s, los controles en la carretera salen solo con 3 estrellas y tras 40 s, y se les despista antes (110 m y 9 s en el pueblo, 200 m y 11 s en la autovía y las nacionales).',
    '⏱ Marcador de diferencias arriba a la izquierda: todos los corredores en orden, con los segundos que te lleva cada uno (+, en rojo) o que le llevas tú (−, en verde), al momento.',
  ] },
  { v: '3.3.40', fecha: '18/12/2026', cambios: [
    '🏁 Carreras contra la CPU: ahora sales cuarto, detrás de los tres rivales, así no te llevas los golpes de los que vienen detrás.',
    '😇 Salida limpia: los primeros 25 segundos (o 500 m) los rivales no te taponan ni te embisten; si vas justo delante, se abren para adelantarte o levantan el pie. Después, a por todas: te cierran el hueco y te bloquean como antes.',
    '💥 Los rivales también se llevan golpes: chocan entre ellos y con los coches del tráfico, se abollan, pierden velocidad y se salen de su carril. Intentan esquivar el tráfico, pero a veces no les da tiempo.',
    '🚓 La Guardia Civil también va a por los rivales: si un corredor pasa por un pueblo a más de 60 km/h, sale una patrulla a por él, lo empuja y, si lo alcanza, lo para y pierde 10 segundos.',
  ] },
  { v: '3.3.39', fecha: '18/12/2026', cambios: [
    '📣 «Lo último en la comarca» (en la pausa) funciona mejor: al abrirlo carga todo lo de los últimos días, no solo lo que pasó desde que entraste, y también se apunta lo de quien juega sin nombre.',
    '🕒 El registro va por días (Hoy, Ayer…), con lo que ha pasado a la izquierda y la hora a la derecha.',
    '📍 Ahora se apuntan muchas más cosas: en qué pueblo empieza cada uno y por qué pueblos va pasando (a pie, en coche, en avioneta…), accidentes con el coche, detenciones y huidas de la Guardia Civil, desmayos, trabajos terminados, viajes en tren y en taxi, despegues y compras (fincas, tractores, tuning, armería, tienda de fotos…).',
    '🔔 Lo más llamativo de los demás (compras de casas y locales, carreras, accidentes, detenciones…) te sale arriba en la pantalla mientras juegas; lo de ir de pueblo en pueblo solo queda en el registro.',
  ] },
  { v: '3.3.38', fecha: '18/12/2026', cambios: [
    '🚆 Los trenes son los mismos para todos: van con horario según la hora real, así que si ves llegar un tren a la estación, el que juega contigo ve ese mismo tren en el mismo sitio. Antes cada uno tenía los suyos.',
    '🕐 Regional: sale uno cada hora en cada sentido. En la vía única se cruzan en las estaciones, por la vía de cruce, y si hace falta uno espera en el andén a que pase el de frente. Nunca hay dos en el mismo tramo.',
    '🚄 AVE: uno cada 15 minutos en cada sentido, cada uno por su vía; el que llega a Zamora da la vuelta y sale hacia Sanabria AV. Ya no pasa por encima de la vía del regional al salir de Zamora: va por la suya, al lado. En Sanabria AV, los que van a Zamora salen del andén del otro lado.',
    '🎬 Vista de cine en el tren: la cámara va haciendo planos (alrededor del tren, a ras de vía, fija viéndolo pasar, desde el aire, de frente...) con acercamientos y alejamientos. Botón 🎬 en el panel del viaje; si mueves la cámara tú, se para un rato.',
    '⏭ Como el tren es de todos, ya no se puede adelantar el tiempo: «Siguiente parada» y «Llegar» te dejan directamente en la estación, y el tren sigue su horario.',
  ] },
  { v: '3.3.37', fecha: '18/12/2026', cambios: [
    '🗺️ Eliges dónde empezar ANTES de que cargue nada: el mapa de pueblos sale a los 2 segundos y luego se carga el mundo ya en ese sitio (antes se cargaba todo, elegías y volvía a colocarlo).',
    '📱 Versión ligera para móviles normalitos: si tu móvil va justo (o es un iPhone), carga solo lo que hay a 12 km del pueblo que elijas, con texturas más pequeñas y menos árboles, coches y gente. Usa menos de la mitad de memoria. En el mapa de salida puedes cambiar entre «versión ligera» y «mapa entero». Para ir más lejos: Pausa → «Empezar en otro pueblo».',
    '🏙️ Al empezar en una ciudad (Zamora, Benavente…) ya no apareces en una explanada solo con la carretera: la pantalla de carga espera a que estén hechos los edificios de alrededor.',
    '🏗️ Los edificios de las ciudades salen antes al llegar en coche (se construyen según se ve y por tiempo, no a trocitos), y un aviso «Cargando edificios de la zona…» te dice cuándo faltan.',
    '🚪 Al salir de un bar, tienda o local ya no está todo vacío: mientras estás dentro, el pueblo de fuera se queda cargado.',
  ] },
  { v: '3.3.36', fecha: '18/12/2026', cambios: [
    '🔍 Prueba del dispositivo al entrar: antes de descargar el mapa, el juego mira la tarjeta gráfica, la memoria y si se cerró las veces anteriores, hace una prueba gráfica de un segundo y te dice si tu móvil u ordenador es apto, apto en calidad media o baja, o no apto. Con la calidad en «Auto» empieza ya en la recomendada; si no es apto, puedes intentarlo igualmente en calidad baja.',
    '📱 Si el juego se cerró cargando o al poco de jugar, la próxima vez empieza con menos calidad él solo.',
  ] },
  { v: '3.3.35', fecha: '18/12/2026', cambios: [
    '🚓 La Guardia Civil, un poco menos terca: se les despista antes (120 m y 11 s en el pueblo y el campo, 230 m y 13 s en la autovía y las nacionales), los refuerzos llegan más espaciados, solo te empujan para cruzarte el coche con 3 estrellas o más, y los controles en la carretera salen con 2 estrellas, tras un rato de persecución y menos a menudo.',
    '🌊 Presa de la central (cerca de Valparaíso): el camino de servicio solo va en alto y con pretiles encima de la presa. Antes seguía como un puente más allá de la presa y acababa en una curva en V muy rara.',
    '🧱 Los pretiles de piedra de los puentes son ahora muros macizos: les faltaba la cara de dentro y desde el propio puente se veían como una lámina sin grosor. La piedra de encima ya no sale estirada.',
  ] },
  { v: '3.3.34', fecha: '17/12/2026', cambios: [
    '📱 iPhone que se cerraban a los pocos segundos de jugar: en iPhone las imágenes grandes (fotos aéreas de los pueblos, fachadas, suelos) se cargan a la mitad de tamaño. La tarjeta gráfica pasa de unos 260 MB a unos 90 MB; de cerca se ven algo menos nítidas, pero el juego ya no se queda sin memoria. Además entra antes.',
  ] },
  { v: '3.3.33', fecha: '17/12/2026', cambios: [
    '📱 iPhone que se cerraban al cargar: el registro mostró que caían justo en el primer dibujo, al mandar de golpe toda la escena a la tarjeta gráfica con la memoria aún llena. Ahora, en iPhone, la carga hace pausas y prepara los gráficos por partes («Preparando gráficos…») antes de empezar. Tarda un poco más, pero no se cae.',
  ] },
  { v: '3.3.32', fecha: '17/12/2026', cambios: [
    '📱 iPhone que se cierran al cargar: el registro de fallos apunta ahora cada paso de la carga (suelo, calles, árboles, comarca, primer dibujo...), para saber exactamente en cuál se queda sin memoria y recortarlo.',
  ] },
  { v: '3.3.31', fecha: '17/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.3.30', fecha: '17/12/2026', cambios: [
    '📱 Móviles a los que no les carga el juego: si el navegador cierra la página de golpe, el registro del fallo ya no se pierde aunque vuelva a caerse al cargar o no haya cobertura; se guarda en el teléfono y se manda en cuanto se pueda, para poder encontrar la causa.',
  ] },
  { v: '3.3.29', fecha: '17/12/2026', cambios: [
    '🚓 Guardia Civil más dura en las persecuciones: las patrullas apuntan a donde vas a estar, trazan mejor las curvas, no frenan al alcanzarte y, con 2 estrellas o más, te empujan por la aleta trasera para cruzarte el coche.',
    '🛣️ En la autovía y las nacionales llevan motor de sobra para alcanzar cualquier coche (también los deportivos trucados), siguen la propia carretera y aparecen por tu carril desde atrás, ya lanzadas. Allí te ven de lejos: para perderlas hay que sacarles más de 300 m durante 18 s.',
    '🚧 Controles: si sigues huyendo por la autovía o una nacional, otras dos patrullas te cortan la calzada 500 m más adelante. Queda un hueco por el arcén para quien lo sepa pasar; al llegar, salen detrás de ti.',
    '🔧 Arreglado: fuera de los pueblos, las patrullas que venían a por ti salían a veces en Valde, a kilómetros, y nunca llegaban. Si dos patrullas te rodean y vas casi parado, también te detienen.',
  ] },
  { v: '3.3.28', fecha: '17/12/2026', cambios: [
    '🏁 Cada centro de competición tiene ahora su explanada de asfalto junto a la carretera, con plazas pintadas, parrilla de cuadros y un cartel grande: ahí se juntan los coches para competir.',
    '👥 Carreras entre jugadores: en el menú del centro, «👥 Esperar jugadores» abre una sala. Los que estén cerca reciben un aviso y, al llegar al centro, pueden unirse. Quien abrió la sala da la salida y todos salen a la vez; al final sale la clasificación con los tiempos de cada uno.',
    '🤖 Si no quieres esperar, «Contra la CPU» sigue siendo la carrera de siempre contra tres rivales, que ahora van un 20 % más rápido y aceleran más.',
    '🚗 En la parrilla los coches salen más separados y ya no se tocan nada más empezar.',
  ] },
  { v: '3.3.27', fecha: '17/12/2026', cambios: [
    '🏆 Centros de competición: todas las carreras de cada pueblo están ahora juntas en un solo sitio. En cada pueblo hay un centro (columna dorada y cartel de cuadros; en el mapa sale con 🏆). Acércate, pulsa E (o Sí) y elige la prueba: carrera contra tres rivales o contrarreloj contra tu récord.',
    '🏘️ Ya no solo en Valde: hay centro en los 145 pueblos de la comarca, con su vuelta por las calles del pueblo y carreras hasta los pueblos vecinos (y hasta Valde, si está a menos de 14 km). En los de alrededor de Valde también hay rally por los caminos.',
    '🚗 Si llegas andando al centro, te prestan un deportivo para la prueba. Desaparecen las columnas rojas y moradas sueltas por el mapa; tus récords de siempre se conservan.',
  ] },
  { v: '3.3.26', fecha: '17/12/2026', cambios: [
    '🛩️ Nuevo hidroavión de bomberos (amarillo y rojo, EC-AGUA) aparcado en el aeródromo de Valde, junto a la pista: lleva flotadores, así que puede posarse en los embalses, navegar despacio por el agua y volver a despegar desde ella.',
    '🔥 Con él también se cogen los encargos de incendio del aeródromo: carga agua rozando o posándote en el embalse y suéltala sobre las llamas con E (o 💧).',
  ] },
  { v: '3.3.25', fecha: '16/12/2026', cambios: [
    '🛹 Calles de los pueblos sin «skatepark» (reporte de Darío en Cernadilla): el terreno entre calles se hundía hasta 6 m por debajo de ellas y las calles quedaban en terraplenes. Ahora, en las calles de pueblo, el terreno baja como mucho medio metro y la calle va a ras del suelo. Corregido en todos los pueblos.',
    '🌉 Rampa del puente del camino sobre la autovía cerca de Mombuey: el camino del mapa se acababa 20 m antes del puente y la rampa subía 6 m de golpe. Ahora el terraplén sigue recto hasta llegar al suelo, con una pendiente suave. Igual en todos los puentes con caminos cortados.',
  ] },
  { v: '3.3.24', fecha: '16/12/2026', cambios: [
    '🏪 Ya no hay pueblos sin locales en venta: Villaseco del Pan, Flechas, San Pelayo, Otero de Sariegos y las aldeas que tenían solo 1 o 2 ya tienen sus 5 (en las aldeas pequeñas, alguno puede estar a las afueras o en una nave). Los locales que ya había siguen en su sitio.',
  ] },
  { v: '3.3.23', fecha: '16/12/2026', cambios: [
    '🧭 Al ir en coche, la señal de entrada o salida del pueblo que tienes delante sale también en grande abajo en la pantalla, como los carteles de dirección.',
    '🛣️ Entradas a la autovía con su cartel: al empezar cada ramal de entrada (A-52, A-66, A-6, A-11…) un panel azul dice a qué pueblos y ciudades lleva ese sentido, con los km; y en los cruces de antes, la fila del ramal lleva la placa de la autovía y esos destinos. También salen en grande en la pantalla.',
  ] },
  { v: '3.3.22', fecha: '16/12/2026', cambios: [
    '🪧 Las señales de entrada y salida de los pueblos, como las de verdad: placa blanca de lamas con las esquinas redondeadas y dos postes; la de entrada con el borde rojo y la de salida con el borde negro y la raya roja en diagonal por debajo del nombre. Los nombres largos van en dos renglones («SANTA COLOMBA / DE SANABRIA»).',
  ] },
  { v: '3.3.21', fecha: '16/12/2026', cambios: [
    '📱 Conducir con el giroscopio del móvil: en Pausa → «Giroscopio en vehículos» elige Suave, Normal o Fuerte. En coche, moto, tractor o lancha giras el móvil como si fuera un volante para torcer; en la avioneta y el helicóptero, además, inclinarlo hacia delante baja el morro y hacia atrás lo sube.',
    '🎯 El centro es la postura del móvil al subir al vehículo (y al salir de la pausa), así que se puede jugar tumbado en el sofá o sentado. El joystick y los botones siguen funcionando a la vez. En iPhone pide permiso la primera vez.',
  ] },
  { v: '3.3.20', fecha: '16/12/2026', cambios: [
    '🛣️ Carreteras más suaves (reportes de Darío y Patxi en Puebla de Sanabria, El Puente y Castellanos): las subidas y bajadas de la carretera se reparten en tramos más largos (unos 35 m) y la carretera ya no se levanta tanto sobre el terreno ni se hunde en él, así que los cambios de rasante bruscos desaparecen.',
    '⛰️ Donde la carretera va por encima del terreno, el lateral baja en talud de tierra hasta el suelo en lugar de un muro casi vertical, sin tapar la calle de al lado.',
    '🔄 Recuperadas 168 rotondas y calles en anillo que faltaban en el mapa grande (entre ellas las rotondas de Puebla de Sanabria): los cruces ya no aparecen cortados.',
    '🚇 Las carreteras que pasan sobre la boca de un túnel del tren ya no quedan enterradas.',
  ] },
  { v: '3.3.19', fecha: '16/12/2026', cambios: [
    '🗺️ Mapa de pausa: al alejar, la foto de fondo estaba corrida 22 km hacia el norte y estirada, así que los pueblos no caían en su sitio (Puebla de Sanabria salía sobre Portugal). Ahora cada pueblo está encima de su foto, también en el minimapa lejos de Valde.',
  ] },
  { v: '3.3.18', fecha: '16/12/2026', cambios: [
    '🌫️ El tiempo, más de Zamora: nieva muy poco (solo en lo más crudo del invierno y de tarde en tarde, y la nevada dura menos). A cambio hay más nieblas por la mañana y más días de lluvia.',
    '🕳️ Arreglado el hueco del suelo en las curvas y cruces de calles (reporte de Patxi en San Pedro de las Herrerías): bajo algunas calles el terreno se hundía en una zanja y por debajo del borde se veía el vacío. Ahora el terreno solo baja hasta la calle y, donde la calle va un poco alta, cae un talud de tierra hasta el suelo. Corregido en todo el mapa.',
  ] },
  { v: '3.3.17', fecha: '16/12/2026', cambios: [
    '🛣️ La carretera de Linarejos a Robledo, a su paso por Santa Cruz de los Cuérragos, ya va por donde se ve en la foto aérea y en el minimapa: en el mapa de origen hacía una curva en S que se subía al camino de al lado.',
  ] },
  { v: '3.3.16', fecha: '16/12/2026', cambios: [
    '🚇 Túneles de tren de verdad: ahora son tubos huecos metidos en la montaña, de boca a boca. Desde fuera se ve la luz del otro lado y el tren entra en el túnel en vez de desaparecer.',
    '🏗️ Cada boca tiene su muro de hormigón con la embocadura en arco, una trinchera que llega hasta ella y el monte por encima (antes la montaña tapaba la entrada y había un fondo negro).',
    '🔦 Por dentro, la bóveda se va oscureciendo y tiene lámparas cada 25 m. Las dos vías del AVE van juntas en un túnel ancho.',
    '🚶 Se puede entrar andando o en coche por la vía (¡cuidado con los trenes!) y la cámara se queda dentro del túnel.',
  ] },
  { v: '3.3.15', fecha: '16/12/2026', cambios: [
    '🌊 Presa de Valparaíso: la carretera de la coronación va a nivel de punta a punta. Antes bajaba hacia un lado y el coche acababa metido dentro del muro de la presa.',
    '🪧 Más carteles de dirección en los cruces (unos 180 más en todo el mapa), como el de la N-631 con la ZA-912 a la entrada de Valde, que no tenía ninguno: en los cruces con ramales, el cartel se quedaba sin poner.',
  ] },
  { v: '3.3.14', fecha: '16/12/2026', cambios: [
    '🛣️ Carreteras más realistas: la carretera manda y el terreno se adapta a ella. Donde una loma tapaba la calzada (sobre todo lejos de Valde, hacia Zamora y Benavente) ahora el monte se rebaja y la carretera se ve entera.',
    '🔭 A lo lejos las carreteras ya no se ven a trozos, como enterradas: se ven completas hasta donde alcanza la vista.',
    '↪️ Curvas suaves: cada curva es un arco con el radio de su tipo de vía (amplias en la autovía y las nacionales, más cerradas en las calles), y se acabaron los quiebros donde el mapa partía una carretera en dos.',
    '⛰️ La rasante es más lisa: menos baches y subidas bruscas siguiendo cada bulto del terreno.',
    '〰️ Rayas pintadas coherentes en los cruces: las líneas de una carretera ya no se cruzan por encima de la otra; la principal sigue con sus rayas y la que llega se corta en el borde.',
    '🌉 Puentes sin caídas: los de los embalses suben con una rampa larga por la carretera de llegada (antes era un escalón al empezar el puente) y las rampas de los pasos elevados no pasan del 12 % (antes hasta el 25 %).',
  ] },
  { v: '3.3.13', fecha: '16/12/2026', cambios: [
    '🗺️ Mapa para elegir pueblo: al girar el móvil, al abrir el teclado del buscador o al cambiar el tamaño de la ventana, el mapa se vuelve a encajar en vez de quedarse descolocado.',
    '🔍 Al acercar, las rayas entre comarcas salen nítidas, el mapa ya no se puede arrastrar fuera del recuadro y no se aleja más de lo que cabe. La rueda del ratón también acerca en Firefox.',
  ] },
  { v: '3.3.12', fecha: '12/12/2026', cambios: [
    '🏪 Locales en venta en todos los pueblos del mapa: 5 en cada pueblo (menos en las aldeas muy pequeñas), 10 en los más grandes (Puebla de Sanabria, Tábara, Alcañices, Camarzana, Santibáñez de Vidriales, Villaralbo, Coreses…), 15 en Benavente y 20 en Zamora. En total, más de 1.700.',
    '🪧 Búscalos por el cartel azul «SE VENDE LOCAL» en la fachada o por el icono en el mapa. Lo compras, eliges qué negocio abres, le pones nombre y te da dinero cada día.',
  ] },
  { v: '3.3.11', fecha: '12/12/2026', cambios: [
    '⏳ La barra de carga avanza poco a poco todo el rato, también mientras se construye el pueblo, en vez de ir a saltos y quedarse parada.',
  ] },
  { v: '3.3.10', fecha: '11/12/2026', cambios: [
    '⚡ El juego carga antes: varios cálculos del arranque (el plano, las casas en venta, las fincas, los viaductos del AVE) recorrían todo el mapa por cada punto y ahora buscan solo lo de alrededor. En nuestras pruebas, unos 12 segundos menos de espera.',
    '🧠 Usa menos memoria (unos 75 MB menos al empezar), para que en el móvil se cierre menos.',
    '📝 Si el juego se cierra de golpe, el aviso que nos llega es mucho más completo (los últimos minutos de partida), para encontrar la causa.',
  ] },
  { v: '3.3.9', fecha: '11/12/2026', cambios: [
    '🚉 Estaciones más elegantes: los andenes tienen marquesina con pilares blancos y techo de madera, bancos, papeleras, farolas, reloj y la franja amarilla de seguridad (en las del regional y en las del AVE).',
    '🏛️ En la estación de Zamora, las marquesinas de los andenes ya no salen como un muro de piedra con ventanas: son marquesinas abiertas.',
    '🚄 La vía del AVE que llega a la estación de Zamora ya no pasa por encima de las casas: sale por su trazado de verdad, junto a la vía del tren de Puebla.',
  ] },
  { v: '3.3.8', fecha: '11/12/2026', cambios: [
    '🧹 Pantalla más despejada: los carteles de la carretera, las indicaciones del GPS, la placa de la vía y los avisos (como «Destino marcado») son más pequeños; la velocidad y el dinero también ocupan menos en el móvil.',
    '🎒 Nuevo botón «Actividades» arriba: dentro van la cámara, el dron, la escopeta y la caña. Si una está en marcha, el botón lleva su icono y al tocarlo la apagas.',
    '📋 Nuevo botón «Encargos» (o tecla J): los encargos ya no están siempre escritos en pantalla; el número te dice cuántos tienes y al tocarlo los ves.',
    '🍽️ Encargos de los restaurantes: con licencia, de vez en cuando un restaurante te pide una pieza de caza o pesca de temporada y te paga un extra al vendérsela.',
    '🚄 El aviso del AVE y del tren regional es ahora una píldora pequeña arriba, con «Llegar ⏭» y «Bajar».',
    '🚪 Los botones que no se pueden usar no salen: bajar del coche en marcha, o saltar, correr y agacharse en el tren.',
    '🌡️ La temperatura va junto a la hora, en la misma píldora. Los jugadores conectados se pliegan en «👥 N» (tócalo para ver quiénes son).',
  ] },
  { v: '3.3.7', fecha: '11/12/2026', cambios: [
    '🏪 Los negocios de verdad, en su sitio: más de 2.200 bares, restaurantes, cafeterías, tiendas, supermercados, panaderías, farmacias, bancos, hoteles, ayuntamientos, colegios, centros de salud, talleres… de Zamora, Benavente, Puebla de Sanabria y los pueblos, sacados de OpenStreetMap con sus coordenadas.',
    '🪧 Cada uno con su nombre en un letrero sobre la puerta y el escaparate de lo que vende. En los bares, cafeterías, restaurantes y tiendas puedes entrar.',
  ] },
  { v: '3.3.6', fecha: '11/12/2026', cambios: [
    '🌊 El Duero a su paso por Zamora ya es un río de verdad (150-300 m de ancho) y no un riachuelo: los ríos anchos (Duero, Esla, Tera…) se dibujan con su lámina de agua completa, que baja tramo a tramo con el río.',
  ] },
  { v: '3.3.5', fecha: '11/12/2026', cambios: [
    '🚄 ¡Ya se puede viajar en AVE! Entre la estación de Zamora y Sanabria AV (Otero de Sanabria), con andenes de 200 m en las dos. En el andén, E / 🚪 compra el billete (15 €) y subes: sale a los pocos segundos y va a 270 km/h; «Llegar ⏭» adelanta el viaje.',
    '🛤️ La vía del AVE llega ahora hasta la estación de Zamora (antes se cortaba a 2 km).',
  ] },
  { v: '3.3.4', fecha: '11/12/2026', cambios: [
    '🪧 Las señales que quedaban dentro de la calzada (en cruces, ramales y autovías) se apartan al arcén; las que no cabían entre dos calzadas se quitan.',
    '🚄 Donde el AVE o el tren pasaban a ras de una carretera había un muro: ahora la carretera cruza por un paso superior o la vía va en puente con hueco (Mombuey, Valcabado, la N-630 y otros cruces).',
    '🏚️ Fuera las casas y naves del Catastro que había en medio de la autovía y de las carreteras (como la de Valdemerilla).',
    '👥 Lejos de Valde (más de 20-30 km, como en Zamora) los demás jugadores, los coches aparcados y los reportes de fallos aparecían en un sitio equivocado: arreglado.',
  ] },
  { v: '3.3.3', fecha: '11/12/2026', cambios: [
    '🧭 Las indicaciones del GPS bajan al centro de la pantalla, entre el mando y los botones (en el móvil ya no tapan la carretera de arriba). Te dicen cuánto falta para el próximo cruce y hacia dónde girar.',
    '🪧 Al acercarte a un cruce, el cartel de la carretera aparece también abajo en grande, con tiempo para leerlo: pueblos, kilómetros y número de carretera. Si llevas ruta, se resalta la fila que tienes que seguir.',
    '🛣️ Señales de los cruces revisadas: cada pueblo aparece por la salida que de verdad lleva a él, con los kilómetros reales por carretera, sin carteles repetidos ni carteles que solo dicen «recto».',
  ] },
  { v: '3.3.2', fecha: '10/12/2026', cambios: [
    '🧠 El juego gasta bastante menos memoria con el mapa grande: lo que queda atrás (casas, relieve y fotos) se suelta antes, y las fotos aéreas grandes del pueblo y de la comarca pesan la mitad. Con el ordenador o el móvil justos, se cuelga menos al viajar lejos.',
  ] },
  { v: '3.3.1', fecha: '10/12/2026', cambios: [
    '🗺️ Con tantos pueblos, ahora eliges dónde empezar en un mapa: comarcas de colores, ríos, embalses y las carreteras generales. Toca un pueblo y «Empezar en…». También puedes saltar a una comarca con sus botones o buscar el pueblo por su nombre.',
    '📣 Aviso en la portada del mapa nuevo, con todos los pueblos que ya hay en el juego.',
  ] },
  { v: '3.3', fecha: '10/12/2026', cambios: [
    '🗺️ ¡El mapa crece! Ahora va de Puebla de Sanabria y el Lago a Benavente y Zamora capital: 96 × 80 km con más de 360 pueblos. Valde sigue en su sitio y el resto se carga a medida que te acercas.',
    '🏙️ Zamora y Benavente son ciudades de verdad, casa a casa con los datos del Catastro: bloques de pisos de ladrillo y revocados, azoteas y calles con su nombre.',
    '🇵🇹 El mapa acaba en la raya con Portugal: las carreteras se cortan en la frontera y no se puede pasar.',
    '🚆 El regional va ya de Zamora hasta Pedralba (118 km, 10 estaciones: Zamora, Carbajales, Ferreruela, Abejera, Sarracín, Cabañas, San Pedro, Linarejos, Puebla de Sanabria y Pedralba), con más trenes. El AVE llega hasta los bordes del mapa.',
    '🪧 Señales de tráfico: entrada y fin de poblado en cada pueblo, carteles en los cruces con los pueblos y sus km, salidas de autovía con sus destinos y placas con la matrícula de cada carretera.',
    '🧭 Siguiendo una ruta en coche, el GPS te avisa del próximo cruce, a lo Garmin: distancia, flecha, lo que pone el cartel y los carriles buenos cuando se conocen.',
    '⛽ Gasolineras también a las afueras de Benavente, Zamora y los pueblos nuevos.',
  ] },
  { v: '3.2.60', fecha: '09/12/2026', cambios: [
    '🪧 Si el dueño del Bar La Plaza le cambia el nombre, el rótulo verde de siempre desaparece y solo queda el letrero nuevo (antes salían los dos solapados).',
  ] },
  { v: '3.2.59', fecha: '09/12/2026', cambios: [
    '⛪ La iglesia está abierta: las dos hojas de la puerta abiertas y, por el hueco, se ve la nave en penumbra con el retablo dorado al fondo.',
    '💡 Con el rótulo de neón comprado, el letrero normal del local desaparece: el neón ocupa su sitio, y el cartel de fuera también se enciende en neón.',
  ] },
  { v: '3.2.58', fecha: '09/12/2026', cambios: [
    '📣 Ahora te enteras de lo que hacen los demás: arriba en la pantalla sale cuando alguien compra una casa o un local, abre un negocio, encuentra un botijo, pasa un radar, gana una carrera, caza un jabalí, pesca una trucha, estrena coche o ropa, tiene 5 estrellas de la Guardia Civil…',
    '📜 En la pausa, «📣 Lo último en la comarca» guarda todo lo que ha pasado en los últimos días.',
  ] },
  { v: '3.2.57', fecha: '09/12/2026', cambios: [
    '⛪ La iglesia tiene por fin su portada: arco de granito con dovelas y una gran puerta de madera claveteada. Dentro, un retablo barroco dorado de verdad, y ya no se cuela un árbol por el techo.',
    '🏠 Las casas tienen una sola puerta, a pie de calle y en el muro que da a la calle; donde antes salían más puertas (o alguna colgada en alto) ahora hay ventanas.',
    '🔧 El taller ya no parece cerrado: la persiana está subida y se ve el coche en el elevador. Por dentro es un taller de verdad (herramientas, cajonera, neumáticos) y no una tienda.',
    '🚪 Al salir de un local o una casa, el círculo blanco de la puerta se apaga hasta que te alejas unos pasos: ya no vuelves a entrar sin querer.',
    '🗺️ Dentro de los locales y las casas sigue el minimapa (y con él la pausa en el móvil), y para los demás jugadores estás en la puerta, no en otro pueblo.',
    '🚑 Los coches atropellan: si te pilla uno a más de 10 km/h sales por los aires y pierdes vida según lo rápido que fuera.',
    '👕 La camiseta GTA Valde lleva un logo grande y con color.',
  ] },
  { v: '3.2.56', fecha: '09/12/2026', cambios: [
    '🪨 Piedra nueva en las casas y los muros: más clara y variada (granito gris, beige y ocre, piedras de muchos tamaños con mortero de cal) y sin cortes entre trozos.',
    '🚛 Tus coches comprados ya no desaparecen cuando quedan siniestrados: la grúa lleva los restos a tu garaje y, si no te queda sitio, al depósito municipal, de donde los recoges gratis para arreglarlos en el taller.',
  ] },
  { v: '3.2.55', fecha: '09/12/2026', cambios: [
    '🏘️ El nombre del pueblo donde estás (abajo a la derecha) tiene una letra nueva: sin cursiva, en mayúsculas espaciadas y con una raya amarilla encima.',
  ] },
  { v: '3.2.54', fecha: '09/12/2026', cambios: [
    '🔤 Nueva tipografía común para todos, Barlow: menús, marcadores, mapa, carteles, letreros de los negocios y la guía se ven igual en cualquier móvil, tablet u ordenador, y no dependen de la letra que traiga cada aparato.',
  ] },
  { v: '3.2.53', fecha: '09/12/2026', cambios: [
    '🌾 Ya no salen sembrados encima de las carreteras (la N-525 en Rionegro del Puente tenía un campo encima): las matas se quedan fuera del asfalto y del arcén.',
  ] },
  { v: '3.2.52', fecha: '09/12/2026', cambios: [
    '🧱 Texturas mucho más realistas, hechas a partir de fotos: la mampostería de piedra ocre y pizarra de las casas, el revoco, el adobe, el ladrillo visto, la sillería de la iglesia, las tejas árabes, el asfalto, el hormigón de las calles, la tierra de los caminos y la hierba.',
    '📱 Ocupan lo mismo que las de antes en la memoria del móvil, así que no hacen que el juego vaya más lento ni que se cierre en el iPhone.',
  ] },
  { v: '3.2.51', fecha: '09/12/2026', cambios: [
    '🧍 Tu personaje, a tu gusto: en la pausa, «🧍 Tu personaje: aspecto y ropa». Hombre o mujer, color de piel y de ojos, peinado (corto, largo, rapado, coleta, rizado o media melena), color del pelo y barba, bigote o perilla. Cambiar el aspecto es gratis.',
    '👕 Nueva tienda Moda Valde, en Valde cerca de la plaza: camisetas, polos, camisas de cuadros, sudaderas, jerséis, chalecos, cazadoras, chaquetas de cuero y traje; vaqueros, chinos, pantalón corto, falda, chándal y pana; deportivas, botas, zapatos y botas de agua; gorras, boinas, sombreros, gorros de lana y gafas. Te lo pruebas delante del espejo y solo pagas lo que te llevas.',
    '🎨 Lo que compras es tuyo para siempre y te lo pones del color que quieras. Los personajes tienen ahora más detalle: tela de cuadros, vaquero y punto, cuerpo de mujer y de hombre, cejas, labios y orejas.',
    '👥 Los demás jugadores te ven con tu aspecto y tu ropa.',
  ] },
  { v: '3.2.50', fecha: '09/12/2026', cambios: [
    '🏪 Cada negocio parece lo que es, por fuera y por dentro: los escaparates enseñan pan en las panaderías, jamones y carne en las carnicerías, medicinas en las farmacias, herramientas en las ferreterías, pescado en las pescaderías, cámaras en la tienda de fotos, escopetas y cañas en la armería…',
    '🥖 Dentro, el fondo y las estanterías son los de su negocio, con su color de pared; el restaurante tiene manteles, platos y copas, y su pared de botellero en vez de la tele del bar.',
  ] },
  { v: '3.2.49', fecha: '09/12/2026', cambios: [
    '🚘 Vista interior de los coches (V / 👁) mucho mejor: salpicadero que tapa el capó como en uno de verdad, cuadro con velocímetro y cuentarrevoluciones con sus números y agujas, volante de cuero, consola con pantalla, palanca de cambios, asientos con reposacabezas y parasoles.',
    '🪞 En ordenador, el retrovisor interior refleja lo que viene detrás.',
    '🎢 Desde dentro, la cabeza se mueve con el coche: se va hacia fuera en las curvas, hacia atrás al acelerar y hacia delante al frenar.',
  ] },
  { v: '3.2.48', fecha: '09/12/2026', cambios: [
    '🚔 Ya puedes robar un coche de la Guardia Civil (o de la policía) si está parado: súbete con E / 🚪 y llévatelo con las luces puestas. Eso sí, son 2 estrellas más y 600 € de multa si te pillan.',
    '⭐ Ahora hay hasta 5 estrellas: con 3 llega la Policía Nacional, con 4 también la Policía Local y más patrullas, y con 5 un helicóptero de la policía te sigue desde el aire (cuesta el doble darles esquinazo). Al perderles de vista, baja una estrella cada vez.',
  ] },
  { v: '3.2.47', fecha: '09/12/2026', cambios: [
    '🌉 Puentes de autovía (como el de la A-52 en Rionegro del Puente): la mediana entre las dos calzadas ya es un tablero continuo y liso, sin agujeros por los que caerse ni escalones.',
  ] },
  { v: '3.2.46', fecha: '09/12/2026', cambios: [
    '🧑‍✈️ Ahora puedes ir de copiloto en la avioneta (1 asiento) o el helicóptero (3 asientos) de otro jugador: acércate con él parado en tierra y pulsa E / 🚪. Para bajarte, cuando aterrice y pare.',
    '👁️ De copiloto, la vista interior (V / 👁) te pone en el asiento de al lado, también en el coche.',
  ] },
  { v: '3.2.45', fecha: '09/12/2026', cambios: [
    '🛸 Ahora ves los drones de los demás jugadores volando, con su nombre encima.',
    '🏎️ Los demás jugadores se mueven mucho más suave: cuando hay alguien cerca se mandan 6-7 posiciones por segundo y el juego dibuja la curva entre ellas (ideal para las carreras).',
  ] },
  { v: '3.2.44', fecha: '09/12/2026', cambios: [
    '🛡️ Guardarraíles en las curvas cerradas de las carreteras (por fuera de la curva) y donde la carretera va alta sobre el terreno, fuera de los pueblos',
    '🛣️ Asfalto continuo: los trozos de calzada, los cruces y los codos casan sin parches',
  ] },
  { v: '3.2.43', fecha: '09/12/2026', cambios: [
    '🚗 Los coches van por el centro de su carril (antes, en las carreteras largas, iban mucho rato por medio)',
    '🛣️ Raya discontinua en el centro de las carreteras de doble sentido, y líneas de borde también en las provinciales',
  ] },
  { v: '3.2.42', fecha: '09/12/2026', cambios: [
    '🚆 El regional ya no da tirones en las curvas: el trazado de la vía va suavizado',
    '🚆 Fuera los escalones de la vía cerca de Sarracín (saltos de 2 a 4 m): ahora hay una rampa suave',
    '🌉 El paso elevado de Sarracín ya no echa tierra encima de la vía: los puentes que cruzan la vía en diagonal dejan el hueco que hace falta',
    '🚇 Las bocas de túnel tienen entrada de verdad: se ve la bóveda y la vía metiéndose en la oscuridad',
    '🪧 Los negocios de otro jugador ya no llevan el cartel de «traspasado» encima del suyo, y el cartel pone «traspasado a» en vez de «de»',
  ] },
  { v: '3.2.41', fecha: '09/12/2026', cambios: [
    '🛣️ Abajo a la izquierda (en el móvil, abajo en el centro) sale la calle o carretera por la que vas, con su matrícula (N-631, ZA-912…) en su color',
    '🚫 Señal de velocidad máxima de cada vía: la de OpenStreetMap o la de la norma (autovía 120, carretera 90, travesía 50, calle 30). Si vas más rápido, parpadea',
    '🏎️ En el ordenador, al conducir, la velocidad sale grande abajo a la derecha',
  ] },
  { v: '3.2.40', fecha: '08/12/2026', cambios: [
    '💰 Ya no se pierde dinero: el dinero se guarda al momento cada vez que cambia (antes, cada 10 segundos), y los botijos guardan su premio',
    '📱 Una cuenta solo se juega en un sitio a la vez: si la abres en otro dispositivo, el anterior deja de guardar y te avisa (antes se pisaban la partida y se perdía dinero). «Jugar aquí» sigue en ese con la partida más nueva',
    '🗂️ Lo mismo con dos pestañas del juego en el mismo navegador: la vieja se para',
    '🔑 Al entrar en tu cuenta, el dinero que tenías sin cuenta en ese dispositivo se suma al de la cuenta',
  ] },
  { v: '3.2.39', fecha: '08/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 3 zonas de árboles más, 3 trazos de suelo más, 1 puente más',
  ] },
  { v: '3.2.38', fecha: '08/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 6 trazos de suelo más',
  ] },
  { v: '3.2.37', fecha: '07/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 negocio menos, 1 casa o local en venta más',
  ] },
  { v: '3.2.36', fecha: '07/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.35', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.34', fecha: '06/12/2026', cambios: [
    '📺 En tu casa la tele ya no queda en medio del paso de la puerta: va delante del sofá. Y si alguna vez te quedas dentro de un mueble, el juego te saca solo',
  ] },
  { v: '3.2.33', fecha: '06/12/2026', cambios: [
    '📱 En iPhone y iPad el modo ligero va siempre, también con calidad «Alta» (la resolución y las sombras sí cambian), y el campo lejano se libera antes de la memoria: el navegador seguía cerrando el juego',
  ] },
  { v: '3.2.32', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 2 casas retocadas más, 2 casas quitadas más, 2 vallas de alambre más, 2 trazos de suelo más',
  ] },
  { v: '3.2.31', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 tapia o ruina más, 1 zona de arbustos más',
  ] },
  { v: '3.2.30', fecha: '06/12/2026', cambios: [
    '📱 En iPhone y iPad el juego gasta bastante menos memoria (las fotos aéreas grandes van a la mitad y, en calidad «auto», empieza en modo ligero), porque el navegador lo cerraba de golpe con «No se puede abrir esta página». Si quieres más detalle, elige «Media» o «Alta» en el menú de pausa',
  ] },
  { v: '3.2.29', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 3 edificios nuevos más, 5 tapias y ruinas más, 1 valla de alambre más, 7 trazos de suelo más',
  ] },
  { v: '3.2.28', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 5 casas retocadas más, 5 tapias y ruinas más, 1 zona de árboles más, 2 vallas de alambre más',
  ] },
  { v: '3.2.27', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 2 tapias y ruinas más, 10 zonas de árboles más, 1 valla de alambre más, 3 zonas de arbustos más',
  ] },
  { v: '3.2.26', fecha: '06/12/2026', cambios: [
    '💥 Si el juego se cierra de golpe (sobre todo en iPhone), la próxima vez que lo abras se manda un aviso sin datos personales: versión, tipo de móvil, calidad gráfica, dónde estabas y cuánta memoria gráfica usaba. Así podemos ver por qué pasa y arreglarlo',
  ] },
  { v: '3.2.25', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 2 casas retocadas más, 8 tapias y ruinas más, 4 zonas de árboles más, 1 seto más, 2 vallas de alambre más',
  ] },
  { v: '3.2.24', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 8 casas retocadas más, 4 tapias y ruinas más, 1 zona de rocas más, 2 zonas de árboles más, 1 valla de alambre más, 2 zonas de arbustos más, 6 trazos de suelo más',
  ] },
  { v: '3.2.23', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 13 casas retocadas más, 1 seto más, 3 vallas de alambre más',
  ] },
  { v: '3.2.22', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 9 casas retocadas más, 3 casas quitadas más, 10 tapias y ruinas más, 2 setos más, 1 valla de alambre más, 1 zona de arbustos más',
  ] },
  { v: '3.2.21', fecha: '06/12/2026', cambios: [
    '🌿 El juego ya sabe poner setos recortados en forma de muro, vallas de malla de alambre con sus postes y zonas de arbustos: irán apareciendo según se dibujen en el plano',
  ] },
  { v: '3.2.20', fecha: '06/12/2026', cambios: [
    '🏪 Los negocios ya no parecen casas: la planta baja lleva frente de tienda, con escaparates iluminados, puerta de cristal y un toldo de rayas del color del negocio (la farmacia, con su cruz verde)',
    '🛠️ Un taller lleva portón metálico de persiana, y una granja un portalón de madera',
    '🔑 También cambia la fachada del local vacío que compras en cuanto abres en él tu negocio',
  ] },
  { v: '3.2.19', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.18', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 edificio nuevo más, 1 negocio más',
  ] },
  { v: '3.2.17', fecha: '06/12/2026', cambios: [
    '🪧 Los letreros con el nombre de bares, tiendas y demás negocios van ahora en alto, pegados a la fachada encima de la puerta (antes estaban sobre dos postes en la acera). El del Bar La Plaza dice su nombre y ya no queda metido en la pared',
    '🏪 El cartel de «SE TRASPASA» va colgado en la pared, al lado de la puerta, siempre que haya sitio; si la fachada es muy estrecha sigue en el caballete',
  ] },
  { v: '3.2.16', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 edificio nuevo más, 4 casas retocadas más, 1 casa quitada más, 3 tapias y ruinas más',
  ] },
  { v: '3.2.15', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 casa retocada más, 1 tapia o ruina más',
  ] },
  { v: '3.2.14', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.13', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.12', fecha: '06/12/2026', cambios: [
    '🏷️ Los carteles de «SE VENDE» de casas, garajes y locales ahora se ven bien en la fachada, junto a la puerta: antes quedaban metidos dentro de la pared. Llevan marco y se leen también al atardecer',
  ] },
  { v: '3.2.11', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.10', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.9', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 casa con su estilo más',
  ] },
  { v: '3.2.8', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano (retoques de casas, tapias y zonas)',
  ] },
  { v: '3.2.7', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 negocio más, 8 casas y locales en venta más',
  ] },
  { v: '3.2.6', fecha: '06/12/2026', cambios: [
    '🛋️ Arreglado amueblar tu casa: el aviso salía pero al pulsar E o Intro el panel se cerraba nada más abrirse',
    '📐 Nada más entrar en tu casa, a la derecha de la puerta, hay una mesita con el plano del piso y el cartel «AMUEBLAR EL PISO»: acércate y pulsa E para elegir muebles y colores',
  ] },
  { v: '3.2.5', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 3 negocios más, 2 casas y locales en venta más',
  ] },
  { v: '3.2.4', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 1 casa o local en venta más',
  ] },
  { v: '3.2.3', fecha: '06/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 4 casas retocadas más, 1 tapia o ruina más, 7 casas y locales en venta más',
  ] },
  { v: '3.2.2', fecha: '05/12/2026', cambios: [
    '📸 La guía del juego ahora tiene capturas en cada apartado (pulsa una para verla en grande), y precios de semillas y maquinaria de la granja',
  ] },
  { v: '3.2.1', fecha: '05/12/2026', cambios: [
    '📖 Guía del juego: en el menú de pausa, «Guía: todo lo que se puede hacer» abre una página con todo explicado (controles, vehículos, casas, negocios, caza, pesca, fotos, taller, granja, trabajos y juego online), con buscador',
  ] },
  { v: '3.2', fecha: '05/12/2026', cambios: [
    '👥 Jugando juntos, todos veis los mismos vecinos por la calle y los mismos coches del tráfico: si estáis a menos de 500 m, el juego de uno los mueve y los demás ven lo mismo (antes cada uno veía gente distinta)',
    '🚗 Si coges uno de esos coches o atropellas a alguien, los demás también lo ven',
    '🧑‍🤝‍🧑 De copiloto: acércate al coche de otro jugador parado y pulsa E (o 🚪) para subirte con él; caben hasta 4 (1 en el deportivo). Para bajarte, E cuando pare',
  ] },
  { v: '3.1.19', fecha: '05/12/2026', cambios: [
    '🚁 ¿Tirado en medio del campo, lejos de todo? En la pausa, «Llamar al 112»: el helicóptero de rescate viene a por ti y te deja en el pueblo que elijas (40 € más 3 € por km; si no te llega, pagas lo que tengas)',
    '🚕 Si el taxi no puede llegar porque no hay carretera cerca, te ofrece llamar al 112',
  ] },
  { v: '3.1.18', fecha: '05/12/2026', cambios: [
    '🗺️ Mapa actualizado desde el plano: 2 edificios nuevos menos, 1 casa quitada menos',
  ] },
  { v: '3.1.17', fecha: '05/12/2026', cambios: [
    '🏘️ El estilo de las casas (piedra, adobe, ladrillo o bloque) que se marca en el plano ya se ve también en los otros pueblos de la comarca, no solo en Valde',
  ] },
  { v: '3.1.16', fecha: '05/12/2026', cambios: [
    '⏸️ Pausar ya no para el mundo: la hora y el tiempo siguen corriendo, igual que para los demás jugadores',
    '🚆 Si pausas yendo en el tren, el tren sigue su ruta y para en sus estaciones; al volver estás donde iría',
    '✈️ En la avioneta la pausa no la congela: sigue con la velocidad y el rumbo que llevaba (el helicóptero se queda flotando)',
    '🚗 Los coches que tienes cerca y el taxi siguen moviéndose mientras miras el mapa',
  ] },
  { v: '3.1.15', fecha: '04/12/2026', cambios: [
    '💺 Dentro del tren con la vista 👁 vas sentado junto a la ventanilla: se ven las filas de asientos, el pasillo, las luces del techo y el paisaje por las ventanas. La mirada gira con el vagón, como cuando vas sentado',
    '🛤️ En las curvas los vagones giran suave, poco a poco, en vez de a golpes',
  ] },
  { v: '3.1.14', fecha: '04/12/2026', cambios: [
    '🔊 Arreglado: a veces no se oía nada (motor, pájaros, campanas...) hasta poner la radio. Ahora el sonido arranca con el primer toque, clic o tecla, también jugando con mando, y en iPhone aunque esté en silencio',
  ] },
  { v: '3.1.13', fecha: '04/12/2026', cambios: [
    '🛤️ Las vías lejanas (más allá de 11 km de Valde, como en San Pedro de las Herrerías) ya van sobre el terreno, con su explanada y sus taludes: antes el suelo de lejos era más basto y las vías quedaban enterradas o flotando',
  ] },
  { v: '3.1.12', fecha: '04/12/2026', cambios: [
    '🚆 La vía del regional es de una sola vía, como la de verdad: entre dos estaciones solo circula un tren y se cruzan en las estaciones. Ya no hay choques de frente',
    '🛤️ Cada estación tiene vía de cruce con su propio andén: los trenes hacia Puebla de Sanabria paran junto al edificio y los que van hacia Zamora en el andén de enfrente (el andén te dice cuál)',
    '🧹 Quitados los trozos de vía sueltos que había en San Pedro de las Herrerías y Sarracín, y el terreno de las estaciones queda llano para las dos vías',
    '🛡️ Yendo dentro del tren ya no te puede arrollar otro tren',
  ] },
  { v: '3.1.11', fecha: '04/12/2026', cambios: [
    '🚗 Arreglado el parón de unos segundos al subir al primer coche de la partida: los faros ya están preparados desde que empieza el juego',
  ] },
  { v: '3.1.10', fecha: '04/12/2026', cambios: [
    '🛤️ Arreglado: a algunos la vía del tren les seguía cortada (y sin estaciones) porque el navegador guardaba los datos viejos del mapa. Ahora con cada versión nueva se descargan de nuevo',
  ] },
  { v: '3.1.9', fecha: '04/12/2026', cambios: [
    '🚆 Tren regional por la vía de Zamora a Puebla de Sanabria: para en las estaciones de Abejera, Sarracín de Aliste, Cabañas de Aliste y San Pedro de las Herrerías, cada una con su andén, marquesina y letreros',
    '🎫 Para cogerlo, ve al andén: cuando el tren está parado, E (o 🚆 / A) para subir; el billete cuesta 2 €. Si no hay tren, el andén te dice cuánto falta y con E lo esperas',
    '🪟 Dentro ves el viaje desde fuera o desde el asiento (vista 👁), con la próxima parada y la velocidad. «Siguiente parada ⏭» adelanta el viaje y en cada estación E (o 🚪) te bajas',
    '🛤️ La vía del tren y la del AVE llegan ya hasta el borde del mapa grande (antes se cortaban a 10 km)',
  ] },
  { v: '3.1.8', fecha: '04/12/2026', cambios: [
    '🌳 Los árboles de lejos tienen ya el mismo verde que de cerca: antes se veían verde oscuro y se aclaraban de golpe al acercarte',
    '🌾 Los campos sembrados se ven de lejos como una mancha del color del cultivo (amarillo el cereal maduro, verde el que crece) y al acercarte aparecen las espigas, del mismo tono. Antes salían de golpe',
    '🎮 Helicóptero con mando: el stick izquierdo lo inclina (adelante y atrás avanza, a los lados se desplaza de lado) y el derecho lo gira sobre el rotor. Avioneta: el stick derecho es el timón (gira el morro sin tumbarse)',
  ] },
  { v: '3.1.7', fecha: '04/12/2026', cambios: [
    '📱 Calidad «Baja» mucho más ligera para móviles sencillos: se ve algo menos lejos, menos árboles con hojas detalladas, menos coches y peatones por el pueblo y los vehículos lejanos no se dibujan. En la plaza, un tercio menos de trabajo para el móvil (menú de pausa, Calidad → Baja; coches y peatones cambian al volver a abrir el juego)',
    '⚙️ En «Auto», si el juego sigue lento tras bajar resolución y quitar sombras, pasa solo a ese modo ligero',
  ] },
  { v: '3.1.6', fecha: '03/12/2026', cambios: [
    '🍞 El hambre, la energía y la vida duran el doble: la comida aguanta 2 horas de juego, la energía hora y media, y sin comer o sin descansar la vida baja la mitad de rápido',
  ] },
  { v: '3.1.5', fecha: '03/12/2026', cambios: [
    '✈️ Si otro jugador se ha llevado la avioneta o el helicóptero, ya no se ve en el hangar aunque deje el juego en segundo plano o se quede sin cobertura. Vuelve a su aeródromo a los 20 minutos, como estaba dicho',
    '🗺️ El minimapa solo enseña los puntos de misiones y sitios que tienes a 5 km o menos (tu casa, tu negocio y tu coche eléctrico, siempre). En el mapa grande siguen todos',
  ] },
  { v: '3.1.4', fecha: '03/12/2026', cambios: [
    '🏘️ Cambios del plano en el sur de Valde: una casa rehecha en piedra y de dos plantas, y otra nueva de piedra a su lado',
  ] },
  { v: '3.1.3', fecha: '03/12/2026', cambios: [
    '🍺 Arreglado: en la barra o el mostrador la E (o A, o el botón) no abría la carta: se cerraba nada más abrirse. Ahora sale la lista para elegir',
    '🗺️ Dentro de un bar o una tienda, el mapa y el menú de pausa te ponen en el local, no en un descampado lejos del pueblo',
  ] },
  { v: '3.1.2', fecha: '03/12/2026', cambios: [
    '💡 Dentro de bares, tiendas e iglesia las personas ya no se ven negras de noche',
    '🔑 Ya no se pregunta al entrar si compras el local: «Adquirir el local» está al final de la carta de la barra o el mostrador',
    '🛡️ El botón de la barra abre la carta y ya no acepta sin querer la oferta que salga arriba: para eso, «Sí»',
    '🗺️ Mapa grande: al ampliar con dos dedos o con la rueda ya no se va del sitio',
    '🍞 Hambre, energía y vida en una fila debajo del dinero, sin tapar los botones',
    '👆 Los avisos muestran el botón que hay que pulsar (🍺, 🛒, 🏠, la E o la A del mando), no siempre una puerta',
  ] },
  { v: '3.1.1', fecha: '03/12/2026', cambios: [
    '🚗 Arreglado: lejos de Valde (a más de 11 km, como en Figueruela de Abajo) los coches, las personas y las carreteras ya van por encima del terreno; antes se hundían en él en las lomas',
  ] },
  { v: '3.1', fecha: '03/12/2026', cambios: [
    '🗺️ El mundo crece: ahora llega a 22 km de Valde en cada dirección (antes 10 km), con muchos pueblos nuevos como Camarzana de Tera, Tábara, Santibáñez de Vidriales, Santa Croya y Santa Marta de Tera, Calzada de Tera o San Vitero, sus casas, carreteras, ríos y embalses',
    '🌊 La presa de Valparaíso, con su carretera por la coronación, compuertas y la central al pie',
    '📸 Fotos aéreas detalladas en 102 pueblos de la comarca',
  ] },
  { v: '3.0', fecha: '03/12/2026', cambios: [
    '🍽️ En los bares, restaurantes, panaderías y tiendas del pueblo sale la carta y eliges qué tomar, comer o comprar (antes te ponían algo al azar). Cada cosa dice cuánta hambre, energía o vida te da y puedes pedir varias',
    '🎮 Todos los menús se usan con el mando, sin ratón: la cruceta (o el stick) mueve el recuadro amarillo, A elige, B cierra y el stick derecho baja por las listas largas. En el menú de pausa, la cruceta va por los botones y el stick sigue moviendo el mapa',
  ] },
  { v: '2.9.9', fecha: '02/12/2026', cambios: [
    '🍽️ El Bar Olimpia de Otero de Bodas pasa a ser restaurante y está en su sitio, y una nave del campo se ha recolocado',
  ] },
  { v: '2.9.8', fecha: '02/12/2026', cambios: [
    '🏘️ Más cambios del plano: dos edificios nuevos en el sur de Valde (en lugar de uno que se ha quitado) y franjas de grava pintadas en el campo, a 1 km al sureste',
  ] },
  { v: '2.9.7', fecha: '02/12/2026', cambios: [
    '🏘️ Más retoques del plano en Valde: una zona allanada más grande y una tapia movida en el sur del pueblo',
  ] },
  { v: '2.9.6', fecha: '02/12/2026', cambios: [
    '🏘️ Casas retocadas en Valde y en Otero de Bodas, y algunas que ya no estaban quitadas, según el plano del pueblo',
  ] },
  { v: '2.9.5', fecha: '02/12/2026', cambios: [
    '✈️ Avionetas y helicópteros vuelven solos a su aeródromo cuando se quedan 20 minutos fuera de su sitio, también los que dejó otro jugador o el que se cerró el juego volando (antes se quedaban perdidos para siempre)',
  ] },
  { v: '2.9.4', fecha: '02/12/2026', cambios: [
    '🌊 La presa cerca de Valparaíso, entera: la coronación es todo el camino de lado a lado (550 m), a nivel y sin salida cortada; los coches ya no se meten en el agua',
    '🚪 Las entradas de bares, tiendas, iglesia y negocios van pegadas a la fachada, junto a la puerta, y ya no estorban en la calle',
  ] },
  { v: '2.9.3', fecha: '02/12/2026', cambios: [
    '🌊 La presa del embalse cerca de Valparaíso ya no es un muro con tejado: ahora es una presa de hormigón con compuertas y se puede cruzar por la coronación',
  ] },
  { v: '2.9.2', fecha: '02/12/2026', cambios: [
    '🟢 Las marcas verdes de los garajes van pegadas a la fachada y ya no estorban en la calle; el coche que sacas sale a un lado',
    '🌊 La presa de Agavanzal, en su sitio: cierra el embalse por el este y la carretera que lo bordea pasa por encima de la coronación',
    '🔄 Rotonda en el cruce de la nacional junto a Santa Eulalia del Río Negro, que estaba hecho un lío de carriles',
  ] },
  { v: '2.9.1', fecha: '02/12/2026', cambios: [
    '🚗 La plaza verde de los garajes y el punto de la puerta de las casas quedan ahora pegados a la fachada, no en medio de la calle',
  ] },
  { v: '2.9', fecha: '02/12/2026', cambios: [
    '🏘️ ¿Quieres ayudar a mejorar tu pueblo? Desde el menú de pausa (o en el aviso que sale al rato de jugar) deja tu correo y te contamos cómo colaborar en el plano del juego',
    '🗺️ Plano con colaboradores: cada persona que ayuda tiene su zona del plano y puede colocar calles, casas, comercios, tapias y árboles dentro de ella',
    '❄️ Vuelve la nieve al suelo: desde la 2.0 nevaba pero el suelo no se cubría de blanco ni se encharcaba con la lluvia',
  ] },
  { v: '2.8', fecha: '02/12/2026', cambios: [
    '🌳 Fuera de Valde también: los árboles, claros, rocas y el suelo pintado en el plano se ven ya en toda la comarca, hasta 10 km',
  ] },
  { v: '2.7', fecha: '02/12/2026', cambios: [
    '🏘️ Cada casa con su estilo: las que se marquen en el plano salen como clásicas de piedra o de adobe, o modernas de ladrillo visto o de bloque',
  ] },
  { v: '2.5', fecha: '02/12/2026', cambios: [
    '🍞 Hambre, energía y vida: unas barritas a la derecha van bajando poco a poco. Se come en bares, restaurantes, panaderías y tiendas (o en tu casa), y se recupera energía con un café, en el sofá o durmiendo. Sin energía no puedes correr y, si no comes ni descansas, te desmayas y te llevan al centro de salud',
    '🏠 Vive en tus casas: las casas que compras tienen dentro un piso que amueblas a tu gusto (cama, cocina, comedor, sofá, tele, tocadiscos, librería, chimenea y decoración), con el color de las paredes y el suelo que quieras',
    '😴 En tu cama duermes hasta la mañana con toda la energía, en la cocina te haces algo de comer y en el sofá descansas un rato viendo la tele',
  ] },
  { v: '2.4', fecha: '02/12/2026', cambios: [
    '💰 Vende tu negocio: en el panel del local, el banco te da al momento el 60 % de lo que te ha costado (traspaso, reforma y equipo), o ponlo en venta al precio que quieras',
    '🏷️ Los negocios en venta de otros jugadores llevan el cartel «SE VENDE» con su precio. Al comprarlo te lo quedas con su reforma, sus muebles y su equipo, y el dinero le llega al dueño',
  ] },
  { v: '2.3', fecha: '02/12/2026', cambios: [
    '🧰 Negocios con equipamiento: en el panel de tu local compras el equipo poco a poco (cafetera, grifo de cerveza, cocina, horno, vitrina de escopetas, elevador, cabina de pintura, banco de potencia…). Cada pieza abre servicios para los demás jugadores y sube lo que da el negocio al día',
    '🔁 Cambia de negocio cuando quieras (licencia de 400 €): bar, restaurante, tienda, panadería, carnicería, farmacia y ahora también pescadería, armería, ferretería y taller de coches. El equipo que ya compraste se guarda por si vuelves',
    '🛎️ En el negocio de otro jugador, en la barra o el mostrador, pides lo que tenga: café, caña, menú del día, garrafas de gasolina, licencias y escopetas en su armería, o le vendes el pescado o la caza. Lo que pagas es para el dueño',
    '🛠️ Talleres de los jugadores: llega con el coche hasta la puerta y te lo reparan; con cabina de pintura lo pintan y con banco de potencia lo mejoran',
    '💼 Lo que otros jugadores pagan en tus negocios lo cobras al conectarte, con un aviso de quién ha pagado y qué',
  ] },
  { v: '2.2', fecha: '02/12/2026', cambios: [
    '📐 Coloca los muebles de tu negocio desde arriba: en el panel del local, «Colocar los muebles desde arriba». Ves el local en planta y arrastras cada mueble con el ratón o el dedo (con el mando: stick para moverlo, cruceta para cambiar de mueble y A para girarlo)',
    '🎵 Elige la música de tu bar: junto al tocadiscos o la máquina de discos (o desde el panel del local) escoges un estilo y una emisora, y la oye todo el que entre',
    '🚗 Rodadas más reales: en el barro (fuera del asfalto, con el suelo mojado) quedan marrones; en seco, solo una marca suave; en la nieve, nieve pisada, ya sin el color azul',
  ] },
  { v: '2.1.1', fecha: '02/12/2026', cambios: [
    '🌳 Árboles: los de cerca salen ya con todas sus hojas. En los sotos espesos algunos árboles de al lado aparecían con la copa sencilla y se rellenaban al pasar',
  ] },
  { v: '2.1', fecha: '02/12/2026', cambios: [
    '🏪 Las reformas de un negocio ya las ven todos: si otro jugador cambia su bar (suelo, paredes, barra, muebles, colores y dónde pone cada cosa), al entrar lo verás como lo ha dejado él. Tu bar se comparte en cuanto entras con esta versión',
    '✏️ El dueño puede ponerle a su negocio el nombre que quiera, también a los traspasos: sale en el letrero, en el mapa y dentro del local, para todos',
    '🚪 Al salir del local se cierra el panel de la reforma',
    '🏠 Garaje con varios coches: te enseña cuáles tienes (modelo, color, gasolina y daños) y sacas el que quieras',
    '📍 Bajo el minimapa, la distancia y el tiempo que te queda hasta el destino, a pie, en coche o volando',
    '✈️ Volando, un destino que marcas en el mapa va en línea recta, no por la carretera',
    '🚶 El personaje ya no mueve los brazos como si corriera cuando está quieto o empujando una pared',
    '🌙 Armería: mira de visión nocturna (de noche, al mirar por el visor, se ve en verde) y mira con telémetro que marca los animales con su distancia, en verde si se pueden cazar',
    '📻 Radio: emisoras de todo el mundo por género (rock, pop, jazz, flamenco, clásica, años 80...) de radio-browser.info',
  ] },
  { v: '2.0.1', fecha: '02/12/2026', cambios: [
    '🌳 Árboles de seis tipos y repartidos con sentido: encinas, robles, pinares, castaños, y chopos y fresnos en las orillas de ríos y embalses',
    '🌙 La luna ya no deja un borde alrededor cuando no está llena: solo se ve la parte iluminada. Además, más cráteres y mares más naturales',
    '✈️ Las avionetas tienen marcha atrás: parada, mantén el freno y va hacia atrás despacio',
    '✈️ Una avioneta de otro aeródromo ya despega desde cualquier pista (antes frenaba como si fuera campo y no pasaba de 60 km/h). Se repara parándola junto a cualquier hangar',
    '🔒 Si una avioneta o un helicóptero lo lleva otro jugador, ahora lo dice al acercarte',
  ] },
  { v: '2.0', fecha: '02/12/2026', cambios: [
    '☄️ Bólidos más espectaculares y más a menudo: resplandor azul verdoso y una estela que se queda 2 o 3 segundos en el cielo y se va diluyendo poco a poco',
    '🌙 Luna nueva, mucho más real: sus mares y cráteres en su sitio (Tycho con sus rayos), sombreada como una esfera según la fase y con la luz cenicienta en la parte oscura',
    '🌳 Árboles cercanos más realistas: tronco que se abre en ramas y la copa cubierta de hojas sueltas, como la hierba de los prados',
    '❄️ Con nieve en el suelo, los coches dejan rodadas que se van tapando poco a poco',
    '🚚 Camiones y autobuses por las carreteras de la comarca (y se pueden conducir)',
    '🦌 Fauna nueva para ver, fotografiar y cazar: ciervos (venados) con su cuerna, liebres, bandos de perdices, tejones de noche, el escaso gato montés y el águila real',
    '📺 Locales más detallados: tele de verdad en la pared, cafetera de bar con sus grupos y tazas, tocadiscos con el disco girando y altavoces, máquina de discos clásica con luces y plantas con hojas',
    '🔭 Miradores nuevos en el monte de los demás pueblos de la comarca',
    '🏞️ Presa de Agavanzal (Ribadelago) en el Tera: presa de gravedad blanca con las compuertas verdes de los aliviaderos, la central al pie y la carretera por encima',
  ] },
  { v: '1.99', fecha: '02/12/2026', cambios: [
    '📦 Pedidos amarillos libres: recoges el pedido y lo llevas como quieras, a pie, en coche, en moto o en helicóptero (aterrizando junto a la marca). Si se rompe el vehículo, sigues en otro: lo que cuenta es llegar a tiempo',
    '⛽ Garrafas de gasolina en las gasolineras (20 €, hasta 3): con menos de medio depósito te pregunta si quieres echarla, o acércate a pie a un coche sin gasolina',
    '🚛 Depósito municipal: un coche tuyo abandonado en la carretera o el monte (si no tienes garaje) se lo lleva la grúa a los 20 minutos. Te avisan y para recogerlo pagas la multa: 60 € y 30 € más por cada día',
    '🚗 Los coches que coges por ahí y dejas tirados sin daños vuelven solos a su sitio a los 10 minutos',
    '📋 Al entrar después de una actualización salen todos los cambios desde la última versión que jugaste',
    '✈️ Cualquier avioneta puede coger los encargos de bomberos o de fumigar del aeródromo donde aterrice, aunque no sea el suyo',
    '🚁 Helicóptero apagafuegos con helibalde: coge el encargo de incendio en el círculo del aeródromo, carga el cubo quedándote quieto a poca altura sobre un embalse y suéltalo encima de las llamas',
    '🌬️ Con viento fuerte, tormenta o ventisca, las rachas mueven la avioneta y el helicóptero: hay que corregir',
    '🧎 Agacharse: Ctrl, el botón 🧎 o clic en el stick izquierdo. Andas despacio y los animales te ven mucho más tarde. Ojo: el clic del stick ya no sirve para correr',
    '🏁 Carreras más duras: rivales más rápidos, con menos errores, que te cierran el paso desde más lejos y aprietan si te escapas',
  ] },
  { v: '1.98', fecha: '02/12/2026', cambios: [
    '📦 Al entregar un pedido, el tiempo ya no se queda en pantalla: sale «Entregado con X s de sobra» y se quita a los 10 segundos',
    '🛸 El dron que dejas parado vuelve solo contigo a los 2 minutos (antes 10)',
    '✈️ Las avionetas y helicópteros que se quedan tirados por ahí más de 1 hora vuelven solos a su hangar',
    '🚗 El concesionario tiene siempre los mismos coches expuestos: cuando te llevas uno, traen otro igual a su hueco',
    '🚫 En el concesionario no se aparca: un coche que no es tuyo dejado allí desaparece a los 5 minutos',
    '🧭 Volando en avioneta o helicóptero, la ruta del GPS es una línea recta al destino, no por carretera',
  ] },
  { v: '1.97', fecha: '02/12/2026', cambios: [
    '🧑 Arreglado el fallo de la piel negra: cuando explotaba una moto, su piloto «contagiaba» el color quemado a todos los personajes (también a ti). Ya no pasa',
    '🔥 Las llamas ya no se ven azules de noche ni a lo lejos: siempre rojas y naranjas',
    '🔥 Incendios más fieros: lenguas de fuego más altas que se tuercen con el viento, pavesas que saltan y más resplandor. El tiempo cuenta: con calor y seco el fuego corre mucho más; con lluvia o nieve avanza despacio y el agua apaga más',
    '🚁 El sonido del rotor del helicóptero ya no petardea: ahora es un «chop-chop» suave y continuo',
  ] },
  { v: '1.96', fecha: '29/11/2026', cambios: [
    '🚁 Al sobrevolar una tienda o un bar en helicóptero o avioneta ya no te «mete» dentro: solo se entra andando por la puerta',
    '📦 Arreglado: después de ese fallo dejaban de salir los encargos amarillos y podías acabar encerrado dentro de un local',
    '🆘 Nuevo botón en la pausa «Estoy atascado: sácame a la calle»: si te quedas encerrado en un local o metido en un edificio, te saca fuera',
  ] },
  { v: '1.95', fecha: '29/11/2026', cambios: [
    '💬 Chat: al pinchar en la casilla para escribir ya no salen las tarjetas de crédito guardadas en el navegador',
    '⚡ Los mensajes rápidos ahora van en un solo botón ⚡ al lado de la casilla: abre una ventana con todas las frases y tocas la que quieras. Con el mando, A abre la lista, ▲ ▼ eligen y A manda',
  ] },
  { v: '1.94', fecha: '28/11/2026', cambios: [
    '💬 Chat entre los jugadores conectados: pulsa Y, el botón 💬 de arriba o «Chat con los conectados» en la pausa, escribe y dale a Intro. Los demás lo ven abajo a la izquierda y en un bocadillo encima de tu muñeco',
    '⚡ Frases rápidas para no tener que escribir («¿Echamos una carrera?», «¿Dónde estás?», «Voy para allá»…): en el móvil se tocan y con el mando mantén Select, elige con ◀ ▶ y manda con A (B cierra)',
    '🔴 Si te escriben con el chat cerrado suena un aviso suave y el botón 💬 muestra cuántos mensajes tienes sin leer. Al abrirlo ves lo que se ha dicho en las últimas horas',
    '🙊 Mensajes de hasta 140 letras, sin mandar muchos seguidos; las palabrotas salen tapadas con asteriscos',
  ] },
  { v: '1.93', fecha: '28/11/2026', cambios: [
    '⚡ Coche eléctrico nuevo en el Concesionario Valde (2500 €), en su sitio bajo el cartel: berlina blanca de morro liso, techo de cristal y línea de luces atrás. Sin marchas: un tirón fuerte desde parado y casi sin ruido, solo el silbido del motor',
    '📲 Viene solo a buscarte estés donde estés: pulsa L, ▼ en la cruceta del mando, el botón 📲 en el móvil o «Llamar a mi coche eléctrico» en la pausa. Va sin conductor por las calles y carreteras, frena en las curvas y ante los coches y la gente, y para a tu lado (si estás en el campo, te espera en el camino más cercano)',
    '🗺️ En el mapa ves dónde está tu eléctrico y por dónde viene. Si estaba en tu garaje, sale de él; si está muy lejos, aparece ya de camino para no tenerte esperando. Si te mueves, te sigue',
    '🔌 Se carga en el poste de cualquier gasolinera, más barato que llenar el depósito',
  ] },
  { v: '1.92', fecha: '28/11/2026', cambios: [
    '📻 Cada vehículo se queda con su emisora: si dejas un coche, la avioneta o el helicóptero con la radio puesta, quien se suba después (tú u otro jugador) la oye sintonizada al momento. Si la dejaste apagada, sigue apagada',
  ] },
  { v: '1.91', fecha: '28/11/2026', cambios: [
    '⚡ El juego va más fluido: los árboles, berrocales y campos sembrados solo se dibujan si están delante de la cámara y a una distancia razonable (antes se pintaban todos siempre, unos 4,5 millones de triángulos en cada imagen; ahora entre 1 y 2 millones)',
    '🗺️ Los pueblos, carreteras y encinas de la comarca se cargan más cerca y por partes, sin el tirón de antes al entrar en una zona nueva, y lo que dejas atrás se libera antes: menos memoria y menos cierres en el móvil',
    '🚗 Los coches, avionetas, helicópteros, lanchas y aeródromos que quedan muy lejos no se dibujan (a esa distancia no se distinguían)',
  ] },
  { v: '1.90', fecha: '28/11/2026', cambios: [
    '🌉 La avioneta y el helicóptero pueden pasar por debajo de los puentes y viaductos (por los ojos entre las pilas): antes chocaban porque el juego tomaba el tablero de arriba como si fuera el suelo. Ahora solo hay golpe si rozas una pila o el tablero',
  ] },
  { v: '1.89', fecha: '28/11/2026', cambios: [
    '🏁 Las carreras contra rivales son más difíciles: los tres coches corren bastante más (en torno a un 20 %), aceleran antes, frenan menos en las curvas y se equivocan menos',
    '😤 Si te quedas detrás de un rival pegado a él, se cruza para taparte el paso: busca el hueco por el otro lado',
    '💨 Y si los dejas atrás, aprietan para recuperar: una buena salida ya no basta, hay que ir rápido toda la carrera',
  ] },
  { v: '1.88', fecha: '28/11/2026', cambios: [
    '✈️ Fumigar es más fácil: ahora cuenta todo el trozo por el que pasas aunque el juego vaya a tirones (antes quedaban huecos sin fumigar), la avioneta fumiga una franja más ancha y hasta 45 m de altura, y basta con cubrir el 70 % del campo',
    '🛸 Con el dron agrícola también: franja más ancha y hasta 18 m de altura',
  ] },
  { v: '1.87', fecha: '28/11/2026', cambios: [
    '🚒 Avioneta de bomberos: el agua ya no se suelta sola (se abría demasiado pronto y casi no llegaba al fuego). Ahora la sueltas tú con E, el botón 💧 o A del mando, y si vuelves a pulsar cierras la compuerta',
    '🎯 Con agua en el depósito, cerca del fuego verás un aro en el suelo donde caería el agua: cuando se pone verde sobre las llamas, ¡suelta! El agua apaga justo donde se ve caer',
  ] },
  { v: '1.86', fecha: '28/11/2026', cambios: [
    '💰 Vende coches en el Concesionario Valde: para el coche que llevas en la plaza amarilla «COMPRAMOS TU COCHE» y te hacen una oferta. Pagan según el modelo y los daños (un deportivo vale más que un tractor, y abollado vale menos)',
    '🔑 Por uno comprado en el concesionario te dan algo más de la mitad de lo que vale nuevo, y te pagan parte de la potencia que le pusiste en el taller de Otero. Uno que era robado y cambiaste en el taller no tiene factura: pagan menos',
    '🤫 También compran coches robados, pero sin papeles pagan mucho menos, solo uno cada 4 minutos (igual que los que no tienen factura), y nunca si la Guardia Civil te está buscando',
  ] },
  { v: '1.85', fecha: '28/11/2026', cambios: [
    '🌾 Agro Valde ya está en su sitio en Valde, con un hueco en la tapia de al lado para entrar',
  ] },
  { v: '1.84', fecha: '28/11/2026', cambios: [
    '🔒 Las casas, garajes, locales y negocios que otros jugadores con cuenta ya habían comprado antes de la 1.82 ahora salen vendidos para todos, aunque esos jugadores aún no hayan vuelto a entrar',
  ] },
  { v: '1.83', fecha: '28/11/2026', cambios: [
    '🪑 La gente de los bares y restaurantes se sienta encima de las sillas en vez de atravesarlas (sillas a la altura normal y respaldo bien puesto)',
  ] },
  { v: '1.82', fecha: '28/11/2026', cambios: [
    '🏠 Las casas, garajes, locales y negocios en traspaso se venden una sola vez para todos: el primero que compra uno se lo queda, y los demás ven en la puerta el cartel «VENDIDA», «VENDIDO» o «TRASPASADO» con el nombre del dueño (y en el mapa, con un candado azul)',
    '🚗 Los coches que dejas aparcados se quedan ahí para todos los jugadores: los demás los ven donde los dejaste y pueden cogerlos. Si un coche tuyo lo coge otro, sigue siendo tuyo (no lo puede guardar en su garaje ni tunearlo)',
    '✈️ La avioneta y el helicóptero también: si los dejas lejos del aeródromo, los demás los encuentran allí. Mientras alguien vuela con ellos, nadie más puede subirse',
    '🚛 Tus coches ya no se los lleva la grúa por dejarlos en la calle; si otro jugador destroza uno tuyo, la grúa lleva los restos a tu garaje',
  ] },
  { v: '1.81', fecha: '28/11/2026', cambios: [
    '📐 Coloca tu negocio a tu gusto: en el panel de tu bar o tienda (E en la barra) elige una pieza (la barra, cada mesa, el banco, las estanterías, la nevera, las plantas, la máquina de discos o la alfombra), llévala andando hasta donde la quieras, gírala con Q (⟲) y déjala con E (✔)',
    '🎨 Dale tu toque con colores gratis: paredes, barra o mostrador, muebles, asientos y alfombra, y el color del neón',
  ] },
  { v: '1.80', fecha: '27/11/2026', cambios: [
    '🏪 Ya puedes comprar negocios: los bares, restaurantes y tiendas de la comarca tienen un cartel de «SE TRASPASA» en la puerta (o cómpralo dentro, en la barra), y hay locales vacíos en venta en Valde y en cada pueblo',
    '🛠️ Reforma tu negocio por dentro a tu gusto: suelo, paredes, barra o mostrador, mesas o estanterías, luz y decoración, cada parte con varios acabados y su precio. Lo ves cambiar al momento',
    '💼 Tus negocios dan dinero cada día del juego: cuanto mejor reformados, más clientes y más ganas. En un local vacío eliges qué abres (bar, restaurante, tienda, panadería, carnicería o farmacia) y le pones nombre',
  ] },
  { v: '1.79', fecha: '27/11/2026', cambios: [
    '🔥 Encargos de bombero con la avioneta: en el círculo amarillo «ENCARGOS» del aeródromo a veces avisan de un incendio en el monte o en un campo. Se ve de lejos por la columna de humo',
    '💧 Para cargar agua, pasa con la avioneta casi rozando un embalse (a menos de 3 m del agua; baliza azul en el mapa): baja suave, con las alas rectas y a más de 90 km/h, y sigue recto unos segundos hasta llenar el depósito. Si te posas despacio en el agua, se hunde',
    '🚒 Pasa bajo (menos de 90 m) por encima de las llamas y la avioneta suelta el agua sola: cuanto más bajo, más apaga. El fuego crece y salta hacia donde sopla el viento; cobras al apagar todos los focos (más si es rápido)',
  ] },
  { v: '1.78', fecha: '27/11/2026', cambios: [
    '🚗 Si atropellas un jabalí, un corzo o un conejo, se queda en la cuneta: bájate, recógelo con E (o ✋) y véndelo como carne en la carnicería o los restaurantes, igual que la caza',
  ] },
  { v: '1.77', fecha: '27/11/2026', cambios: [
    '🚁 En los aeródromos (como el de Rionegro del Puente) ya no crece cereal ni hierba sobre la pista, la explanada, la H del helicóptero ni junto al hangar: los campos que pisaba el aeródromo se siembran solo por fuera',
  ] },
  { v: '1.76', fecha: '27/11/2026', cambios: [
    '🐗 La pieza abatida se queda en el suelo hasta que la recojas (un cuarto de hora), y el resto de la piara huye corriendo en vez de desaparecer',
    '🦌 Los animales que se retiran al acabar su hora ya no se esfuman a la vista: se van cuando están lejos',
  ] },
  { v: '1.75', fecha: '27/11/2026', cambios: [
    '🎣 Pescar con mando: gira el stick izquierdo como un carrete. A derechas recoges sedal (más rápido cuanto más rápido gires) y a izquierdas lo sueltas cuando el pez tira fuerte. Para clavar el pez vale A, RT o un giro rápido del stick. Mantener RT sigue sirviendo para recoger',
    '🎯 Visor de la escopeta con aumentos 2x, 4x y 8x: en el mando, RB abre el visor y va cambiando de aumento (con LT pulsado también cambia); en el ordenador, la rueda del ratón; en el móvil, cada toque en 🔍. El aumento se ve bajo el visor y la mira se mueve más despacio cuanto más aumento',
    '🕹 Los avisos de pesca y caza explican los botones del mando cuando juegas con mando',
  ] },
  { v: '1.74', fecha: '27/11/2026', cambios: [
    '🔧 Repara el coche en tu propio garaje: al pararlo en la plaza verde, si está dañado te dice cuánto cuesta repararlo y te pregunta si quieres. Si dices que sí, se guarda como nuevo; si no, se guarda tal cual',
    '🔧 Si tienes un coche dañado dentro del garaje (por ejemplo, uno que te ha traído la grúa), al llegar a pie a la puerta también te ofrece repararlo. Cuesta lo mismo que en el taller de Otero',
  ] },
  { v: '1.73', fecha: '27/11/2026', cambios: [
    '🗺️ Agro Valde y la Cooperativa se pueden colocar desde el plano: un Negocio de tipo «Agro Valde» o «Cooperativa» mueve la nave a ese sitio, con la puerta hacia el camino más cercano',
  ] },
  { v: '1.72', fecha: '27/11/2026', cambios: [
    '🚁 El helicóptero tiene daños como la avioneta: un golpe pequeño con el rotor, la cola o los patines contra un árbol, una casa o un muro lo abolla y puedes seguir volando (sube y corre menos cuanto más dañado); un golpe fuerte lo estrella',
    '🔧 Se repara solo si lo posas cerca de su H en el aeródromo. Los daños se ven en el marcador, al lado de la altura',
  ] },
  { v: '1.71', fecha: '27/11/2026', cambios: [
    '🌾 Campos de cultivo de verdad fuera de los pueblos: las fincas del Catastro que en la foto aérea están labradas tienen centeno, trigo, cebada, patatas o alfalfa, que se mueven con el viento',
    '✈️ Fumigar con la avioneta: para la avioneta en el círculo amarillo «ENCARGOS» del aeródromo y acepta el encargo; pasa bajo (menos de 30 m) sobre el campo marcado y cobras al cubrirlo',
    '✈️ La prueba de aros también se pide solo en el punto «ENCARGOS» del aeródromo, ya no al aterrizar en cualquier sitio',
    '💥 La avioneta aguanta golpes: un roce o un golpe abolla y puedes seguir volando (verás los daños arriba); un choque fuerte es accidente. Parada junto al hangar se repara',
    '🏷️ Fincas en venta junto a los pueblos (cartel rojo «SE VENDE» y en el mapa): cómpralas y trabájalas',
    '🌱 Agro Valde (en Valde): semillas, tractor, arado, sembradora, cabezal de cosecha y dron agrícola. Ara (+25 % de cosecha), siembra y cosecha pasando con el tractor; el cultivo crece aunque cierres el juego',
    '🛸 Con el dron agrícola, Agro Valde te da encargos de fumigar campos cercanos',
    '🌾 La Cooperativa del Tera (Rionegro del Puente) compra tu cosecha',
  ] },
  { v: '1.70', fecha: '27/11/2026', cambios: [
    '☄️ En las noches despejadas, de vez en cuando cruza el cielo una estrella fugaz grande o un bólido: una bola de fuego (a veces verdosa) con una estela larga, que se rompe en trozos al final y alumbra el pueblo un momento',
  ] },
  { v: '1.69', fecha: '27/11/2026', cambios: [
    '🪧 Los carteles de las gasolineras, los aeródromos y el resto del juego ya no cortan el texto: la letra se ajusta al cartel (y en los nombres largos pasa a dos líneas)',
  ] },
  { v: '1.68', fecha: '27/11/2026', cambios: [
    '📻 Si pausas el juego yendo en coche con la radio puesta, la música sigue sonando, un poco más baja',
  ] },
  { v: '1.67', fecha: '27/11/2026', cambios: [
    '🚤 La estela de la lancha ya sale bien: junta desde la popa y abriéndose hacia atrás',
    '🌉 La lancha de Valparaíso pasa por debajo del puente: el puente va más alto sobre el agua, y ese brazo del embalse ya se ve lleno y comunica con el resto',
    '💧 Los embalses lejanos se ven llenos hasta la orilla: ya no asoman bancos de barro en los brazos',
  ] },
  { v: '1.66', fecha: '27/11/2026', cambios: [
    '🗓️ El tiempo sigue la estación del año de verdad: nieve solo en invierno, nieblas de otoño e invierno por la mañana y tormentas de verano por la tarde',
    '🌡️ Junto al icono del tiempo sale la temperatura; tócalo para ver el viento y qué tiempo viene después',
    '⛈️ Tormentas nuevas: rayos que iluminan el cielo, truenos que llegan con retraso según lo lejos que caen, viento fuerte y lluvia inclinada',
    '🧊 Heladas: con bajo cero el suelo se cubre de escarcha y la carretera mojada se hiela; el coche patina, así que frena con tiempo',
    '💧 Con la calzada encharcada, a más de 90 km/h el coche puede flotar sobre el agua (aquaplaning); las ruedas levantan agua al pasar',
    '🌈 Arco iris al escampar si sale el sol, y bancos de niebla sobre los embalses al amanecer en los días fríos y sin viento',
    '🌬️ Los molinos eólicos giran según el viento: parados con calma y a tope cuando sopla',
  ] },
  { v: '1.65', fecha: '27/11/2026', cambios: [
    '🚁 Helicópteros: en cada aeródromo, junto a la avioneta, hay un helicóptero aparcado sobre una H. Súbete con 🚪 o E',
    '🚁 Al subir arranca el rotor: espera a que coja vueltas y mantén ▲ (Shift o gatillo derecho) para subir y ▼ (Espacio o gatillo izquierdo) para bajar; si no tocas nada se queda en el aire',
    '🕹️ El joystick (W/S o el stick) lo inclina para avanzar o frenar, y a los lados gira. Para aterrizar, frena y baja despacio',
  ] },
  { v: '1.64', fecha: '27/11/2026', cambios: [
    '🎯 Caza: en la Armería El Tera, junto a la plaza de Valde, se compran la escopeta con visor, los cartuchos y la licencia. Con la tecla H o 🎯 sales a cazar jabalíes, corzos y conejos en el monte, lejos de los pueblos',
    '📅 Cada animal en su temporada (según la fecha de verdad): el jabalí todo el año, el conejo de octubre a enero, el corzo en primavera y verano. El lobo está protegido: si lo matas, o cazas fuera de temporada o de noche, el guarda te multa',
    '🎣 Pesca: con caña y licencia, en la orilla de los embalses y del río, o parado en la lancha. Tecla T o 🎣; cuando se hunde el corcho, engancha y recoge sin tensar demasiado el sedal o se rompe. Carpas, barbos, black bass, lucios, tencas y truchas',
    '💶 Lo que cazas y pescas va a tu despensa y se vende: la caza en la carnicería y los restaurantes, el pescado en los restaurantes y las tiendas. En el menú de pausa, «Caza y pesca» muestra la despensa, las licencias y las temporadas',
  ] },
  { v: '1.63', fecha: '27/11/2026', cambios: [
    '🚓 Controles de velocidad como los de verdad: un coche de la Guardia Civil mide en el arcén con el radar y otra patrulla espera 500-900 m más adelante. Si te cazan, esa patrulla sale detrás de ti cuando pasas por su lado',
  ] },
  { v: '1.62', fecha: '27/11/2026', cambios: [
    '🏷️ Val de Santa María se llama ahora «Valde» en su forma corta, todo junto: «Casa en Valde», «Garaje en Valde», los repartos y el taxi («Bar … (Valde)»)',
  ] },
  { v: '1.61', fecha: '27/11/2026', cambios: [
    '📦 En los repartos y en el taxi, cuando el encargo sale de un negocio o va a uno, se dice en qué pueblo está, entre paréntesis: «Bar Olimpia (Otero de Bodas)»',
  ] },
  { v: '1.60', fecha: '27/11/2026', cambios: [
    '🚗 Un coche robado no se puede guardar tal cual en tu garaje: llévalo al taller de Otero, cámbiale la pintura (o la potencia, o ponle marcas) y pasa a ser tuyo; entonces ya lo guardas',
    '🔑 Todo coche que guardas en tu garaje es tuyo: los comprados en el concesionario y los cambiados en el taller',
  ] },
  { v: '1.59', fecha: '27/11/2026', cambios: [
    '🍺 Nuevos bares con letrero, punto en el mapa, interior y repartos: Bar Olimpia en Otero de Bodas (junto a la Plaza Mayor) y Bar El Portal en Ferreras de Arriba (Calle Arriba)',
  ] },
  { v: '1.58', fecha: '27/11/2026', cambios: [
    '🚨 Los coches aparcados en la calle que no son tuyos tienen alarma: si coges uno, pita y le parpadean las luces durante unos 25 segundos (alguno no tiene alarma)',
    '🚓 Si mientras suena hay una patrulla de la Guardia Civil cerca, o pasa una por allí, va a por ti. Si te detiene, 150 € de multa por el robo',
  ] },
  { v: '1.57', fecha: '27/11/2026', cambios: [
    '💬 En el mapa de pausa, al pasar el ratón por encima de un punto (o tocarlo con el dedo, o ponerle la mirilla del mando) sale una burbuja que dice qué es y a qué distancia está: tienda, bar, gasolinera, casa en venta y su precio, carrera, trabajo, radar, jugador…',
    '📍 Si tocas un punto (o pulsas A con la mirilla encima) el destino se marca justo en él',
  ] },
  { v: '1.56', fecha: '27/11/2026', cambios: [
    '🌇 Anochecer y amanecer mucho más suaves: la luz se va (y vuelve) poco a poco, sin quedarse a oscuras de golpe, y el crepúsculo dura el doble',
    '🚗 Los faros de los coches y las farolas se encienden a las 19:00 y siguen encendidos hasta las 8:00 de la mañana, para que siempre se vea la carretera',
    '🌫️ Con tormenta o niebla espesa también se encienden las luces',
  ] },
  { v: '1.55', fecha: '27/11/2026', cambios: [
    '🎉 La verbena de la plaza queda suspendida de momento: ya no hay música, baile ni fuegos por la noche (los vecinos siguen en los bancos de día)',
  ] },
  { v: '1.54', fecha: '27/11/2026', cambios: [
    '🚤 Lanchas en los embalses: hay cuatro, amarradas en un embarcadero de madera (dos en Agavanzal y dos en Valparaíso), marcadas en azul en el mapa',
    '🚤 Se suben con E o 🚪 y navegan solo por el agua; para bajarte, para y arrímate a la orilla o al embarcadero. Si la dejas por ahí, al rato vuelve sola a su sitio',
  ] },
  { v: '1.53', fecha: '27/11/2026', cambios: [
    '🎮 Mapa de pausa con mando: el stick mueve el mapa, el gatillo derecho acerca y el izquierdo aleja; sale una mirilla en el centro y con A marcas ahí tu destino (R3 vuelve a donde estás)',
  ] },
  { v: '1.52', fecha: '27/11/2026', cambios: [
    '🌉 Al pasar con el coche por debajo de un puente, la cámara se queda abajo contigo en vez de subirse a la carretera de arriba',
  ] },
  { v: '1.51', fecha: '27/11/2026', cambios: [
    '🚓 Controles de velocidad de la Guardia Civil en la autovía A-52 (120 km/h) y las nacionales N-525 y N-631 (90 km/h): aparecen al azar en el arcén, con la patrulla, un guardia y el radar',
    '📸 Si pasas por delante más rápido del límite, la patrulla sale detrás de ti con la sirena. Si te para, multa según el exceso (de 100 a 600 €, como las de la DGT); si les das esquinazo, te libras',
  ] },
  { v: '1.50', fecha: '27/11/2026', cambios: [
    '🚗 Vehículos nuevos: deportivo, furgoneta y pickup, a la venta en el concesionario (que ahora tiene seis) y también por las calles y carreteras',
    '🔑 Lo que compras en el concesionario es tuyo para siempre: si tienes garaje, aparece allí cuando lo dejas; si no, en la calle donde lo aparques',
    '🚜 Los choques dependen del peso: un tractor (o una furgoneta) empuja y destroza mucho más a un coche que al revés, y una moto sale peor parada',
  ] },
  { v: '1.49', fecha: '27/11/2026', cambios: [
    '🔔 Si se publica una versión nueva mientras juegas, sale una ventanita abajo para actualizar ahora o más tarde (sigues en el mismo sitio al recargar)',
  ] },
  { v: '1.48', fecha: '27/11/2026', cambios: [
    '🔑 El coche que tuneas en el taller de Otero (potencia, pintura o marcas) pasa a ser tuyo: si tienes garaje, aparece allí cuando lo dejas; si no, lo encuentras en la calle donde lo aparcaste',
    '🎨 Marcas en el taller: franjas de carreras, franja lateral, calavera, llamas, rayo, estrella o dorsal con número, en el color que elijas (40 €)',
    '🚛 La grúa lleva tus coches abandonados al garaje a los 3 minutos (antes 10)',
  ] },
  { v: '1.47', fecha: '27/11/2026', cambios: [
    '✅ Si ya tienes la última versión, el juego ya no te pide refrescar ni actualizar: te dice que estás al día',
    '🔄 «Buscar versión nueva» del menú comprueba primero si hay una: si no la hay, no vuelve a descargar el juego',
  ] },
  { v: '1.46', fecha: '27/11/2026', cambios: [
    '🏷️ Un garaje más en venta en Valde, y las casas en venta que se movieron en el plano ya están en su casa de verdad',
  ] },
  { v: '1.45', fecha: '26/11/2026', cambios: [
    '🏆 En los récords del ranking salen los nombres enteros de las carreras (antes se cortaban, como «Valde → Otero de Bod»)',
    '⏱️ Los récords viejos de las carreras que salían de Rionegro del Puente estaban mezclados y no se sabe de cuál eran: se vuelven a guardar en cuanto alguien corra esa carrera',
  ] },
  { v: '1.44', fecha: '26/11/2026', cambios: [
    '🏷️ Casas y garajes en venta de Valde revisados: algunos precios cambiados y una casa nueva en venta',
    '⛪ La iglesia y el Bar La Plaza tienen la entrada donde está de verdad',
  ] },
  { v: '1.43', fecha: '25/11/2026', cambios: [
    '🌉 Puentes arreglados: en algunas juntas el asfalto se hundía hasta el suelo de debajo (como el paso sobre la vía junto a Rionegro del Puente)',
    '⛰️ En las carreteras de ladera el monte ya no asoma por encima del asfalto: queda un arcén a nivel',
    '🚗 En Villanueva de Valrojo los coches ya no dan media vuelta ni desaparecen en la entrada del pueblo, y en general ya no desaparecen a la vista',
    '🏷️ Las casas, locales y garajes en venta se pueden marcar en el plano con su precio',
  ] },
  { v: '1.42', fecha: '25/11/2026', cambios: [
    '🛸 Drones nuevos: el normal es blanco y compacto, de cuatro hélices; el de largo alcance es grande, gris grafito, de seis hélices, con patas y cámara con estabilizador',
    '🔴 Vídeo desde el dron: con el dron en el aire, el botón 🔴 (o la tecla G) graba lo que ve su cámara, hasta 3 minutos, y lo guarda en Descargas',
    '✈️ En la vista de cabina de la avioneta ya no se ve la hélice girando delante: se ve el paisaje como desde el asiento del piloto',
  ] },
  { v: '1.41', fecha: '25/11/2026', cambios: [
    '🌄 Terreno arreglado en el borde del mapa (hacia Villanueva de Valrojo): ya no salen manchas a cuadros ni una franja de foto sin textura, y el juego gasta mucha menos memoria',
    '📳 El móvil (Android) y el mando vibran al chocar y con las explosiones cercanas',
    '🚶 Los vecinos ya no se quedan empujando las paredes: se apartan al centro de la calle o se dan la vuelta',
    '🌾 Fuera de la carretera el coche frena un poco; el 4x4 y el tractor casi no lo notan',
    '🏠 Los carteles de «SE VENDE» de casas y garajes ahora van pegados a la fachada, junto a la puerta',
  ] },
  { v: '1.40', fecha: '25/11/2026', cambios: [
    '🏠 Más casas en venta: tres casas y un garaje en cada pueblo de la comarca (también en Villanueva de Valrojo)',
    '📸 Retos nuevos: radares de velocidad en las carreteras de la comarca (pasa más rápido que su límite y cobras; guarda tu récord)',
    '🏺 40 botijos escondidos por los pueblos y el monte: 25 € cada uno y 1.000 € si los encuentras todos',
    '🎯 En la pausa, «Retos» te enseña cómo vas',
  ] },
  { v: '1.39', fecha: '25/11/2026', cambios: [
    '🏠 Casas y garajes en venta: 6 casas y 3 garajes en Valde y una casa en cada pueblo de alrededor (cartel de «SE VENDE» en la puerta)',
    'En tu garaje guardas coches (el que lleves pasa a ser tuyo) y los sacas cuando quieras; si uno tuyo explota o lo dejas tirado, la grúa lo lleva allí',
    '🔧 Taller en Otero de Bodas: reparar, subir la potencia (tres etapas) y pintar el coche',
  ] },
  { v: '1.38', fecha: '25/11/2026', cambios: [
    'Las rampas de los puentes ya suben y bajan lisas, sin escalones',
    'Al volver al juego en el móvil, si se habían perdido las texturas, el juego se recarga solo en el mismo sitio',
    'El dron choca con las casas según la altura real del tejado: ya no las atraviesa ni se atasca cerca de ellas',
    'La avioneta choca solo con lo que toca de verdad (caja de choque más ajustada)',
    'Los perros y las campanas ya no se oyen desde el monte ni a un kilómetro',
    'Los coches del tráfico no dan media vuelta de golpe cuando vas detrás, giran como un coche y se apartan de las tapias',
    'Atropellos: un jabalí o un corzo te pueden abollar el coche, y el animal muere',
    'El taxi ya no va de lado',
  ] },
  { v: '1.37', fecha: '23/11/2026', cambios: [
    'Cartel grande junto a los molinos: «Estos son los molinos que el Ayto. de Otero quiere implantar. ¡¡¡NO AL PROYECTO EÓLICO!!!»',
  ] },
  { v: '1.36', fecha: '23/11/2026', cambios: [
    'Más detalles del plano: tapias, casas, arboledas, rocas y desniveles nuevos en Villanueva de Valrojo, Los Blancos, Valmuñón y la zona del Castillote',
  ] },
  { v: '1.35', fecha: '23/11/2026', cambios: [
    'Más detalles del plano: tapias, casas, arboledas y rocas nuevas en Villanueva de Valrojo y alrededores, y rocas en la zona del Castillote',
  ] },
  { v: '1.34', fecha: '23/11/2026', cambios: [
    '👤 Nuevo botón «Jugador» en la pausa: cambia tu nombre, entra con tu cuenta (nombre y PIN) o sal de la cuenta en este dispositivo',
    'Si el nombre que pones es el de una cuenta con PIN, te lo dice y te deja entrar en ella, en vez de dejarte el nombre de antes sin avisar',
    '12 tapias de piedra bajas nuevas en Villanueva de Valrojo',
  ] },
  { v: '1.33', fecha: '23/11/2026', cambios: [
    '👥 En la pausa se ve quién está jugando ahora y los 5 últimos jugadores que se fueron, con cuánto hace (por ejemplo, «Paquito estuvo hace 5 horas»)',
  ] },
  { v: '1.32', fecha: '22/11/2026', cambios: [
    '✈ La cámara de la avioneta va siempre a la misma distancia, detrás y por encima, y gira suave: sin tirones de acercarse y alejarse',
    '🛸 La cámara que sigue al dron ya no da golpes al pasar por encima de las casas',
    '📷 La cámara del dron (modo foto o vista 👁) cuelga debajo del dron: no se ven las hélices y solo mira al frente o hacia abajo',
  ] },
  { v: '1.31', fecha: '22/11/2026', cambios: [
    '🚕 «Desplazarme a otro pueblo» (en la pausa) en vez de «Empezar en otro pueblo»: llamas a un taxi, te subes y te lleva al pueblo que elijas',
    'El viaje se paga como una carrera de taxi: 3,50 € más 2,20 € por kilómetro de carretera. Durante el viaje ves la ruta y el taxímetro, y lo puedes saltar con «Saltar viaje»',
    '🛸 Con B o 🛸 en pleno vuelo vuelves a manejar a la persona y el dron se queda quieto en el aire. Pulsa otra vez para seguir volándolo; si no lo atiendes en 10 minutos (o le queda poca batería) vuelve solo contigo. Para recogerlo antes, tráelo volando hasta ti',
    '🎮 En el mando, el dron sube con el gatillo derecho y baja con el izquierdo; en modo foto con el dron, el zoom pasa a RB (acerca) y LB (aleja)',
  ] },
  { v: '1.30', fecha: '22/11/2026', cambios: [
    '🛰️ Dron de largo alcance en Foto Ciervo (Villardeciervos): 2 horas de batería, hasta 5 km de ti, más rápido y más alto',
    '🛸 El dron sube y baja con los botones ▲ y ▼ en el móvil (en el ordenador, Espacio / Mayús o Re Pág / Av Pág)',
    'El botón 🚪 solo sale cuando puedes subir o bajar de un vehículo; en las tiendas y para comprar coches sale 🛒 y en el bar 🍺',
    'A pie en el móvil ya no sale el botón 🏃: se corre llevando el joystick hasta el borde',
    'Arreglado: dentro de las tiendas y bares el nombre del pueblo de arriba era el de otro pueblo (en Foto Ciervo decía Villar de Farfón)',
  ] },
  { v: '1.29', fecha: '22/11/2026', cambios: [
    'Arreglado: el choque contra un muro invisible al pasar por encima de algunos puentes (las pilas de debajo frenaban el coche en el tablero)',
    'Arreglado: el paso elevado de la autovía junto a Rionegro del Puente, donde el ramal y la carretera salen juntos, ya no tiene pretiles cruzados en medio de la calzada ni un escalón al subir la rampa desde el norte',
  ] },
  { v: '1.28', fecha: '22/11/2026', cambios: [
    '▶ Si el móvil cierra el juego en segundo plano, al volver sigues donde estabas (y en tu coche) en vez de empezar de cero',
    '🚕 Taxi con taxímetro: cobra por los kilómetros que llevas al pasajero, da un extra si llegas rápido y cada golpe baja la carrera un 15 %',
    '🧱 Ahora se pueden saltar las tapias bajas y las rocas pequeñas: acércate y salta',
    '🐞 Nueva categoría «Jugabilidad» al reportar un fallo',
  ] },
  { v: '1.27', fecha: '22/11/2026', cambios: [
    'Arreglado: la 1.25 dejaba sin suelo ni texturas parte del pueblo y el campo de alrededor',
  ] },
  { v: '1.25', fecha: '22/11/2026', cambios: [
    '🔒 Cuentas con PIN: ponle un PIN a tu nombre (te lo pide al entrar, o en 🏆 Ranking) y tus puntos y tu partida quedan guardados en el servidor',
    '🔑 En otro móvil u ordenador, o si se borra el navegador, entra con tu nombre y tu PIN y sigues donde lo dejaste',
    'Arreglado: el ranking ya no pierde puntuaciones. Los puntos nunca bajan aunque un dispositivo tenga datos viejos, y el servidor guarda copias',
    'Arreglado: las franjas de rayas en el suelo junto a la carretera nacional y en el borde del mapa de Valde (como cerca de Villanueva de Valrojo)',
  ] },
  { v: '1.24', fecha: '22/11/2026', cambios: [
    '🔭 Los teleobjetivos de la tienda de fotos ahora son de 10× y 20× (si ya tenías uno, se cambia por el nuevo)',
  ] },
  { v: '1.23', fecha: '22/11/2026', cambios: [
    '📷 Tienda de fotos «Foto Ciervo» en Villardeciervos: compra teleobjetivos, flash, visor nocturno y un dron, y vende las fotos de animales que lleves en el carrete',
    'La cámara de serie llega a 2×: para acercar más hace falta un teleobjetivo. De noche, sin flash o visor nocturno, los animales no salen en la foto',
    '🛸 Dron (tecla B o 🛸): vuela hasta 300 m de ti y saca fotos desde el aire',
  ] },
  // resumen: al arrancar se enseña solo esta entrada en vez de las últimas versiones
  { v: '1.22', fecha: '21/11/2026', titulo: 'Novedades de hoy', resumen: true, cambios: [
    '🦊 Animales salvajes en el monte (lobos, zorros, jabalíes, corzos, conejos y buitres) y un mirador abierto, con valla baja, para verlos de cerca',
    '📸 Modo foto con álbum de animales, encargos del periódico, visión nocturna y ahora también se puede andar mientras encuadras',
    '✈️ Prueba de vuelo con aros para la avioneta; ya no hay misión fija del pan',
    '🍺 Se puede entrar en los bares, restaurantes y tiendas de los pueblos',
    '🛣️ Carreteras y puentes más suaves, pegados al terreno y sin baches',
    '👥 Hora y tiempo comunes para todos, los demás jugadores en el mapa en tiempo real y sus avionetas se oyen',
    '🐞 Botón para reportar fallos con el sitio exacto y una captura',
    'Y muchos arreglos: ríos, embalses, radio del coche, animales dentro de las casas…',
  ] },
  { v: '1.20', fecha: '21/11/2026', cambios: [
    'El bar de Valde está ahora en su casa de verdad, y se entra por la calle',
    'Se puede entrar en los bares, restaurantes y tiendas de los otros pueblos: la puerta está junto a su letrero y dentro puedes tomar o comprar algo',
    '📒 En el álbum puedes cambiar la foto de un animal por la última que le has sacado (botón «Usar la última foto»)',
  ] },
  { v: '1.19', fecha: '21/11/2026', cambios: [
    '🌙 Visión nocturna en el modo foto (botón 🌙 o tecla V): aclara la imagen de noche y marca los animales cercanos con su distancia',
    'Animales rehechos: el zorro, el lobo, el jabalí, el corzo y el conejo tienen ahora su forma y sus colores propios',
    'Mirador de fauna junto a Val de Santa María: sube la escalera y desde la caseta los animales no te ven y se acercan más',
    'Las puertas del bar y de la iglesia vuelven a estar en la calle (los puntos marrón y beige del mapa) y no dentro de la casa',
    'Quitada la línea de río que cruzaba por medio de los embalses',
  ] },
  { v: '1.18', fecha: '21/11/2026', cambios: [
    'Los animales ya no se meten dentro de las casas: ovejas, pastor, perros, ciervos y los animales del monte chocan con las paredes',
  ] },
  { v: '1.17', fecha: '21/11/2026', cambios: [
    'Animales salvajes en el monte, lejos de los pueblos: lobos, zorros, jabalíes, corzos, conejos y buitres, cada uno a sus horas. Si te acercas, huyen',
    '📒 Álbum de animales (menú de pausa): fotografía cada animal con el modo foto para tenerlo capturado. Cada uno nuevo da dinero',
    '📸 Encargos del periódico: te piden la foto de un animal concreto y te la pagan',
    '✈️ Prueba de vuelo: con la avioneta parada en su pista, pasa por los aros en el aire y vuelve a aterrizar antes de que se acabe el tiempo',
    'Ya no hay misión fija de repartir el pan',
  ] },
  { v: '1.16', fecha: '21/11/2026', cambios: [
    'Botón 🐞 arriba en la pantalla para reportar un fallo sin entrar en la pausa',
    'Quitado el río que salía pegado a las calles donde no lo hay (como en Ferreras de Arriba)',
    'Arreglado: quedaban llamas sueltas en la calle cuando desaparecía un coche que estaba ardiendo',
  ] },
  { v: '1.15', fecha: '21/11/2026', cambios: [
    'Arreglado: el juego se quedaba bloqueado al bajarse del coche con la radio puesta',
  ] },
  { v: '1.14', fecha: '21/11/2026', cambios: [
    'En el mapa de pausa los demás jugadores se mueven en tiempo real, con 🚗 o ✈️ junto al nombre si van en coche o en avioneta',
  ] },
  { v: '1.13', fecha: '21/11/2026', cambios: [
    'Las avionetas de los otros jugadores se oyen al pasar cerca: más fuerte cuanto más cerca y por el lado por donde vienen',
    'Al bajarte del coche con la radio puesta se sigue oyendo flojito desde fuera, y se deja de oír al alejarte',
  ] },
  { v: '1.12', fecha: '21/11/2026', cambios: [
    'Nuevo botón «🐞 Reportar fallo» en el menú de pausa: cuenta qué pasa y se envía con el sitio donde estás y una captura, para que podamos revisarlo',
  ] },
  { v: '1.11', fecha: '21/11/2026', cambios: [
    'Carreteras como un plano largo y liso: el asfalto ya no se quiebra en baches junto a otras carreteras ni en las rampas',
    'Tableros de los puentes sin altibajos, con subida y bajada suaves',
  ] },
  { v: '1.10', fecha: '21/11/2026', cambios: [
    'Las carreteras van pegadas al terreno: ya no se hunde el suelo a los lados ni quedan zanjas',
    'Donde el terreno tiene un hoyo o un escalón, la carretera se rellena con una rampa suave en vez de seguir el bache',
  ] },
  { v: '1.9', fecha: '21/11/2026', cambios: [
    'Cruces y curvas con las esquinas del asfalto redondeadas, sin muescas',
    'El arcén de una calle ya no se pinta encima de la otra en los cruces: la calzada siempre se ve y el coche va sobre ella',
  ] },
  { v: '1.8', fecha: '21/11/2026', cambios: [
    'Carreteras más suaves: el perfil se alisa a lo largo y ya no tienen resaltos aunque el terreno los tenga',
    'En los puentes de doble calzada ya no hay muro ni terraplén entre las dos: es un solo tablero con pretiles solo a los lados',
  ] },
  { v: '1.7', fecha: '21/11/2026', cambios: [
    'Los pasos elevados sobre la autovía son de hormigón, con pila redonda en la mediana: ya no hay montones de tierra en medio de la calzada',
    'Las líneas de la carretera de abajo ya no se suben al puente',
    'Los arcenes se funden suavemente con el terreno de al lado',
    'La ayuda de controles muestra los de ordenador o los del móvil según desde dónde juegues',
  ] },
  { v: '1.6', fecha: '21/11/2026', cambios: [
    'Los puentes sobre la vía del AVE ya tienen su subida y bajada suave desde la carretera: no aparece un escalón de golpe',
    'Las rampas de los pasos elevados son terraplenes de tierra en vez de grandes muros de piedra',
  ] },
  { v: '1.5', fecha: '21/11/2026', cambios: [
    'Los demás jugadores se ven moverse mucho más suave: la posición se actualiza cuatro veces por segundo',
  ] },
  { v: '1.4', fecha: '21/11/2026', cambios: [
    'Al bajarte del coche junto a una casa ya no te quedas encerrado dentro: sales por el lado libre',
  ] },
  { v: '1.3', fecha: '21/11/2026', cambios: [
    'Las carreteras ya no están peraltadas: la calzada va horizontal de lado a lado, con arcén hasta el terreno',
    'La hora y el tiempo los decide el juego y son iguales para todos; ya no se pueden cambiar',
    'Con nieve el coche patina más en las curvas',
    'El botón Salir del juego vuelve a la página de juegos si el navegador no deja cerrar la pestaña',
  ] },
  { v: '1.2', fecha: '21/11/2026', cambios: [
    'Al pausar, el coche sigue rodando hasta pararse y la avioneta sigue volando: los demás jugadores te siguen viendo moverte',
  ] },
  { v: '1.1', fecha: '21/11/2026', cambios: [
    'Los puentes que cruzan la autovía y otras carreteras pasan por encima con su altura y rampas a los lados: ya no hacen de muro',
  ] },
  { v: '1.0', fecha: '21/11/2026', cambios: [
    'Hora y tiempo comunes para todos los que están jugando: si alguien adelanta la hora o cambia el tiempo, cambia para todos',
    'Avionetas con su pista junto a Otero de Bodas, Rionegro, Ferreras de Arriba, Villardeciervos y Vega de Tera',
    'En la lista de conectados sale el pueblo más cercano a cada jugador',
    'El mapa grande y el minimapa usan la ortofoto buena también fuera de Val de Santa María',
    'Lista de jugadores conectados, que se ven en el juego y en el mapa',
    'Ranking de dinero ganado, carreras y récords',
  ] },
];
export const VERSION = NOVEDADES[0].v;
const KEY = 'valde.version';
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const newer = (a, b) => { const p = (s) => String(s).split('.').map(Number); const x = p(a), y = p(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

// borra la caché y recarga desde la red (con ?_r= para que el navegador no devuelva una página vieja guardada)
export function refresh() {
  Promise.all([window.caches?.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))), navigator.serviceWorker?.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister())))])
    .catch(() => {}).finally(() => { try { const u = new URL(location.href); u.searchParams.set('_r', Date.now().toString(36)); location.replace(u.href); } catch (_) { location.reload(); } });
}

// en la app de Android el juego va dentro del APK: la versión publicada se mira en la web (GitHub Pages)
export const IN_APP = !!window.Capacitor?.isNativePlatform?.();
const REMOTE = IN_APP ? 'https://darius1980.github.io/GTA-Valde/version.json' : null;
// versión publicada en el servidor (null si no se sabe: sin conexión, artifact, etc.)
export async function remoteVersion() {
  if (!REMOTE && (!/^https?:$/.test(location.protocol) || window.claude?.use)) return null;
  try { const r = await fetch(REMOTE || new URL('version.json', location.href).href, { cache: 'no-store' }); if (r.ok) return String((await r.json()).v || '') || null; } catch (_) {}
  return null;
}
export const isNewer = (remote) => !!remote && newer(remote, VERSION);

// se enseña al entrar si hay cambios que el jugador no ha visto o si en el servidor hay una versión más nueva
export async function showNews() {
  let seen = null; try { seen = localStorage.getItem(KEY); } catch (_) {}
  // quita el ?_r= que deja «Refrescar juego» para que no se quede en la barra
  try { const u = new URL(location.href); if (u.searchParams.has('_r')) { u.searchParams.delete('_r'); history.replaceState(history.state, '', u.href); } } catch (_) {}
  const remote = await remoteVersion();
  const outdated = isNewer(remote);
  if (!outdated && seen === VERSION) return;
  // las versiones nuevas hasta el último resumen (incluido), que ya cuenta lo anterior
  // (1.99, Darío) «Cambios desde tu última conexión»: todas las versiones desde la última que jugaste (hasta 30);
  // a quien entra por primera vez, solo la última
  const items = seen ? NOVEDADES.filter(n => newer(n.v, seen)).slice(0, 30) : NOVEDADES.slice(0, 1);
  const box = document.createElement('div'); box.id = 'newsbox';
  box.innerHTML = `<div class="nw"><b>GTA Valde</b><p class="dev">Juego en continuo desarrollo · versión <i>${esc(VERSION)}</i></p>
    ${outdated ? `<p class="up">Hay una versión más nueva (<i>${esc(remote)}</i>). ${IN_APP ? 'Instala el APK nuevo o juega en la web para tener los últimos cambios.' : 'Refresca para jugar con los últimos cambios.'}</p>` : remote ? '<p class="ok">✅ Ya tienes la última versión.</p>' : ''}
    ${seen && items.length && seen !== VERSION ? `<p class="since">📋 Cambios desde tu última conexión: de la <i>${esc(seen)}</i> a la <i>${esc(VERSION)}</i>${items.length > 1 ? ` (${items.length} versiones)` : ''}</p>` : ''}
    ${items.length ? `<div class="nl">${items.map(n => `<h4>${n.titulo ? esc(n.titulo) : `Versión ${esc(n.v)}`} · ${esc(n.fecha)}</h4><ul>${n.cambios.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`).join('')}</div>` : ''}
    <div class="nb">${outdated && !IN_APP ? '<button data-n="refresh" class="pri">🔄 Refrescar juego</button>' : ''}<button data-n="ok" class="${outdated && !IN_APP ? '' : 'pri'}">Jugar</button></div></div>`;
  document.body.appendChild(box);
  for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => e.stopPropagation());
  box.querySelector('[data-n=ok]').addEventListener('click', () => { try { localStorage.setItem(KEY, VERSION); } catch (_) {} box.remove(); });
  const rb = box.querySelector('[data-n=refresh]'); rb?.addEventListener('click', () => { rb.textContent = 'Descargando…'; refresh(); });
}

// mientras se juega: cada pocos minutos (y al volver a la pestaña) mira si se ha publicado una versión nueva;
// si la hay, sale una ventanita abajo preguntando si actualizar. «Más tarde» no vuelve a avisar de esa versión.
export function watchUpdates() {
  let shown = null, last = 0;
  const check = async () => {
    if (document.hidden || Date.now() - last < 60000) return; last = Date.now();
    const rv = await remoteVersion();
    if (!isNewer(rv) || rv === shown || document.getElementById('updbar') || document.getElementById('newsbox')) return;
    shown = rv;
    const bar = document.createElement('div'); bar.id = 'updbar';
    bar.innerHTML = `<span>🔄 Hay una versión nueva del juego (<i>${esc(rv)}</i>). ${IN_APP ? 'Instala el APK nuevo o juega en la web para tenerla.' : '¿Quieres actualizar ahora?'}</span>
      <div>${IN_APP ? '' : '<button data-u="yes" class="pri">Actualizar</button>'}<button data-u="no">${IN_APP ? 'Vale' : 'Más tarde'}</button></div>`;
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'touchstart']) bar.addEventListener(ev, e => e.stopPropagation());
    bar.querySelector('[data-u=no]').addEventListener('click', () => bar.remove());
    const yes = bar.querySelector('[data-u=yes]');
    yes?.addEventListener('click', () => { try { localStorage.setItem(KEY, VERSION); } catch (_) {} yes.textContent = 'Descargando…'; refresh(); });
    document.body.appendChild(bar);
  };
  setInterval(check, 3 * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  last = Date.now(); // la primera comprobación ya la hace showNews al entrar
}
