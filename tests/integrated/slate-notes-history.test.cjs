const assert = require('assert');
const fs = require('fs');
const h = require('./_require-server.cjs')('slate-notes-history');
const id = { source: 'local', id: `phase10-test-${Date.now()}` };
const one = h.create({ documentIdentity: id, title: 'History test', content: '<p>one</p>', reason: 'MANUAL' });
assert.ok(one.snapshotId && one.contentHash);
const duplicate = h.create({ documentIdentity: id, title: 'History test', content: '<p>one</p>', reason: 'AUTO' });
assert.equal(duplicate.deduplicated, true);
for (let i = 0; i < 27; i++) h.create({ documentIdentity: id, content: `<p>${i}</p>`, reason: 'AUTO' });
assert.ok(h.list(id).filter(s => s.reason === 'AUTO').length <= 25);
assert.deepEqual(h.compare('<p>two</p>', one.content).changedLines, 1);
assert.throws(() => h.create({ documentIdentity: { source: 'local', id: '../escape' }, content: 'x' }), /Invalid/);
const corruptDir = require('path').join(h.ROOT, h.identityKey(id).key);
fs.writeFileSync(require('path').join(corruptDir, 'manifest.json'), '{not-json');
assert.ok(h.list(id).some(s => s.reason === 'CORRUPT'));
fs.rmSync(corruptDir, { recursive: true, force: true });
console.log('slate-notes-history.test: PASS');

