# Sentry on Render

Production is a **Render Static Site**. Vite reads the `VITE_*` variables **when it builds**, so they live in
the Static Site's **Environment** tab and a change only takes effect after a new deploy. The production
domains are served by two Static Sites (one per domain), and both need the same Sentry variables.

## Variables the code reads

| Variable | Production value | If not set |
|---|---|---|
| `VITE_SENTRY_DSN` | The DSN of the frontend project (Sentry → Settings → Projects → Client Keys) | Sentry is not started |
| `VITE_SENTRY_ENVIRONMENT` | `production` | `development` |
| `VITE_SENTRY_DEBUG` | `false` | `false` (only the exact string `true` turns it on) |
| `VITE_SENTRY_TRACES_SAMPLE_RATE` | `0.1` | `1.0` |
| `VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE` | Leave it unset | `0`: no random sessions are recorded |
| `VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE` | `1.0` | `1.0`: every session with an error is recorded |

The defaults live in [`src/utils/sentrySampleRates.js`](../src/utils/sentrySampleRates.js); the rest of the
configuration in [`src/sentry.ts`](../src/sentry.ts) and the minimal start-up in `src/main.jsx`. The release
name comes from the version in `package.json`.

`.env.example` also lists `VITE_SENTRY_PROFILES_SAMPLE_RATE`, `VITE_SENTRY_AUTO_SESSION_TRACKING` and
`VITE_SENTRY_ATTACH_STACKTRACE`, but no code reads them today.

## Privacy

Replays mask **all text** and block **all media** in every environment, request and response bodies and
headers are never recorded (`networkDetailAllowUrls` is empty), and tokens are scrubbed from URLs, events and
recordings ([`src/utils/sentryScrubbing.js`](../src/utils/sentryScrubbing.js)). Raising the replay rates
records more sessions, not more content.

## Changing a value

1. [Render Dashboard](https://dashboard.render.com/) → the Static Site → **Environment**.
2. Change the variable (in both Static Sites).
3. **Manual Deploy** → **Deploy latest commit**: without a new build, nothing changes.

If a temporary debugging session needs more traces or recorded sessions, put the value back afterwards: the
Sentry quota is shared by all events.

## Checking that it works

- Sentry → the frontend project → **Releases**: the new version shows up once users load it.
- Sentry → **Issues**: new errors arrive tagged with `environment:production` and the release.
- The production build strips `console.*` calls, so the browser console says nothing about Sentry.

## Troubleshooting

**No events at all.** Check that `VITE_SENTRY_DSN` is set in that Static Site and that a deploy ran after
setting it. The CSP must allow the Sentry ingest host in `connect-src` (see
[SECURITY_HEADERS.md](SECURITY_HEADERS.md)).

**The variable changed but the behaviour did not.** It is read at build time: deploy again. Returning users
may keep the previous version until the service worker updates.

## Sign in with Apple

| Variable | Production value | If not set |
|---|---|---|
| `VITE_APPLE_SERVICES_ID` | `com.comebackgolf.signin` (the Services ID of the Apple portal) | No Apple button anywhere |

Set it in **both** Static Sites and deploy. Each site sends Apple back to its own API
(`VITE_API_BASE_URL` + `/api/v1/auth/apple/callback`, and `/apple/app-callback` for the Android app), so both
API hosts have to be Return URLs of that Services ID, and the API needs its `APPLE_*` variables (API ADR-060):
without them every Apple route answers 404 and the button fails with a generic error. See ADR-016.

Inside the iOS app the button needs only the native plugin, not this variable (the sheet uses the bundle id).

**Apple's Private Email Relay.** People who hide their email get an `@privaterelay.appleid.com` address, and
Apple only forwards mail from registered senders. Registered on 2 Dec 2026 (Apple Developer → Certificates,
Identifiers & Profiles → Services → Sign in with Apple for Email Communication): the domains
`comebackgolf.com` and `send.comebackgolf.com`, and the addresses `noreply@comebackgolf.com` and
`hola@comebackgolf.com`. Brevo's own sending domains are **not** registered, so the emails Brevo sends as the
last fallback may not reach relay addresses. A new sending domain or address has to be added there too.

## Files for the store apps (`/.well-known/`)

`public/.well-known/` holds two files that the store apps depend on, guarded by
`.github/scripts/test_endurecimiento.py`:

- `assetlinks.json` — Android verifies the App Link of Google's return
  (`/auth/google/app-callback`) against it. Its extension gives it the right type.
- `apple-app-site-association` — iOS needs it (`webcredentials`) for the Google sign-in session to
  return to the app, and (`applinks`, app 1.3) to open `/c/*` and `/i/*` in the app (ADR-020). It has **no extension**, so each Static Site that serves `www.comebackgolf.com`
  needs a header rule: **Settings → Headers → Add rule**, path
  `/.well-known/apple-app-site-association`, name `Content-Type`, value `application/json`. The Kind
  gets the same from `nginx.conf`.

Check both after a deploy (no redirect, JSON):

```bash
curl -sI https://www.comebackgolf.com/.well-known/assetlinks.json | grep -i content-type
curl -sI https://www.comebackgolf.com/.well-known/apple-app-site-association | grep -i content-type
```

Apple and Google fetch these files from their own servers, through Cloudflare: make sure no bot or country
rule challenges `/.well-known/*`, and check with their own tools, not only from your machine:

```bash
curl -s https://app-site-association.cdn-apple.com/a/v1/www.comebackgolf.com   # what Apple's CDN holds
adb shell pm get-app-links com.comebackgolf.app                                 # Android: «verified»
```

Once both files are live, add them to `.github/scripts/cabeceras_de_produccion.json` with the exact
`content-type` production returns, so the daily check keeps watching them (not before: it would fail every
day until the release).

## References

- [Render: environment variables](https://render.com/docs/environment-variables)
- [Sentry for React](https://docs.sentry.io/platforms/javascript/guides/react/)
- [Sentry sampling](https://docs.sentry.io/platforms/javascript/configuration/sampling/)
