/**
 * Forwards same-origin image requests to the legacy Inference API (avoids browser CORS).
 * Array + explicit `context` matches nested paths reliably across webpack / Vite dev servers.
 */
module.exports = [
  {
    context: ['/api/hf-legacy'],
    target: 'https://api-inference.huggingface.co',
    secure: true,
    changeOrigin: true,
    pathRewrite: { '^/api/hf-legacy': '' },
  },
];
