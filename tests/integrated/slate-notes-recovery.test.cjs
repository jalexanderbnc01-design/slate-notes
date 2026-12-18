const assert = require('assert');
const h = require('./_require-server.cjs')('slate-notes-history');
const id = { source: 'local', id: `phase10-recovery-${Date.now()}` };
const draft = h.writeRecovery({ documentIdentity: id, content: 'dirty', editorSessionId: 'session-A', baseCanonicalHash: 'base' });
assert.equal(h.getRecovery(id).content, 'dirty');
assert.ok(h.listRecovery().some(r => r.documentIdentity.id === id.id));
h.discardRecovery(id);
assert.equal(h.getRecovery(id), null);
console.log('slate-notes-recovery.test: PASS');

