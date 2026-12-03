# ADR-016: Sign in with Apple in the Web

**Date**: December 3, 2026
**Status**: Accepted (web side; API in `ComebackGolfApi` ADR-060 and ADR-061; the store apps add their native parts)
**Decision Makers**: Frontend development team
**Related**: ADR-014 (Google sign-in inside the store apps), ADR-015 (Google sign-in inside the iOS app),
ADR-004 (httpOnly Cookies)

## Context and Problem

The iOS app must offer «Sign in with Apple» next to Google before the App Store review (guideline 4.8).
The API (ADR-060) already does the hard part: it receives Apple's `form_post`, seals the code in a short
ticket, exchanges it, validates the `id_token` and its nonce, and opens the session like Google. The web
has to start the trip, finish it, and offer the same thing inside the iOS app, where the WebView must never
navigate to appleid.apple.com.

## Decision

**Web, PWA and Android app.** The button (`AppleSignInButton`, logic in `utils/appleSignIn.js`) stores
`state = (login|link):<32 hex>` (with `.app` only inside the Android app) and a raw nonce (32 random bytes
in base64url, 43 characters), and goes to `https://appleid.apple.com/auth/authorize` with
`response_mode=form_post`, `scope=name%20email`, the Services ID (`VITE_APPLE_SERVICES_ID`) and
`nonce = SHA-256(raw nonce)` in hex. Apple returns to the API of the same site
(`<VITE_API_BASE_URL>/api/v1/auth/apple/callback`, or `/apple/app-callback` from the Android app), which
answers 303 to `/auth/apple/callback` (or `/auth/apple/app-callback`) with `?ticket=…&state=…` or
`?error=…`. `AppleCallback` takes the ticket and state out of the address bar before anything else, spends what was
stored (the whole state, flow included), and only with the same state and a well-formed nonce posts `{ticket, nonce}` to `/auth/apple` or
`/auth/apple/link`. Where the secrets live (`sessionStorage`; `localStorage` for 10 minutes inside the
Android app, not spent by a return of another attempt) is shared with Google in `utils/idaDeOAuth.js`. A
return marked `.app` that lands in the browser gets the same «back to the app» `intent:` link as Google
(`utils/enlaceDeVueltaALaApp.js`).

