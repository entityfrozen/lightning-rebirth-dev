# Scramjet smoke test

This branch is a proof of concept, not a replacement for Chroma's live browser. It pins the 2.1.0 core and 0.1.0 controller and copies the official runtime files at build time. The test transport accepts only a fixed Example Domain GET request, uses the existing Worker fetch API, does not forward credentials or redirects, and does not support WebSockets. No general-purpose network relay is enabled.

Build using the existing Cloudflare build command with the usual database ID. To test, upload a version with the preview alias `browser` using the Cloudflare cf CLI (check `cf workers versions create --help` for flags). Do not promote this branch to production before verifying the rendered fixture. The intended origin is `https://browser-chroma-staging.perissological.workers.dev/`. The Worker routes only lab resources on that exact hostname and rejects Chroma's account APIs there. The normal Chroma origin rejects lab assets.

The lab is not wired into Chroma's GUI yet. A successful build is not proof that the browser renders a page; check the smoke-test status in an actual browser.
