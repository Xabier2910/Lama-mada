# Lama Mada

Simulador de casino en 2D con estética pixel art de 16 bits (Neon Bay, 1987), modo historia, modo libre y autoguardado.

> **Fichas ficticias.** No hay dinero real, ni pagos, ni premios canjeables. Incluye herramientas de juego responsable
> (límite de pérdidas por sesión y aviso de tiempo jugado).

Hecho con **Vite + TypeScript + Phaser 3**. Todo el arte, la música y los efectos se generan por código (sin archivos con copyright).

## Jugar en local

```bash
npm install && npm run dev
```

Abre la URL que muestra Vite (por defecto http://localhost:5173).

## Tests

```bash
npm test
```

Cubren el RNG, el guardado (copia, checksum, migraciones, exportar/importar), los pagos de todos los juegos,
el evaluador de manos de póker, el motor de Hold'em (botes laterales), los diálogos, los tutoriales y la progresión de capítulos.

## Publicar en internet

```bash
npm run build
```

Genera la carpeta `dist/` (rutas relativas, funciona en la raíz o en una subcarpeta):

- **Netlify**: arrastra `dist/` a app.netlify.com/drop, o conecta el repo con build `npm run build` y carpeta `dist`.
- **Vercel**: importa el repo; framework "Vite", build `npm run build`, salida `dist`.
- **GitHub Pages (automático)**: el workflow `.github/workflows/deploy.yml` pasa los tests, hace el build y publica
  en Pages en cada push a `main`. Requiere *Settings → Pages → Source: GitHub Actions*. La web queda en
  `https://USUARIO.github.io/lama-mada/` (la base se toma de la configuración de Pages; en local se usa `./`).
  Se puede añadir a la pantalla de inicio del iPad/iPhone desde Safari (Compartir → Añadir a pantalla de inicio).

## Primeros pasos

- **Nueva partida** abre el vestuario: nombre, cuerpo, piel, cara, pelo, vello, ropa y accesorio por capas
  (botón DADO para aleatorio y DESHACER). Luego se puede cambiar en el espejo de la entrada
  (ropa gratis; pelo y cara en la peluquería por fichas).
- Después, Iván el portero da un tutorial corto (saltable y repetible desde Ajustes).

## Controles

| Acción | Teclado | Táctil |
|---|---|---|
| Moverse | WASD / flechas (Mayús: correr) | Tocar el suelo (doble toque: correr) o joystick (Ajustes) |
| Interactuar / avanzar diálogo | E, Espacio, Enter | Botón E |
| Objetivos | O | Botón de la derecha |
| Inventario | I | Botón de la derecha |
| Menú (diario, misiones, logros, ajustes) | Esc (J abre el diario) | Botón de la derecha |
| Ayuda del juego | H o botón ? | Botón ? |
| Fichas de la bandeja | 1-7 | Tocar ficha |
| Depuración (solo `npm run dev`) | F9 | — |

En las mesas: blackjack (P pedir, S plantarse, D doblar, V dividir), Hold'em (F retirarse, C pasar/igualar, R subir, A all-in).

## Contenido

- **Juegos**: tragaperras de 5 rodillos (10 líneas, comodines, giros gratis, bote progresivo) y la máquina maldita;
  ruleta europea con todas las apuestas; blackjack (6 barajas, doblar, dividir, seguro, crupier se planta en 17);
  Texas Hold'em contra bots con personalidad; video póker Jacks or Better; dados (Pass, Don't Pass, Come, Field); baccarat.
- **Todos los juegos desde el capítulo 1**: cada sala de juego (no la recepción) tiene tragaperras, ruleta, blackjack, Hold'em (mesas normales contra
  bots), video póker, dados y baccarat (mesas grandes en su sala de siempre y mesitas en las demás). La Viuda, solo en el sótano.
- **Modo historia**: 5 capítulos con requisitos, misiones, 10 coleccionables con diario, préstamo por bancarrota,
  torneo final contra Txomin y 3 finales.
- **NPCs especiales**: Lukeng (informante, cara o cruz / mayor-menor), Oier (duelo de dados), Daniel (tutoriales y arcade),
  con medidor de amistad y bonus del 10 % al máximo. E **Ibonardo**, el autoproclamado rey del casino: préstamos que
  nunca vuelven, un "sistema infalible", el minijuego "Doble o nada" y la misión "Rescatar a Ibonardo".
- **Gilliguayo** (charlatán de melena larga y bigote enorme que va de mesa en mesa) y **Yamu** (el más moderno del casino:
  casi no habla, fanfarronea con total calma, cuenta las calorías de cualquier cosa y, muy de vez en cuando, comenta que
  la policía está en su casa). Gilliguayo se marcha todos los días a las 19:00 en punto.
- **Piques**: la pandilla se vacila sin parar (motes, pullas al pasar, cotilleos en los que puedes meter cizaña o calmar,
  y piques en las mesas y las peleas). Frecuencia en Ajustes > Nivel de pique.
- **Beto** y **Scooby**, su guardaespaldas: préstamos con intereses y visitas de cobro si no pagas.
- **Tutoriales**: la primera vez en cada juego Daniel lo explica y ofrece una ronda de práctica con fichas de mentira.
- **Modo libre**: todas las salas abiertas, sin historia, con recarga diaria gratuita en la caja.

## Chat con los personajes (IA)

Los personajes contestan con su personalidad a través de un Worker de Cloudflare. Gratis por defecto, con la IA
incluida en el plan gratuito de Cloudflare (Workers AI). Opcionalmente, con una clave de Anthropic, usa Claude Haiku 5.5
(la clave nunca está en el juego). Cómo ponerlo en marcha desde el iPad: [`worker/README.md`](worker/README.md).
Sin Worker, el juego funciona igual y el chat dice "No hay cobertura". Fichas de personalidad: `src/ai/characters.json`.
En el juego: botón del busca (abajo a la derecha de los botones) o "Hablar libremente" al hablar con alguien.
Recuerdan lo que habéis hablado, se pican si les insultas y, si te pasas, no te contestan en un día.