**iOS app.** If `Capacitor.Plugins.EntrarConApple` exists, the button calls
`entra({nonce: SHA-256(raw)})` and posts `{authorization_code, nonce: raw, identity_token?, given_name?,
family_name?}` to `/auth/apple/native` (or `/native/link`). `identity_token` is the sheet's `identityToken`,
sent only when it is a non-empty string of at most 4096 characters (cutting it would break it): the API
checks the nonce in it when the code exchange's `id_token` has none. The plugin rejects a closed sheet with code `cancelado` (or
Apple's `1001`): nothing is shown. Names are cut to 100 characters. The plugin is enough: the sheet uses
the bundle id, so `VITE_APPLE_SERVICES_ID` is not needed there. Without the plugin there is **no Apple
button** in the iOS app. While an attempt runs (the sheet, or on the web while the trip is prepared and,
in the Android app, while Apple's tab is on top) the screen's other ways in (email form, Google) are
disabled; a back-forward cache return (`pageshow` persisted) frees them. A response that arrives after
leaving the screen only sets the session (user, CSRF) and re-reads the shared one: no navigation, no
toast. One superseded by a newer attempt sets nothing, but a successful one still re-reads the shared
session (the API set the cookies).

**After signing in.** Like Google, plus `name_missing`: the account has no name (Apple only gives it the
first time, and not always), so `CompleteProfile` asks for first and last name, required, with the rules of
the registration form, and continues to the page the user was going to. `ProtectedRoute` sends any
session without a name back there (like pending Terms), so back or a typed URL cannot skip it. The screen
pre-fills whatever name the account has and offers a way out: sign out, or delete the account (the public
`/delete-account`). The `User` entity accepts empty names for that reason.

**Profile.** A «Cuentas vinculadas» row for Apple, above Google, shown when Apple is available here or
already linked. Link and unlink, of Apple and of Google, reuse Google's password window
(`ContrasenaParaGoogleModal`, with a `proveedor`) and always get the `/auth/reauthenticate` mark first
(API ADR-061, every account): with a password, the password; without one, the window asks for the
emailed code instead: «Enviar código» (`POST /auth/reauthenticate/code`), then where it went (the account
email, not masked: it is the user's own, already shown in the profile), a 6-digit numeric field
(`inputMode="numeric"`, `autocomplete="one-time-code"`, ASCII digits only) and «Reenviar» after 60 s (the
API allows 3 per hour; its 429 has its own text). If the API says the account does (`ACCOUNT_HAS_PASSWORD`)
or does not (`ACCOUNT_WITHOUT_PASSWORD`) have a password, the window switches to that method and the user
is re-read. On `REAUTHENTICATION_REQUIRED` after confirming, the window asks again (for another code, if it
was one). An accepted code is single use, but the front remembers its 5-minute mark until a link or unlink
call reaches the API (a 429 or no connection does not spend it): earlier failures (no Google config, the
Apple trip, the native sheet) retry without a new code. The mark is generic, as in the API: it is not tied
to the action or provider it was confirmed for. Apple and Google can each be unlinked when another way in remains (a password or the other
provider). The API does not send the Apple email in the profile, so the row shows only «Conectada».

**Look.** Apple's HIG: black button on the light theme, white on the dark one (tokens `--cbg-apple` /
`--cbg-sobre-apple`), its own inline logo, the same size classes as the Google button (at least 44 px) and
always above it (sign-in, register, `/start`). Without `VITE_APPLE_SERVICES_ID` nothing changes.

**Errors.** Fixed, translated texts per `error_code` (`utils/erroresDeApple.js`, and
`utils/erroresDeConfirmarQueEresTu.js` for the code and the reauthentication); the API's English `detail`
is never shown. A 429 when linking or unlinking (10 per hour per route) says to wait up to an hour; when
signing in (30 per minute), a moment. An account whose email already has another Apple (or, on Google's return,
another Google: `GOOGLE_ACCOUNT_LINKED_TO_ANOTHER_GOOGLE`) gets the owner-approved text and a button to
sign in with email.

## Security

- The authorization code never reaches the front in clear (it is inside the sealed ticket), and the ticket
  is useless without the raw nonce, which never leaves the browser or the app except to the API.
- `ticket` joins `code` and `state` in the address-bar stripping and in the Sentry scrubbing; request
  bodies drop `identity_token` and `code` (the emailed code) before Sentry (`utils/tachaElCuerpo.js`).
- No account links or unlinks a provider with the session alone: without a password, the emailed code.
- No CSP change: the trip is a top-level navigation and the `form_post` goes from Apple's page to the
  API, so neither `form-action 'self'` nor `connect-src` is involved.

## Consequences

- Render: `VITE_APPLE_SERVICES_ID=com.comebackgolf.signin` in both Static Sites (`docs/RENDER_SETUP.md`),
  and both API hosts registered as Return URLs of the Services ID.
- Locally Apple cannot be tried end to end: it only returns to registered https addresses.
- The Android app must claim `/auth/apple/app-callback` (App Link) and open Apple in a Custom Tab; the iOS
  app must ship `EntrarConApple` with the contract above.
- Apple's Private Email Relay (registered 2 Dec 2026): `comebackgolf.com`, `send.comebackgolf.com`,
  `noreply@` and `hola@`. Brevo's own sending domains are not registered, so its fallback emails may not
  reach `@privaterelay.appleid.com` addresses.
- The web and the API branch of ADR-061 ship together, API first: an older API has no code route, so an
  account without a password could not link or unlink anything.
- An Apple-only account with «Hide My Email» gets the code at its relay address: it arrives only while
  the sender domains stay registered with Apple and the user keeps forwarding on (the API may answer
  `REAUTHENTICATION_EMAIL_UNREACHABLE`, which has its own text).
- Privacy and Cookies policies updated (3 Dec 2026). The Terms do not name sign-in methods and were not
  changed.
