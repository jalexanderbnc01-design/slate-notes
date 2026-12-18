// W1.7: AI conversations are scoped to pane + canonical document, async
// replies never render into another document's chat, and the React companion
// keeps one conversation per document.
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const slatePaths = require('./_require-server.cjs').paths;

const bridge = fs.readFileSync(slatePaths.fromFrontend('src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
const appRoot = path.join(__dirname, '..', 'apps', 'slate-notes', 'src');
const app = fs.readFileSync(path.join(appRoot, 'App.tsx'), 'utf8');
const assistant = fs.readFileSync(path.join(appRoot, 'components', 'AIAssistant.tsx'), 'utf8');

let failures = 0;
function check(name, fn) {
    try { fn(); console.log(`PASS ${name}`); } catch (e) { failures++; console.log(`FAIL ${name}\n${e.message}`); }
}

check('conversation key combines pane and canonical source:id', () => {
    const m = bridge.match(/function aiConversationKey\(noteData\) \{[\s\S]*?\n        \}/);
    assert.ok(m, 'aiConversationKey missing');
    const aiConversationKey = new Function(`${m[0]}; return aiConversationKey;`)();
    assert.equal(aiConversationKey({ id: 'n1', pane: 'left', isLocal: true }), 'A|local:n1');
    assert.equal(aiConversationKey({ id: 'n1', pane: 'right', isLocal: true }), 'B|local:n1');
    assert.equal(aiConversationKey({ id: 'p9', pane: 'right', isLocal: false, source: 'notion' }), 'B|notion:p9');
    assert.equal(aiConversationKey({ id: '', pane: 'left' }), null);
    assert.equal(aiConversationKey(null), null);
});
check('every session lookup passes the note, never a bare id', () => {
    assert.ok(!/getOrCreateAiSession\(noteData\.id\)/.test(bridge));
    assert.ok((bridge.match(/getOrCreateAiSession\(noteData\)/g) || []).length >= 4);
});
check('R5.4 histories saved under the bare document id still seed a conversation', () => {
    assert.match(bridge, /if \(Array\.isArray\(all\[key\]\)\) restored = all\[key\];\s*else if \(Array\.isArray\(all\[docId\]\)\) restored = all\[docId\]\.slice\(\);/);
});
check('persisting merges with stored chats and never deletes another window\'s chat', () => {
    const m = bridge.match(/function persistAiSessions\(\) \{[\s\S]*?\n        \}/);
    assert.ok(m);
    assert.match(m[0], /__slateNotesResetting\) return;/);
    assert.match(m[0], /let out = \{\};\s*try \{ out = JSON\.parse/);
    assert.ok(!/delete out\[/.test(m[0]));
});
check('chat and streaming renders are guarded to the visible conversation', () => {
    assert.match(bridge, /function renderStreamingProgress\(session, text, docId\) \{\s*if \(!isVisibleAiSession\(session\)\) return;/);
    assert.match(bridge, /function renderAiChat\(session, currentDocId\) \{\s*if \(session && !isVisibleAiSession\(session\)\) return;/);
    assert.match(bridge, /const session = getOrCreateAiSession\(noteData\);\s*visibleAiConversationKey = session\?\.conversationKey \|\| null;/);
});
check('AI proposals record the pane that asked', () => {
    assert.match(bridge, /sourcePaneId: sourceSession\?\.paneId \|\| sourcePane,/);
    assert.ok(!/__slateNotesPhase9Sessions\?\.get\?\.\(`local:\$\{noteData\.id\}`\)/.test(bridge));
});
check('React companion is keyed per document and files late replies under the asking document', () => {
    assert.match(app, /<AIAssistant\s+key=\{activeDoc\.id\}\s+conversationKey=\{String\(activeDoc\.id\)\}/);
    assert.match(assistant, /const conversations = new Map<string, ChatMessage\[\]>\(\);/);
    assert.match(assistant, /const requestKey = keyRef\.current;/);
    assert.match(assistant, /updateConversation\(requestKey, prev => \[\.\.\.prev, assistantMsg\]\);/);
    assert.match(assistant, /messages: \[\.\.\.history, userMsg\]/);
});

if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
console.log('slate-notes-w1-ai-scope.test: PASS');
