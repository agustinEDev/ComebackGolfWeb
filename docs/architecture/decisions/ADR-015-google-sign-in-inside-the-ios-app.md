# ADR-015: Google Sign-In Inside the iOS App

**Date**: December 2, 2026
**Status**: Accepted (web side: `public/.well-known/apple-app-site-association`; the iOS side is
`ComebackGolfApp` `docs/ios-google-sign-in.md`)
**Decision Makers**: Frontend development team
**Related**: ADR-014 (Google sign-in inside the store apps — its iOS note, «the same design with
Universal Links», is superseded by this ADR); ADR-004 (httpOnly Cookies)

## Context and Problem

The iOS app (ComebackGolfApp, Capacitor) loads this web app in a WKWebView. As on Android, Google
refuses OAuth inside an embedded WebView, so its page has to open outside it and the return has to
come back to the app with the `state` nonce and the PKCE verifier that stayed in the WebView.

ADR-014 planned the same design as Android on iOS: a return address claimed through Universal Links.
A Universal Link claims that address for every visit, so it would also catch the return of someone
signing in to the web from Safari on that iPhone, which then lands in the app without its secrets.

## Decision

The iOS app opens Google in an `ASWebAuthenticationSession` with an **https callback**
(`.https(host:path:)`, iOS 17.4+), stopping at the return address the web page itself sent to Google
(`/auth/google/callback` or `/auth/google/app-callback` on `www.comebackgolf.com`). The session only
sees its own navigations, so it never takes returns that started in Safari. The native side checks the
return (https, same host, exact path, the same `state`, a time limit) and loads it in the WebView,
where the web's existing flow finishes the sign-in. No API or web code changes.

An https callback requires the domain to declare the app under **`webcredentials`**, so this site
publishes `/.well-known/apple-app-site-association` with
`{ "webcredentials": { "apps": ["K3ZB78KK3A.com.comebackgolf.app"] } }` and **no `applinks`**: the app
does not claim any web address. The app's minimum is iOS 17.4 for this reason.

## Consequences

- The file must be served from `www.comebackgolf.com` as JSON, without redirects (Render header rule
  and `nginx.conf`, `docs/RENDER_SETUP.md`), and reachable by Apple's CDN through Cloudflare.
- Adding an `applinks` section later would make the app claim web addresses: revisit this ADR first.
- iOS offers the site's saved passwords inside the app (AutoFill), a side effect of `webcredentials`.
- Apple also requires «Sign in with Apple» next to Google before the App Store review.
