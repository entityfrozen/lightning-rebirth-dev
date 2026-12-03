import { bindings, defineConfig } from 'cf/config';

const databaseId = process.env.CHROMA_D1_ID;
if (!databaseId || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(databaseId)) {
  throw new Error('Set CHROMA_D1_ID to the UUID of the existing chroma-db database.');
}

export default defineConfig({
  worker: {
    name: 'chroma-staging',
    entrypoint: './cloudflare/main-entry.js',
    compatibilityDate: '2026-11-29',
    compatibilityFlags: ['nodejs_compat'],
    assets: { runWorkerFirst: true, notFoundHandling: 'none' },
    env: {
      VERSION: bindings.versionMetadata(),
      DB: bindings.d1({ id: databaseId, name: 'chroma-db' }),
      ASSETS: bindings.assets(),
      // Pin ownership to the existing account's immutable ID, not its display name.
      CHROMA_OWNER_ID: bindings.text('23807e00f46b8561e9851da5'),
      AUTH_ENABLED: bindings.text(process.env.CHROMA_STAGING_AUTH === 'true' ? 'true' : 'false'),
      CHROMA_BROWSER_NETLIFY: bindings.text(process.env.CHROMA_BROWSER_NETLIFY === 'true' ? 'true' : 'false'),
      CHROMA_BROWSER_BACKEND: bindings.text(process.env.CHROMA_BROWSER_BACKEND === 'true' ? 'true' : 'false')
    }
  }
});
