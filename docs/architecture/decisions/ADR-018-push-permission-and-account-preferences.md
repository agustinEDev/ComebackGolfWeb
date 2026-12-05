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
- A language change while signed in (any `languageChanged`) is saved; on failure the UI keeps it,
  silently, and the next change to it tries again.
- Sign-up (email, Google, Apple web and native) sends the UI language: `ApiAuthRepository` receives
  it from the composition root. Linking Apple does not (the API refuses it there).

**Push**, only inside the store app with the plugin (feature detection); in the browser and the PWA
nothing renders and nothing is requested:

- A card in Activity asks («Activar» / «Ahora no»; «Ahora no» hides it 30 days on the device), only
  while the system has no answer. Never on opening the app.
- A switch in Perfil: on means the permission is granted and the token stored. Off sends
  `DELETE /users/me/push-token` and is remembered per account on the device
  (`comebackgolf-avisos-apagados:<user id>`), so the app does not resend that account's token. Another
  account on the same phone has its own setting, and signing out does not erase it. With the
  permission denied it says so and opens the phone settings.
- With the permission granted (and not switched off by this account on this device) the token is sent
  again on every app open with a session: tokens rotate and the API deletes it on sign-out.
- The icon number is `GET /users/me/badge`, set on opening and returning to the app, when Activity is
  marked as seen and on navigation (at most every 15 s). Every sign-out sets it to 0.
- A tapped notification navigates only to a route of this web: one leading `/`, no `//`, `\`,
  scheme or control characters, a router match, and not a sign-in or single-use page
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
- On Android 12 and older the system grants the permission without asking, so the token is sent on
  opening the app: the switch in Perfil is how to turn them off.
- The «off» choice belongs to each account on each device: it survives signing out, and is not
  shared with other accounts on that phone nor with the same account on other phones.
- The privacy policy says what is kept (token, language, zone) and why.
