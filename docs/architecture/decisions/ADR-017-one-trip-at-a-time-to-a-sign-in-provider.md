# ADR-017: One Trip at a Time to a Sign-In Provider

**Date**: December 3, 2026
**Status**: Accepted
**Decision Makers**: Frontend development team
**Related**: ADR-016 (Sign in with Apple in the web), ADR-014 (Google sign-in inside the store apps)

## Context and Problem

Signing in or linking with Google or Apple leaves the page: the button builds the provider's address
(asynchronously: the PKCE challenge and the nonce hash use `crypto.subtle`) and assigns
`location.href`. In production (2.100.0) a quick double tap on «Iniciar sesión con Apple» on mobile
Safari and the installed PWA left the page where it was and the button disabled for good. The button
was disabled only on the next render, so a second tap could start a second trip; and nothing freed a
button whose page never left, because the existing safety valves need the page to come back (a
back-forward cache restore, or ADR-014's return to the store app).

The same pattern existed in four places: the Apple and Google sign-in buttons and the profile's two
«Vincular» actions.

## Decision

One shared hook, `src/hooks/useIdaAlProveedor.js`, used by the four:

- **One trip at a time.** `empieza()` sets a ref synchronously; a second tap before the re-render does
  nothing. `libera()` ends the trip. The iOS native sheet (ADR-016) uses the guard too, with
  `vigilaLaVuelta: false` (it never leaves the page).
- **Back from the cache.** `pageshow` with `persisted` ends the trip.
- **Return without signing in** inside the store apps: `useVueltaSinEntrar` (ADR-014), watched only once
  the navigation has started. While the address is being prepared, the page becoming visible or getting
  focus is not a return from anywhere, and freeing the guard there would let a second trip overwrite
  what the first one stored.
- **The page did not leave.** `vigilaLaSalida(navega)` arms a net and only then calls `navega`, which
  assigns `location.href`, so events fired during the assignment are already heard:
  - after `MARGEN_SIN_SALIR_MS` (10 s), if the page is still visible, the trip ends and the button works
    again;
  - `pagehide` (the page is really going) cancels the net;
  - `beforeunload` only restarts the wait: the navigation can still be cancelled after it;
  - the page becoming hidden (the provider's tab on top, in the Android app) cancels the net and
    leaves the decision to `useVueltaSinEntrar` and its margins when the page is visible again;
  - if the button unmounted while the address was being built, it does not navigate at all (the
    person already left that screen) and the guard is freed.
- Ending a trip only frees the UI (and calls `alVolverSinSalir`, which the profile uses to close that
  provider's password window). What the trip stored (state, nonce, PKCE verifier) stays valid until the
  next tap replaces it.

## Consequences

- A single navigation per tap, and no button stays disabled because a navigation was cancelled.
- On a very slow connection (the provider's page taking more than 10 s to replace this one) the button
  can come back before the page leaves; a tap then starts a new trip, which replaces the stored state.
  Accepted: 10 s is generous on mobile data, and the alternative was a button locked for good.
- The screens' other ways in (email form, Google) stay disabled while an Apple trip is being prepared
  (ADR-016's `onEnCurso`), and are freed with it.
- `alVolverSinSalir` is read through a ref kept up to date by an effect, not `useEffectEvent`: it is
  called from the net's timer, armed in an event handler, where Effect Events may not be called.

## Tests

`useIdaAlProveedor.test.jsx` covers the hook (single attempt, the net and each event rule, hidden then
visible, unmount, the cache restore, the 10 s margin). Each consumer has its own tests:
`AppleSignInButton.dobleToque.test.jsx`, `GoogleSignInButton.dobleToque.test.jsx` and
`useEditProfile.idas.test.js`.
