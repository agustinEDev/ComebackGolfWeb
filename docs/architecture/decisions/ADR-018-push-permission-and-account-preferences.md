# ADR-018: Push Permission and the Account's Language and Time Zone

**Date**: December 5, 2026
**Status**: Accepted
**Decision Makers**: Frontend development team
**Related**: API ADR-063 (push notifications and the app badge), API ADR-064 (the account's language
and time zone), ADR-014 (the store apps load this web), ADR-016 (the `EntrarConApple` plugin)

## Context and Problem

The API sends push notifications to the store apps and keeps a number for the app icon (ADR-063), in
the account's language and outside its night (ADR-064). The apps load this web in a WebView, so the
web is who asks for the permission, hands the token to the API, keeps the icon number current while
the app is open and opens the notification's screen. The API only knows the account's language and
zone if the web tells it.

## Decision

**Language and zone** (`hooks/usePreferenciasDeLaCuenta`, rules in `domain/services/preferenciasDeLaCuenta`),
with a session the server confirmed (never the offline copy) and an API that returns the fields:

- Once per account and page load: an account language other than the UI's switches the UI; an
  account without one gets the UI's (`es`|`en`). The device's `Intl` zone is sent only if it differs.
  Both go in one `PATCH /users/me/preferences`. What was sent is remembered for the load
  (`services/preferenciasConocidas`, cleared on every sign-out), so a 422 is never retried.
- A language change while signed in (any `languageChanged`, also on a public page) is saved after
  1 s without further changes; on failure the UI keeps it, silently, and the next change to it tries
  again. The session's `language`/`time_zone` are read through one selector
  (`preferenciasDelUsuario`).
- Sign-up (email, Google, Apple web and native) sends the UI language: `ApiAuthRepository` receives
  it from the composition root. Linking Apple does not (the API refuses it there).

**Push**, only inside the store app with the plugin (feature detection); in the browser and the PWA
nothing renders and nothing is requested:

On by default (owner, 5 Dec 2026): on a device where the system permission is granted, every account
has push on; each account can switch it off on each device. The device keeps, per account, a choice
(`comebackgolf-avisos:<hash>`: unset = default on, `activados`, or `apagados`, the only one that
turns it off) and the «Ahora no» date (`comebackgolf-avisos-ahora-no:<hash>`), where `<hash>` is a
short hash of the user id (the id is not stored in clear). The choice is also kept in memory for the
load, so it holds if storage fails. Signing out erases neither; deleting the account from the app
erases them (and the handicap «Más tarde»); another account on the same phone has its own.

- A card in Activity asks («Activar» / «Ahora no», which hides it 30 days for that account) only
  while the system permission was never asked, and not to an account that switched push off. The
  system prompt only comes from the card or the switch, never on opening the app. Once granted, every
  account on that phone is on by default. With the permission denied, the card (for the account that
  pressed «Activar») and the switch point to Settings.
- A switch in Perfil is on only when it is true: permission granted, not `apagados`, and this
  account's token stored successfully in this load. Off sends `DELETE /users/me/push-token`, records
  `apagados` and clears the icon number. Switching on records `activados`.
- On app open with a confirmed session, if the permission is granted and the account's choice is not
  `apagados`, the token is sent (tokens rotate and the API deletes it on sign-out). Every attempt to
  store a token is bound to its account: after the system answers and right before the PUT, the
  shared session must still be that account (and the attempt not cancelled, and push still on); if
  it no longer is when the PUT ends, the token is deleted, unless a newer attempt (another account)
  already owns it. An obsolete «Activar» does not record anything.
- The icon number is shown only for an account whose push is on (permission granted, not
  `apagados`) and it is `GET /users/me/badge`, set on opening the app, when Activity is
  marked as seen (immediately), on returning to the app (at most every 10 s) and on navigation (at
  most every 15 s). A request in flight from before Activity was seen does not count: another one
  follows it. A response for another account, or arriving after push was switched off, is not
  painted. Every sign-out sets it to 0 (its own cleanup in the composition root).
- A tapped notification navigates only to a route of this web: one leading `/`, no `//`, `\`,
  scheme or control characters, a router match, and not a sign-in or single-use page (checked
  case-insensitively and percent-decoded, like the router); it navigates to the normalised path
  (`utils/rutaDeUnAviso`).

**The plugin contract** (ComebackGolfApp; camelCase Spanish names, like `EntrarConApple.entra` and
`BarrasDelSistema.ponTema`), at `globalThis.Capacitor.Plugins.AvisosDelMovil`:

| Member | Returns / payload |
|---|---|
| `estado()` | `{permiso: 'concedido' \| 'denegado' \| 'sin_preguntar'}`, never prompts |
| `pide()` | `{permiso, token?, plataforma: 'IOS' \| 'ANDROID', entorno?: 'production' \| 'sandbox'}`; prompts only the first time; `token` only when granted (APNs hex or FCM token, at most 1024); `entorno` only on iOS |
| `ponNumero({numero})` | sets the icon number (0 to 99; 0 clears it) |
| `abreAjustes()` | opens the app's page in the system settings |
| event `avisoTocado` | `{ruta}`: iOS `route` at the payload root, Android `data.route`. The app keeps the tap that opened it until a listener is added (`retainUntilConsumed`) |

The web requires `estado` and `pide` to consider the plugin present; every call is wrapped (a failing
plugin is an absent plugin).

## Consequences

- The web does not ask for the permission until the app ships the plugin (iOS 1.1, Android 1.2).
- On Android 12 and older the system grants the permission without asking, so push is on for every
  account from the first open; the switch in Perfil turns it off per account.
- The choice belongs to each account on each device: it survives signing out, and is not shared with
  other accounts on that phone nor with the same account on other phones.
- Language saves are serialised against what the account confirmed: an older failed save cannot undo
  a newer successful one, and a failure is retried by the next change, never in a loop.
- What runs in the background (language and zone, icon number, token on open) mounts on the shared
  session, not on the route (`MontajeDeLaCuenta`): a language change on a public page reaches the
  account and navigating does not repeat requests. It loads lazily inside an error boundary, so a
  failure never takes the app down (it retries on a new account or when the network comes back);
  with the session not yet confirmed it does not re-send the token. The notification tap listener is
  a separate small module mounted at startup.
- The token and zone rules the API enforces live once in the domain (`domain/services/tokenDeAvisos`,
  `zonaQueSePuedeMandar`).
- **Release order:** the API with ADR-063 and ADR-064 (now in develop) reaches production first,
  then this web, then the app versions with the plugin.
- The privacy policy says what is kept (token, language, zone) and why; the cookie policy lists what
  the device keeps.
- **Known, API side (B7):** an account that signs out while offline keeps its token on the server
  until the sign-out reaches it, so a shared phone can still receive that account's notifications
  for a while. No web change; the privacy and cookie policies say so.
