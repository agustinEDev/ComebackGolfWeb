# ADR-014: Google Sign-In Inside the Store Apps

**Date**: December 1, 2026
**Status**: Accepted (web side built; the API side is backend ADR-058; the Android side is its own pull request in ComebackGolfApp)
**Decision Makers**: Frontend development team
**Related**: ADR-004 (httpOnly Cookies); backend ADR-055 (links follow the requesting site) and ADR-056 (session cookies on the API host)

## Context and Problem

The Android app (ComebackGolfApp, Capacitor) loads this web app in a WebView. Google
refuses OAuth inside an embedded WebView, so the sign-in page has to open in the system
browser. Capacitor already does that for any host outside the app, but then Google
redirects to `https://www.comebackgolf.com/auth/google/callback` **in the browser**, where
there is neither the `state` nonce nor the PKCE verifier (both stayed in the WebView), and
the user is left outside the app with an error.

The app must be able to sign in with Google before it is published.

## Decision

**The return comes back into the app through a verified Android App Link, on a return
address that only the app uses, and everything after that is the flow that already
exists.**

1. **The app has a return address of its own, `/auth/google/app-callback`,** on the same
   site as the web's `/auth/google/callback`, and asks Google for the code with it. The
   web keeps its own.
2. **The app claims only that address** with an `autoVerify` intent filter. Android hands
   the redirect to the app instead of loading it in the browser.
3. **The app loads that URL in its own WebView**, after checking scheme, host and path
   exactly. The route renders the existing callback page, which checks the `state`, takes
   the PKCE verifier and asks the API for the session, whose cookies land in the WebView.
4. **The exchange tells the API it came from the app** (`from_app: true`), because Google
   demands at the exchange the same address the code was asked with (backend ADR-058).
   Both sides compute the app's address the same way: the origin of the web's, as a
   browser writes it, plus the fixed path. They agree for an ordinary host (ASCII, or an
   IP written the usual way); an internationalised domain or an IP in hexadecimal would
   come out differently on each side. **The API is released first.**
5. **The site publishes `/.well-known/assetlinks.json`** with the fingerprint of the key
   that signs the app, which is what lets Android verify the claim. It is added when the
   Play signing key exists; until then the link is approved by hand on test devices.
6. **Google opens in a Custom Tab** (Chrome on top of the app, closing by itself), from
   native code. **No Capacitor plugin callable from JavaScript is added**: the web page
   keeps doing `location.href = <Google URL>`, and the app decides how to open it.

### Why not the web's own return address

That was the first design. Tried on an emulator with the link approved: Android gives the
app **every** return to a claimed address, also the ones of a user signing in from Chrome
on a phone that has the app. The app has neither that `state` nor that verifier, so the
web sign-in would break on those phones.

The same test showed when the hand-over happens: Chrome and a Custom Tab pass the
redirect to the app **when the user did something on the page before it** (choosing the
account), and keep it in the browser when the redirect comes with no gesture at all. That
is why the «Volver a la app» fallback below is part of the design and not a corner case.

On the web side, only inside the store app (recognised by its user-agent marker):

- **The nonce and the verifier are kept in `localStorage`** instead of `sessionStorage`,
  single-use and valid for ten minutes. Android may kill the app while the user is in
  the browser; `sessionStorage` would die with it.
- **The nonce carries a `.app` suffix.** If the return still lands in the browser (no
  gesture before the redirect, or the link not verified on that phone yet), the callback
  page recognises it and, instead of
  an error, offers «Volver a la app»: a button that navigates to an `intent:` URL
  addressed to our package only, with the same `code`/`error` and `state`. Nothing is
  redeemed from the browser, and the URL is never written into the page (no `href`): the
  code was taken out of the address bar so that session replay does not record it.
- **The Google button becomes usable again when the page is shown again**, because inside
  the app leaving for Google does not unload the page.

## Security

