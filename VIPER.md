# Viper workspace

Viper is the new display identity for Celestial. The existing backend, account records, gateway routes, session keys and API/event namespaces remain unchanged. The legacy icon URL now serves the Viper mark.

The visual refresh covers startup, sign-in, navigation, Home, browser controls, Community, AI, Settings and administration. Viper is the default palette for new preferences; existing saved palettes are retained.

Per-user tab state is runtime data, not part of static HTML or source bundles. Data required to render and navigate a page remains visible to the user's own browser and developer tools. Minification is not a privacy or authorization boundary.

Run npm run check, npm run build and the existing Chromium smoke scripts before releasing. The native gateway's existing limitations are documented in NATIVE-BROWSER.md.
