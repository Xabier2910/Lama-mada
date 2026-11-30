# Arte propio (opcional)

Todo el arte se genera por código al arrancar. Para sustituir cualquier textura por un PNG propio:

1. Copia el PNG en esta carpeta (`public/assets/`).
2. Añádelo a `manifest.json`:

```json
{
  "images": { "title-bg": "mi-fondo.png", "portrait-lukeng": "lukeng.png" },
  "sheets": { "char-player": { "url": "jugador.png", "frameWidth": 16, "frameHeight": 16 } }
}
```

Respeta el tamaño original para que encaje (el juego dibuja a 320x180).

## Claves principales

| Clave | Tamaño | Qué es |
|---|---|---|
| `title-bg` | 320x180 | Fondo de la pantalla de título |
| `tiles` | 352x16 (22 tiles de 16x16) | Suelos, muros y puertas (orden en `src/gfx/tiles.ts`) |
| `char-<id>` | 11 frames de 16xH | Personajes: player, oldman, crupier, barman, detective, velvet, lefty, cashier, doorman, patron0-3, croupier2, lukeng (H=31), oier (H=23), daniel (H=14). Frames: 0-2 abajo, 3-5 arriba, 6-8 lado, 9 idle, 10 especial |
| `portrait-<id>` | 32x32 | Retratos del cuadro de diálogo (mismos ids + `shadow`) |
| `cards` | 53 frames de 20x28 | Baraja (palo*13 + rango-2) y dorso (52) |
| `chip-<n>` / `chipS-<n>` | 16x16 / 12x4 | Fichas de 1, 5, 25, 100, 500, 1000, 5000 |
| `dice` | 8 frames de 12x12 | Caras 1-6 y dos de giro |
| `sym-<s>` | 16x16 | Símbolos de tragaperras: C L B R D 7 W $ |
| `wheel`, `ball` | 96x96, 4x4 | Ruleta |
| `obj-*` | varios | Máquinas, mesas y muebles (`src/gfx/worldArt.ts`) |
| `icon-*` | varios | Iconos de interfaz (`src/gfx/uiArt.ts`) |
