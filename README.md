# Cartagena Skate

Juego 3D de descenso en skate sobre el recorrido real de **Cartagena, Región de
Valparaíso, Chile**.

**Etapa 1 — Av. Cartagena 1555 → Playa Chica.** 2,14 km, 111 m de desnivel,
13 % de pendiente máxima. Carrera de tres corredores.

## Cómo jugar

No necesita instalar nada ni compilar. Como usa módulos ES, hay que servirlo por
HTTP (abrir el archivo con `file://` no funciona):

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

Requiere un navegador con WebGL.

### Controles

| Tecla | Acción |
|---|---|
| `←` `→` | Girar |
| `↑` | Empujar |
| `↓` | Frenar |
| `Ctrl` | Tuck — baja el arrastre |
| `Espacio` | Ollie (mantener para cargar) |
| `Shift` + girar | **Derrape** |
| `Shift` junto a una baranda | **Grind** |
| `Q` `E` | Girar en el aire |
| `J` `K` `L` `U` `I` | Kickflip · Heelflip · Pop Shove-it · Varial · Impossible |
| `F` | Quemar el **Flow** (desde 35 %) |
| `Enter` | Bajar, desde el menú o los resultados |
| `R` `P` `N` `M` | Reiniciar · Pausa · Música · Silencio |

### En el celular

Los controles táctiles aparecen solos al detectar pantalla táctil, al primer
toque, o marcando la casilla del menú si la detección falla. Son nueve botones:
empujar, frenar, girar a cada lado, tuck, slide, flip, giro y ollie.

Se juega **en horizontal**: en vertical no caben los dos pulgares y la pista, así
que el juego pide girar el teléfono en vez de entregar una pantalla injugable.

Un par de cosas que hubo que resolver:

- El `data-key` de cada botón lleva la tecla **ya normalizada**, la misma cadena
  que lee el teclado. Con un segundo mapeo aparte, `Control` no se traducía a
  `ctrl` y el tuck simplemente no existía en celular.
- Nada de `setPointerCapture`: al capturar el segundo dedo, el navegador dispara
  `lostpointercapture` del primero, y usar ese evento como «soltar» hacía que un
  dedo cancelara al otro. Con dos pulgares —girar y saltar a la vez— el juego se
  volvía injugable. La pulsación se toma en el botón y el soltar se escucha en la
  ventana, siguiendo cada dedo por su `pointerId`.
- En pantalla táctil el `devicePixelRatio` se limita a 1,5: rellenar 2 km de
  escena a DPR 3 en una GPU móvil hunde los cuadros por segundo y la diferencia
  no se ve.

Las maniobras encadenadas sin tocar el suelo suben el multiplicador (tope x8).
El combo se cobra al aterrizar limpio, al salir de una baranda o al cerrar un
derrape. Hay que **aterrizar alineado**: si tocas el suelo a más de 75° del
múltiplo de 360° más cercano, o con un truco de tabla a medio hacer, te caes.

### La carrera

Bajan **tres**. Los dos rivales no son fantasmas con velocidad prefijada: corren
con la misma clase `Player` y la misma física que tú, así que una caída los
frena de verdad y un turbo los acelera de verdad.

Lo que los distingue es la **prudencia en curva**, que resultó ser la perilla
que importa: en una bajada la velocidad la pone la gravedad, así que si todos
van en tuck y nadie frena, todos hacen el mismo tiempo. El rival tranquilo
levanta el pie en las curvas cerradas; el picante las toma enteras.

Contra simulación, con un piloto humano decente:

| | Tiempo |
|---|---|
| Rival picante | 120 s |
| Piloto humano decente | 123 s |
| Rival tranquilo | 136 s |

### Flow, rozadas y rebufo

- **Flow**: la barra se llena cobrando combos, pasando raspando a los obstáculos,
  pisando turbos y yendo a la espalda de un rival. Encendida sube el tope de 100 a
  ~112 km/h, y los combos que cobres valen la mitad más. Caerse la corta y la deja
  a la mitad. Los rivales tienen la misma barra, pero sólo la queman si van
  perdiendo contra ti.
- **Rebufo**: a menos de 16 m detrás de un rival, en su línea, el aire frena la mitad.
- **Partida perfecta**: empujar justo antes del ¡BAJA! (0,3 s) da salida rápida.

Simulando nueve bajadas con los bots, el Flow rebaja el tiempo entre 3 y 17 s (unos
11 s en promedio), y por eso las medallas piden 10 s menos que antes. Las ya ganadas
se conservan.

### Récords, fantasma y reto del día

Todo se guarda en el navegador (`localStorage`, claves `cs.*.v1`). Si el
almacenamiento falla —incógnito, lleno, bloqueado— el juego anda igual, sólo
que sin memoria entre sesiones.

- **Récords** por personaje y globales: mejor tiempo, puntaje, combo y puesto.
  Al terminar sale «¡NUEVO RÉCORD!» y la diferencia contra tu mejor marca.
