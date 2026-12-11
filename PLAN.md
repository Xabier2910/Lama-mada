# PLAN — Lama Mada (Neon Bay, 1987)

Simulador de casino 2D pixel art (320x180, 16 bits) con modo historia, modo libre y autoguardado.
Fichas ficticias: no hay dinero real ni pagos.

## Arquitectura

```
src/
  main.ts                 Configuración de Phaser (320x180, pixelArt, Scale.FIT)
  config.ts               Constantes globales (resolución, ids de juegos, salas)
  core/                   Sin dependencias de Phaser (testeable)
    rng.ts                RNG mulberry32 con semilla opcional
    events.ts             Bus de eventos mínimo
    state.ts              Tipo SaveData + creación de partidas nuevas
    store.ts              Partida activa: fichas, contadores, banderas, estadísticas, logros
    settings.ts           Ajustes globales (volumen, texto, CRT, idioma, juego responsable)
    i18n.ts               Textos de UI (es por defecto / en)
  save/                   Autoguardado
    checksum.ts           FNV-1a con sal sobre el JSON (detecta ediciones a mano)
    codec.ts              Sobre {v, data, sum}, validación, exportar/importar código de texto
    migrations.ts         Migraciones por versión (v1 -> v2 -> ...)
    storage.ts            IndexedDB (idb-keyval) con respaldo en localStorage
    saveManager.ts        3 ranuras, copia del guardado anterior, guardado con debounce, 30 s, beforeunload
  story/                  Datos editables sin tocar código
    chapters.json         Requisitos, sala que desbloquea, escena de apertura
    dialogs.json          Diálogos (líneas, opciones, acciones) y selección por condiciones por NPC
    collectibles.json     10 coleccionables + entradas del diario
    quests.json           Misiones secundarias
    achievements.json     Logros
    progression.ts        Lógica pura: requisitos, avance de capítulo, bancarrota, finales
  games/
    cards.ts, pokerEval.ts                       Barajas y evaluador de manos (5 de 7)
    <juego>/logic.ts                             Reglas y pagos puros (testeados con Vitest)
    <juego>/<Juego>Scene.ts                      Render y animaciones Phaser
    GameScene.ts                                 Base común (cabecera, apuestas, registro de resultados)
  gfx/                    Texturas generadas por código (tiles, sprites, retratos, cartas, fichas, fuente mini)
                          Sustituibles por PNG listados en public/assets/manifest.json
  audio/                  Sintetizador Web Audio: música chiptune por secuenciador y SFX 8-bit
  ui/                     Widgets (botones, paneles, bandeja de fichas, cuadro de diálogo con retrato)
  world/                  Salas en ASCII, puertas, objetos interactivos, NPCs
  scenes/                 Boot, Title, Lobby (mundo), UI (HUD, disquete, toasts), Menu, Cutscene, Ending
```

Principios: la lógica de juego y de progresión no importa Phaser; las escenas solo dibujan y llaman a la lógica.
Toda apuesta pasa por `store` (descuento, pago, estadísticas, límite de pérdidas) y dispara un autoguardado.

## NPCs especiales (Lukeng, Oier, Daniel)

- Sprites propios (Lukeng casi el doble de alto y se agacha en las puertas; Oier rubio y redondo, salta al ganar;
  Daniel bajito con gafas que brillan y mochila), animación de andar e idle, retratos y icono "!" cuando hay novedades.
- Medidor de amistad (0-100) en el guardado: sube al hablar (1 vez por capítulo), completar su misión o ganarles.
  Amistad máxima: +10 % de fichas en su juego (Lukeng: cara o cruz/carta; Oier: dados; Daniel: tragaperras/arcade).
- Minijuegos: Lukeng (cara o cruz / adivina la carta), Oier (duelo de dados a 5 tiradas), Daniel (arcade tipo Snake).
- Misiones: chaqueta de la talla de Lukeng en el guardarropa; bocadillo legendario para Oier (se desbloquea
  al ganar en baccarat); consola portátil de Daniel (la tiene la detective).
- Son los 3 rivales del torneo VIP: Lukeng calculador, Oier agresivo y farolero, Daniel matemático y conservador.
- Daniel explica reglas y pagos de cada juego (tutorial). Lukeng vende pistas y alcanza coleccionables altos.
- Diálogos en /src/story/dialogs.json.

