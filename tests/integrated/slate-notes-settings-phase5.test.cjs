// Phase 5: Settings prefs (Page View defaults, Navigator), Graphite Glass
// token table, and Story-vs-Notes Inspector classification.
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
const VAM = sandbox.window.VAM;
const P = VAM.SlateNotesSettingsPrefs;
const plain = (v) => JSON.parse(JSON.stringify(v));
const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), dump: () => Object.fromEntries(m) }; };

// Page View defaults: only known fields and values survive; mode is never a default.
assert.deepEqual(plain(P.sanitizePageViewDefaults({ preset: 'a4', orientation: 'sideways', paper: 'cream', units: 'cm', rulers: false, grid: 'yes', mode: 'page', zoom: 3 })), { preset: 'a4', paper: 'cream', units: 'cm', rulers: false });
const pv = memStore();
assert.deepEqual(plain(P.pageViewDefaults(pv)), {});
P.savePageViewDefaults(pv, { preset: 'legal' });
P.savePageViewDefaults(pv, { marginPreset: 'narrow', minimap: false });
assert.deepEqual(plain(P.pageViewDefaults(pv)), { preset: 'legal', marginPreset: 'narrow', minimap: false });
assert.deepEqual(plain(P.pageViewDefaults(memStore({ [P.PAGE_VIEW_KEY]: '{not json' }))), {});
assert.deepEqual(plain(P.pageViewDefaults(memStore({ [P.PAGE_VIEW_KEY]: '[1,2]' }))), {});

// Navigator prefs.
assert.deepEqual(plain(P.sanitizeNavigator({})), { hiddenSections: [], notionRestoreLimit: 4 });
assert.deepEqual(plain(P.sanitizeNavigator({ hiddenSections: ['recent', 'bogus', 'recent'], notionRestoreLimit: 40 })), { hiddenSections: ['recent'], notionRestoreLimit: 12 });
assert.equal(P.sanitizeNavigator({ notionRestoreLimit: '0' }).notionRestoreLimit, 0);
assert.equal(P.sanitizeNavigator({ notionRestoreLimit: '' }).notionRestoreLimit, 4);
assert.equal(P.sanitizeNavigator({ notionRestoreLimit: -3 }).notionRestoreLimit, 0);
const nv = memStore();
P.saveNavigatorPrefs(nv, { hiddenSections: ['favorites'] });
P.saveNavigatorPrefs(nv, { notionRestoreLimit: 6 });
assert.deepEqual(plain(P.navigatorPrefs(nv)), { hiddenSections: ['favorites'], notionRestoreLimit: 6 });
assert.equal(P.navigatorCss({ hiddenSections: ['notion', 'recent'] }), '.slate-notes-navigator .slate-nav-notion-root{display:none!important}\n.slate-notes-navigator [data-section-id="section-recent"]{display:none!important}');
assert.equal(P.navigatorCss({ hiddenSections: [] }), '');
// Every section selector matches markup the Navigator actually renders.
P.NAV_SECTIONS.forEach(([, , selector]) => { const token = selector.startsWith('.') ? `class="${selector.slice(1)}"` : selector.slice(1, -1); assert.ok(bridge.includes(token), `navigator renders ${selector}`); });
// Restore cap is read from prefs (was a hard-coded 4).
assert.match(bridge, /needsFetch\.slice\(0, restoreCap\)/);

