# ADR-020: «Abrir en la app» and Sharing Through the Store App

**Date**: December 17, 2026
**Status**: Accepted
**Decision Makers**: Frontend development team (owner, 17 Dec 2026)
**Related**: API ADR-066 (invite links), API ADR-068 (shares), ADR-014 (Google in the Android
app), ADR-018 (the `AvisosDelMovil` plugin), ComebackGolfApp 1.3

## Context and Problem

The store app 1.3 opens `/c/<ref>` (shares) and `/i/<token>` (invite links) as Universal Links
(iOS) and App Links (Android). Someone who already landed on those pages in Safari or Chrome has no
way to jump to the app: iOS never opens the app from a link to the same domain as the page, and
Chrome does not either. Inside the app, the Android WebView has no `navigator.share` (sharing sent
only text through `wa.me`) and the iOS one does not always share files. The contact picker («Elegir
de la agenda») only existed in Chrome for Android, never in Safari nor in the app.

## Decision

1. **The AASA of www** declares `applinks` for `/c/*` and `/i/*` only (`webcredentials` stays):
   sign-in returns of the web stay in Safari. It can ship now: without app 1.3 (no `applinks`
   entitlement) it has no effect. `assetlinks.json` needs no change.
2. **«Abrir en la app»** on `/c/` (when the share exists) and `/i/` (only while the link can be
   used, `OPEN`), in the browser only: never inside the app nor in the installed web (also the one
   added to the iPhone home screen). Last of the buttons, so it pushes nothing when it appears.
   - **Behind a switch per platform, OFF** (`ABRIR_EN_LA_APP` in `utils/appDeLasTiendas`,
     decided 17 Dec 2026). **Publication order:** app 1.3 approved in the App Store → Worker of
     `app.comebackgolf.com` deployed → switch the iPhone on in a web release. Android, when app 1.3
     (with its App Links) is on Google Play.
   - **iPhone and iPad:** a link to the same page on `https://app.comebackgolf.com`, another domain,
     so iOS opens the app. That host is a Worker with no origin behind it
     (`cloudflare/open-in-app-worker`): its own AASA with the same paths; without the app the
     request arrives, and from iOS it answers 302 to the App Store; from anything else (Android,
     also in desktop mode, or a computer) 302 to the page on www. Every response carries a CSP of
     `default-src 'none'; frame-ancestors 'none'` and `noindex`; no observability.
   - **Android:** an `intent:` of the page on www, only to our package, falling back to that same
     page (`S.browser_fallback_url`), shown only when Chrome's `getInstalledRelatedApps` says the
     app is installed (`related_applications` in the manifest, not preferred; the app answers with
     its `asset_statements`).
   - The token must have the shape of its page; the links always point at production, the only
     site the app knows.
3. **Sharing inside the app:** with the app's `CompartirDelMovil` plugin (and only inside the app,
   by its user agent mark; `utils/compartirDelMovil`), `compartirImagen` always uses its native
   sheet: `{imagen: PNG in base64, mensaje, url}`, or only `{mensaje, url}` when there is no image
   (it failed, there is none, or it is over 3 MB): never blocked. It expects
   `{resultado: 'compartido'|'cancelado'}`; anything else, or no answer within a minute, is
   `fallo` (the screen offers the link, as today). Without the plugin (app 1.2, browser, PWA)
   nothing changes.
4. **No contact picker anywhere** (owner, 17 Dec 2026): the name is always typed, and whom to send
   it to is chosen in WhatsApp. The app does not touch the address book.

## Alternatives Discarded

- **A custom scheme (`comebackgolf://`)**: without the app Safari shows «address is invalid».
- **The Smart App Banner only**: Safari only, and it can be dismissed; it stays on `/i/`.
- **`@capacitor/app` to receive the links**: the app passes them as a tapped notification's route
  (ADR-018), which the web already follows; no new plugin on the bridge, no web change.
- **`@capacitor/share` + `@capacitor/filesystem`**: two npm plugins, one able to write files; our
  own plugin takes only what sharing needs, with its limits.
- **Extending the card Worker**: it fronts the web and passes everything through; this host has no
  web behind it. Separate, a failure of one does not touch the other.

## Consequences

- Two manual steps, in the order above: deploying the new Worker with its custom domain (its
  README) and a web release that switches the button on.
- With the app but Universal Links switched off, the button leads to the App Store, whose «Abrir»
  opens the app on its home screen.
- The Android button only appears from app 1.3 on (its `asset_statements`).