## Ibonardo (NPC añadido después)

- 18 años recién cumplidos (el portero le pide el DNI siempre), bajito y flaco, orejas enormes que se mueven y hacen
  sombra, chupa grande con agujeros, cadena de plástico, gafas de sol y gorra hacia atrás. Sprite y retrato normal
  y "rescatado" (ropa limpia, orejas arriba). Aura de temblor y fichas fantasma a su alrededor.
- Va de máquina en máquina en el salón de tragaperras (en el capítulo 4, junto a la Viuda en el sótano).
- Préstamos (rara vez devuelve el doble; casi siempre te debe más, con contador en su ficha de amistad),
  "sistema infalible" de consejos malos que Daniel desmonta con números, minijuego "Doble o nada".
- Misión "Rescatar a Ibonardo": pagar a Beto el prestamista, salir a tomar el aire, pedir ayuda a Lukeng, Oier
  y Daniel. Al completarla cambia de sprite, devuelve la deuda y te da sus gafas de flipado.
- En el torneo VIP es el bot "all-in con cualquier cosa" y suele caer el primero (escena propia).

### Pendiente (sistemas que aún no existen)

- La Fiebre (medidor, efectos de Crisis, "Final Fiebre" y que Ibonardo te hable como a un igual con Fiebre alta).
- La tienda (gafas de Ibonardo como objeto y dorso de cartas con sus orejas). De momento las gafas son un recuerdo.
- La terraza (la misión usa la puerta de salida para "tomar el aire").
- El DLC "Calle Abajo".

## Tutoriales y ayuda

- Textos en /src/story/tutorials.json (por juego: pasos del tutorial de Daniel, práctica guiada y 4 pestañas de ayuda).
- Primera visita a cada juego: Daniel explica (Saltar disponible) y luego ronda de práctica con fichas de mentira,
  con flecha parpadeante señalando cada paso. Lo gestiona la base común CasinoScene.
- Botón "?" / tecla H en cada mesa: ventana de ayuda (Cómo jugar, Apuestas con dibujo, Pagos, Consejos de Daniel).
- Pistas contextuales opcionales (Ajustes) y tutoriales re-visitables desde el diario.

## Glitch secreto (v0.17)

- Esquina de abajo a la derecha de la recepción (objeto 'glitch' con secret: true, tile 20,10: invisible, no bloquea
  el paso y no muestra la E): primero un falso "Error 404" a pantalla completa (página HTML real, src/ui/fake404.ts) durante 5 s, se rompe y sale el teclado numérico (GlitchScene);
  clave 2910 (src/core/glitch.ts) y luego las fichas que quieras (hasta 999.999.999). Cuenta 'glitch_used'.

## Recortes de periódico legibles (v0.16)

- Los recortes (c01, c04, c07) tienen 'paper' en collectibles.json (cabecera, fecha, titular, entradilla, texto, foto)
  y el ticket del bote (c10) 'ticket'. src/gfx/clipping.ts los dibuja a 760x940 con letra de imprenta y ClippingScene
  los muestra en grande (nítidos con hdOverlay). Se abren al recogerlos y con el botón LEER del diario.

## Chat: cabreo en vez de silencio (v0.19)

- Los personajes ya no se enfadan y dejan de contestar. Cada insulto del día sube su cabreo (chatState.rageLevel:
  0 tranquilo, 1 picado, 2 cabreado, 3 furioso) y se manda a la IA (context.rage). La IA insulta más fuerte cuanto más
  cabreado está (prompt.rageLine), sin cruzar los límites de siempre. El busca muestra CABREADO / FURIOSO. Al día
  siguiente se les pasa.

## Chat con IA gratis (v0.18)

- Sin ANTHROPIC_API_KEY, el Worker usa Workers AI (binding AI en wrangler.toml, FREE_MODEL = Llama 3.3 70B fp8-fast),
  incluido en el plan gratuito de Cloudflare. worker/src/free.ts arma los mensajes (salida JSON con json_schema) y
  entiende respuestas imperfectas. /health dice engine 'free' o 'claude'. Si se gasta el cupo gratis, 'No hay cobertura'.

## Chat con IA · fase 2: busca y chat (v0.15)

