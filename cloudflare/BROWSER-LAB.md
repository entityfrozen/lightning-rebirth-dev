# Browser runtime

Chroma serves Scramjet 2.1.0 / Controller 0.1.0 using the same Cloudflare Worker. The authenticated app issues a short-lived, limited-use browser ticket; the controller runs on the deployed version URL, not the app origin. Only configured public HTTPS pages and assets can be requested, and no upstream cookies or credentials are forwarded. The read-only transport does not implement WebSockets, login, media streaming or arbitrary destinations. Direct navigation and official YouTube embeds remain available. The version metadata binding supplies the origin automatically; version URLs must be enabled.

Build and deploy with the existing Cloudflare commands. Check the actual browser page after deploying, not just the build logs. Scramjet and its controller are AGPL-3.0-only; review upstream source-distribution obligations before public distribution: https://github.com/MercuryWorkshop/scramjet/tree/v2.1.0.

The client follows the tagged 2.1.0 demo startup sequence: register the worker, wait for readiness or controller change, prefer the controlling worker, construct Controller, await wait(), and navigate with Frame.go(). The controller owns install/activate and service-worker revival. The transport remains Chroma's authenticated read-only adapter, not the upstream demo's unrestricted transport. Reference: https://github.com/MercuryWorkshop/scramjet/blob/v2.1.0/packages/demo/src/index.tsx.

## Transport contract

The adapter returns the controller's status, statusText, raw header pairs and transferable ArrayBuffer. It checks relay metadata, limits response size, cancels outstanding requests on page exit, and tracks aggregate request count, failures, bytes and elapsed milliseconds in memory. It does not log URLs, cookies or tickets. Only existing authorized read-only destinations remain enabled; unsupported WebSocket and write requests fail closed. Run `node --test tests/scramjet-transport.test.js tests/browser-lab.test.js` for regression coverage.

## Activation race

`navigator.serviceWorker.ready` can resolve while the active worker is still activating. Wait for `statechange`, `updatefound`, or `controllerchange` until an activated worker exists before constructing the upstream Controller. Regression coverage: `node --test tests/scramjet-activation.test.js`. See https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/active.
