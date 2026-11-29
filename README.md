# Chroma UI utilities

Version 1.0.0. MIT-licensed reusable frontend utilities, with no runtime dependencies.

- `privacy-preferences.js`: ES module for account-scoped local preferences and visibility state. Exports privacyKey, readPrivacy, savePrivacy and shouldCover.
- `privacy-cover.css`: optional stylesheet for a neutral, visibly branded privacy panel. Use the HTML hidden attribute to hide the panel. The panel is not an authentication or security boundary.

Use local copies or a commit-pinned jsDelivr GitHub URL. For example:
```js
import {readPrivacy} from './privacy-preferences.js';
const enabled = readPrivacy(localStorage, 'example-account');
```

This branch contains only the standalone original utilities. The MIT license applies to the files in this release tree, not the application, third-party assets or other branches. No account data, backend, remote loader, or third-party media is included.
