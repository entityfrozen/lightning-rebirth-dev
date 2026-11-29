# VanilliaPXY integration

Upstream: https://github.com/Portal-NetworkDev/VanilliaPXY
Pinned commit: 7d94e32bd438fe53e781a55cada6cde975d61d05 (0.4.0).

Railway runs the upstream package in a separate private service, with no public domain or attached volume. Its custom entry point exposes only a health check and a fixed example.com transport smoke test. Arbitrary destination forwarding, WebSocket upgrades, Wisp and rewriting are disabled. Account cookies are not forwarded, and remote HTML is not rendered on Chroma's origin.

Chroma's authenticated browser status route checks the service version. Website tabs retain direct external links. Scramjet is pinned separately; interoperability has not been established.

The upstream repository contains no explicit license file at the pinned revision; its README describes it as open source. The deployment uses the original repository rather than copying its code into Chroma.
