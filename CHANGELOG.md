# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Quick rounds and Ryder matches open their scorecards too**: in a quick round, tapping a
  player in the standings opens the Scorecard tab on that player's card (also in the
  read-only view, and for a player with no holes yet). In a Ryder tournament the standings
  are by team, so each match in the list opens that match's scorecard: from the tournament
  leaderboard with a session, and from the Leaderboard tab of the scoring page for every
  match but the one being scored. A walkover has no card and is not linked. Going back
  returns to the match that was opened, or to the Leaderboard tab; your own match opens your
  scoring page on the Scorecard tab.

- **From a leaderboard row to the scorecard**: on a tournament leaderboard (overall, scratch
  and the tee window tab of a tee group), the name of a player with something written now opens
  that player's tee group, with their scorecard first. With several rounds, the name unfolds
  the list of rounds to choose from. Rows stay as before without a session, with nothing
  written, or when the viewer may not read that card (the API decides, `played_cards`).
  Going back returns to the same tab and to the row of that player. The tee group you are
  scoring in is not linked from its own standings tab (its cards are in the next tab), and a
  member of your own group opens your scoring page on the Cards tab.
  Leaving the standings tab of the scoring page for another card comes back to that tab.
  Opening a card in a new browser tab (Ctrl/Cmd/Shift click) leaves the leaderboard as it was.

### Fixed

- Leaving the scoring page to look at another card (stroke play tee group or Ryder match) and
  coming back no longer drops you on hole 1: the hole you were scoring is kept.
- The Ryder scoring page is mounted once per match, so moving between two of your own matches
  no longer carries over the open tab or the dismissed notices of the previous one.

### Changed

- The read-only match page is titled "Match scorecard" ("Tarjeta del partido") instead of
  "A friend's match", like the tee group one.
- The read-only tee group page is titled "Tee group scorecards" ("Tarjetas de la partida")
  instead of "A friend's group": it is now reached from any player's leaderboard row.

## [2.116.0] - 2026-12-26

### Added

- **Google Play badge**: the Android app is on Google Play, and the web now offers it with
  Google's official badge. On Android, the «Keep it in your pocket» block and the closing block
  of the landing page, the notice at the bottom, `/app` and the share and invitation pages
  (`/c/`, `/i/`) lead to its listing. On a computer, the landing page and `/app` show both
  badges, App Store and Google Play. Nothing is offered inside the store app. A share or
  invitation link that fails to load still shows the store under its notice.

### Changed

- **Android no longer offers to install the web**: «Install» on the landing page, the bottom
  notice and the manual steps on `/app` give way to Google Play, as the App Store did on iPhone;
  also for the web already added to the home screen. The bottom notice keeps its own dismissal
  (30 days), so whoever closed the old «Install» sees the new one once. Computers keep
  «Install».

## [2.115.0] - 2026-12-23

### Added

- **Confirm your RFEG record** (API #215, ADR-070): a Spanish player the federation cannot find
  by name now sees «Confirm your federation record» in «Needs your attention». It opens «Is this
  you?», the records compatible with the account's name (name, licence, club, federation and
  handicap); choosing one stores its licence and the handicap is looked up by licence from then
  on. «I am not federated», at the foot of that dialog, turns the notice off. The same list opens from the profile («Find my
  record»), when «Update from RFEG» does not find the player, and inside the handicap dialog. A
  confirmed record shows its licence and «Not me» in the profile, also for players who are no
  longer in Spain. The notice and the missing handicap count once, as in the app icon number. The
  privacy policy names the licence number.

### Changed

- **Edit profile, a header and a section bar**: the screen opens with a header (photo with a
  camera to change it, name, email, handicap and whether the RFEG record is confirmed) and one
  bar with the four sections, each with its icon, always in a single row. The photo gallery and
  the upload open in a dialog, and the carousel is as tall as the block on screen. Tapping a
  section swaps the block in place, from blurred to sharp; swiping blurs and dims the block that
  leaves and the one that arrives until they settle.
- **Personal details, one block at a time**: the four blocks of the edit-profile screen
  (details, security, handicap, linked accounts) are now swiped sideways like the scorecards of
  a match, instead of one long scroll. `?seccion=` opens a given block.
- **Dependencies**: `@sentry/react` 11.22.0 → 11.27.0, `framer-motion` 15.0.2 → 15.0.3 and
  `lucide-react` 1.93.0 → 1.94.0. Sentry's 504 B extra in the startup fit now that the composition
  root is out of it (259,608 B, 27,112 B of margin).

### Fixed

- **«Confirm your federation record» offline**: the row no longer disappears a few seconds after
  opening the app without coverage (the device copy does not hold the notice; it now counts as
  unknown, not as «no»).
- **Edit profile**: the country list is no longer cut off at the bottom of the carousel.


## [2.114.0] - 2026-12-23

### Fixed

- **Strokes scored without coverage no longer wait in the phone when the network comes back
  right after the app was closed on the scoring screen**: a scoring screen that dies without
  releasing its lock (iOS kills the app, the tab is closed) leaves it alive for up to two
  minutes, and a queue pass in that window skipped the match and never looked again until the
  next signal (opening another screen, coming back to the app). A clean pass that left strokes
  of a match because of another screen's lock now looks again with the usual retry ladder
  (30 s, 2 min, 5 min) and stops if the other screen is really open.

### Changed

- **The app opens with 27 KB less to download** (startup from 286,347 B to 259,104 B gzip, 9.5 %
  less): the composition root creates more than two hundred use cases and was downloaded whole
  on startup to use eight. Those eight, with their repositories and offline queues, now live in
  `composition/arranque`, which the composition root reuses, so there is one copy of each; the
  rest arrives with the screen that needs it. The startup budget had 373 B left and now has
  27,616 B. A test keeps the startup from importing the whole composition root again.

## [2.113.0] - 2026-12-22

### Changed

- **One scorecard everywhere**: the quick match and the tournament (Stableford or Medal) group now
  draw the same card, `Tarjeta`: one per player, top to bottom and swipeable on a phone, laid out
  like the paper card on tablet and desktop (hole, par, hole handicap, strokes, and points or net
  in their own named row). The tournament group used its own grid of stacked, unlabelled numbers;
  its card now also says which tees each player plays from, beside the playing handicap, and shows
  the hole handicap («Hcp hoyo») once the API sends it (hidden until then).
- **One code for the figures, the one of the shared images**: lime circle for a birdie, double
  circle for an eagle, square for a bogey, double square for a double bogey, drawn in the theme's
  ink. The four loose colours (red, gold, blue, purple) are gone.
- **A legend under every card**, with only what that card shows: its figures, strokes received or
  given, and in a tournament «No coincide con el marcador» and «Sin validar».
