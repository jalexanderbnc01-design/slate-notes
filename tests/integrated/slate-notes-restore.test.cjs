const assert = require('assert');
const h = require('./_require-server.cjs')('slate-notes-history');
const fs = require('fs');
const path = require('path');
const id = { source: 'local', id: `phase10-restore-${Date.now()}` };
const before = h.create({ documentIdentity: id, content: 'before', reason: 'BEFORE_RESTORE' });
const restored = h.create({ documentIdentity: id, content: 'restored', reason: 'MANUAL', parentSnapshotId: before.snapshotId });
assert.equal(h.get(id, before.snapshotId).content, 'before');
assert.equal(h.get(id, restored.snapshotId).parentSnapshotId, before.snapshotId);
assert.equal(h.compare('restored', before.content).changedLines, 1);
fs.rmSync(path.join(h.ROOT, h.identityKey(id).key), { recursive: true, force: true });
console.log('slate-notes-restore.test: PASS');

