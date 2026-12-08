# ADR-019: Push Permission Primer on Opening the App

**Date**: December 8, 2026
**Status**: Accepted
**Supersedes**: the rule of ADR-018 that the system prompt «never comes on opening the app». The
rest of ADR-018 stands; ADR-018 is released and is not edited.
**Decision Makers**: Frontend development team
**Related**: ADR-018 (push permission and the account's preferences), API ADR-063 (push
notifications)

## Context and Problem

ADR-018 asked for the push permission only from the Activity card («Activar») or the Perfil switch.
Users who update the store app never open either, so the system never asks them and they receive
nothing. The system prompt can be shown once per install, so it should come after our own
explanation, never cold.

## Decision

On opening the app with a session (owner, 8 Dec 2026, option B), a screen of our own explains the
notifications and its main button launches the system prompt. It is one more thing mounted with the
account (`CuentaEnSegundoPlano`, already lazy); the dialog itself is another lazy chunk, downloaded
only when it shows, so the startup bundle does not grow.

**When it shows** (`utils/preguntaDeAvisosAlAbrir`), all of:

- inside the store app with the `AvisosDelMovil` plugin (never in a browser or the PWA);
- a signed-in session the server confirmed (Terms accepted, as everything in `MontajeDeLaCuenta`);
- the system permission was never asked (`sin_preguntar`);
- the account did not switch push off on this device (`apagados`) and has no «Ahora no» from the
  last 30 days, nor a «Continuar» the system left unanswered in the last 7 days;
- this account has not answered it yet in this page load (shown and left without an answer, e.g.
  the session closed, it can come back).

**Where it waits instead of showing**: on public pages, sign-in, sign-up, verification, password
reset, provider callbacks, single-use links (email change, account deletion), the Terms, complete
profile and devices pages, `/unauthorized`, unknown routes (404) and scoring (immersive, played on
the course; the same scoring-route rule as the bottom bar, `esRutaDeLaAnotacion`). It shows when the user
reaches another page. It never covers an open dialog (`[role=dialog][aria-modal=true]`) nor the
startup curtain: it waits until they are gone, watching the document only while it waits. With
everything in favour it downloads the dialog and then waits 1 s, so the screen behind is painted
first, and checks again for anything in front when the wait ends. If, while it is open, it stops
being needed (the route no longer allows it, the permission was granted in Settings, push was
switched off), it is removed without an answer or postponement.

**Answers:**

- «Continuar» closes it and runs the same «Activar» as the card (ask, then store the token through
  `useAvisosDelMovil().activa`); the same toasts on success or failure. Denied: nothing else on open;
  the card and the switch already point to Settings. No answer from the system (the plugin fails, or
  Android 13+ closes the prompt without a choice): 7 days without showing
  (`comebackgolf-avisos-sin-respuesta:<hash>`, erased with the account), or it would show on every
  start.
- «Ahora no», Escape and tapping outside are the same answer: the card's 30-day «Ahora no» (one key,
  `comebackgolf-avisos-ahora-no:<hash>`, erased with the account). Either one hides both.
- Card, switch and this screen read the permission again whenever any of them changes something, so
  an answer given in one is seen by the others in the same load; only the latest read is applied.
- Sentry gets a breadcrumb per outcome (shown, continue with its result, not now), without account
  data.

**Other startup prompts**: the install banner does not show inside the store app; the Terms notice
means the account is not mounted at all; the handicap and RFEG rows are inline in Inicio, not
dialogs; the old-domain notice is a dialog and is waited for. So it never stacks.

## Consequences

- Updated apps get asked once, after an explanation, without the user looking for the card.
- If storage fails, «Ahora no» is not kept: it shows again on the next open (never twice in a load).
- An answer that is still pending when the app is killed is not an answer: it shows on the next open.
- The cookie policy says that the «Ahora no» of the card and of this screen is kept 30 days, and an
  unanswered system prompt 7 days.
