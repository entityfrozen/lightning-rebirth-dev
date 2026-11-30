# VanilliaPXY compatibility experiment

Upstream: https://github.com/Portal-NetworkDev/VanilliaPXY/tree/7d94e32bd438fe53e781a55cada6cde975d61d05
Package: `vanilliapxy@0.4.0`.

The upstream package exports `vanilliapxy/worker` as a Worker-native entry point. No Railway service or third-party development relay is needed for the compatibility check. The test imports the real package and calls its health handler; a separate fixture check only accepts Example Domain and returns a diagnostic result. The upstream health endpoint currently reports 0.3.8 even though package.json declares 0.4.0.

Run npm install and npm test on this branch. The live browser, authentication and GUI are unchanged. This experiment does not expose a general-purpose proxy endpoint or claim that Google, YouTube or Scramjet interoperability is working. The upstream repository has no explicit license file at the pinned revision; confirm distribution terms before shipping it.

The experimental GUI uses VanilliaPXY as the first choice for the existing enabled public sites. It runs on the version-specific origin with a short-lived authenticated browser ticket, read-only requests, and no upstream account cookies or credentials. Its root-scoped service worker is deliberately not enabled so it cannot interfere with Scramjet. Scramjet and Direct remain accessible in the browser toolbar. Browser compatibility and third-party cookie support must be verified separately from the build.

The dependency is pinned to the upstream Git commit because version 0.4.0 is not available from the npm registry.

The launch bridge exchanges the short-lived ticket using same-origin fetch and a source-validated postMessage handshake. Cross-origin and null-origin ticket exchange remain rejected. This avoids the former cross-site form POST failure with no-referrer.

Redirects from the upstream Worker may be wrapped or ordinary HTTP Location values. Chroma normalizes approved public redirects, bounds redirect depth, and reports denied destination hostnames without their query parameters. Sign-in, consent, and verification redirects are not forwarded.

Auto mode uses the official Worker handler for enabled public pages, direct embedding for other eligible HTTPS sites, and official video embeds. Both upstream URL and Google form query routes are supported, as are validated icon routes. The pinned upstream runtime is tested with a mocked network fixture to verify actual HTML rewriting. Upstream root service-worker registration remains disabled to prevent cross-engine interference; account, consent, and verification flows use the original browser. The linked upstream FAQ guide was unavailable during review.
