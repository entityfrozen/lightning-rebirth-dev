# VanilliaPXY compatibility experiment

Upstream: https://github.com/Portal-NetworkDev/VanilliaPXY/tree/7d94e32bd438fe53e781a55cada6cde975d61d05
Package: `vanilliapxy@0.4.0`.

The upstream package exports `vanilliapxy/worker` as a Worker-native entry point. No Railway service or third-party development relay is needed for the compatibility check. The test imports the real package and calls its health handler; a separate fixture check only accepts Example Domain and returns a diagnostic result. The upstream health endpoint currently reports 0.3.8 even though package.json declares 0.4.0.

Run npm install and npm test on this branch. The live browser, authentication and GUI are unchanged. This experiment does not expose a general-purpose proxy endpoint or claim that Google, YouTube or Scramjet interoperability is working. The upstream repository has no explicit license file at the pinned revision; confirm distribution terms before shipping it.
