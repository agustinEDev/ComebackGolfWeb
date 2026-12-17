# ADR-021: «Abrir en la app» and Sharing the Link

**Date**: December 17, 2026
**Status**: Accepted
**Supersedes**: ADR-020 (published in 2.108.0 and removed: it attached the image to the share).
This record holds everything of it that still stands.
**Decision Makers**: Frontend development team (owner, 17 Dec 2026)
**Related**: API ADR-066 (invite links), API ADR-068 (shares and their card), ADR-014 (Google in
the Android app), ADR-018 (the `AvisosDelMovil` plugin), ComebackGolfApp 1.3

## Context and Problem

The store app 1.3 opens `/c/<ref>` (shares) and `/i/<token>` (invite links) as Universal Links
(iOS) and App Links (Android). Someone who landed on those pages in Safari or Chrome has no way to
jump to the app: neither iOS nor Chrome opens the app from a link to the page's own domain. Inside
the app, the Android WebView has no `navigator.share`. And «Enviar» attached the PNG of the share:
tried on an iPhone, picking a contact from the row of recent contacts of the iOS share sheet,
WhatsApp kept only the image and dropped the link. The contact picker («Elegir de la agenda») only
existed in Chrome for Android.

## Decision

1. **The AASA of www** declares `applinks` for `/c/*` and `/i/*` only (`webcredentials` stays):
   the sign-in returns of the web stay in Safari. Without app 1.3 it has no effect.
   `assetlinks.json` needs no change.
2. **«Abrir en la app»** on `/c/` (when the share exists) and `/i/` (while the link can be used,
   `OPEN`), in the browser only: never inside the app nor in the installed web. Last of the
   buttons, so it pushes nothing when it appears. On `/i/`, iOS outside the app also gets the App
   Store badge (an iPad in desktop mode says it is a Mac).
   - **Behind a switch per platform, OFF** (`ABRIR_EN_LA_APP` in `utils/appDeLasTiendas`).
     **Publication order:** web release with the AASA and the Worker of `app.comebackgolf.com`
     deployed → Apple's CDN serving both hosts → app 1.3 to review and approved → switch the
     iPhone on in a web release. Android, once 1.3 (with its App Links) is on Google Play.
   - **iPhone and iPad:** a link to the same page on `https://app.comebackgolf.com`, another
     domain. That host is a Worker with no origin behind it (`cloudflare/open-in-app-worker`): its
     own AASA with the same paths; without the app, from iOS a 302 to the App Store, from anything
     else a 302 to the page on www. Every response: CSP `default-src 'none'; frame-ancestors
     'none'`, `noindex`; no observability.
   - **Android:** an `intent:` of the page on www, only to our package, falling back to the same
     page, shown only when Chrome's `getInstalledRelatedApps` says the app is installed
     (`related_applications` in the manifest, not preferred; the app's `asset_statements`).
   - The token must have the shape of its page; the links always point at production.
3. **«Enviar» shares only the message and the link**, everywhere: the image reaches the chat as
   the link's preview (the Worker's card, `og:image` 1200×630). In the browser and the installed
   web, `navigator.share({text, url})` in the same tap, or WhatsApp Web on a computer. Inside the
   store app, the native sheet of `CompartirDelMovil`: `comparte({mensaje, url})` (the plugin takes
   `imagen` as optional), answered `{resultado: 'compartido'|'cancelado'}`; anything else, or no
   answer within a minute, is `fallo` and the sheet shows the link (the iPhone closes its sheet at
   55 s). «Enviar» does not wait for the image, which is only the sheet's preview. A browser that
   throws while sharing is a `fallo` too.
4. **No contact picker anywhere**: the name is always typed, and whom to send it to is chosen in
   WhatsApp. The app does not touch the address book.

## Alternatives Discarded

- **A custom scheme (`comebackgolf://`)**: without the app Safari shows «address is invalid».
- **The Smart App Banner only**: Safari only, and it can be dismissed; it stays on `/i/`.
- **`@capacitor/app` to receive the links**: the app passes them as a tapped notification's route
  (ADR-018), which the web already follows.
- **`@capacitor/share` + `@capacitor/filesystem`**: two npm plugins, one able to write files.
- **Attaching the image**: lost the link in the iOS row of recent contacts.
- **Extending the card Worker**: it fronts the web; this host has no web behind it.

## Consequences

- Manual steps in the order above: the Worker (its README) and the release that switches it on.
- With the app but Universal Links switched off, the button leads to the App Store.
- The image in the chat depends on WhatsApp's link preview; with previews off, only the link.
