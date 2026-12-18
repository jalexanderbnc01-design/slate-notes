// Regression: the Inspector must resolve the active document from the canonical
// Phase 9 pane identity, including restored external tabs (Notion, Obsidian,
// Drive) whose session was never created by openExternalDocument.
const fs = require('fs');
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
const resolve = sandbox.window.VAM.resolveSlateNotesInspectorDocument;
assert.equal(typeof resolve, 'function', 'resolver must be exported on VAM');

const local = [{ id: 'n1', title: 'Local note', content: '<p>stored</p>', workspace: 'Main' }];

// No identity → empty state (truthful "No Document Selected").
assert.equal(resolve({ identity: null, localNotes: local }), null);

// Restored local tab.
let r = resolve({ identity: { pane: 'left', source: 'local', documentId: 'n1' }, localNotes: local });
assert.equal(r.id, 'n1'); assert.equal(r.isLocal, true); assert.equal(r.content, '<p>stored</p>');
// Live surface wins over draft and stored content; draft wins over stored.
assert.equal(resolve({ identity: { source: 'local', documentId: 'n1' }, localNotes: local, draftContent: '<p>draft</p>' }).content, '<p>draft</p>');
assert.equal(resolve({ identity: { source: 'local', documentId: 'n1' }, localNotes: local, surfaceContent: '<p>live</p>', draftContent: '<p>draft</p>' }).content, '<p>live</p>');
// Deleted local note → null, not a phantom record.
assert.equal(resolve({ identity: { source: 'local', documentId: 'gone' }, localNotes: local }), null);

// Restored Notion tab with no session (the reported bug).
const pageId = '2b7c-notion-page';
r = resolve({ identity: { pane: 'left', source: 'notion', documentId: pageId, title: 'Roadmap', cachedContent: '<h1>Roadmap</h1>' }, localNotes: local, sessions: new Map() });
assert.ok(r, 'restored Notion tab must resolve');
assert.equal(r.id, pageId); assert.equal(r.title, 'Roadmap'); assert.equal(r.source, 'notion');
assert.equal(r.restored, true); assert.equal(r.externalSession.readOnly, true);
assert.equal(r.externalSession.syncState, 'RESTORED_CACHE');
assert.equal(r.externalSession.metadata.writeCapability, false);
assert.equal(r.content, '<h1>Roadmap</h1>');

// Loading: the loading placeholder in the surface must not become content.
r = resolve({ identity: { source: 'notion', documentId: pageId, title: 'Roadmap', cachedContent: '<h1>Cached</h1>', loading: true }, surfaceContent: '<div>Loading page…</div>' });
assert.equal(r.externalSession.syncState, 'LOADING'); assert.equal(r.content, '<h1>Cached</h1>');

// Error state is reported truthfully.
r = resolve({ identity: { source: 'notion', documentId: pageId, title: 'Roadmap', error: 'HTTP 503' } });
assert.equal(r.externalSession.syncState, 'LOAD_ERROR'); assert.match(r.externalSession.formatSafetyWarning, /HTTP 503/);

// Live session wins when present.
const live = { source: 'notion', externalId: pageId, title: 'Roadmap (live)', workingContent: '<p>live</p>', readOnly: true, syncState: 'REMOTE_READ_ONLY', metadata: { pageId, readCapability: true } };
r = resolve({ identity: { source: 'notion', documentId: pageId, title: 'Roadmap' }, sessions: new Map([[pageId, live]]) });
assert.equal(r.restored, false); assert.equal(r.externalSession, live); assert.equal(r.title, 'Roadmap (live)');

// Obsidian / Drive restored tabs; Drive is not forced read-only.
for (const source of ['obsidian', 'google']) {
    r = resolve({ identity: { source, documentId: `${source}-doc`, title: `${source} doc` } });
    assert.equal(r.source, source); assert.equal(r.externalSession.readOnly, false); assert.equal(r.tags[0], `#${source}`);
}

// Split panes are independent: the right pane identity resolves to its own doc.
const left = resolve({ identity: { pane: 'left', source: 'local', documentId: 'n1' }, localNotes: local });
const right = resolve({ identity: { pane: 'right', source: 'notion', documentId: pageId, title: 'Roadmap' }, localNotes: local });
assert.equal(left.pane, 'left'); assert.equal(right.pane, 'right'); assert.notEqual(left.id, right.id);

// A same-id session from another provider must not be borrowed.
r = resolve({ identity: { source: 'obsidian', documentId: 'shared' }, sessions: new Map([['shared', { source: 'notion', externalId: 'shared', title: 'wrong' }]]) });
assert.equal(r.source, 'obsidian'); assert.equal(r.restored, true);

// Controller wiring contract.
assert.match(bridge, /bridgeApi\.phase9GetActiveIdentity = getActiveIdentity/);
assert.match(bridge, /bridgeApi\?\.phase9GetActiveIdentity\?\.\(\)/);

console.log('slate-notes-inspector-identity.test: PASS');