| Risk | Defence |
| --- | --- |
| Another app receives the return | A verified App Link is only delivered to the app signed with our key. A stolen `code` is useless without the PKCE verifier, which never leaves the WebView |
| A crafted link signs the victim into the attacker's account (login CSRF) | The callback page rejects any return whose `state` nonce was not generated and stored by that same WebView. The `.app` suffix only decides whether a browser shows «Volver a la app» instead of an error; it authorises no sign-in |
| The app loading arbitrary URLs from an Intent | It only accepts `https` + `www.comebackgolf.com` + `/auth/google/app-callback`; anything else is ignored. The page treats every parameter as untrusted, as it already did |
| The app taking the web's returns | It claims an address the web never uses |
| A client steering the exchange address | The API only takes a strict boolean and picks between two addresses of its own; a lie makes Google refuse the exchange |
| The `intent:` link being steered elsewhere | Only `code`, `error` and `state` are copied, URL-encoded, before a fixed `#Intent;scheme=https;package=com.comebackgolf.app;end` |
| Secrets living longer in `localStorage` | Same origin and same exposure to script as `sessionStorage`; removed on first read and ignored after ten minutes. An abandoned attempt leaves an expired verifier until the next attempt overwrites it; it never had a code to go with |
| The code reaching session replay or logs | It is stripped from the address bar as before, and the fallback screen keeps the `intent:` URL out of the DOM |
| A wider JavaScript bridge | None added: no `@capacitor/browser`, no `@capacitor/app` |

## Known Limits

- **Any link to the app's return address opens the app and spends a sign-in in
  progress.** The callback page reads and deletes the nonce and the verifier on every
  load, as it always did; with the App Link, a link from anywhere reaches it. The user sees «could not sign
  in» and tries again. No account is at risk. The same happens on a second tap of «Volver
  a la app» after a sign-in that already worked.
- **The page to return to after signing in** (confirming an email change) stays in
  `sessionStorage`. If Android kills the app meanwhile, the sign-in works and the user
  lands on the dashboard.
- **Not every Android browser understands `intent:`.** The fallback screen says what to do
  if the button does not open the app.
- **Whether the browser hands the redirect to the app without the fallback** depends on
  Android and on the default browser. It is tested on a device before each release of the
  app, with a default browser other than Chrome too.

- **Android only, for now.** The iOS app will carry the same user-agent marker, but
  inside it the trip stays the browser's until it has its Universal Links.
- **The button waits before it is usable again** after coming back from Google (1.5 s, or
  5 s from the moment the page started to leave), so a tap cannot overwrite the secrets
  of a return that is still loading. On a very slow network that wait can still fall
  short; the user then sees «could not sign in» and tries again.
- **A browser still running an older bundle from its service worker** does not know the
  app's route and shows «not found» until the new bundle takes over.

## Alternatives Considered

- **Sharing the web's return address:** no API change, but it breaks the web sign-in on
  phones with the app (see above).
- **Always returning through the browser** and passing to the app with the button: no API
  change either, but one more tap on every sign-in.
- **A one-time code minted by the API** (the browser finishes OAuth and hands the app a
  code to exchange for the session): a new endpoint and a new bearer credential, to
  solve something the App Link already solves with the secrets staying where they are.
- **A custom scheme (`com.comebackgolf.app://`)**: any app can register it, and Google
  does not accept it for a web client.
- **Google's native sign-in SDK (Credential Manager)**: the best experience, but it
  needs a new API endpoint that verifies ID tokens, an Android OAuth client, a JavaScript
  bridge, and a different build for iOS. It can be revisited.
- **`@capacitor/browser` and `@capacitor/app`**: the same result with two plugins the
  web page could call. The repository blocks or removes every plugin it does not need.

## Consequences

- One sign-in flow for the browser, the installed web app and the store app. The API only
  learns which of its two return addresses to exchange with; its cookies, CSRF and rate
  limits are untouched.
- Two authorized redirect URIs per site in the Google Cloud client.
- The feature depends on Android verifying the link. Hence the «Volver a la app»
  fallback, and a manual test on a device before every release of the app.
- iOS will use the same design with Universal Links (`apple-app-site-association`).
  Apple also requires «Sign in with Apple» next to Google.
- When the app accepts more links than this one, the Intent validation and this ADR are
  revisited together.
