/**
 * `legacyInferenceProxy`: same-origin prefix during `ng serve` so image calls avoid CORS
 * (see `proxy.conf.js`). Chat uses `router.huggingface.co`, which already allows browsers.
 */
export const environment = {
  production: false,
  legacyInferenceProxy: '/api/hf-legacy',
};
