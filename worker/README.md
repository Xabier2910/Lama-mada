# Chat con los personajes: el Worker

El juego está en GitHub Pages (una web estática), así que la clave de la API de Anthropic **no puede ir en el juego**:
cualquiera la vería. Este Worker de Cloudflare hace de intermediario: el juego le manda el mensaje, el Worker añade la
clave (guardada como secreto) y la personalidad del personaje, llama a Claude Haiku 5.5 y devuelve la respuesta.

- Solo acepta peticiones de `https://xabier2910.github.io` (`ALLOWED_ORIGINS` en `wrangler.toml`).
- Límites configurables en `wrangler.toml`: mensajes por minuto y por día para cada jugador (`PER_MINUTE`, `PER_DAY`),
  tope global al día (`GLOBAL_PER_DAY`) y longitud máxima de mensaje, respuesta y memoria.
- Si no está desplegado, no tiene clave o falla, el juego sigue igual y el chat muestra "No hay cobertura".
- Coste orientativo con Claude Haiku 5.5: unas centésimas de céntimo por mensaje (100 mensajes ≈ 3-4 céntimos).

## Ponerlo en marcha desde el iPad (unos 15 minutos)

Todo se hace desde Safari. No hace falta instalar nada: el despliegue lo hace GitHub Actions por ti.

### 1. La clave de Anthropic

1. Abre **console.anthropic.com** y crea una cuenta (o entra con la que tengas).
2. En **Billing** (Facturación), añade crédito (con 5 $ hay para muchísimo tiempo).
3. En **Limits** pon un límite de gasto mensual bajo (por ejemplo 5 $), por si acaso.
4. En **API Keys**, pulsa **Create Key**, ponle de nombre `lama-mada` y **copia la clave** (empieza por `sk-ant-`).
   Solo se ve una vez: pégala en Notas un momento, y bórrala de ahí cuando acabes.

### 2. La cuenta de Cloudflare (gratis)

1. Abre **dash.cloudflare.com/sign-up**, crea la cuenta y confirma el correo.
2. En el menú, entra en **Workers & Pages** (Compute). La primera vez te pide elegir un **subdominio de workers.dev**
   (por ejemplo `xabier`): elígelo, que si no el despliegue falla.
3. Copia tu **Account ID**: sale en la página de **Workers & Pages** (columna de la derecha) o en la página de inicio de la
   cuenta, en "Account details".
4. Crea un token: icono de usuario (arriba a la derecha) → **My Profile** → **API Tokens** → **Create Token** → plantilla
   **Edit Cloudflare Workers** → **Use template**. En "Account Resources" elige tu cuenta; en "Zone Resources" deja
   "All zones". **Continue to summary** → **Create Token** → **copia el token**.

### 3. Los secretos en GitHub

1. En Safari, abre **github.com/Xabier2910/Lama-mada** → **Settings** (si no lo ves, usa "Solicitar sitio de escritorio"
   en el menú "Aa") → **Secrets and variables** → **Actions**.
2. Pulsa **New repository secret** tres veces y crea:
   - `ANTHROPIC_API_KEY` → la clave de Anthropic (`sk-ant-...`)
   - `CLOUDFLARE_API_TOKEN` → el token de Cloudflare
   - `CLOUDFLARE_ACCOUNT_ID` → el Account ID

Los secretos de GitHub van cifrados y no se ven en el repositorio ni en los registros.

### 4. Desplegar

1. En el repositorio, pestaña **Actions** → **Desplegar en GitHub Pages** → **Run workflow** → **Run workflow**.
2. Cuando termine (2-3 minutos), abre el paso "Desplegar el Worker del chat": al final pone `Worker: https://lama-mada-chat.TU-SUBDOMINIO.workers.dev`.
3. Comprueba que funciona abriendo `https://lama-mada-chat.TU-SUBDOMINIO.workers.dev/health`: debe decir
   `"configured":true`.
4. Recarga el juego. A partir de ahí, cada vez que se publique el juego se vuelve a desplegar el Worker solo.

Si algo falla, el juego se publica igual (el chat sale "sin cobertura") y el registro del paso dice qué pasó.

## Cambiar límites

Edita `[vars]` en `worker/wrangler.toml` (por ejemplo `PER_DAY = "40"`) y haz commit: el siguiente despliegue lo aplica.

## Desde un ordenador (opcional)

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

Para probar en local, copia `.dev.vars.example` como `.dev.vars` (está en `.gitignore`) y ejecuta `npm run dev`.
