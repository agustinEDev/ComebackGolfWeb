# ADR-016: Sign in with Apple in the Web

**Date**: December 3, 2026
**Status**: Accepted (web side; API in `ComebackGolfApi` ADR-060; the store apps add their native parts)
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
`entra({nonce: SHA-256(raw)})` and posts `{authorization_code, nonce: raw, given_name?, family_name?}` to
`/auth/apple/native` (or `/native/link`). The plugin rejects a closed sheet with code `cancelado` (or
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
already linked. Link and unlink reuse Google's password window (`ContrasenaParaGoogleModal`, now with a
`proveedor`): with a password, the `/auth/reauthenticate` mark first. Apple can be unlinked when another
way in remains (password or Google); without a password it asks for a yes/no confirmation first. The API does not send
the Apple email in the profile, so the row shows only «Conectada».

**Look.** Apple's HIG: black button on the light theme, white on the dark one (tokens `--cbg-apple` /
`--cbg-sobre-apple`), its own inline logo, the same size classes as the Google button (at least 44 px) and
always above it (sign-in, register, `/start`). Without `VITE_APPLE_SERVICES_ID` nothing changes.

**Errors.** Fixed, translated texts per `error_code` (`utils/erroresDeApple.js`); the API's English
`detail` is never shown. An account whose email already has another Apple (or, on Google's return,
another Google: `GOOGLE_ACCOUNT_LINKED_TO_ANOTHER_GOOGLE`) gets the owner-approved text and a button to
sign in with email.

## Security

- The authorization code never reaches the front in clear (it is inside the sealed ticket), and the ticket
  is useless without the raw nonce, which never leaves the browser or the app except to the API.
- `ticket` joins `code` and `state` in the address-bar stripping and in the Sentry scrubbing.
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
- **Known gap:** an account without a password links or unlinks Apple with the session alone (no
  `/auth/reauthenticate` mark to ask for). Owner decision (3 Dec 2026): those accounts will confirm with
  an email code, which comes with the API's next PR and then its own web change; until then the gap stays.
- Privacy and Cookies policies updated (3 Dec 2026). The Terms do not name sign-in methods and were not
  changed.
