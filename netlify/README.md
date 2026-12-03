# Chroma browser staging on Netlify

This branch separates the isolated browser runtime from the existing Chroma app.
No account data, cookies, database credentials or app APIs are served by Netlify.

## Deploy the browser
1. Link the existing Netlify project `chroma-browser-staging` to
   `entityfrozen/lightning-rebirth-dev`, using production branch `chroma-netlify`.
   Leave the base directory at the repository root. The committed Netlify config
   selects Node 24, the build command, publish directory, and small single instance.
2. Enable Netlify Server Early Access if required. Use an ordinary Git deploy;
   the static-only Functions configuration is not sufficient.
3. Verify `/api/health` and both browser shell paths. The transport intentionally
   rejects connections until the shared secret is set and the Cloudflare bridge
   is enabled. Keep the staging project's existing visitor restrictions during testing.

## Connect to Chroma (only after staging verification)
- Make a fresh cryptographically random 32-byte base64url secret locally.
  Set `CHROMA_BROWSER_BRIDGE_SECRET` in both platforms' secret managers
  (Netlify production runtime/Functions scope, Cloudflare Worker secret).
  Never put the secret in Git, frontend JS, build output, or a chat message.
- Deploy the matching Cloudflare changes from this branch to a **staging**
  Worker first, with its existing D1 bindings. The current code uses the known
  Chroma staging application origin, not a new origin. Do not point production
  traffic at it until verified.
- Set `CHROMA_BROWSER_NETLIFY=true` in the Worker runtime only when ready;
  without this flag the existing Worker browser origin remains the default.
- Redeploy after changing runtime configuration. Netlify consumes the same
  database-backed, expiring, session-bound ticket through the authenticated
  bridge. It never receives a database token or account record.
- Check authenticated browsing, rejected/expired tickets, inactive accounts,
  private-network blocking, service-worker scope, and TLS against a permitted
  test site. Verify browser behavior from an actual signed-in session.
  The isolated runtime uses exact parent-origin checks and does not support
  arbitrary nested embedding in this staging configuration.

## Limits and rollback
Netlify uses the official MercuryWorkshop Wisp v1/v2 library (pinned to 0.5.4), behind Chroma's existing ticket verification and DNS policy. The Worker fallback retains its own transport. IPv4 public DNS only; private/reserved addresses and all ports except 80/443
are rejected. Existing Wisp session limits remain in place, plus a 20-WebSocket
instance cap. Netlify Server Early Access imposes connection and idle limits.
This is an unverified migration candidate, not a live cutover. To revert the
browser selection, unset `CHROMA_BROWSER_NETLIFY` and redeploy the Worker.
The original `chroma-cloudflare` branch is unchanged.

## Scramjet 2.1 reference setup
The v2 shell follows the upstream v2.1.0 bootstrap and demo: classic service
worker with updateViaCache disabled, reference controller, controller.wait(),
createFrame() and the official URL watcher. Core and controller are pinned to
2.1.0 and 0.1.0; transports match the release catalog (Libcurl 2.0.6, Epoxy
3.0.2). Epoxy is the default after Libcurl reported SSL error 35. An explicit
retry uses Libcurl instead. Legacy engines stay separate. Build-time assets
are local and pinned. Chroma's authentication and network policy remain in force.
Reference: https://github.com/MercuryWorkshop/scramjet/tree/v2.1.0

When the Netlify flag is true, a missing or malformed bridge secret now blocks
browser session allocation with an explicit error instead of falling back to
the Worker. `/api/health` reports `browserHost: unavailable` in that case.
A valid-looking secret alone does not prove the two platforms share a value;
use the Netlify `/api/diagnostics` bridge verdict to verify that separately.
