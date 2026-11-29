# Chroma — clean start

A standalone Node.js application with the supplied Achroma capture as its frontend base. No Celestial/Boba app code, old proxy, game catalog, AI provider, community runtime, cloaking, remote loaders, analytics, or remote service workers are included.

## What is retained

- Original `store.json` compatibility: user IDs, usernames, roles, Scrypt password formats, approvals, enabled/expiry state, and hashed session tokens. Existing account metadata is preserved when updating records.
- Existing environment paths: `BOLT_DATA_DIR`, `RAILWAY_VOLUME_MOUNT_PATH`, `LIGHTNING_DATA_FILE`, `PORT`.
- Login, sign-out, registration requests, manual staff approvals, and administrator account maintenance.
- Non-account historical database fields are left untouched on disk for rollback, not exposed or used by the new app. This project deliberately does not delete production data or migrate legacy databases automatically. A missing or invalid store on an attached volume stops startup rather than creating new accounts.

## UI

The original captured main, settings, scrollbar and mobile stylesheets are included unchanged; the shell markup and inline SVG icons are extracted from the live DOM. Both original background videos are included byte-for-byte. The default Dark theme is the original appearance; Glassmorphic and Frosted Glass are additional styles. The wordmark is renamed Chroma; settings controls and local UI behavior are newly implemented. Fonts use installed system fallbacks (font files are not bundled).

The old embedded browser is removed. The address bar can construct safe direct website/search links; in-app browsing is not implemented. Games, Roblox, Music, Movies, AI and Chat are empty scene entry points for the new implementations, not functional apps. VM, Shop and Linkgen are omitted. No captured executable third-party code is used.

## Run or verify

Node.js 20 or newer. `npm run build` runs syntax and regression checks. `npm start` runs the server. For a real deployment, mount the existing account store using the same Railway volume and existing path environment variables. Back up the volume first. Do not start two servers with write access to the same store. Test the new app with a copy of the store before switching the production service. No account store or real credentials are included in this archive.

For an empty local database, accounts can be requested but there will be no existing administrator to approve them; use a disposable fixture for testing. The automated test constructs its own fixture and checks both existing password formats, existing session compatibility, pending-account approval, sign-out, isolation from the old APIs, video range serving, and preservation of historical fields. A live browser visual smoke test was blocked by the environment's Chromium policy, so the visual integration is not verified pixel-for-pixel.
