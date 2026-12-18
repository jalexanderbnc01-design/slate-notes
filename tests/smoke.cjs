const http = require('node:http');

const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3001';
function get(path) {
  return new Promise((resolve, reject) => {
    http.get(base + path, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

(async () => {
  const [page, articles] = await Promise.all([get('/'), get('/api/slate-notes/local/articles')]);
  if (page.status !== 200 || !page.body.includes('slate-notes-reader')) throw new Error('Client did not render the Slate Notes shell.');
  if (articles.status !== 200 || !Array.isArray(JSON.parse(articles.body).articles)) throw new Error('Local notes API is unavailable.');
  console.log('Slate Notes smoke test passed.');
})().catch((error) => { console.error(error); process.exit(1); });