- **Fantasma**: tu mejor bajada de cada trazado se graba (10 muestras por
  segundo, cuantizadas, ~24 KB) y en la siguiente baja contigo, translúcido. El
  HUD muestra cuánto le vas ganando (`−1.2 s`) o perdiendo en el mismo metro.
  Se apaga con la casilla del menú.
- **Reto del día**: rampas, turbos y obstáculos sorteados con una semilla que
  sale de la fecha local (AAAAMMDD). Todos bajan el mismo trazado ese día; tiene
  récord y fantasma propios, y un botón para copiar el resultado y compartirlo.
  Las barandas son las de siempre, y la bajada normal no cambia en nada.
- **Medallas**: bronce, plata y oro por tiempo (2:10, 1:55 y 1:45) y tres
  objetivos por bajada: sin caídas, combo x4 y todos los turbos. Son seis por
  personaje, 36 en total, y se cuentan en el menú y en cada ficha.

Los umbrales salen de simular carreras con el bot manejando al jugador en tuck:
una bajada limpia que casi no frena hace 1:48–1:54; limpia pero frenando más,
1:56–2:16; con una caída, 2:01–2:18. El combo es x4 y no x8: el x8 pide catorce
maniobras sin tocar el suelo y, simulando flips en cada rampa, lo máximo que se
cobró fue x4.

El jugador lleva su propio enfriamiento de turbos y rampas: antes un rival que
pasaba por la flecha un segundo antes te dejaba sin turbo, y «todos los
turbos» habría dependido de los bots. Entre rivales sigue como antes, así que
sus tiempos no cambian.

### Personajes

Se elige en el menú y se recuerda entre sesiones. Los dos rivales se sortean
entre los que no elegiste, cada uno con sus propias estadísticas.

| | Altura | Velocidad | Giro | Salto |
|---|---|---|---|---|
| **El Rucio** | 1,78 m | 1,06 | 0,94 | 0,97 |
| **La Colo** | 1,68 m | 0,97 | 1,10 | 1,08 |
| **El Arañita** | 1,28 m | 0,94 | 1,18 | 1,16 |
| **El Porotito** | 1,06 m | 1,02 | 1,04 | 0,88 |
| **El Murciélago** | 1,86 m | 1,10 | 0,88 | 0,94 |
| **El Meteoro** | 1,84 m | 1,04 | 0,98 | 1,22 |

La velocidad multiplica el arrastre aerodinámico (más pesado rueda más suelto),
el giro la autoridad lateral y el salto la potencia del ollie y de las rampas.

Los dos últimos son homenajes genéricos: capucha con orejas y capa oscura el
uno, capa roja y traje azul el otro. Sin logos ni nombres de nadie.

### Los pies van sobre los ejes

Las piernas se resuelven con **cinemática inversa de dos huesos**: se le dice
dónde tiene que quedar el pie y de ahí salen los ángulos de muslo y rodilla.

Girar los muslos «a ojo» y esperar que el pie cayera cerca no funciona: los
pies terminaban a 55 cm uno del otro, asimétricos, y uno de los dos atravesaba
la tabla. Con la IK quedan clavados sobre los trucks pase lo que pase con la
flexión, el tuck o el salto.

Lo mismo con el grind: la altura del tubo (`railY`) la calcula `track.js` y la
usan LOS DOS lados —la malla que se dibuja y la altura a la que el renderizador
sube al skater—. Cuando sólo la sabía el renderizador, la baranda le pasaba por
la cintura.

## El recorrido

**Nada de esto está dibujado a mano.** `js/route-data.js` se genera con
`tools/build-route.py`, que encadena las vías reales de OpenStreetMap en orden
de bajada y les pega el perfil de elevación SRTM 30 m:

| Desde | Tramo | Qué hay |
|---|---|---|
| 0 m | Av. Cartagena Alto | Calzada simple, casas bajas, el mar al fondo de la calle |
| 560 m | **Bandejón** | Empieza la calzada dividida: platabanda con pasto y árboles |
| 830 m | Monumento | El barco del Club Unión Libertad, sobre el bandejón |
| 1180 m | Bajada al centro | Sigue el bandejón, aparece el comercio |
| 1470 m | **Plaza de Cartagena** | Primera curva, se rodea la plaza |
| 1560 m | Municipalidad | Mariano Casanova, edificio y busto |
| 1670 m | **Zigzag** | Curvas cerradas y empinadas bajando a la playa |
| 1950 m | Costanera — Playa Chica | Paseo con baranda, **el mar a la derecha** |

La calzada dividida no es un adorno: Av. Cartagena está mapeada en OSM como dos
vías paralelas entre los metros 560 y 1520, y esa platabanda central es la
baranda de grind más larga del juego.

### El mar es una bahía, no un plano

El agua se construye extendiendo la **línea de costa real** hacia el poniente, y
el terreno se hunde sólo del lado del mar. Por eso al llegar a Playa Chica el
Pacífico queda **a la derecha** —a unos 95 m— y de frente sigue habiendo cerro,
casas y la subida hacia San Antonio, igual que en la calle.