// Graphite Glass tokens (R7.4): defined once, in the React reader's tokens.css.
// The bridge carries no second copy (its old table silently overrode React).
const tokensCss = fs.readFileSync(require('path').join(fs.realpathSync(__dirname), '..', 'apps', 'slate-notes', 'src', 'styles', 'tokens.css'), 'utf8');
const tokens = Object.fromEntries([...tokensCss.matchAll(/--(sn-[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
['sn-bg', 'sn-surface', 'sn-accent', 'sn-text', 'sn-border', 'sn-canvas', 'sn-glass-bg', 'sn-line', 'sn-rule-bg', 'sn-guide', 'sn-measure'].forEach((k) => assert.ok(tokens[k], k));
assert.equal(tokens['sn-accent'], '#FF9038');
assert.equal(tokens['sn-canvas'], '#111214', 'canvas keeps the value users saw before R7.4');
assert.equal(VAM.SLATE_NOTES_GRAPHITE_GLASS_TOKENS, undefined);
assert.equal(VAM.slateNotesTokenCss, undefined);
assert.doesNotMatch(bridge, /slateNotesTokenCss|SLATE_NOTES_GRAPHITE_GLASS_TOKENS/);
assert.doesNotMatch(bridge, /^\s*--sn-[a-z0-9-]+\s*:/m, 'bridge never defines --sn-* tokens');

// Sheet order (R7.4): every bridge sheet takes a fixed slot, whatever order
// features initialize in.
const ORDER = VAM.SLATE_NOTES_STYLE_ORDER;
// 13 at R7.4; R7.5 retired slate-phase9-shell-style (its rules moved into the reader CSS).
assert.equal(ORDER.length, 12);
assert.ok(!ORDER.includes('slate-phase9-shell-style'));
assert.doesNotMatch(bridge, /slate-phase9-shell-style/);
assert.equal((bridge.match(/(?<!function )placeSlateNotesStyle\(doc, \w+\)/g) || []).length, ORDER.length);
ORDER.forEach((id) => assert.equal(bridge.split(`.id = '${id}'`).length, 2, `one injection site for ${id}`));
const fakeDoc = () => { const kids = [{ id: '', tag: 'link' }]; return { kids, head: {
    querySelectorAll: () => kids.filter((k) => k.tag === 'style' && k.id),
    insertBefore: (n, ref) => { kids.splice(kids.indexOf(ref), 0, n); },
    appendChild: (n) => { kids.push(n); },
} }; };
// Reversed, and a fixed interleaving (every 5th, mod length) that is not the canonical order.
const interleaved = ORDER.map((_, i) => ORDER[(i * 5 + 3) % ORDER.length]);
assert.equal(new Set(interleaved).size, ORDER.length);
for (const seq of [[...ORDER].reverse(), interleaved]) {
    const d = fakeDoc(); seq.forEach((id) => VAM.placeSlateNotesStyle(d, { id, tag: 'style' }));
    assert.deepEqual(d.kids.map((k) => k.id), ['', ...ORDER], 'reader link first, then canonical order');
}
{ const d = fakeDoc(); VAM.placeSlateNotesStyle(d, { id: ORDER[5], tag: 'style' }); VAM.placeSlateNotesStyle(d, { id: 'unknown-sheet', tag: 'style' }); VAM.placeSlateNotesStyle(d, { id: ORDER[2], tag: 'style' });
  assert.deepEqual(d.kids.map((k) => k.id), ['', ORDER[2], ORDER[5], 'unknown-sheet']); }
// Page View's separate blue-grey palette is gone from its stylesheet.
const pvStart = bridge.indexOf("style.id = 'slate-page-view-style'");
const pvCss = bridge.slice(pvStart, bridge.indexOf('`; doc.head.appendChild(style);', pvStart));
assert.doesNotMatch(pvCss, /148,\s*163,\s*184|#0b1621|#8195a8|#9cafbf|#f7d58a|245,\s*158,\s*11/);
assert.match(pvCss, /var\(--sn-rule-bg\)/);
// Every var(--sn-*) used anywhere in the bridge is defined in tokens.css.
const used = new Set([...bridge.matchAll(/var\(--(sn-[a-z0-9-]+)\)/g)].map((m) => m[1]));
const undefinedTokens = [...used].filter((t) => !tokens[t]);
assert.deepEqual(undefinedTokens, [], `undefined tokens: ${undefinedTokens.join(', ')}`);

// Inspector classification.
const isStory = VAM.isSlateNotesStoryNote;
assert.equal(isStory({ type: 'external', workspace: 'External (notion)' }), false, 'Notion/Obsidian/Drive documents use the Notes Inspector');
assert.equal(isStory({ type: 'general-note', workspace: 'Personal' }), false);
assert.equal(isStory({ workspace: 'Personal' }), false);
assert.equal(isStory({ type: 'scene', workspace: 'Personal' }), true);
assert.equal(isStory({ type: 'general-note', workspace: 'Osiris Story Vault' }), true);
assert.equal(isStory(null), false);
assert.match(bridge, /const isStoryNote = isSlateNotesStoryNote\(noteData\);/);

// Settings popup contract: React content is hidden, never removed; no credential inputs are touched.
const p5 = bridge.slice(bridge.indexOf('function setupPhase5Settings'), bridge.indexOf('function createEditorBridge'));
assert.match(p5, /content\.dataset\.p5Hidden = 'true'/);
assert.doesNotMatch(p5, /content\.remove\(\)/);
assert.doesNotMatch(p5, /token|secret|password/i);
assert.match(bridge, /doc\.__slatePhase5\.openCategory\('navigator'\)/, 'Navigator Settings row deep-links to the Navigator category');

console.log('slate-notes-settings-phase5.test: PASS');
