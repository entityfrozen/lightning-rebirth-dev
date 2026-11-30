# Browser runtime

Chroma serves Scramjet 2.1.0 / Controller 0.1.0 using the same Cloudflare Worker. The authenticated app issues a short-lived, limited-use browser ticket; the controller runs on the deployed version URL, not the app origin. Only configured public HTTPS pages and assets can be requested, and no upstream cookies or credentials are forwarded. The read-only transport does not implement WebSockets, login, media streaming or arbitrary destinations. Direct navigation and official YouTube embeds remain available. The version metadata binding supplies the origin automatically; version URLs must be enabled.

Build and deploy with the existing Cloudflare commands. Check the actual browser page after deploying, not just the build logs. Scramjet and its controller are AGPL-3.0-only; review upstream source-distribution obligations before public distribution: https://github.com/MercuryWorkshop/scramjet/tree/v2.1.0.
