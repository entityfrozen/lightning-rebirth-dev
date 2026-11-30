# Browser runtime

Chroma serves Scramjet 2.1.0 / Controller 0.1.0 using the same Cloudflare Worker. The authenticated app issues a short-lived, limited-use browser ticket; the controller runs on the deployed version URL, not the app origin. Only configured public HTTPS pages and assets can be requested, and no upstream cookies or credentials are forwarded. The read-only transport does not implement WebSockets, login, media streaming or arbitrary destinations. Direct navigation and official YouTube embeds remain available. The version metadata binding supplies the origin automatically; version URLs must be enabled.

Build and deploy with the existing Cloudflare commands. Check the actual browser page after deploying, not just the build logs. Scramjet and its controller are AGPL-3.0-only; review upstream source-distribution obligations before public distribution: https://github.com/MercuryWorkshop/scramjet/tree/v2.1.0.

The client follows the tagged 2.1.0 demo startup sequence: register the worker, wait for readiness or controller change, prefer the controlling worker, construct Controller, await wait(), and navigate with Frame.go(). The controller owns install/activate and service-worker revival. The transport remains Chroma's authenticated read-only adapter, not the upstream demo's unrestricted transport. Reference: https://github.com/MercuryWorkshop/scramjet/blob/v2.1.0/packages/demo/src/index.tsx.

## Transport contract

The adapter returns the controller's status, statusText, raw header pairs and transferable ArrayBuffer. It checks relay metadata, limits response size, cancels outstanding requests on page exit, and tracks aggregate request count, failures, bytes and elapsed milliseconds in memory. It does not log URLs, cookies or tickets. Only existing authorized read-only destinations remain enabled; unsupported WebSocket and write requests fail closed. Run `node --test tests/scramjet-transport.test.js tests/browser-lab.test.js` for regression coverage.

## Activation race

`navigator.serviceWorker.ready` can resolve while the active worker is still activating. Wait for `statechange`, `updatefound`, or `controllerchange` until an activated worker exists before constructing the upstream Controller. Regression coverage: `node --test tests/scramjet-activation.test.js`. See https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/active.

## Dependency verification

The official [existing-app wiki](https://github.com/MercuryWorkshop/scramjet/wiki/Install-into-an-existing-app) distinguishes the core, controller, network transport, Wisp server and optional utility plugins. Chroma uses the published core and controller with its existing authenticated HTTP adapter. Wisp, libcurl, Epoxy and optional utils are not required for this adapter and are not wired into the production runtime. Source-build tools (Rust, wasm-bindgen and wasm-opt) are unnecessary when using published prebuilt WASM. Run `npm install` and `node scripts/assemble-scramjet.js` in a registry-connected build environment. The assembler now verifies installed versions and their direct runtime dependencies, checks all five runtime files including the WASM magic/version bytes, and verifies SHA-256 after copying. The repository currently has no committed npm lockfile; generate and review one after a successful clean install before switching CI to npm ci.

## Upstream dependency inventory

The development manifest pins the reference transport and utility packages from the upstream v2.1.0 workspace catalog: libcurl 2.0.6, Epoxy 3.0.2, Wisp 0.4.1, proxy-transports 1.0.2 and utils 0.0.3. These are available for development and compatibility checks after a successful npm install. They are not served or connected to the production browser. Run `npm run check:scramjet-deps` after installation. The existing Cloudflare transport continues to enforce its authenticated, read-only destination policy. A Wisp endpoint is not provisioned by merely adding these dependencies.

## Wisp compatibility and deployment review

The reference Cloudflare implementation is [wisp-server-workers](https://github.com/MercuryWorkshop/wisp-server-workers). Its README explicitly limits intended use to small API clients; it is not a browser-scale production backend. In its current `src/lib.rs`, the blocked-host branch closes the stream but does not skip the subsequent socket creation; invalid or absent regex configuration also falls back to no host check. Do not deploy it unchanged. A raw Wisp TCP stream cannot enforce Chroma's existing HTTP path/method and credential rules inside TLS. Before a separately authorized network benchmark, use an isolated test origin, deny-by-default destination policy, connection and byte budgets, and verify denial occurs before socket creation. The development packages can be checked without making network connections using `npm run check:wisp-compat`. Production continues to use the existing authenticated HTTP adapter; this check does not enable Wisp.

## Local Wisp integration fixture

Run `npm run test:wisp-local` with Node 24 after installing dependencies. This starts the official Wisp server on an ephemeral loopback port and a separate local HTTP fixture. It checks a real Wisp v1 handshake, TCP stream response, and rejection of a non-fixture port. The listener is never exposed publicly, the only permitted destination is the fixture's exact loopback IP and ephemeral port, and all sockets are closed after the check. This is not a production browser transport and does not change Chroma's public routing.

The Cloudflare build now runs the offline package preflight and the loopback Wisp protocol smoke test before publishing. A failing check blocks the new deployment, preserving the previously deployed runtime. This test does not enable a public TCP relay or change the production transport.

Wisp 0.4.1 counts pending streams before applying the total limit and its per-host limiter iterates an object rather than its values. The loopback fixture therefore tests the denied port first, then opens the sole permitted destination; the broken optional per-host counter is disabled only in this ephemeral test. The exact loopback address and port restriction remain in force. Upstream reference: https://github.com/MercuryWorkshop/wisp-js/blob/f64a1a52a3d2b61cf9ba12230da20b70fdcbfc27/src/server/filter.mjs.
