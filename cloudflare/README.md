# Cloudflare migration — staging only

This branch contains a native Worker account API and D1 schema. Existing production is untouched. It is deliberately not a production deployment: auth is disabled unless AUTH_ENABLED=true. The previous Node.js frontend is retained. No Railway or arbitrary browser forwarding is available.

1. In the chroma-db D1 console, apply cloudflare/schema.sql. It creates tables without deleting records.
2. Configure a staging Worker with cloudflare/worker.js as the module entrypoint, nodejs_compat, and D1 binding DB pointing to chroma-db. The Worker imports ../privacy-gallery.js; bundle these modules together. Test /api/health first.
3. Before enabling auth on a public Worker, use an isolated test database and verify registration, login with legacy hashes, approval, role restrictions, logout, and gallery operations. Cloudflare Free CPU time is 10 ms per request; existing scrypt parameters are unchanged and may exceed that. Do not reduce hashing security just to fit free hosting.
4. Production static assets deployment and private account import are pending. Do not import passwords or account records through GitHub, chat, or public files. Keep Alwaysdata running. Expired session/rate-limit cleanup and concurrency/security validation are required before production.

No existing database credentials or account records are included.