Saber si un punto está en el agua se resuelve con un test de paridad de cruces
contra la línea de costa. La versión simple («¿está al poniente del punto de
orilla más cercano?») falla en una bahía: un punto en pleno mar puede quedar al
oriente del vértice más próximo si ése pertenece a una punta rocosa, y aparecían
cerros flotando en medio del agua.

### Precisión

El trazado dibujado se reconstruye integrando los rumbos **suavizados** (ventana
de 35 m), no los puntos GPS crudos, para que el asfalto tenga exactamente la
curvatura que siente la física y las esquinas del callejero se conviertan en
curvas de radio realista (mínimo 27 m). El precio es que recorta las esquinas.

El perfil de elevación conserva la forma del SRTM pero tiene los extremos
anclados a las cotas de Google (123 m y 12 m): el SRTM mide la superficie —
techos y copas incluidos— y en zona urbana lee unos 10 m alto.

El monumento del barco es el único elemento posicionado por estimación, a partir
de la numeración municipal (Av. Cartagena 912 ≈ metro 830); todo lo demás sale
de coordenadas.

## Física

La aceleración sale de la pendiente real del tramo menos rozamiento de rodadura
y arrastre aerodinámico cuadrático. Velocidades terminales:

| Pendiente | De pie | En tuck |
|---|---|---|
| 3 % (salida) | ~31 km/h | — (hay que empujar) |
| 6 % | ~53 km/h | ~64 km/h |
| 9 % | ~68 km/h | ~81 km/h |
| 13 % (zigzag) | ~88 km/h | tope |

Tope duro 28 m/s (~101 km/h). Los semianchos de colisión están en metros y
coinciden con las medidas de las mallas: lo que ves es lo que te choca.

La física corre a paso fijo de 1/120 s, desacoplada del render, así que se
comporta igual en un monitor de 60 Hz que en uno de 144 Hz.

Contra simulación headless, un piloto que sólo esquiva y busca turbos baja en
~127 s con 0 caídas y 16.000 puntos.

## Convención de ejes

`x = este`, `y = arriba`, `z = SUR`.

El sur, no el norte. Three.js usa un sistema diestro, y en un marco diestro con
x=este e y=arriba el tercer eje es forzosamente el sur. Mapear z al norte da un
marco zurdo: **el mundo entero se renderiza en espejo** y el mar termina al lado
contrario del que está en la realidad. De ahí sale también el vector derecha,
`(-cos h, 0, sin h)` = `adelante × arriba`.

Consecuencia práctica: al construir cintas (calzada, veredas, bandejón, mar) el
primer vértice de cada par es el borde IZQUIERDO, y el giro de los triángulos
tiene que ser `(a, a+1, a+2)`. Con el opuesto la normal apunta hacia abajo y la
malla desaparece por *backface culling*.

## Estructura

```
index.html            HUD, menús y selector de personaje
css/style.css         Estilos
vendor/
  three.module.js     Three.js r160 (MIT), incluido para funcionar sin conexión
tools/
  build-route.py      Regenera route-data.js desde OSM + SRTM
  personajes.html     Vitrina para revisar modelos y poses
  retratos.html       Genera img/retratos.png, las caras del menú
js/
  route-data.js       GENERADO: eje, costa, playas y plaza en lat/lon
  track.js            Datos → segmentos, curva 3D muestreable y decorado
  render3d.js         Escena WebGL: terreno, mar, pueblo, hitos y cámara
  characters.js       Los seis personajes: modelado, esqueleto y animación
  textures.js         Texturas procedurales (sin archivos de imagen)
  bots.js             IA de los rivales y tabla de posiciones
  player.js           Física del skater y resolución de maniobras
  tricks.js           Catálogo de trucos, combos y puntaje
  audio.js            Sonido sintetizado con WebAudio
  musica.js           Cumbia sintetizada por capas, según velocidad y Flow
  postproceso.js      Resplandor, FXAA, desenfoque de velocidad y color
  optimizar.js        Fusión de las mallas estáticas
  particulas.js       Chispas del grind y polvo de los aterrizajes
  progreso.js         Récords, medallas, opciones y reto del día
  fantasma.js         Grabación y reproducción de tu mejor bajada
  game.js             Bucle principal, entrada, estados y HUD
```

Todos los gráficos y sonidos se generan en runtime. La única dependencia es
Three.js, incluida en `vendor/`.

Rendimiento medido: 2,8 ms por frame, 225 draw calls, 57k triángulos.

Desde la consola del navegador, `window.CS` expone
`{ view, player, track, bots, corredores }` para inspeccionar la escena, la
física y la carrera, más `trazado`, `fantasma` y `grabadora`.

## Créditos de datos

- Geometría de calles, costa, playas y plaza: © colaboradores de
  [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL.
- Elevación: SRTM 30 m vía [OpenTopoData](https://www.opentopodata.org/).
