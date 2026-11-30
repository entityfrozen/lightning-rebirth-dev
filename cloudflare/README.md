# Chroma Cloudflare staging

Use the existing chroma-staging Worker and chroma-db D1 database. No account data is copied from Alwaysdata.

## Workers Builds
Connect the existing Worker under Settings > Builds to entityfrozen/lightning-rebirth-dev.
Production branch: chroma-cloudflare. Root directory: repository root.
Build command: npm run build:cloudflare
Deploy command: npm run deploy:cloudflare
Disable preview builds. Set NODE_VERSION=24 and CHROMA_D1_ID to the UUID shown in the existing D1 database overview, not its name. CHROMA_STAGING_AUTH defaults to false. Set it to true only for disposable staging account testing. Build settings require a Cloudflare token with Workers and D1 permissions; use the dashboard's own authorization flow, not a committed token.

The original public assets are copied by Vite. The build reconstructs and verifies both videos. The Worker routes API requests to D1 and serves only the application assets. The browser backend remains direct viewing only. The deployment command fails rather than provisioning a replacement database.

Test /api/health, the sign-in screen, disposable account login, non-admin permissions, admin settings, logout and privacy artwork. Do not transfer real accounts until all tests pass. Keep Alwaysdata running. This release is a staging build; cleanup and security/concurrency tests are still required.

If the build fails, inspect its log before changing deployment settings. This project uses the Cloudflare cf CLI and Cloudflare Vite plugin release candidate; the cloud build has not yet been run.

A push to the configured production branch triggers Workers Builds when builds are enabled. Runtime variable edits alone do not compile static assets.
