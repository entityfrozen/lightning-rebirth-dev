# Reflux research

Upstream: https://github.com/Night-N3twork/Reflux
Documentation: https://docs.titaniumnetwork.org/transports/reflux/
Package: @nightnetwork/reflux 2.2.0 (Apache-2.0).

Reflux is BareMux-compatible request/response and WebSocket middleware, not a standalone network backend. Its documented standalone setup still requires an underlying transport (such as Epoxy) and Wisp server. Chroma's current Scramjet 2.1.0 controller uses its own proxy-transports interface; VanilliaPXY uses a Worker-native rewriting route. Neither is currently wired to BareMux. Reflux is documented here for evaluation only; no dependencies, plugin execution, or transport changes are introduced.
