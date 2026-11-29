# Chroma Pages frontend

A conventional branded frontend for the Chroma application. The original Alwaysdata deployment remains the source of account and privacy artwork data. The Pages function accepts only the listed account and gallery API paths; browser-preview endpoints and arbitrary destinations are not forwarded. No database or credentials are included. Separate origins require separate sign-in sessions.

In Cloudflare Pages, import the GitHub repository, select production branch `chroma-pages`, framework preset None, build command `node scripts/build-pages.js`, output directory `pages-dist`, and Node.js 24 (environment variable NODE_VERSION=24). Do not change the original Alwaysdata site. The assigned Pages URL is shown after deployment.

Only deploy with authorization to distribute the UI assets. Use the frontend for ordinary authorized access. Test registration, sign-in, administrator access, sign-out and artwork before relying on the deployment. The Pages free plan has request and build limits. The fixed upstream is https://chromasite.alwaysdata.net; the account server must be running the current Chroma version.
