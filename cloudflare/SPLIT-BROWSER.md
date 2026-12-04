# Dedicated browser Worker

The main Chroma Worker keeps the existing D1 database, account sessions and static assets. The separate `chroma-backend` Worker serves only browser routes and the authenticated Wisp upgrade. It uses a service binding named `CHROMA_AUTH`, targeting `chroma-staging` with the named `BrowserService` entrypoint. Static browser files are served through that same private service; the backend has no D1 binding or shared secret.

Deploy the main Worker from this branch first, leaving `CHROMA_BROWSER_BACKEND` false. Then deploy the backend entrypoint and its relative imports as ES modules, with nodejs_compat and the named service binding. Verify the backend health endpoint, browser shell, rejection of invalid tickets and account API isolation. Only then set `CHROMA_BROWSER_BACKEND=true` in the main build environment and rebuild the main Worker. This preserves the existing site and enables an explicit rollback.

The Worker uses the existing bounded Wisp transport, with platform TCP restrictions intact. Splitting Workers does not remove Cloudflare's restrictions on outbound TCP to its own IP ranges. A real signed-in HTTPS browsing test is necessary before calling the migration complete.

## Public HTTPS transport

Scramjet 2.1 now uses a bounded native HTTPS transport for anonymous GET/HEAD requests on the dedicated backend. Wisp remains the transport for credentials, uploads, WebSockets, non-HTTPS and custom headers. Each native request checks the live account session using the private service binding, consumes a separate 256-request allowance per ten-minute ticket, validates public DNS and uses manual redirects. The backend never forwards the Chroma ticket or cookies to a destination. Responses are streamed with an 8 MiB cap. No private network bindings are configured. DNS checking is defense in depth; native fetch uses the platform's public resolver and is not an IP-pinned socket. Origin encoding/header limitations may cause fallback to Wisp. This is not universal website compatibility.

Native HTTPS additionally supports destination-scoped cookies and bounded POST forms (URL-encoded, plain text, JSON; 256 KiB body). Cross-origin redirects are never followed by the backend, upstream requests are not cached, and POST is never retried automatically through Wisp. Authorization/custom headers, large or unsupported uploads and WebSockets remain outside this path. Site access controls and anti-bot challenges are not modified.
