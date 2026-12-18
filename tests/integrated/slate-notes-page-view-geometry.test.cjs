// Phase 4: Page View geometry (document <-> screen coordinates, rulers,
// measurement, pagination, minimap, print CSS) and Read View widths.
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
const G = sandbox.window.VAM.SlateNotesPageGeometry;
const readWidth = sandbox.window.VAM.slateNotesReadWidthCss;
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

// Dimensions and orientation.
assert.deepEqual(plain(G.dimensions({ preset: 'letter' })), { w: 816, h: 1056 });
assert.deepEqual(plain(G.dimensions({ preset: 'letter', orientation: 'landscape' })), { w: 1056, h: 816 });
near(G.dimensions({ preset: 'a4' }).w, 793.7007874, 1e-6);
assert.deepEqual(plain(G.dimensions({ preset: 'custom', customWidth: 500, customHeight: 700 })), { w: 500, h: 700 });
assert.deepEqual(plain(G.dimensions({ preset: 'nonsense' })), { w: 816, h: 1056 });

// Margins clamp so at least 1in remains printable.
assert.deepEqual(plain(G.margins({ preset: 'letter', margins: { top: 96, right: 96, bottom: 96, left: 96 } })), { top: 96, right: 96, bottom: 96, left: 96 });
const squeezed = G.margins({ preset: 'letter', margins: { top: 600, right: 500, bottom: 600, left: 500 } });
assert.ok(816 - squeezed.left - squeezed.right >= 96 - 1);
assert.ok(1056 - squeezed.top - squeezed.bottom >= 96 - 1);
assert.equal(G.marginPresetName({ top: 48, right: 48, bottom: 48, left: 48 }), 'narrow');
assert.equal(G.marginPresetName({ top: 1, right: 2, bottom: 3, left: 4 }), 'custom');

// Pagination of a continuous sheet.
assert.equal(G.pageCount(0, 1056), 1);
assert.equal(G.pageCount(1056, 1056), 1);
assert.equal(G.pageCount(1057, 1056), 2);
assert.deepEqual(plain(G.pages({ preset: 'letter' }, 2500).breaks), [1056, 2112]);
assert.equal(G.pages({ preset: 'letter' }, 2500).totalHeight, 3168);

// Coordinate round trip at any zoom/pan.
for (const zoom of [0.25, 0.8, 1, 2.5]) for (const pan of [-300, 0, 140]) near(G.toDoc(G.toScreen(123.4, pan, zoom), pan, zoom), 123.4, 1e-9);

// Rulers: tick at doc 0 sits exactly where the page edge is drawn, minus the inset.
let r = G.rulerTicks({ length: 816, pan: 100, zoom: 1, units: 'in', viewportLength: 1200 });
assert.equal(r.ticks[0].label, '0'); near(r.ticks[0].pos, 100 - 26);
near(r.ticks[1].pos - r.ticks[0].pos, 96 * r.step);
// Zoom changes tick spacing and step; labels never exceed the page length.
r = G.rulerTicks({ length: 816, pan: 0, zoom: 0.25, units: 'in', viewportLength: 2000 });
assert.ok(r.step >= 2, 'coarser step when zoomed out');
assert.ok(r.ticks.every((t) => Number(t.label) <= 8.5 + 1e-9));
r = G.rulerTicks({ length: 816, pan: -480, zoom: 2, units: 'in', viewportLength: 600 });
assert.ok(Number(r.ticks[0].label) > 0, 'panned ruler starts at the first visible tick');
assert.ok(r.ticks.every((t) => t.pos >= -1e-9));
assert.equal(G.rulerTicks({ length: 816, units: 'mm', viewportLength: 900 }).ticks[0].label, '20', 'doc 0 is hidden under the ruler corner when unpanned');

// Measurement is in document units regardless of zoom.
const m = G.measureFromScreen({ x: 100, y: 100 }, { x: 292, y: 100 }, { x: 100, y: 100 }, 2);
near(G.measureLength(m), 96);
assert.equal(G.formatLength(96, 'in'), '1.00 in');
assert.equal(G.formatLength(96, 'cm'), '2.54 cm');
assert.equal(G.formatLength(96, 'mm'), '25.4 mm');
assert.equal(G.formatLength(96, 'px'), '96 px');