## Peleas

- Beat 'em up de los 80 en vista lateral. Nadie muere: con 0 de vida, K.O. con estrellitas; los rivales se levantan
  mareados o Iván se los lleva a rastras. Golpes con "POW!" y "BAM!", sin sangre.
- Controles: joystick a la izquierda y botones grandes PUÑO, PATADA, AGARRE, ESQUIVA y ESPECIAL (teclado: WASD/flechas,
  J puño, K patada, L agarre, Espacio esquivar, I especial). Combos: Puño-Puño-Puño (Combo Neón), Puño-Puño-Patada,
  Patada-Puño-Patada, Patada-Patada y Puño-Agarre. Barra de vida y de especial.
- Scooby viene a cobrar si no pagas a Beto a tiempo: pelea, paga o ríndete. Si pierdes, se lleva un objeto o cierra una sala.
- Broncas en el bar con tramposos y borrachos (más de noche). Los amigos ayudan: Lukeng (brazos larguísimos), Oier
  (barrigazo), Daniel (lanza objetos) e Ibonardo (golpes rápidos y flojos).
- Entrenamiento con el saco de arena en la terraza (puerta de abajo a la izquierda en la entrada).
- Si te dejan K.O., despiertas en la entrada con un 10 % menos de fichas y una hora más tarde.
- Datos en `src/combat/data/` (golpes, combos y luchadores).

## Secretos

Hay easter eggs escondidos (condiciones en `src/story/easter-eggs.json`). Al descubrirlos aparecen en el diario, en la
pestaña SECRETOS, y desbloquean logros secretos. No los contamos aquí.

## Horario y días

- Reloj siempre visible (`LUN · DÍA 3 · 21:45`). Cada día va de 7:00 a 4:00; 1 minuto de juego = 1 segundo real
  (un día dura unos 21 minutos). En las mesas el tiempo avanza por ronda (+1 a +4 min según el juego).
- El reloj se para en menús, diálogos importantes, tutoriales y pantallas de ayuda.
- De día hay más luz; al atardecer se encienden los neones y de madrugada todo se oscurece. La música cambia según la franja
  y por la noche hay más clientes. Cada NPC tiene su rutina (llega y se va andando por la puerta). El reservado de Beto
  abre de 22:00 a 4:00 y el sótano de 20:00 a 4:00.
- A las 3:30 se te cierran los ojos; si a las 4:00 no te has ido a dormir (por la salida de la entrada), te desmayas y
  despiertas a las 7:00 en la entrada con un 5 % menos de fichas. Al dormir sale el resumen del día y se guarda la partida.
- Los días de juego sustituyen a los reales: recarga gratis del modo libre e intereses y plazos de Beto.
- Ajustes: velocidad del tiempo (lenta, normal, rápida) y "Modo relajado" (a las 4:00 empieza otro día sin desmayo).

## Autoguardado

Se guarda solo (tras cada ronda, al cambiar de sala o capítulo, al recoger coleccionables, tras diálogos importantes,
cada 30 s y al cerrar la pestaña) en IndexedDB con respaldo en localStorage. Hay 3 ranuras, copia del guardado anterior,
checksum para detectar ediciones a mano, número de versión con migraciones y exportación/importación por código de texto.

## Personalizar sin tocar código

Todo el contenido editable está en `src/story/`:

| Archivo | Contenido |
|---|---|
| `chapters.json` | Requisitos de cada capítulo y reglas (préstamo, entrada VIP, final malo) |
| `dialogs.json` | Diálogos, opciones de respuesta y qué dice cada NPC según el estado |
| `npcs.json` | Dónde aparece cada NPC y cómo se mueve |
| `../data/schedules.json` | Horarios de cada NPC (a qué hora está y en qué sala) y de las salas |
| `../data/time.json` | Reloj: inicio y fin del día, velocidad, minutos por ronda en cada juego, penalización |
| `collectibles.json` | Coleccionables y entradas del diario |
| `quests.json` | Misiones secundarias y sus pasos |
| `tutorials.json` | Tutoriales de Daniel, práctica guiada, ayuda en 4 pestañas y pistas |
| `achievements.json` | Logros |
| `../data/cosmetics.json` | Catálogo de cosméticos por capas (creador de personaje y futura Boutique) |
| `../data/movement.json` | Velocidades de andar, correr y de los NPCs |
| `easter-eggs.json` | Secretos: condiciones, probabilidades y texto del diario |
| `../combat/data/*.json` | Golpes, combos, rivales y amigos de las peleas |
| `../data/beto.json` | Préstamos de Beto: interés diario, plazo, cantidades y embargos |

Los textos de la interfaz están en `src/i18n/` (español por defecto e inglés). Los textos de historia admiten
`{ "es": "...", "en": "..." }`; los que solo tienen español se muestran en español en ambos idiomas.

Para usar arte propio, mira `public/assets/README.md`.

## Estructura

```
src/core      RNG, estado, store de fichas, ajustes, i18n
src/save      IndexedDB/localStorage, checksum, migraciones, exportar/importar
src/games     Lógica de cada juego (logic.ts, testeada) y su escena Phaser
src/story     Datos JSON de la historia, progresión, logros, controlador
src/world     Salas, NPCs, controles
src/gfx       Generadores de texturas pixel art (paleta de 32 colores)
src/audio     Sintetizador Web Audio (música chiptune y efectos 8-bit)
src/scenes    Título, ranuras, vestíbulo, diálogo, menús, finales...
```
