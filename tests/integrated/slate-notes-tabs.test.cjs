const assert = require('node:assert/strict');
function identity(source, id) { return `${source}:${id}`; }
function open(tabs, tab) { const existing = tabs.find((item) => item.identity === tab.identity); return existing || (tabs.push(tab), tab); }
const tabs = [];
assert.equal(open(tabs, { identity: identity('local', 'a'), title: 'A' }), open(tabs, { identity: identity('local', 'a'), title: 'A again' }));
assert.equal(tabs.length, 1);
const state = JSON.parse(JSON.stringify({ tabs, activeTabId: tabs[0].identity }));
assert.equal(state.activeTabId, 'local:a');
console.log('Phase 9 tab identity checks passed');