- Botón del busca en el vestíbulo (PagerScene: contactos; Txomin cuando se le descubre) y "Hablar libremente" al final
  de las opciones al hablar con un NPC (DialogScene.chatWith). ChatScene: pantalla LCD, campo de texto HTML para el
  teclado del iPad, máquina de escribir, "No hay cobertura" si el Worker falla.
- src/ai/chatState.ts (guardado en SaveData.chat): memoria por personaje, insultos (amistad -5, -10 si cruza la línea) y
  enfado de un día de juego; Gilliguayo no contesta después de las 19:00; contexto que se manda con cada mensaje.
- Ajustes: activar/desactivar el chat, panel CHAT IA con mensajes de hoy y borrar memoria (de uno o de todos).

## Chat con IA · fase 1: servidor (v0.14)

- worker/: Cloudflare Worker (src/index.ts) con el SDK de Anthropic y claude-haiku-5-5 (effort low, salida JSON
  estructurada: reply, insult, crossed_line, memory). Clave como secreto del Worker. Origen permitido, límites por minuto
  y día por IP y tope global (Durable Object RateLimiter), longitudes máximas. Lógica pura y testeada en limits.ts y prompt.ts.
- src/ai/characters.json: fichas de personalidad (con datos que se desbloquean por capítulo o bandera).
- src/ai/chatClient.ts: cliente del juego; sin Worker o con error devuelve 'nocoverage'.
- GitHub Actions despliega el Worker si existen los secretos CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID y
  ANTHROPIC_API_KEY, y pasa su URL al build (VITE_CHAT_URL). Guía para el iPad en worker/README.md.

## Retratos HD y recepción sin casino (v0.13)

- Retratos dibujados a 128x128 con trazos suaves (src/gfx/portraitHD.ts): rasgos de cada personaje en LOOKS
  (src/gfx/characters.ts), del jugador en avatarLook (src/gfx/avatar.ts) y Beto en BETO_LOOK. Se muestran con
  PORTRAIT_SCALE y, para que no se pixelen (el juego se dibuja a 320x180), src/ui/hdOverlay.ts los pinta encima del
  lienzo como <img> a resolución real (diálogos, menús, mesas, minijuegos, primer plano).
- Oier lleva melena larga y rizada (sprite y retrato).
- La recepción (entrada) vuelve a ser solo recepción: sin mesas ni máquinas, salvo la tragaperras del tutorial.
- Hold'em: arriba se ven tus fichas totales (fuera + en la mesa).

## Todos los juegos desde el principio (v0.12)

- Cada sala jugable (tragaperras, mesas, bar, sótano y VIP; la entrada no desde v0.13) tiene los 7 juegos: mesitas compactas de 2 casillas
  (obj-mini-<juego>) y máquinas S/V en el mapa, además de las mesas grandes de su sala. La terraza es solo para entrenar.
- Hold'em: las mesitas abren mesa normal contra bots; la mesa grande de la VIP (variant 'tournament') es el torneo del capítulo 5.
- Lukeng y Oier, con el bar cerrado (capítulos 1-2), están en el salón de tragaperras y en la entrada (con su horario).
- Requisitos de juego de los capítulos 2-4 con "since": "chapter": cuentan solo lo conseguido durante el capítulo.
  Dados: "ganar 3 tiradas seguidas" pasa a contarse con el contador craps_streak3.

## Tono: piques entre colegas (v0.11)

- REGLA DE TONO (sustituye a la anterior de "nunca hiriente"): los personajes se vacilan y se insultan a menudo, humor de
  colegas con mala leche: motes, piques y respuestas. Motes: Oier (rubia, rizitos de oro, Barbie de los dados, melena de
  champú), Lukeng (pringao, largilucho, piernas de pollo, farola, palo de escoba), Daniel (gafotas, enano, gordo, culo de
  botella), Gilliguayo (pezones de acero, bigote con DNI, escoba en la cara, melena de rockero), Yamu (fantasma, Yamu el
  mentiras), Ibonardo (orejas, dumbo, arruinao). Cada uno responde a su manera: Oier grita, Lukeng seco y desde arriba,
  Daniel con datos, Gilliguayo se acaricia el bigote, Yamu con una fanfarronada tranquila.
