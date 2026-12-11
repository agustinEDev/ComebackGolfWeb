# Worker de la tarjeta de WhatsApp

Ruta `www.<dominio>/i/*`. A los robots de vista previa (WhatsApp, Telegram, iMessage,
Slack, Discord, LinkedIn…) les da la tarjeta HTML de la API
(`GET /api/v1/invite-links/{token}/card`); a las personas les pasa la petición al origen
(la web estática) sin tocarla. Si la API falla o tarda más de 3 s, también al origen: nunca
un error. Diseño en el ADR-066 de la API.

## Pruebas

Con el resto de la web: `npx vitest run cloudflare`.

## Requisitos y la IP del robot

- `www` tiene que ir por el proxy de Cloudflare (nube naranja): una ruta de Worker no
  se ejecuta en un registro «Solo DNS».
- El Worker reenvía la IP del robot (`CF-Connecting-IP` que le da Cloudflare) como
  `X-Real-IP`. Si la API está en **la misma zona**, Cloudflare la pone en el
  `CF-Connecting-IP` que recibe la API, que con su secreto de origen (ADR-041) cuenta el
  límite de la tarjeta por la red del robot. Si la API está en **otra zona**, Cloudflare
  pone su IP fija de Workers (`2a06:98c0:3600::103`) y todas las tarjetas comparten un
  límite: por eso, tras la migración, el Worker y la API van en la zona de comebackgolf.com.
- La documentación de Cloudflare no dice si la regla que pone `X-Origin-Verify` corre en
  las peticiones del Worker. Si no corre, la API no cree la IP y cuenta como antes (un
  solo límite para todos, de 600 por minuto), sin romper nada. Comprobarlo tras
  desplegar (paso 5).

## Desplegar (a mano, paso a paso)

1. `cd cloudflare/invite-card-worker && npx wrangler login` (la cuenta del dominio).
2. Comprobar `API_ORIGIN` en `wrangler.toml`: la API de producción (tras la migración,
   la de `comebackgolf.com`).
3. `npx wrangler deploy` (crea el Worker sin rutas: `workers_dev = false`).
4. En Cloudflare, Workers Routes de la zona: ruta `www.<dominio>/i/*` → este Worker.
   Repetir por cada dominio que sirva la web.
5. Comprobar:
   - `curl -s -A "WhatsApp/2.23" https://www.<dominio>/i/<token>` → la tarjeta (`og:title`).
   - `curl -s https://www.<dominio>/i/<token>` → el `index.html` de la web.
   - Con un token falso y el agente de WhatsApp → la tarjeta genérica.
   - Si se quiere confirmar que la API cuenta por la red del robot: la tarjeta admite
     600 por minuto por red sin sesión; con más de 600 curls en un minuto desde una red,
     el 429 (y por tanto la tarjeta genérica) solo le llega a esa red.
6. Volver atrás: quitar la ruta en Workers Routes (la web sigue igual sin ella).
