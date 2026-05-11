const https = require('https');

const data = JSON.stringify({ inputs: 'test' });

const req = https.request('https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
}, (res) => {
  console.log(`STATUS: ${res.statusCode}`);
  res.on('data', (d) => {
    process.stdout.write(d);
  });
});

req.on('error', (e) => {
  console.error(`problem with request: ${e.message}`);
});

req.write(data);
req.end();
