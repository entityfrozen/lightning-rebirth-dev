# Dedicated browser Worker

The main Chroma Worker keeps the existing D1 database, account sessions and static assets. The separate `chroma-backend` Worker serves only browser routes and the authenticated Wisp upgrade. It uses a service binding named `CHROMA_AUTH`, targeting `chroma-staging` with the named `BrowserService` entrypoint. Static browser files are served through that same private service; the backend has no D1 binding or shared secret.

Deploy the main Worker from this branch first, leaving `CHROMA_BROWSER_BACKEND` false. Then deploy the backend entrypoint and its relative imports as ES modules, with nodejs_compat and the named service binding. Verify the backend health endpoint, browser shell, rejection of invalid tickets and account API isolation. Only then set `CHROMA_BROWSER_BACKEND=true` in the main build environment and rebuild the main Worker. This preserves the existing site and enables an explicit rollback.

The Worker uses the existing bounded Wisp transport, with platform TCP restrictions intact. Splitting Workers does not remove Cloudflare's restrictions on outbound TCP to its own IP ranges. A real signed-in HTTPS browsing test is necessary before calling the migration complete.
