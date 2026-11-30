# Interstellar browser runtime

Upstream: https://github.com/UseInterstellar/Interstellar/tree/825340d18fe83adf898092feae3aa9183ef9e940

The native Workers Wisp handler, service worker, Scramjet and Ultraviolet configuration, and Bare-Mux patch are adapted or copied from that revision. See LICENSE (upstream AGPL-3.0). Package metadata separately declares GPL-3.0-or-later; retain notices and review distribution obligations. The user reports separate copying permission. Source for Chroma: https://github.com/entityfrozen/lightning-rebirth-dev/tree/chroma-cloudflare.

The browser is intentionally staged: destination allowlist, short-lived authenticated tickets, limited ports, streams and bandwidth, isolated version origin, and no cloaking or third-party relay. The original homepage and account data remain in place. The standard libcurl transport replaces Interstellar's bundled Epoxy fork for this initial integration. Cloudflare TCP restrictions can prevent access to some sites, even if enabled. No browser history is uploaded or persisted across reloads. Do not enter sensitive credentials into a proxied website.

The Public Suffix List is bundled under MPL-2.0 from https://github.com/publicsuffix/list/tree/a41d76414645d0089818616ea680f45238f35c83 (blob ecb2acd787af0bccae978457bae6819c2c275380). The build verifies the exact Git blob and patches the pinned Scramjet bundle to fetch the local asset, not through Wisp. Update the pin and blob hash together when refreshing the list.

Libcurl transport 1.5.2 embeds WASM but does not wait for it before constructing HTTPSession. The build applies a guarded startup patch to await libcurl.load_wasm() inside the transport worker before constructing the session. No TLS verification settings are changed.

Experimental Scramjet 2.1.0 uses the upstream controller 0.1.0 and Libcurl transport 2.0.6 in /browser-v2/ with a separate service-worker scope. Legacy 1.1.0-fixed and Ultraviolet remain available. All engines retain the authenticated Wisp endpoint and staging destination restrictions. Upstream sources: https://github.com/MercuryWorkshop/scramjet and https://github.com/MercuryWorkshop/libcurl-transport.

Scramjet 2.1 is the default for accounts without a saved engine preference. Explicit selections of the legacy engine or Ultraviolet are preserved.