// Minimap anchored to all pages; viewport rectangle tracks pan/zoom.
const mm = G.minimap({ pageW: 816, pageH: 1056, count: 3, viewportW: 816, viewportH: 600, panX: 0, panY: 0, zoom: 1 });
assert.equal(mm.pages.length, 3);
near(mm.pages[1].y - mm.pages[0].y, 1056 * mm.scale);
assert.ok(mm.pages[2].y + mm.pages[2].h <= 82 + 1e-6, 'all pages fit in the box');
near(mm.view.y, mm.oy); near(mm.view.h, 600 * mm.scale);
const scrolled = G.minimap({ pageW: 816, pageH: 1056, count: 3, viewportW: 816, viewportH: 600, panX: 0, panY: -1056, zoom: 1 });
near(scrolled.view.y - mm.view.y, 1056 * mm.scale);
// Clicking the minimap centres the viewport on that document point.
const pan = G.panForMinimapPoint({ x: mm.ox + 408 * mm.scale, y: mm.oy + 1584 * mm.scale, scale: mm.scale, ox: mm.ox, oy: mm.oy, viewportW: 816, viewportH: 600, zoom: 1 });
assert.deepEqual(plain(pan), { panX: 0, panY: 300 - 1584 });

// Print CSS is from paper settings only.
assert.equal(G.printCss({ preset: 'letter', margins: { top: 96, right: 48, bottom: 96, left: 48 } }), '@page { size: 8.500in 11.000in; margin: 1.000in 0.500in 1.000in 0.500in; }');
assert.match(G.printCss({ preset: 'a4', orientation: 'landscape' }), /size: 11\.693in 8\.268in/);

// Read widths (standard keeps the pre-Phase 4 920px column).
assert.deepEqual(plain(readWidth('narrow')), { key: 'narrow', px: 680, maxWidth: 'min(100%, 680px)' });
assert.deepEqual(plain(readWidth('standard')), { key: 'standard', px: 920, maxWidth: 'min(100%, 920px)' });
assert.deepEqual(plain(readWidth('full')), { key: 'full', px: null, maxWidth: '100%' });
assert.deepEqual(plain(readWidth('bogus')).key, 'standard');

// Pane-aware tabs.
const tabState = sandbox.window.VAM.slateNotesTabPaneState;
const tabClick = sandbox.window.VAM.resolveSlateNotesTabClick;
const ws = { splitMode: true, leftId: 'local:a', rightId: 'notion:b' };
assert.deepEqual(plain(tabState({ ...ws, identity: 'local:a', activePane: 'left' })), { inA: true, inB: false, active: true, badge: 'A' });
assert.deepEqual(plain(tabState({ ...ws, identity: 'notion:b', activePane: 'left' })), { inA: false, inB: true, active: false, badge: 'B' });
assert.equal(tabState({ ...ws, identity: 'notion:b', activePane: 'right' }).active, true);
assert.equal(tabState({ ...ws, identity: 'local:c', activePane: 'right' }).badge, '');
assert.equal(tabState({ ...ws, leftId: 'x', rightId: 'x', identity: 'x', activePane: 'left' }).badge, 'A·B');
assert.deepEqual(plain(tabState({ splitMode: false, leftId: 'local:a', rightId: 'notion:b', identity: 'notion:b', activePane: 'right' })), { inA: false, inB: false, active: false, badge: '' });
assert.deepEqual(plain(tabClick({ ...ws, identity: 'local:c', activePane: 'right' })), { action: 'open', pane: 'right' });
assert.deepEqual(plain(tabClick({ ...ws, identity: 'local:a', activePane: 'right' })), { action: 'focus', pane: 'left' });
assert.deepEqual(plain(tabClick({ ...ws, identity: 'notion:b', activePane: 'left' })), { action: 'focus', pane: 'right' });
assert.deepEqual(plain(tabClick({ splitMode: false, leftId: 'a', rightId: 'b', identity: 'c', activePane: 'right' })), { action: 'open', pane: 'left' });

// Source contracts: persisted/compared document HTML never includes Page
// View chrome, and per-apply HUD/inspector text writes are change-guarded
// (unguarded writes re-trigger the viewer's MutationObserver every frame).
assert.equal(typeof sandbox.window.VAM.serializeSlateNotesSurface, 'function');
const withoutSerializer = bridge.slice(0, bridge.indexOf('function serializeSlateNotesSurface')) + bridge.slice(bridge.indexOf('VAM.serializeSlateNotesSurface ='));
assert.doesNotMatch(withoutSerializer, /\b(?:surface|el|right)\??\.innerHTML(?!\s*(?:=[^=]|\+=))/, 'surface HTML reads must use serializeSlateNotesSurface');
assert.match(bridge, /slatePvSetText\(hud\.firstElementChild/);
assert.match(bridge, /slatePvSetText\(btn, on \? 'On' : 'Off'\)/);
assert.match(bridge, /\[data-p4-relocated\]/, 'relocated controls are hidden, not removed');

console.log('slate-notes-page-view-geometry.test: PASS');
