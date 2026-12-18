const assert = require('assert');
const { validateNotes } = require('./_require-server.cjs')('slate-notes-integrity');
const result = validateNotes([{ id: 'a', title: 'A', relationships: { sceneIds: [] } }, { id: 'a', title: 'Duplicate' }, { title: 'Missing' }, { id: 'bad', relationships: { sceneIds: 'x' } }]);
assert.strictEqual(result.status, 'WARNING');
assert.ok(result.issues.some(issue => issue.code === 'DUPLICATE_ID'));
assert.ok(result.issues.some(issue => issue.code === 'MISSING_ID'));
assert.ok(result.issues.some(issue => issue.code === 'INVALID_RELATIONSHIP_ARRAY'));
assert.deepStrictEqual(validateNotes([{ id: 'ok', title: 'OK', content: '' }]).issues, []);
console.log('slate-notes-integrity.test: PASS');