- Textos en dialogs.json > banter; lógica en src/story/banter.ts y src/scenes/lobby/Banter.ts (pullas al pasar y
  cotilleos con opciones de meter cizaña / calmar / reírse, que cambian la amistad). Piques en el Hold'em al ganar o
  perder una mano y en las peleas. Ajustes > Nivel de pique (bajo / normal / alto).

## Easter eggs (v0.10)

- src/story/easter-eggs.json + src/story/easterEggs.ts (condiciones, descubrimiento, pestaña SECRETOS del diario) y
  src/scenes/lobby/Eggs.ts (escenas en el vestíbulo). Logros secretos con `"secret": true` en achievements.json.
- El hombro de Daniel: al azar al hablarle, al celebrar o en una pelea (lucha un rato con un brazo: mitad de daño).
- La paliza a Daniel: capítulo 3, en el bar con Oier y Lukeng (17:00-2:00). Pelea cómica obligatoria (script 'beating'
  en FightScene: Daniel huye quejándose y no cae hasta que le des tú); Josebo y Yamu miran. Daniel te la cobra en su
  siguiente tutorial.
- Beto es el padre de Daniel: 5 pistas (Daniel evita el reservado, "¿has visto a mi chaval?", las gafas, la foto vieja
  —coleccionable secreto c11, no cuenta para los 10— y Daniel sabe de intereses). Revelación en el bar con Beto
  (capítulo 4 con 3 pistas o capítulo 5 con 1). Después: diálogos de Daniel sobre su padre, perdonar la deuda de
  Ibonardo, rebaja de la deuda y Beto más blando (intereses a la mitad) con amistad alta con Daniel.

## Peleas (v0.9)

- src/combat/: logic.ts (daño, K.O., especial, combos, IA; sin Phaser), outcomes.ts (consecuencias), fights.ts
  (FightConfig genérica: rivales, aliados, escenario, entrenamiento) y FightScene.ts (vista lateral, botones táctiles).
  Pensado para reutilizarse en el DLC "Calle Abajo" y en el modo Tycoon: quien abre la pelea decide qué pasa al acabar.
- Datos: src/combat/data/moves.json, combos.json y fighters.json.
- Peleas: Scooby al cobrar (src/scenes/LobbyScene.ts > betoVisit), broncas en el bar (src/scenes/lobby/Brawls.ts) y
  entrenamiento en la terraza (sala nueva `terrace`).

## Aspecto de Gilliguayo y Yamu, y Scooby (v0.8)

- Gilliguayo: melena por debajo de los hombros y bigote enorme (sprite y retrato); el bigote se mueve al hablar
  (retrato `-talk` y animación `gilliguayo-talk`) y, a las 19:00, se queda quieto y recto (`gilliguayo_serio`).
- Yamu: tupé, gafas de marca con montura dorada, chaqueta blanca con franjas de neón, cadena, pendiente y zapatillas
  caras. Casi no habla: al tocarle, gesto o "…" (yamu_gesture_N), a veces fanfarronea (yamu_brag_N); los tics de
  calorías y de la policía también van fanfarroneando. Asiente con la animación `yamu-nod`.
- Scooby: el guardaespaldas de Beto (id `scooby` en npcs.json, schedules.json y dialogs.json), con auricular.
- El resumen del día oculta la Fiebre mientras no exista (aparece sola cuando `fever` deje de ser null).

## Horario y días, Gilliguayo y Yamu (v0.7)

- Reloj del juego (lógica pura en src/core/time.ts, en marcha en src/core/clock.ts, config en src/data/time.json):
  días de 7:00 a 4:00, 1 min de juego = 1 s real, minutos por ronda en las mesas. El reloj se para en menús, diálogos
  importantes, tutoriales y escenas. Guardado v4 (`time`), con migración desde v3 que conserva los días de Beto.
- src/scenes/lobby/DayCycle.ts: luz y neones según la hora, música por franja, NPCs que entran y salen según
  src/data/schedules.json, salas con horario, aviso a las 3:30, desmayo a las 4:00 (−5 %), dormir en la salida y
  resumen del día (DaySummaryScene). En las mesas lo gestiona UIScene (reloj en la cabecera, 19:00 y 4:00).
