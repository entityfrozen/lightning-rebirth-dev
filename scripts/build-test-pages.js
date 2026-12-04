// Separate entry point for the isolated test deployment.
process.env.CHROMA_V12_TEST_BUILD='true';
await import('./build-pages.js');
