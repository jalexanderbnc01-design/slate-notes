const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const slatePaths = require('./_require-server.cjs').paths;

const bridgePath = slatePaths.fromFrontend('src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js');
const bridge = fs.readFileSync(bridgePath, 'utf8');

// 1. Static Contract Checks
assert.match(bridge, /mountSlateNotesEditor/, 'Must export mountSlateNotesEditor');
assert.match(bridge, /data-command="undo"/, 'Must contain undo tool');
assert.match(bridge, /data-command="redo"/, 'Must contain redo tool');
assert.match(bridge, /data-style/, 'Must contain style selector');
assert.match(bridge, /insertUnorderedList/, 'Must support bullet lists');
assert.match(bridge, /insertOrderedList/, 'Must support numbered lists');
assert.match(bridge, /data-find/, 'Must contain find and replace');
assert.match(bridge, /data-ai/, 'Must contain AI tool');
assert.match(bridge, /contentEditable/, 'Must toggle contentEditable');
assert.match(bridge, /localStorage\.setItem/, 'Must persist to localStorage');
assert.match(bridge, /execCommand/, 'Must execute formatting commands');
assert.match(bridge, /slateEditorBridge/, 'Must mark iframe with dataset.slateEditorBridge');
assert.match(bridge, /data-slate-editor-surface/, 'Must identify editor surface');
assert.match(bridge, /resolveSlateNotesEditorTarget/, 'Must define central resolveSlateNotesEditorTarget resolver');
assert.match(bridge, /slate-slash-menu/, 'Must provide interactive slash command menu');
assert.match(bridge, /slate-notes-editor-document-v2/, 'Must use per-document draft storage keys');

// Phase 3 Navigator Contract Checks
assert.match(bridge, /slate-notes-navigator/, 'Must define .slate-notes-navigator container');
assert.match(bridge, /btn-slate-nav-new-note/, 'Must provide + NEW NOTE button');
assert.match(bridge, /slate-nav-search-input/, 'Must provide Navigator search filter');
assert.match(bridge, /slate_notes_local_library_v1/, 'Must use canonical local notes storage key');
assert.match(bridge, /slate_notes_nav_expanded_nodes_v1/, 'Must persist folder and workspace expansion');
assert.match(bridge, /slate-nav-context-menu/, 'Must provide note right-click context menu');
assert.doesNotMatch(bridge, /slate-nav-tag-pill/, 'Tags section retired in R4 (unified search replaces it)');
assert.match(bridge, /slate-nav-folder/, 'Must support expandable workspace folder nodes');
assert.match(bridge, /status-local/, 'Must include truthful local status');
assert.match(bridge, /status-expired/, 'Must include truthful expired status');

// 2. Behavioral Verification in Mocked VM Environment
const sandbox = {
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    document: {
        documentElement: { dataset: {} },
        createElement: (tag) => ({
            tagName: tag.toUpperCase(),
            style: { setProperty: () => {} },
            classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
            appendChild: () => {},
            addEventListener: () => {},
            querySelector: () => null,
            querySelectorAll: () => []
        }),
        head: { appendChild: () => {} },
        body: { appendChild: () => {}, style: {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: () => {},
        dispatchEvent: () => {}
    },
    localStorage: {
        store: {},
        getItem(k) { return this.store[k] || null; },
        setItem(k, v) { this.store[k] = String(v); }
    },
    CustomEvent: function(type, detail) { this.type = type; this.detail = detail; },
    MutationObserver: function() { this.observe = () => {}; },
    NodeFilter: { SHOW_TEXT: 4 },
    console: { log: () => {}, error: () => {} },
    setTimeout: (fn) => fn(),
    clearTimeout: () => {}
};

sandbox.window.VAM = {};
vm.createContext(sandbox);
vm.runInContext(bridge, sandbox);

assert(typeof sandbox.window.VAM.mountSlateNotesEditor === 'function', 'VAM.mountSlateNotesEditor must be registered on window.VAM');

console.log('Slate Notes editor bridge Phase 2 & Phase 3 contract and behavioral assertions passed');

