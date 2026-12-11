# Worker de la tarjeta de WhatsApp

Ruta `www.<dominio>/i/*`. A los robots de vista previa (WhatsApp, Telegram, iMessage,
Slack, Discord, LinkedIn…) les da la tarjeta HTML de la API
(`GET /api/v1/invite-links/{token}/card`); a las personas les pasa la petición al origen
(la web estática) sin tocarla. Si la API falla o tarda más de 3 s, también al origen: nunca
un error. Diseño en el ADR-066 de la API.

## Pruebas

Con el resto de la web: `npx vitest run cloudflare`.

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
6. Volver atrás: quitar la ruta en Workers Routes (la web sigue igual sin ella).