- **Validation is no longer a colour** in a tournament card: a validated hole looks normal, one the
  marker has not validated yet is dimmed (readable in sunlight: above 4.5:1), and one that does not
  match is red with both strokes; a hole not yet validated or
  mismatched also says so to screen readers, in the cell and in the organiser's button. «Golpes» adds up
  everything the card shows (in a mismatch, the player's own stroke); points or net count validated
  holes only, like the total in the header, and the legend says so when it applies.
- **Best ball in a Ryder fourball (phone card)**: a lime dot beside the stroke that counts for the
  pair, instead of a tinted row that read as «not validated». A halved hole says «Empate» on the
  phone and on desktop.
- The organiser keeps every tool (correct a hole, delete, reopen, retire, no-show, validate what
  was scored), now under that player's card; each hole is still a 44 px target. Opening the
  corrector brings it into view and focuses it, and closing it returns the focus to the hole.
- The scoring tab of a tournament group shows the hole handicap of the player's own tee.

## [2.112.0] - 2026-12-22

### Changed

- **Gabarito is the app's typeface**, replacing Montserrat: warmer, closer to the handwritten logo
  and about 15 % narrower, so more fits on a phone (long names stay on one line). It is heavier at
  the same number, so every named weight drops a notch (bold 650, extrabold 750, black 850;
  headings and buttons read those weights from the theme, and so do `<b>` and `<strong>`); the
  only light text becomes regular, since Gabarito starts at 400. Served from the app itself, latin
  and latin-extended only (the latin file is 34 KB instead of 38 KB); a name in Cyrillic or Greek
  falls back to the system font. The legal notice names it, and the image a shared link shows
  («Golf entre amigos») is redrawn with it. The store apps inherit it, as they load the site.
- **December dependency updates (2)**: framer-motion 15, react-router 8.5.5, lucide-react 1.93,
  maplibre-gl 6.22, vite 8.4.4, the Node 22 build image and development tools; @sentry/react
  stays at 11.22 until the startup bundle has room for it.

### Security

- **i18next 27.2.13**: fixes GHSA-8wxj-2q28-5gvw (the interpolation options of one `t()` call
  leaked into the shared interpolator).
- **`codeql-action/upload-sarif` 4.39.7** in CI.

## [2.111.1] - 2026-12-21

### Fixed

- **«Franjas de salida» on iPhone**: «Última salida» overflowed the card, because Safari draws the time field as a native control that imposes its size. The time fields lose the native look (as the date fields did), every field of the tee sheet has the same minimum height, and the time is left-aligned.

## [2.111.0] - 2026-12-22

### Added

- **`/app`, one address to install Comeback Golf**: iPhone and iPad get the App Store badge;
  Android gets Chrome's install button, or the manual steps when Chrome does not offer it, and
  «Ya la tienes instalada» once installed; on desktop, a QR to open it on the phone. With a session
  the footer offers «Entrar». Public, indexable, out of the startup bundle.

### Fixed

- **The handicap is refreshed from the RFEG after any sign-in and once a day on open**: it only
  ran after an email sign-in, so Google and Apple sign-ins and a session that renews itself left it
  stale for weeks. Now every sign-in refreshes it, and opening or returning to the app does it at
  most once a day per device (after a random delay of up to 20 s), waiting 30 min after a failure,
  retrying when the connection comes back and only once across tabs.

### Changed

- The CI license tool pins a patched `minimatch` (Dependabot alerts #5 and #8); the Docker image
  uses Node 22.24.

### Documentation

- **The docs brought up to date with 2.110.0**: README (version, Vite 8.4, 18,081 tests, sharing by
  WhatsApp, «Abrir en la app», Apple sign-in and account deletion, push in the store apps, the two
  Workers), the «Today» line of ROADMAP, the `/c/*` route of the card Worker, and the AASA comment of
  `/c/*` (www and the open-in-app Worker), which now cites API ADR-069.

## [2.110.0] - 2026-12-18

### Changed

- **«Abrir en la app» on iPhone and iPad**: the iOS switch of `ABRIR_EN_LA_APP` is on, to ship
  once app 1.3 is in the App Store; Android stays off until the app is on Google Play (ADR-021).

### Fixed

- **«Volver» from a tournament's standings opened from `/c/` goes to the tournament page**: a
  Ryder's went to its schedule. «Ver en Comeback Golf» opens the standings of a tournament as
  if coming from its page.
- **«Ver en Comeback Golf» on `/c/` opens what was shared**: the standings or the scorecard of a
  quick match open on their «Clasificación» or «Tarjeta» tab, also for whoever played it, who
  used to land on «Anotar». The tab is asked for once: it leaves the history entry, so a reload
  or going back opens as before. In the scoring it does not replace the saved tab (kept for the
  return after iOS closes the app until the player picks another one) nor reopen the full-screen
  map; the saved hole is restored as before.

## [2.109.0] - 2026-12-17

### Changed

- **«Enviar» shares only the message and the link**, everywhere (ADR-021, which replaces
  ADR-020): picking a recent contact in the iOS share sheet, WhatsApp kept only the attached image
  and dropped the link. The
  image reaches the chat as the link's preview. Inside the store app, `CompartirDelMovil` gets no
  `imagen` (app 1.3 takes it as optional). «Enviar» no longer waits for the image, which is only
  the sheet's preview now; the base64 conversion and the 3 MB limit are gone.
- **No preview is no longer an error** in the share sheet: with the image missing or not loading,
  a neutral note in the theme's soft text (no alert, no red) says the link is sent anyway; «Reintentar»
  only reloads the preview.

### Fixed

- **The logo of `/c/` no longer sits under the status bar** inside the store app and the
  installed web (it was below the clock): the page leaves the top safe area, and the bottom one
  only once, in its footer.

## [2.108.0] - 2026-12-17

ADR-020. Publication order: the AASA can ship now (without app 1.3 it has no effect); «Abrir en la
app» stays switched off until app 1.3 is approved in the App Store and the new Worker is deployed,
and is switched on in a later web release (Android, once 1.3 is on Google Play).

### Added

- **«Abrir en la app»** on `/c/` (when the share exists) and `/i/` (while the link can be used), in
  the browser only and last of the buttons. **Off by default** (`ABRIR_EN_LA_APP`). On iPhone and
  iPad, a link to the same page on `app.comebackgolf.com`, which opens the app, or the App Store
  without it; on Android only when Chrome confirms the app is installed (`getInstalledRelatedApps`;
  the manifest lists the app as related, not preferred), with the page as fallback.
- **The App Store badge on `/i/`** on iPhone and iPad outside the store app (also an iPad that says
  it is a Mac, which `app.comebackgolf.com` sends to www): Safari's banner may be dismissed or
  missing.
- **Universal Links** for `/c/*` and `/i/*` in the `apple-app-site-association` of www
  (`webcredentials` unchanged).
- **`cloudflare/open-in-app-worker`**: `app.comebackgolf.com`, its own AASA; 302 to the App Store
  from iOS and to the page on www from anything else; CSP `default-src 'none'`, `noindex`, no
  observability.
- **Sharing inside the app** through its native sheet (`CompartirDelMovil`, app 1.3), also on
  Android, where the WebView has no `navigator.share`: with the image, or with the text and the
  link when there is none (never blocked); no answer within a minute is a failure.

### Changed

- The iOS check of the install notice is the shared `esDispositivoIOS`; the Android package and
  the related apps live in `utils/appDeLasTiendas`.

### Removed

- **«Elegir de la agenda»** in «Añadir por WhatsApp» (quick match) and «Invitar a alguien por
  WhatsApp» (tournament): the name is always typed and whom to send it to is chosen in WhatsApp.

## [2.107.1] - 2026-12-17

Fixes seen on an iPhone after 2.107.0 (#189). Needs API 2.91.1 for the course par fix in the image.

### Changed

- **«Compartir» in the header** of each scorecard and standings, next to the player's name or the
  title (icon and label; icon only where narrow), instead of at the bottom of an 18-hole card: quick
  match, stroke play, Ryder (on desktop, a row above the table), standings and own stats. Its
  notices no longer resize the header.
- The bottom App Store notice no longer shows on `/c/` and `/i/` on iPhone and iPad, where the page
  already offers the store; the web install prompt stays on Android and desktop.

### Fixed

- A 404 now asks the service worker for a newer version and waits for the reload (up to 15 s) with
  «Buscando la versión más reciente…», instead of «Esta página no existe» from a stale cached build
  (a new `/c/` link opened right after a release). It helps from this version on.

## [2.107.0] - 2026-12-17

Needs API 2.91.0, deployed right before this one. For the WhatsApp preview, the
`www.comebackgolf.com/c/*` route of the card Worker is added by hand in Cloudflare.

Sharing by WhatsApp (ADR-068 of the API): the public page `/c/:token` (#183), the «Compartir»
button and its sheet (#184), the fixes from the Kind test pass (#185) and signing in or creating an
account from the shared page (#186); expected login and device rejections off Sentry (#182).

### Added

- **«Compartir» by WhatsApp** (ADR-068 of the API): on the tournament standings (Ryder and stroke
  play), the round standings of a stroke play group, each Ryder match, each scorecard (Ryder, stroke
  play group, quick match, guests' too), the standings of a finished quick match and your own
  stats. Only where the API would accept it: not before it starts, not an unfinished quick match
  (nor a match play that doesn't count for Activity), not without holes already sent, not on the
  scratch tab nor with a category filter (the API keeps the overall one). In Ryder foursomes, one
  per pair.
- The share sheet: the theme travels in the link, so there is one share per theme, created when
  needed (the app's theme on opening; the other one, once, when chosen) with the language and time
  zone, and reused while the screen stays open. «Claro | Oscuro» shows the previous image until the
  new one arrives. «Enviar por WhatsApp» shares the chosen theme's in the same tap: on mobile, the
  system sheet with the PNG (text and link if files can't be shared); on desktop, WhatsApp Web
  without waiting for the image. If the sheet really fails, the link is shown to copy. «Copiar
  enlace» too. Notices for no network, the daily limit, too many at once, nothing to share yet,
  something that can't be shared and a scorecard the API won't share.
- **The page of what is shared by WhatsApp, `/c/:token`** (ADR-068 of the API). Public: the big
  logo, the shared image in the theme of whoever opens it, who shared it and what («Agustín te ha
  compartido una tarjeta»), and the App Store badge (Google Play once published). With a session
  and a screen that shows it, «Ver en Comeback Golf»; with a session and no such screen, «Ir a
  Comeback Golf». Inside the app, no stores. Gone or unknown: a generic page with the stores;
  without network or on another failure, its notice and «Reintentar». An image that does not load
  falls back to the other theme's, then to the site's generic one. `noindex` and no Referer.
- **«Iniciar sesión» and «Crear cuenta» on `/c/:token`** without a session (#186), also on a
  computer and on Android, where there is no store to offer: after the stores as secondary
  buttons, or «Iniciar sesión» as the main one with no store (Android today, or inside the store
  app). Both come back to the same `/c/:token` when done, registration and Google included (the
  return is kept like the invite link one, 30 minutes in the tab). While the session is unknown
  they don't show, and after three seconds they do.
- The card Worker also serves `/c/*`: preview bots get `GET /api/v1/shares/{ref}/card` (a
  32-character reference); people, the web with `noindex`; any failure or a slow API (over 3 s),
  the web.

### Fixed

- **The share sheet failing to load stays inside the button** (#185). Without network and without
  a service worker (first visit), tapping «Compartir» replaced the whole app with «No se ha podido
  cargar la aplicación». Now a stale chunk after a deploy reloads once, as the app boundary does,
  with «Actualizando…»; otherwise an inline notice under the button («Sin conexión…» or «No se ha
  podido abrir»), which clears when the network comes back or after six seconds, and tapping again
  retries. A real error of the sheet goes to Sentry as an error. The sheet chunk is loaded once
  for every button.
- Expected login and device rejections (401 and 423 on signing in, and on revoking a device) keep
  their status and cause, so they no longer reach Sentry as failures (#182).

### Changed

- The activity badge no longer pulls the whole Activity timeline into the startup JS (#183): from
  287,014 to 285,829 bytes gzip. The invite and share return only adds the share reference shape
  to startup, in its own module.

### Security

- The share reference is redacted towards Sentry in `/c/` (also `/C/`, `/%63/`, `/%43/`) and in
  `/api/v1/shares/…`, and Replay does not record on `/c/*`, as on `/i/*`.

## [2.106.0] - 2026-12-16

Needs API 2.90.0, deployed right before this one (the API drops `/claim` and `reserved_slots`).

Personal WhatsApp invite links (ADR-067 of the API): inviting from the quick match wizard in one tap
and personal invitations to tournaments (#177), the fixes from the Kind test pass (#178), and the
released slots read from the match data, with the new «Liberar» text (#179).

### Added

- **«Añadir por WhatsApp» in the quick match wizard, in one tap** (#177, #178). Opening it saves the
  match pending (`from_wizard`). It also prepares a slot with its tee, and its team in pairs formats
  (the selected one, or one with room). The slot's personal link is fetched before the tap.
  - «Añadir y enviar» opens WhatsApp in that same tap (share sheet on mobile, `wa.me` without a
    number on desktop, «Abrir WhatsApp» if the sheet fails) and confirms the slot with name, tee and
    team.
  - Each guest's row offers «Volver a enviar», or «Ya ha entrado» once the link is used. Their
    handicap comes from their profile.
  - With WhatsApp guests the step 1 settings are locked. «Cancelar» asks first and deletes the saved
    match with its slots and links.
  - Leaving the wizard without starting deletes it in the background (the API also deletes it after
    24 h). A start with no answer is neither deleted nor replaced; the wizard says «No sabemos si la
    partida llegó a empezar».
  - Not offered on a course without tees. The contact picker only fills the name (up to 100
    characters); the phone is never read or used.
- **Personal invite page `/i/:token`** (#177): «Ana te ha invitado a la partida en Abama», with the
  slot's tee shown fixed and joining with the token only. Used and already-in links show their state
  once, with no join button. The App Store banner meta is only set when the app id is known.
- **Personal invitations to tournaments** (#177, #178). «Invitar a alguien por WhatsApp» on the
  tournament page creates one from a name (or a contact) and offers «Enviar por WhatsApp» for each.
  - The organiser's invitations list offers it too, for pending personal invitations (creator only),
    on its own row.
  - An unverified email shows the verify notice with «reenviar» instead of an error.
- **«Enviar otro enlace» for released slots** (#177, #179), the only WhatsApp action left on the
  scoring screen. Slots someone claimed and that are free again (after «Liberar», «Quitar» or leaving
  before starting) come from the match data (`released`, `slot_id`), so they survive a reload and
  disappear when claimed again.
  - The new link is prepared only when the creator expands the panel (or right after releasing), with
    fresh state, and rotated if the live one was used.
  - Offline it is not requested and the row says so.
- **Repeating a quick match** (#177): who joined by WhatsApp with an account is copied as a
  registered player (as a friend, or left out with the usual non-friend notice). Unclaimed WhatsApp
  guests are left out with «vuelve a invitarle».
- Limit messages (#177, #178):
  - «Has preparado demasiadas invitaciones seguidas; espera un rato» (429).
  - The daily invite link limit has its own message and no retry.
  - The tournament invitation rate limit reads the same as when inviting by email.
- Spanish and English texts for all of the above.

### Changed

- The wizard's WhatsApp flow is an application service with one use case per step. The
  `participants/{pid}` endpoints live in one repository, and the `SLOT_NOT_CONFIRMED`-style start
  codes are shared constants (#177).
- Personal links are cached for 2 minutes, 3 requests at a time, in a repository decorator. Releasing
  a slot forgets only that slot's entry (#177, #178, #179).
- Failures in the background of the wizard go to Sentry as warnings, without names, phones or links
  (#177).
- «Liberar» confirmation: «Lo anotado se queda en el sitio de X, que vuelve a quedar libre» (and
  without the slot name, «en su sitio») (#179).
- Invitations list at 360 px: the WhatsApp action has its own row, so the name keeps its width (#178).

### Removed

- The reserved-slot flow of 2.105.0: «¿Eres Juan P.?», the «Huecos libres» bar and reserving slots
  from the scoring screen, the quick match group link and `/claim` (#177).
- Any use of the phone number: chats are always chosen in WhatsApp (#177).

### Fixed

- Fourball and Foursomes: preparing a WhatsApp slot sends its team (it gave 422). A full team cannot
  be chosen, except the one of the slot being prepared (#178).
- «Enviar otro enlace» uses the slot id, not the claimer's account id (it gave 404) (#178).
- «Reintentar» in the last place waits for the previous slot to be removed, and reserving never
  overlaps a removal or a match deletion in flight (#178).
- A 429 from `/invite-links` shows the «too many» message instead of a generic error (#178).
- The second person to tap «Entrar» sees «ya se ha usado» only once (#178).
- Wizard robustness (#177, #178):
  - Cancelling forgets the saved match only after the server deletes it, and a start in flight
    blocks deleting it.
  - Pending removals keep their own match, and saves or reservations without a clear answer are
    cleaned up.
  - A doubtful earlier start is reread before starting the saved one.
  - The cancel confirmation makes the wizard inert and returns the focus.

## [2.105.0] - 2026-12-14

Invite links by WhatsApp, web side (#166, #167), the web side of private tournaments (#168) and the
fixes from the two Kind test passes (#168, #169); the card Worker now points at the comebackgolf.com
API (#170). Needs API 2.89.0: deploy it right before this one.

### Added

- **Invite link page `/i/:token`** (#166): public, with an optional session. It shows the tournament
  or quick match, who invites, the date and the places left; «El organizador revisará tu entrada»
  when approval applies, and «¿Eres Juan P.?» to claim a reserved slot. Clear messages for every
  `INVITE_LINK_NOT_AVAILABLE` reason, 401/403/429 and invalid links; a missing gender or handicap is
  asked for on the page and the join retried; «Solicitud enviada» when approval is pending. Without a
  session it shows «Ana ha guardado sitio para Juan P.», the slot is always chosen explicitly and a
  removed player sees the closed state without buttons. «Sin conexión» when offline.
- **Sign-up and login return** (#166): the pending entry is kept in `sessionStorage` for 30 minutes
  and brings the person back to the link; joining always needs a tap, with no automatic join on a
  shared device.
- **Invite by WhatsApp from the tournament** (#167), creator only while it is open to the link:
  «Invitar por WhatsApp» (share sheet on mobile, `wa.me` on desktop, fallback button), «Copiar
  enlace» and «Sacar otro enlace» with confirmation; the link is requested when the page opens so
  the share sheet opens from the same tap on iOS. On private tournaments, an «Aprobar cada entrada»
  switch; turning it off shows how many entered and whether some are still pending.
- **Reserved WhatsApp slots in the quick match** (#167): in the wizard (the first name is enough, and
  the slot needs its tee like any player), a folded «Huecos libres» bar on the match, release a slot
  and assign a team. «Repetir partida» keeps unclaimed slots as slots. Claim and release are offered
  for 48 h (`slots_claimable_until`, falling back to `reopenUntil`) (#169).
- **Activity cards** `INVITE_LINK_JOINED`, `INVITE_LINK_SLOT_CLAIMED` and `INVITE_LINK_ENTRY_REQUESTED`,
  grouped by tournament and day (#167).
- **Card Cloudflare Worker** (`cloudflare/invite-card-worker/`, not deployed; steps in its README):
  link-preview robots get the API card and people get the web; any failure falls through to the
  origin (#166).
- **«Solicitud enviada» card for private tournaments** (#168): a pending request shows as a reduced
  card with «Retirar solicitud» (confirmation modal, re-read on races); reduced cards do not count in
  Home, Profile or pending actions.
- **Offline quick match scores keep their time** (#169): each queued score sends the time it was
  annotated (`annotated_at`, UTC, only when valid 2000-2100) on both sends and a fresh annotation
  renews it. `409 HOLE_ALREADY_SCORED`, or a 200 with a different score, drops the entry and shows a
  soft grouped «already scored» notice instead of an error.
- Spanish and English texts for all of the above.

### Changed

- **Private tournaments the API now hides (404)** (#168): translated «does not exist or you no longer
  have access» message, back to the list without leaving the 404 in history; one notice on the
  schedule; declining an invitation on a private ficha leaves without a false error; the leaderboard
  decides stroke play or Ryder from the public summary when the ficha is hidden. Full cards always
  open, as the API already decided.
- `INVITATION_SUPERSEDED` has its own message; «Games together» opens the ficha again (#168).
- Ids are encoded in every route (Activity and competitions), so ids with special characters work
  (#167, #168).
- Shorter reserved-slot hint in the quick match wizard, still mentioning the tee and the 48 h (#169).
- The tournament counter on Home is pinned to the stats from the API, also when they are zero (#169).

### Fixed

- A quick match repeated with an unclaimed slot, or a slot taken by a non-friend, brings it back as a
  slot, with no false «ya no es tu amigo» (#168).
- Joining the invite page closes only the sign-up notices and shows «verify your email» again when it
  applies; Google and Apple welcomes are tagged (#169).
- Invite links no longer appear after the slot-claiming window closes (#169).

### Security

- The invite token is scrubbed from Sentry events, breadcrumbs and spans, Replay stops while on `/i/`,
  the page is `noindex` and `X-Robots-Tag: noindex` is set on `/i/*`; the token never sits in a DOM
  attribute and the link text is blocked in Replay (#166, #167).

### Known follow-up

- The offline queue of a player released from a slot is only sent from the match screen, which they
  can no longer open.

## [2.104.0] - 2026-12-09

The App Store on the landing («Llévala en el bolsillo», #162) and in the install notice on iPhone and
iPad (#160), the new Google Play upload key in `assetlinks.json` (#157) and the December Dependabot
updates (#158). No API change: works with API 2.88.0.

### Added

- **«Llévala en el bolsillo» on the landing, right after the hero**: «App para iPhone», the title,
  one line on what the store app adds (notifications, the icon badge, the scorecard without signal),
  the App Store badge at 52 px and a picture of the Activity screen (the hero already shows the home
  screen on desktop); the text comes first, also for screen readers, and on desktop the phone moves
  to the left with CSS only. Without fade, as it is almost in view on entry. The hero keeps only
  «Empezar».
- **The official «Download on the App Store» badge on the landing**, in that block and again in the
  closing block, linking to the app's App Store page in a new tab
  (`noopener noreferrer`). Spanish or English badge by language; black on a light background and
  white on a dark one, by theme and by surface (the closing block inverts with the theme; like the
  logo, the CSS hides the other ink, and both load lazily so the hidden one is not downloaded).
  Served from our own domain (the CSP only allows our images), 40 px tall with its size set so the
  page does not jump. Shown on iPhone, iPad, desktop and the web added to the home screen; not on
  Android, also with «desktop site» (it cannot install it and Google Play is not public yet), nor in
  the store app.

### Changed

- **On iPhone and iPad the web points to the App Store instead of adding the web to the home
  screen**, since the store app has notifications and the icon badge: the landing no longer offers
  «Instalar» there, and the install notice at the bottom of every page now says «Descarga la app de
  Comeback Golf en el App Store» with the white badge (the notice is dark in both themes). It also
  shows in the web already added to the home screen (not in the store app), and it has its own
  dismissal: whoever dismissed the old notice sees this one once, and dismissing it hides it for
  30 days. Desktop Safari keeps its «Archivo → Añadir al Dock» guide, and Android and desktop Chrome
  their «Instalar» button.
- **Dependencies (December Dependabot updates, one grouped change)**: `@sentry/react` 11.16.0 → 11.22.0,
  `i18next` 27.2.5 → 27.2.10, `lucide-react` 1.78.0 → 1.86.0, `maplibre-gl` 6.19.0 → 6.20.0,
  `react-router` 8.5.2 → 8.5.3; for development `vite` 8.3.8 → 8.4.1, `@vitejs/plugin-react` 6.3.0 →
  6.3.1, `vitest` and `@vitest/coverage-v8` 5.1.1 → 5.1.2, `@playwright/test` 1.65.1 → 1.65.2,
  `@types/react` 19.3.0 → 19.3.3, `axe-core` 4.14.0 → 4.14.1, `eslint-config-prettier` 10.1.8 → 10.1.9
  and `postcss` 8.5.33 → 8.5.34. CI actions, pinned by SHA: `actions/setup-node` 7.1.0 → 7.2.0,
  `github/codeql-action/upload-sarif` 4.39.4 → 4.39.5 and `amannn/action-semantic-pull-request` 6.1.3 →
  6.1.4; the `nginx:alpine` image of the Dockerfile moves to its current digest. Startup JS grows
  990 bytes gzip (277.5 → 278.4 KB, 1.6 KB below the 280 KB budget), mostly Sentry.
  Transitively, `maplibre-gl` 6.20 brings `@maplibre/geojson-vt` 7 (major; it processes the hole-map
  GeoJSON layers — check the hole review map on a phone before the release) and `vite` 8.4 brings
  `rolldown` 1.3. The `vitest` range moves to `^5.1.2` to match `@vitest/coverage-v8`.

### Removed

- **The step-by-step guide to add the web to the home screen on iPhone and iPad** (FE #332, #335):
  the phone diagram, the Safari, iPad and other-browser routes (`iosInstallRoute`) and their texts.
  The guide stays only for desktop Safari; the install notice no longer downloads it on iOS.

### Fixed

- **`/.well-known/assetlinks.json` lists the new Google Play upload key** (`97:13:…:EA:3D`, accepted by
  Play since 5 Dec 2026) instead of the lost one, so app links (the Google and Apple sign-in returns)
  verify on builds signed with it and installed outside Play; Play-installed builds use Play's app
  signing key and were unaffected.

## [2.103.0] - 2026-12-09

Reopening a finished quick match (web #146). **Needs API 2.88.0** (ADR-065, API #147 and #150):
release the API first and this one right after.

### Added

- **«Reabrir partida» on the finished quick match**, only for its creator and only while the API
  says so (`can_reopen`: up to 7 days after the last finish and 3 times in total), in the «Anotar» tab
  where «Finalizar» was; not in «Mis partidas rápidas». Below it, «Puedes reabrirla hasta el {fecha}
  ({n} veces más)» in the device's local time. It hides if that date has already passed on the
  device (a screen left open, or painted offline). A confirmation explains that the match goes back
  in play, its results and achievements leave Activity until it is finished again and the other
  players are told; it can always be left (Cancel, Escape, tapping outside), also while reopening
  («Cerrar», and a failure then shows as a toast). On success the screen stays in «Anotar», editable,
  through the same path as finishing (`useCierreDePartidaRapida`); the «back to scoring» mark of
  6 hours is set again. Errors as plain messages: not the creator, window closed, limit reached,
  no connection (not queued); an already reopened match (double tap) just reloads.
- **Activity: «{creador} ha reabierto la partida en {campo}»** (`QUICK_MATCH_REOPENED`), with «Se
  reabrió para corregir la tarjeta» (it stays true once the match is finished again); without a
  course, «… ha reabierto vuestra partida rápida». Tapping it opens the match. Spanish and English.

### Changed

- A reopened match does not offer «Cancelar partida» (`can_cancel`); if the API still refuses a
  cancellation of a reopened match, the dialog says it must be finished instead. Without the field
  (an older API or a saved copy) cancelling works as before.

### Fixed

- After finishing, cancelling or reopening a quick match, the phone's saved copy takes the new state
  at once (keeping its card), so a cold start without coverage no longer paints the match as it was
  before when the reload did not arrive.

## [2.102.0] - 2026-12-08

Notifications primer on opening the store app (ADR-019) and a capped, clearer «Tu vuelta», now also
on your own tournament card. **No API change**: works with API 2.87.0, already in production.

### Added

- **The store apps ask for notifications on opening, after explaining them (ADR-019).** Signed in,
  with the plugin and the phone never asked, a screen «No te pierdas nada» lists what we notify
  (invitations and accepted entries, friend requests, tee times and match results, anything waiting for an
  answer) and that nothing arrives between 23:00 and 8:00. «Continuar» launches the system prompt,
  like «Activar» in Activity; «Ahora no», Escape or tapping outside hide it 30 days for that account
  on that phone, together with the Activity card (one shared «Ahora no»); if the phone closes its
  prompt without an answer, it waits 7 days. It waits on public, sign-in and single-use pages and in
  scoring, never covers another dialog, and goes away unanswered if it stops being needed (permission
  given in Settings, push switched off). It loads only when it shows.

- **«Tu vuelta» on your own tournament card**, for the round being viewed: Ryder singles (match play,
  capped at net double bogey per hole) and stroke play (Stableford capped, Medal uncapped), computed
  in the web from your own strokes (including holes still waiting in the offline queue) and your
  playing handicap, like quick matches. Not in Ryder fourball (the API sends the match differential
  as the playing handicap) nor foursomes.

### Changed

- **Clearer «Tu vuelta» under the quick-match classification**: one big number, the same as beside
  the score entry and in «Mis partidas rápidas» (your playing handicap with the match allowance), and
  only when it differs a smaller «Con tu hándicap entero: +N». The match-play reading by difference
  («(+1 en el partido)») is no longer shown.
- The Activity card, the Perfil switch and the new screen read the system permission again when any
  of them changes it, so all three agree in the same load.
- Cookie policy (8 Dec 2026): the 30-day «Ahora no» covers the card and the screen that offer
  notifications, and an unanswered phone prompt keeps the screen away 7 days.
- The 30-day «Ahora no» is also kept in memory for the load, so the card and the screen stay hidden
  even if the phone's storage fails. The screen's outcome leaves a Sentry breadcrumb without account
  data.

### Fixed

- The bottom bar no longer shows on a scoring screen whose address ends in `/` or is written in
  another case (the router opened scoring there, the bar check did not match): one shared rule.
- **«Tu vuelta» counts a written score above the raya as net double bogey** in Stableford and match
  play quick matches, like the raya itself (par 4, one stroke received, a written 9 is +2, not +4),
  beside the score entry, under the classification and in «Mis partidas rápidas» (which now takes the
  format from the match detail). Medal still counts every stroke. Gross strokes, points and the
  scorecard do not change.

## [2.101.0] - 2026-12-08

Push permission, the icon number and the account's language and time zone (ADR-018). **Needs API
2.87.0** (ADR-063 and ADR-064: push-token, badge, preferences, `language` at sign-up), deployed first;
the push part shows only inside a store app that ships the `AvisosDelMovil` plugin, and the API sends
nothing until its APNs/FCM variables are set in Render.

### Added

- **Notifications inside the store apps, on by default once the phone allows them.** While the phone
  has not been asked, a card in Activity asks «¿Te avisamos de invitaciones, horarios y resultados?»
  (Activar / Ahora no; «Ahora no» hides it 30 days for that account); if the phone refuses, it points
  to Settings. A switch in Perfil turns them off (or back on) for that account on this phone, and
  opens the phone settings when the system has them blocked. Tapping a notification opens its screen
  (only screens of this web). The app icon shows what is waiting for an account with notifications
  on, refreshed while the app is open, and is cleared when they are switched off or on signing out.
  Nothing of this appears in the browser or the installed web app.
- **The account remembers its language and time zone**, so notifications arrive in your language and
  not at night: on signing in the app switches to the account's language (or saves yours if it has
  none), changing the language while signed in saves it, the device's time zone is saved when it changes, and new
  accounts start with the language of the web.
- The privacy and cookie policies (ES/EN) explain the notification identifier, the language, the time
  zone and the keys kept on the device.

### Fixed

- **An organizer who is not an administrator never saw the enrollment requests of their own
  tournaments** in «Requiere tu atención».
- **«Pon tu hándicap» depended on a reminder saved on one phone**: now it shows whenever the account
  has no handicap, on any device. «Más tarde» hides it for 7 days for that account on that phone.
- **A Medal quick match showed «8 pts» in «Últimas partidas»** and its own result (net to par) nowhere:
  now the net result is the big figure and the Stableford points go next to the format.

## [2.100.1] - 2026-12-03

### Fixed

- **A quick double tap on «Iniciar sesión con Apple» could leave the page where it was and the button
  disabled for good** (mobile Safari and the installed PWA, 2.100.0; ADR-017). Now a tap while a trip to Apple
  or Google is starting does nothing, so there is a single navigation; and if the page is still visible
  and has not left 10 seconds after going to the provider, the button works again (also the profile's
  «Vincular» buttons, and Back to a cached page frees them). On a very slow connection (over 10 s) the
  button can come back before the page leaves.

## [2.100.0] - 2026-12-03

Sign in with Apple (ADR-016). **Ships together with API 2.86.0, the API first**: that API asks every
account to confirm before linking or unlinking Google or Apple, and this web brings the emailed code
for accounts without a password. The Apple button stays hidden until `VITE_APPLE_SERVICES_ID` is set
(it is saved in both Static Sites).

### Added

- **Sign in with Apple.** The button sits above Google on sign-in, sign-up and the app start screen,
  the same size, black on the light theme and white on the dark one. On the web, the PWA and the
  Android app it goes to Apple and back through the API (`/auth/apple/callback`, or
  `/auth/apple/app-callback` inside the Android app); the ticket and state leave the address bar
  first, and a state that isn't ours never reaches the API. Inside the iOS app it uses the native
  sheet (`EntrarConApple`) and sends its identity token too; without that plugin there is no Apple
  button there.
- **Apple in the profile**, above Google, to link and unlink it.
- **The emailed code for accounts without a password.** Linking or unlinking Google or Apple asks
  every account to confirm it is you: with the password, or without one with a 6-digit code sent to
  the account's email (send, resend after 60 s, remembered for 10 minutes; a code already spent asks
  for another; a confirmation stays valid for 5 minutes if the next step fails before reaching the
  API).
- **Your name, when Apple doesn't give it.** «Completa tu perfil» asks for first and last name, keeps
  what the account already has, and is not skipped from any other screen; it offers «Cerrar sesión»
  and «Eliminar mi cuenta» as a way out.

### Changed

- **Google can be unlinked without a password** when Apple is linked (the rule now is that another
  way in remains).
- **Privacy and Cookies** name Apple as a sign-in provider, what it gives us (the name only the first
  time, the email or Apple's relay address, its identifier), the encrypted token kept only to revoke
  access and for how long if Apple doesn't confirm, and that an Apple-only account is deleted when
  its Apple account is.
- **Texts no longer ask accounts without a password for a password**; an Apple relay address that
  isn't forwarding points to turning forwarding back on or to hola@comebackgolf.com.

### Fixed

- **Google's return explains a second Google account** on an account that already has one
  (`GOOGLE_ACCOUNT_LINKED_TO_ANOTHER_GOOGLE`), with a button to sign in with email.
- **Both sign-in return pages end in an error screen** on any failure instead of an endless loader.
- **The identity token and the emailed codes never reach Sentry** with a failed request.

## [2.99.3] - 2026-12-02

### Added

- **Files the store apps need to sign in with Google.** `/.well-known/assetlinks.json` lets Android
  verify the App Link of Google's return in the Play app (the Play signing keys and the upload
  key), and `/.well-known/apple-app-site-association` declares the iOS app under `webcredentials`,
  which its sign-in session needs to come back to the app (ADR-015). nginx serves the Apple file as
  JSON, and `docs/RENDER_SETUP.md` explains the header rule production needs and how to check both
  files with Apple's and Google's tools.

### Fixed

- **Saved logins are offered again.** The email of sign-in, sign-up and forgot-password is marked
  as the username, the sign-up names as given and family names, and the Edit Profile security form
  gets its current-password, email and new-password hints, so iOS and password managers pair the
  saved email with its password, offer it after signing out and update it after a change.

## [2.99.2] - 2026-12-02

### Fixed

- **The tournaments empty state is centred.** The title is centred like the text below it, and
  the «Crear tu primera competición» button is text only: with Android's large font the «+» was
  left alone at the top left of a two-line label.
- **Surnames no longer split on the profile.** The name is 24 px on mobile (30 px from `sm` up):
  at 30 px with Android's large font a surname like «Domínguez» broke as «Domíngue|z».

## [2.99.1] - 2026-12-02

### Fixed

- **Android's large system font no longer breaks the app.** Inside the Android app the WebView
  follows the phone's font size; with it large (130–145 %), text overflowed or pushed the page
  sideways. Now nothing scrolls sideways on any screen at 360 px with the font at 145 %: the
  tournament filters drop to 11 px on mobile and wrap as a last resort, names and labels break
  between words (hyphenating where needed), the profile stats cards stack, and the settings
  rows, the competition detail, the friends tabs, the Google row of «Editar perfil», the
  tournament cards and the legal pages wrap instead of overflowing. The empty-state button now
  reads «Crear tu primera competición».
- **Scrolled text no longer shows through the Android bars.** Inside the Android app, two fixed
  strips in the page background cover the status bar and the navigation bar; banners that paint
  their own safe area keep their colour at rest.
- **Public pages with a session show the app header**, without «Registrarse» and «Entrar»; the
  session is checked once per page load and a late answer can never bring back a previous
  account. Without a session, the mobile header shows the logotype on one line and moves
  «Registrarse» and «Entrar» into the ☰ menu, which now reports whether it is open and closes
  with Escape. The landing keeps a single logo with or without a session.

## [2.99.0] - 2026-12-02

### Added

- **Eliminar mi cuenta desde la app** (con el backend): nueva página pública `/delete-account`, la
  dirección que pide Google Play. Explica qué pasa: la cuenta se elimina al momento (se borran
  los datos personales y lo jugado con los demás queda a nombre de «Jugador eliminado»), salvo
  mientras esté en una competición o una partida que no ha terminado, también con una solicitud
  o una invitación pendiente. Sin sesión ofrece entrar (y vuelve a la página) o escribir a
  hola@comebackgolf.com; con sesión pide la contraseña o, en una cuenta solo de Google, un código de
  6 números por correo (reenvío a los 60 s). Si algo la retiene, un aviso lo dice y enlaza cada
  competición y partida con su papel (organizador, capitán, inscrito, solicitud pendiente…; la
  partida, con su día en la hora de quien mira). Al terminar dice que se eliminó solo si la API
  lo confirma, deja el dispositivo limpio en ese momento y «Ir al inicio» sale. Se llega desde el
  perfil: una fila en rojo en el móvil y un enlace discreto en el escritorio.
- **Panel de administración con cuentas eliminadas**: «Eliminar cuenta» anonimiza; la fila se
  queda con «Cuenta eliminada», sin su nombre ni su correo, y con editar, reactivar y gestionar
  apagados (y su motivo para el lector de pantalla). Si algo la retiene, la ventana lo lista y
  ofrece desactivarla; una cuenta ya eliminada tiene su propio aviso.
- **Denunciar a un jugador desde su perfil**: «Denunciar», discreto y al final del perfil de otro
  jugador (nunca en el propio), abre una ventana con cinco motivos y un texto opcional de hasta 500
  caracteres. Al enviarla, «Gracias. Revisaremos tu denuncia.»; con demasiadas en el día, lo dice
  dentro de la ventana. Al denunciado no se le avisa.
- **Textos legales del 2 de diciembre**: la Privacidad (apartados 3, 5, 9 y 10) y los Términos
  (apartados 4 y 8) explican cómo eliminar la cuenta desde la app, qué se borra y qué queda a
  nombre de «Jugador eliminado», cuándo no se puede eliminar, que el correo sigue de
  alternativa, que la ubicación también se da y se retira en la app y que cualquier jugador se
  puede denunciar desde su perfil.

### Fixed

- **En la app de Android, las barras del sistema siguen el tema** (con ComebackGolfApp): al aplicar
  el tema, la web se lo dice al plugin `BarrasDelSistema` de la app, que pinta las franjas de la
  barra de estado y la de navegación y el color de sus iconos. En oscuro salían dos franjas claras.
- **Nada queda bajo la barra de estado en la app de Android**, que con un WebView 140 o posterior va
  de borde a borde: entrar, registrarse y restablecer la contraseña, aceptar los términos, completar
  el perfil, las ventanas largas, la barra de carga, los avisos de «sin conexión» y de términos
  pendientes (con un aviso arriba, la cabecera no repite la zona) y la revisión de hoyos reservan
  la zona segura de arriba, y las ventanas con altura máxima la descuentan. En el iPhone instalado
  esa zona vale 0: allí no cambia nada.

## [2.98.1] - 2026-12-01

Solo textos legales: sin cambios de pantalla ni de comportamiento.

### Fixed

- **La Política de Privacidad y el Aviso legal dicen todos los momentos en que se consulta la
  RFEG**: también al registrarse, al entrar si el hándicap no se ha actualizado ese día y cuando el
  organizador genera los partidos de una sesión, que el código ya hacía y los textos no nombraban.
  Términos sin cambios: no hay que aceptarlos otra vez.

## [2.98.0] - 2026-12-01

La web, preparada para la app de Android de las tiendas: la reconoce, tiene una portada propia
para las apps y deja entrar con Google desde dentro. Va con el backend 2.84.0, ya publicado: el
inicio con Google de la app depende de él. En el navegador casi nada cambia.

### Added

- **Portada de las apps** (#108, #110): quien abre la app de las tiendas o la web instalada en el
  móvil sin sesión ve una portada propia en `/start`: el nombre, «Golf entre amigos» y tres
  botones (crear cuenta, entrar con correo y Google), con el sello grande de fondo pasando por
  detrás de los botones, en los colores de cada tema. Lleva los textos legales, que las tiendas
  piden alcanzables sin sesión.
- **Entrar con Google desde la app de Android** (#109, ADR-014): Google no deja iniciar sesión
  dentro de una app, así que allí pide el código con una dirección de vuelta propia,
  `/auth/google/app-callback`, que solo reclama la app, y se lo dice al backend (`from_app`). Si
  esa vuelta acaba en el navegador, ofrece «Volver a la app» en vez de un error. En el navegador
  nada cambia.

### Changed

- **Dentro de las apps, el inicio es siempre su portada** (#110): cerrar sesión, «Volver» y el
  logo de las pantallas de entrar y registrarse, el logo de Privacidad o Términos, verificar el
  correo o la página no encontrada llevan a `/start`. La portada web solo se abre desde «Qué es
  Comeback Golf», y se puede recorrer, volver atrás y recargar sin salir de ella; con la sesión
  abierta lleva al panel. En el navegador, todo como estaba.

### Fixed

- **La app de las tiendas se reconoce como app instalada** (#107): su WebView no contesta como la
  web instalada, así que `/start` la mandaba a la portada web, con su botón «Instalar». Ahora la
  reconoce por su marca y no ofrece instalarla.
- **Entrar cabe en el iPhone sin desplazar** (#110): en el móvil, las pantallas de entrar y
  registrarse van pegadas arriba y con menos aire, y dejan libre la barra de inicio.
- **El botón de Google y «Vincular Google» vuelven a servir** si se sale a Google y se vuelve sin
  entrar (#109). Dentro de la app la página no se va y se quedaban desactivados hasta recargar;
  con contraseña, la ventana se quedaba en «Comprobando…».

### Security

- **`cross-spawn` y `glob` parcheados** (#109): dos avisos de `npm audit` en herramientas de
  desarrollo; nada de lo que llega a los usuarios.

## [2.97.0] - 2026-11-30

Arreglos de la auditoría v2 (línea base del 29 nov) y de la batería del Kind: errores que se ven
donde toca en el móvil, restablecer la contraseña con su historial y textos en el idioma de la
app. Va con el backend 2.83.0, que se despliega antes: los mensajes nuevos dependen de él.

### Fixed

- **Los errores al invitar, dentro de la ventana** (#98): con la ventana de invitar abierta, por
  qué no se pudo enviar (el tope de correos de hoy, el freno por hora, ya invitado, lista de
  espera...) sale en rojo justo encima del botón de enviar (desde Amigos, arriba de la lista); un
  enlace en el mensaje, bajo el mensaje. El aviso de abajo tapaba el botón en el móvil. Lo que
  cierra la ventana (llena, equipos formados, plazo pasado), volver a invitar desde la lista y lo
  que responde con la ventana ya cerrada siguen como aviso. Se borra al corregir, cambiar de
  pestaña, volver a enviar o cerrar.
- **Restablecer con una contraseña ya usada** (#98, #99) lo dice con su frase y en el idioma de
  la app (el backend 2.83.0 ya lo rechaza también ahí), bajo el campo de la nueva contraseña,
  como los demás errores de contraseña que devuelve el backend: el aviso flotante tapaba el campo
  de repetir en el móvil. Al tercer intento, «Enlace bloqueado» explica por qué (3 contraseñas ya
  usadas) y manda a pedir otro (`RESET_LINK_LOCKED`). Un enlace que ya no vale va a su pantalla
  sin el aviso flotante que repetía lo mismo, y el lector de pantalla anuncia el cambio.
- **Una sola frase para «contraseña ya usada»** (#98): el perfil y restablecer dicen lo mismo.
- **El indicador de fuerza de la contraseña, en el idioma de la app** (#104, restablecer): sus
  consejos salían siempre en inglés («Excellent!», «Need 3 more characters») y sus niveles
  siempre en español («Muy fuerte»).
- **Tope de correos de invitación** (#97): el error `INVITATION_EMAIL_DAILY_LIMIT` del backend
  2.83.0 tiene su propio mensaje, en español e inglés.
- **Ficha de la competición**: los encabezados ya no saltan de h1 a h3 (lo encontró axe, #93). Sin
  cambio visual.

### Security

- **Sentry sin el id de la cuenta ni el navegador en las sesiones** (#97): la política de
  privacidad solo habla de errores. Se sigue midiendo el porcentaje de sesiones sin fallos.
- **`qs` parcheado** (V-18, #97): dos alertas de Dependabot, solo en herramientas de desarrollo.

### Changed

- **Portada más rápida** (V-11, #97): la textura de fondo pasa de un JPEG de 489 KB a un WebP de
  88 KB.
- **Pruebas**: comprobación de accesibilidad con axe en seis pantallas y prueba de mutación
  semanal, sin bloquear (#93, #94, #95, #96).

## [2.96.2] - 2026-11-28

Mantenimiento: dependencias al día, dos huecos pequeños del control de acceso y limpieza tras el
renombrado. Para el usuario no cambia nada. Va con el backend 2.82.2.

### Fixed

- **Control de acceso** (#90, cierra #87): la copia del usuario que se guarda en el dispositivo
  se lee sin ningún privilegio (`is_admin`, `isAdmin` y `roles`; antes solo `is_admin`), e
  Invitaciones y la anotación en grupo deciden quién gestiona con la regla común
  (`puedeGestionarLaCompeticion`). El backend ya autorizaba cada petición: no había forma de
  saltárselo.

### Changed

- **Dependencias** (#84, #6, #1, #2, #3): i18next 27.2.5 y lucide-react 1.78.0; en desarrollo y
  CI, jest-dom 8, dependency-cruiser 18.9, TruffleHog 3.100.1 y dos acciones de GitHub.
- **ESLint**: `no-useless-assignment` activa ya en ESLint 9 (#86), con siete asignaciones
  muertas quitadas; ESLint 10 espera a que lo admita `eslint-plugin-react` (#85).
- **Limpieza tras el renombrado** (#88, #89): el contacto de la licencia pasa a
  hola@comebackgolf.com; ADR-013 (control de acceso) sustituye al ADR-009, que describía un
  store de Zustand que nunca existió; se borran la auditoría de julio de 2026, el primer
  resumen de Sentry y la presentación.

## [2.96.1] - 2026-11-28

**Primera release desde el repositorio nuevo `agustinEDev/ComebackGolfWeb`.** Sin cambios en
la aplicación: recupera los ficheros de la marca que se habían quedado fuera y renueva la
documentación. Va con el backend 2.82.1, que tampoco cambia nada.

### Fixed

- **Los seis SVG de la marca** (`public/brand/{wordmark,wordmark-linea,stamp}-{deep,acid}.svg`)
  vuelven al repositorio (#79). El `.gitignore` ignoraba `brand/` a cualquier profundidad y no
  entraron en el commit inicial del repo nuevo; la app los usa en `index.html`, `index.css` y
  `BrandMark.jsx`. Ahora solo se ignora la carpeta `brand/` de la raíz (`/brand/`).

### Changed

- **Documentación renovada** (#80): README rehecho con el logo, capturas de la app y un diagrama
  de la arquitectura; SETUP, tests de integración, despliegue en Render, protección de ramas,
  workflows, cabeceras de seguridad, Sentry, auditoría, presentación y ROADMAP al día con el
  nombre y los repos nuevos.

## [2.96.0] - 2026-11-27

**Lo básico para los buscadores y el código sin la marca vieja** (#1288-#1291). Al cargar,
una pasada única pasa a las claves nuevas la cola de golpes, los golpes perdidos y el cierre
de sesión pendiente, y borra lo demás que guardaba la versión anterior: se pierden cachés
(el último panel, las últimas listas), que se rehacen con la primera conexión. Va con el
backend 2.82.0. Probada en el Kind recreado con los nombres nuevos: la pasada única, las claves
nuevas con sesión y un barrido de pantallas sin errores.

### Added

- **Lo básico para los buscadores**: `robots.txt` y `sitemap.xml` en el build, la canónica de
  cada página pública apuntando a www.comebackgolf.com (los dos dominios sirven la misma
  aplicación) y una imagen para compartir enlaces (WhatsApp, Instagram…) con el logo. El
  título y la descripción pasan al español: «Comeback Golf: torneos de golf en formato Ryder».
  El robots.txt deja entrar a buscadores y asistentes en las páginas públicas y bloquea las
  pantallas de la aplicación y los enlaces compartidos de clasificaciones y partidas; una
  pantalla nueva queda bloqueada sola. El dominio sale de una sola constante (`utils/sitio.js`).

### Changed

- **El código ya no nombra la marca vieja** (renombrado a Comeback Golf; FE #1289, #1290 y esta
  PR). Las referencias a issues pasan a «BE #N» / «FE #N» (los números anteriores a los repos
  nuevos son de los archivados). Las claves del dispositivo pasan de `rydercup-*` a
  `comebackgolf-*`: al cargar, una pasada única rescata la cola de golpes, los golpes perdidos
  y el cierre de sesión pendiente, y borra lo demás. El dominio viejo vive en una constante
  (`DOMINIO_ANTIGUO`). La release de Sentry pasa a `comebackgolf-web@<versión>`. Un test impide
  que la marca vieja vuelva; se queda el modo de juego Ryder.

## Earlier versions

The history up to this version lives in the archived repository `agustinEDev/RyderCupWeb`.
