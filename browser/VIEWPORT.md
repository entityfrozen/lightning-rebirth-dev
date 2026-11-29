# Browser viewport

Chroma now attempts ordinary direct HTTPS iframe navigation, with opaque-origin sandboxing, in sites that allow embedding. YouTube video links use the official embedded player; search, private hosts, non-HTTPS destinations and Chroma's own origin use normal external navigation. The browser's framing policy is authoritative: a frame load event is not proof that a page rendered. A persistent external-open link is available.

VanilliaPXY remains limited to the fixed Example Domain smoke-test route. No arbitrary request relay, header stripping, network-filter bypass or proxying of accounts is enabled. Scramjet remains pinned, not active. Cross-origin navigation inside frames cannot be read by Chroma; toolbar history tracks addresses entered in Chroma, not links clicked within external frames.
