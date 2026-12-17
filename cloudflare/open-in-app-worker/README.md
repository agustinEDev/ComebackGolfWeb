# Worker de «Abrir en la app»

`app.comebackgolf.com`, el host al que apunta el botón «Abrir en la app» de las páginas
`/c/` e `/i/` en el iPhone. iOS no abre la app desde un enlace del mismo dominio que la
página (de www a www se queda en Safari); desde otro dominio, sí.

- **Con la app:** iOS la abre sin pedir nada a este host (Universal Link: su AASA, que
  sirve este Worker, declara `/c/*` e `/i/*`, como el de www).
- **Sin la app** (o con los Universal Links apagados), llega la petición: desde iOS, 302 a
  la App Store; desde cualquier otra cosa (Android, también en modo escritorio, u
  ordenador), 302 a esa misma página de www si es `/c/<ref>` o `/i/<token>` con su forma,
  y si no a la portada. Un agente de iPhone con pistas de cliente de otra plataforma
  (`Sec-CH-UA-Platform`) no cuenta como iOS.
- `GET` y `HEAD`; lo demás, 405. En todas las respuestas, `Content-Security-Policy:
  default-src 'none'; frame-ancestors 'none'`, `X-Robots-Tag: noindex` y `nosniff`; las
  redirecciones, sin caché y sin Referer. Sin origen detrás: no pide nada a nadie, no lee
  cookies y no escribe logs (observabilidad apagada en `wrangler.toml`).

Es un Worker aparte del de la tarjeta (`invite-card-worker`): aquel va delante de la web y
le pasa todo lo que no es suyo; este no tiene web detrás. Separados, un fallo de uno no
toca al otro.

## Pruebas

Con el resto de la web: `npx vitest run cloudflare`.

## Cuándo

El botón que apunta aquí se enciende en la web con `ABRIR_EN_LA_APP` en
`src/utils/appDeLasTiendas.js` (el iPhone, una vez la app 1.3 esté en la App Store). El
orden (ADR-021): el AASA de www con `applinks` en PRO y este Worker desplegado → el CDN de
Apple sirve los dos dominios
(`https://app-site-association.cdn-apple.com/a/v1/<dominio>`) → la app 1.3 a revisión y
aprobada en la App Store → encender el interruptor del iPhone en una release de la web.

## Desplegar (a mano, paso a paso)

Con wrangler **3.114.17**, la versión exacta con que se desplegó el de la tarjeta.

1. En Cloudflare, zona `comebackgolf.com` → DNS: comprobar que NO hay ningún registro
   `app` (el despliegue lo crea; si existe, falla).
2. `cd cloudflare/open-in-app-worker && npx wrangler@3.114.17 login` (la cuenta del dominio).
3. `npx wrangler@3.114.17 deploy`: crea el Worker y su dominio propio `app.comebackgolf.com`
   (registro DNS y certificado los pone Cloudflare; tarda unos minutos).
4. Comprobar:
   - `curl -s https://app.comebackgolf.com/.well-known/apple-app-site-association` → el
     JSON con `/c/*` e `/i/*`.
   - `curl -sI -A "iPhone" https://app.comebackgolf.com/c/x` → `302` a la App Store.
   - `curl -sI -A "Android" https://app.comebackgolf.com/c/x` → `302` a `https://www.comebackgolf.com/`
     (la `x` no tiene forma de token).
   - Al día siguiente, la CDN de Apple:
     `curl -s https://app-site-association.cdn-apple.com/a/v1/app.comebackgolf.com`.
5. Volver atrás: primero apagar el interruptor en la web (release); después, en Workers →
   `comebackgolf-open-in-app` → Domains, quitar el dominio (o borrar el Worker).
