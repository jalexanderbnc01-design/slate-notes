// W1.3 document status and W1.4 reading positions / bookmarks: Slate-owned
// state keyed by "<source>:<id>", separate from document content, per pane.
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const vm = require('vm');
const slatePaths = require('./_require-server.cjs').paths;

const bridge = fs.readFileSync(slatePaths.fromFrontend('src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
const noop = () => {};
const sandbox = {
    window: { VAM: {}, addEventListener: noop, removeEventListener: noop },
    document: { documentElement: { dataset: {} }, head: { appendChild: noop }, body: { appendChild: noop, style: {} }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, createElement: () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, appendChild: noop, addEventListener: noop }) },
    localStorage: { getItem: () => null, setItem: noop },
    console: { log: noop, error: noop, warn: noop },
    setTimeout: noop, clearTimeout: noop, MutationObserver: function () { this.observe = noop; },
};
vm.createContext(sandbox);
vm.runInContext(bridge, sandbox);
const { SlateNotesDocumentStatus: S, SlateNotesReadingState: R } = sandbox.window.VAM;
// Values created inside the vm context belong to another realm; compare plain copies.
const plain = (value) => JSON.parse(JSON.stringify(value));
const notesStorage = fs.readFileSync(path.join(__dirname, '..', 'apps', 'slate-notes', 'src', 'lib', 'notesStorage.ts'), 'utf8');

function memoryStorage(initial = {}) {
    const data = { ...initial };
    return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; } };
}
let failures = 0;
function check(name, fn) {
    try { fn(); console.log(`PASS ${name}`); } catch (e) { failures++; console.log(`FAIL ${name}\n${e.stack || e.message}`); }
}

check('status values are the W1.3 set', () => {
    assert.deepEqual(plain([...S.statuses]), ['Draft', 'In Progress', 'Review', 'Complete', 'Archived']);
});
check('document keys distinguish local and external sources', () => {
    assert.equal(S.keyFor({ id: 'n1', isLocal: true }), 'local:n1');
    assert.equal(S.keyFor({ id: 'n1', source: 'slate-notes' }), 'local:n1');
    assert.equal(S.keyFor({ id: 'p1', isLocal: false, source: 'notion' }), 'notion:p1');
    assert.equal(S.keyFor({ id: 'g1', source: 'google' }), 'google:g1');
    assert.equal(S.keyFor({ id: '' }), null);
});
check('status is stored outside the note and cleared with "No status"', () => {
    const storage = memoryStorage();
    const note = { id: 'p1', isLocal: false, source: 'notion', content: '<p>x</p>' };
    assert.equal(S.get(storage, note), '');
    assert.equal(S.set(storage, note, 'Review'), true);
    assert.equal(S.get(storage, note), 'Review');
    assert.equal(note.status, undefined);
    assert.equal(note.content, '<p>x</p>');
    assert.equal(S.set(storage, note, 'Bogus'), false);
    assert.equal(S.get(storage, note), 'Review');
    S.set(storage, note, '');
    assert.equal(S.get(storage, note), '');
    assert.deepEqual(JSON.parse(storage.data[S.storageKey]), {});
});
check('Story Vault status stays separate (story notes keep their own field)', () => {
    assert.match(bridge, /\$\{isStoryNote \? '' : `[\s\S]{0,400}id="prop-select-document-status"/);
    assert.match(bridge, /bindPropInput\('#prop-select-story-status', 'status'\);/);
});
const pane = (scrollTop, scrollHeight = 10490, clientHeight = 490) => ({ scrollTop, scrollHeight, clientHeight });
check('reading positions are per pane and per document', () => {
    const storage = memoryStorage();
    R.savePosition(storage, 'notion:a', 'A', pane(1000), 't1');
    R.savePosition(storage, 'notion:a', 'B', pane(5000), 't2');
    R.savePosition(storage, 'local:b', 'A', pane(0), 't3');
    assert.deepEqual(plain(R.getPosition(storage, 'notion:a', 'A')), { ratio: 0.1, scrollTop: 1000, updatedAt: 't1' });
    assert.deepEqual(plain(R.getPosition(storage, 'notion:a', 'B')), { ratio: 0.5, scrollTop: 5000, updatedAt: 't2' });
    assert.equal(R.getPosition(storage, 'local:b', 'B'), null);
    assert.equal(R.getPosition(storage, 'missing', 'A'), null);
});
check('restored offsets follow the ratio when the layout changes', () => {
    assert.equal(R.targetScrollTop(pane(0, 20490), { ratio: 0.5, scrollTop: 5000 }), 10000);
    assert.equal(R.targetScrollTop(pane(0, 400, 490), { ratio: 0.5, scrollTop: 5000 }), 0);
    assert.equal(R.targetScrollTop(pane(0), null), 0);
});
check('many bookmarks per document, ordered by position, removable', () => {
    const storage = memoryStorage();
    const late = R.addBookmark(storage, 'notion:a', { label: 'Later', ratio: 0.8, scrollTop: 8000 });
    const early = R.addBookmark(storage, 'notion:a', { label: 'Intro', ratio: 0.1, scrollTop: 1000 });
    R.addBookmark(storage, 'local:b', { label: 'Other doc', ratio: 0.3 });
    assert.deepEqual(plain(R.listBookmarks(storage, 'notion:a').map((b) => b.label)), ['Intro', 'Later']);
    assert.equal(R.listBookmarks(storage, 'local:b').length, 1);
    assert.equal(R.removeBookmark(storage, 'notion:a', early.id), true);
    assert.deepEqual(plain(R.listBookmarks(storage, 'notion:a').map((b) => b.id)), [late.id]);
    assert.equal(R.removeBookmark(storage, 'notion:a', 'nope'), false);
});
check('bookmarks and positions share one entry without touching content', () => {
    const storage = memoryStorage();
    R.savePosition(storage, 'notion:a', 'A', pane(1000), 't');
    R.addBookmark(storage, 'notion:a', { label: 'x', ratio: 0.2 });
    const entry = JSON.parse(storage.data[R.storageKey])['notion:a'];
    assert.deepEqual(Object.keys(entry).sort(), ['bookmarks', 'positions']);
});
check('corrupt stored state is ignored, not thrown', () => {
    const storage = memoryStorage({ slate_notes_reading_state_v1: '{not json', slate_notes_document_status_v1: '[1,2]' });
    assert.equal(R.getPosition(storage, 'notion:a', 'A'), null);
    assert.deepEqual(plain(R.listBookmarks(storage, 'notion:a')), []);
    assert.equal(S.get(storage, { id: 'a', source: 'notion' }), '');
});
check('only user scrolling saves a position, restore waits for the document', () => {
    assert.match(bridge, /if \(Date\.now\(\) - reading\.userScrollAt\[paneId\] > 1500\) return;/);
    assert.match(bridge, /if \(key && reading\.restoredKey\[paneId\] === key\) SlateNotesReadingState\.savePosition/);
    assert.match(bridge, /observer\.observe\(main, \{ attributes: true, attributeFilter: \['data-document-id'\], subtree: true \}\);/);
});
check('new storage keys are Notes-owned (Reset clears them)', () => {
    assert.match(notesStorage, /"slate_notes_document_status_v1",/);
    assert.match(notesStorage, /"slate_notes_reading_state_v1",/);
});

if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
console.log('slate-notes-w1-status-reading.test: PASS');
