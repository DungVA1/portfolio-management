// Vercel Function: every request is rewritten here (vercel.json). The app is compiled by
// `nest build` (tsc, keeps decorator metadata) before Vercel bundles this file.
export { default } from '../dist/serverless.js';
