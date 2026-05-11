/**
 * Production builds cannot use the dev proxy. Either:
 * - Host `/api/hf-legacy/*` behind your server and rewrite to `https://api-inference.huggingface.co/*`, then set
 *   `legacyInferenceProxy: '/api/hf-legacy'` here, or
 * - Serve the SPA from `ng serve` / a stack that applies the same proxy rules.
 */
export const environment = {
  production: true,
  /** Empty = browser calls HF directly (often blocked by CORS for this legacy image host). */
  legacyInferenceProxy: '',
};