- Gilliguayo: va de mesa en mesa hasta las 19:00; a esa hora, primer plano dramático, retrato serio, música baja, frase
  cortante (gilli_leave_N) y se va. Si hablas con él, corta la conversación. Nunca explica por qué.
- Yamu: tics al azar en bocadillo (yamu_cal_N, a menudo) y la policía en su casa (yamu_police_N, raro); Cristina le mira
  de reojo si está cerca. Logros: Son las siete, Puntual como un reloj, Contador oficial, Todo bien en casa.
- Pendiente: la Fiebre (el resumen del día la oculta hasta que exista), la tienda (sus ofertas diarias usarán los días de juego) y una suite donde dormir
  (de momento se duerme saliendo por la puerta de la entrada).

## Nombres de los NPCs (v0.6)

Graciela (caja), Iván (portero, tutorial inicial), Don Pollo (el viejo de Lucky Lucy), Amaia (crupier del blackjack),
Julio (ruleta), Zurdo (encargado de sala), Josebo (camarero), Cristina (detective encubierta), Txomin (dueño),
Lukeng, Oier, Daniel, Ibonardo y Beto. Los clientes que pasean no tienen nombre.
El guardaespaldas de Beto se llama Scooby. Pendiente de crear: el NPC de apoyo de la Fiebre (la Fiebre no existe aún).

## Beto, el prestamista (v0.5)

- Muy gordo y muy rico (sprite de 32 px de ancho, el doble que el jugador), traje de seda blanco, anillos, cadenas,
  puro y abanico de billetes; retrato con diente de oro que brilla. Sentado en su reservado del bar (sofá de
  terciopelo y mesa llena de comida) con Scooby, su guardaespaldas.
- Préstamos con interés compuesto por día de juego y fecha límite (src/data/beto.json, lógica en src/story/beto.ts).
  Si no pagas, Beto y Scooby te visitan: embargan un objeto del inventario o cierran una sala hasta que pagues.
- La misión "Rescatar a Ibonardo" pasa por Beto: pagarle, ganarle a las cartas o llevarle los puros de Txomin.
- Pendiente (sistemas que no existen todavía): la Fiebre, el DLC "Calle Abajo" y el modo Tycoon.

## Personaje y tutorial inicial (v0.4)

- Creador de personaje por capas (src/core/appearance.ts + src/data/cosmetics.json): el mismo catálogo servirá a la
  futura Boutique. Se ve en el sprite del vestíbulo y en el retrato de los diálogos. Espejo en la entrada (ropa gratis,
  peluquería por fichas). Migración v2 -> v3 con personaje por defecto.
- Tutorial inicial con Iván el portero (pasos en tutorials.json > opening), saltable y repetible desde Ajustes.
- Movimiento: tocar para andar (búsqueda de camino), doble toque o joystick al máximo para correr,
  velocidades en src/data/movement.json y ajuste lenta/normal/rápida.
- Pendiente: las "peleas" (no existen todavía) y la Boutique de cosméticos.

## Despliegue

- GitHub Actions (`.github/workflows/deploy.yml`): tests + build + GitHub Pages en cada push a `main`.
- Versión y fecha del build en la esquina inferior izquierda del título.

## Fases (commit al final de cada una; tests en verde antes de empezar la siguiente)

1. **Base**: Vite + TS + Phaser, RNG, estado, guardado (IDB/localStorage, copia, checksum, migración, export/import),
   pantalla de título con neón animado, 3 ranuras, Continuar/Nueva partida. Tests del guardado y RNG.
2. **Vestíbulo**: tiles y sprites generados, salas ASCII, movimiento WASD/flechas, colisiones, E para interactuar,
   NPCs paseando, cuadro de diálogo con retrato y máquina de escribir.
3. **Fichas + Blackjack**: bandeja de fichas, caja/cajero, blackjack completo (zapato 6 barajas, doblar, dividir, seguro).
4. **Resto de juegos**: tragaperras (+ bote progresivo y máquina maldita), ruleta europea, video póker,
   dados, baccarat, Texas Hold'em con bots con personalidad.
5. **Historia**: capítulos y objetivos (tecla O), misiones, coleccionables y diario, bancarrota, torneo VIP, 3 finales, debug F9.
6. **Pulido**: música y SFX, filtro CRT, logros, estadísticas, ajustes, juego responsable, controles táctiles, README.
