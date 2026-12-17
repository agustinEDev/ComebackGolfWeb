# ADR-021: Share Only the Message and the Link

**Date**: December 17, 2026
**Status**: Accepted
**Supersedes**: point 3 of ADR-020 (the image attached to the share). The rest of ADR-020 stands;
ADR-020 is released and is not edited.
**Decision Makers**: Frontend development team (owner, 17 Dec 2026)
**Related**: API ADR-068 (shares and their card), ADR-020, ComebackGolfApp 1.3

## Context and Problem

«Enviar» in the share sheet attached the PNG of the share to the system share sheet (and to the
app's `CompartirDelMovil`), with the message and the link. Tried on an iPhone: entering WhatsApp
from the sheet, both arrive; picking a contact from the row of recent contacts at the top of the
iOS sheet, WhatsApp keeps only the image and drops the link.

## Decision

«Enviar» shares **only the message and the link**, in the browser, in the installed web and inside
the store app. The image reaches the chat as the link's preview: the card the Worker gives
WhatsApp's robot (`og:image`, 1200×630).

- Browser and installed web: `navigator.share({text, url})`, no files, in the same tap (Safari);
  on a computer, WhatsApp Web, as before (`compartirLoCompartido`, as `compartirEnlace`).
- Store app: `CompartirDelMovil.comparte({mensaje, url})`, without `imagen`, which the plugin
  already takes as optional: app 1.3 does not change. The one-minute limit stays.
- «Enviar» no longer waits for the image: it is ready as soon as the share exists. The image is
  still downloaded for the sheet's own preview (and its theme switch); if it fails, only the
  preview is missing.

## Consequences

- One flow for every platform, and no PNG conversion or size limit in the web.
- The image shown in the chat depends on WhatsApp fetching the preview (the Worker on `/c/*`); a
  chat with previews off gets the link only.
