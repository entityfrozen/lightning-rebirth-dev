# Chroma integrations

## Catalog services

The new account server uses the Rubiks-Head APIs' documented search routes, not their streaming or arbitrary URL forwarding routes.

Configure GAMES_API_URL, MOVIES_API_URL and MUSIC_API_URL with the corresponding separately hosted service origins. Optional GAMES_API_TOKEN, MOVIES_API_TOKEN and MUSIC_API_TOKEN are passed server-side via x-api-key. The frontend never receives tokens or upstream playback URLs. Requests require a signed-in account. No remote service is provisioned by this branch.

## Browser workspace

The browser/package.json pins the core package to Scramjet 2.1.0, and the matching controller package to 0.1.0 from the v2.1.0 release tree. See https://github.com/MercuryWorkshop/scramjet/releases/tag/v2.1.0.

The dependency manifest is intentionally isolated from Chroma's production account server. The browser transport and service-worker runtime are not implemented or deployed. A future authorized-content sandbox needs a separate origin, approved destinations enforced by the transport server, and no access to Chroma account cookies. The current direct-link browser remains in place. Scramjet is AGPL-3.0-only; comply with its license when deploying modifications.

## Verification

Run npm run build from the root. Catalog adapter tests use a mock upstream. Live service configuration, playback and browser rendering are not verified.
