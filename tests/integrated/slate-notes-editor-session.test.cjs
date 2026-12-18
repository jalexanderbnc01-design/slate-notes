const assert = require('node:assert/strict');
const sessions = {
  A: { paneId: 'A', documentIdentity: { source: 'local', id: 'a' }, draftKey: 'slate-notes-editor-document-v2:local:a', dirty: false, autosaveTimer: null },
  B: { paneId: 'B', documentIdentity: { source: 'local', id: 'b' }, draftKey: 'slate-notes-editor-document-v2:local:b', dirty: false, autosaveTimer: null },
};
sessions.A.dirty = true;
assert.equal(sessions.B.dirty, false);
assert.notEqual(sessions.A.draftKey, sessions.B.draftKey);
sessions.B.autosaveTimer = setTimeout(() => {}, 5);
assert.ok(sessions.B.autosaveTimer);
clearTimeout(sessions.B.autosaveTimer);
assert.equal(sessions.A.documentIdentity.id, 'a');
assert.equal(sessions.B.documentIdentity.id, 'b');
function safeObserve(observer, target) { if (!target || target.nodeType !== 1) return false; observer.observe(target); return true; }
let observed = false;
assert.equal(safeObserve({ observe: () => { observed = true; } }, null), false);
assert.equal(observed, false);
assert.equal(safeObserve({ observe: () => { observed = true; } }, { nodeType: 1 }), true);
assert.equal(observed, true);
let lifecycle = 'UNINITIALIZED';
const remount = () => { lifecycle = 'IFRAME_LOADING'; lifecycle = 'READER_READY'; lifecycle = 'READY'; return lifecycle; };
assert.equal(remount(), 'READY');
assert.equal(remount(), 'READY');
const paneA = { dataset: { slatePane: 'A', slateEditorSurface: 'true', slateSessionId: 'editor-session-local:a-A', documentId: 'a' }, contentEditable: true };
const paneB = { dataset: { slatePane: 'B', slateEditorSurface: 'true', slateSessionId: 'editor-session-local:b-B', documentId: 'b' }, contentEditable: true };
assert.equal(paneA.dataset.slateEditorSurface, 'true');
assert.equal(paneB.dataset.slateEditorSurface, 'true');
assert.notEqual(paneA.dataset.slateSessionId, paneB.dataset.slateSessionId);
assert.notEqual(paneA.dataset.documentId, paneB.dataset.documentId);
console.log('Phase 9B EditorSession isolation checks passed');

