const assert = require('assert');

(async () => {
  const health = await fetch('http://localhost:3002/api/slate-notes/health').then(r => ({ status: r.status, body: r.json() })).then(async x => ({ status: x.status, body: await x.body }));
  assert.strictEqual(health.status, 200);
  assert.ok(['HEALTHY', 'DEGRADED'].includes(health.body.status));
  const oversized = await fetch('http://localhost:3002/api/slate-notes/recovery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documentIdentity: { source: 'local', id: 'phase12-limit-test' }, content: 'x'.repeat(2 * 1024 * 1024 + 1) }) });
  assert.strictEqual(oversized.status, 413);
  console.log('slate-notes-production.test: PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });

