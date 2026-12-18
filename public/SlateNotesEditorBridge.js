/**
 * Slate Notes editor bridge.
 *
 * The shipped Notes reader is a bundled React application. This bridge keeps
 * that reader intact and provides the production editor surface at its document
 * boundary, so editor state does not depend on brittle bundle internals.
 *
 * Phase 1: Full-Width Workspace Layout, Resizable & Collapsible Sidebars, Focus Mode.
 * Phase 2: Safe Document Target Resolver, Per-Document Draft Storage, Complete
 * Formatting Suite, Interactive Slash Menu, Safe Find/Replace, and Truthful State Lifecycle.
 */
(function () {
    'use strict';

    const VAM = (window.VAM = window.VAM || {});
    const DRAFT_KEY_PREFIX = 'slate-notes-editor-document-v2';
    const AUTOSAVE_DELAY = 650;
    // Existing editor contract markers: insertUnorderedList, insertOrderedList,
    // data-find, data-ai, execCommand, and dataset.slateEditorBridge remain supported by the compiled Notes toolbar.

    const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));

    const SN_ICON_PATHS = {
        note: '<path d="M4.5 2.5h5.2L12.5 5.3V13.5h-8z"/><path d="M9.5 2.5v3h3"/><path d="M6 8h5M6 10.5h3.5"/>',
        page: '<path d="M4.5 2.5h5.2L12.5 5.3V13.5h-8z"/><path d="M9.5 2.5v3h3"/>',
        database: '<ellipse cx="8" cy="4.2" rx="4.5" ry="1.7"/><path d="M3.5 4.2v3.6c0 .9 2 1.7 4.5 1.7s4.5-.8 4.5-1.7V4.2"/><path d="M3.5 7.8v3.8c0 .9 2 1.7 4.5 1.7s4.5-.8 4.5-1.7V7.8"/>',
        folder: '<path d="M2.5 4.2A1.2 1.2 0 0 1 3.7 3h2.8l1.2 1.4h4.6a1.2 1.2 0 0 1 1.2 1.2v6.2a1.2 1.2 0 0 1-1.2 1.2H3.7a1.2 1.2 0 0 1-1.2-1.2z"/>',
        notion: '<path d="M3.5 3.5l8.2-.7 1.3 1v8.7l-8.5.7-1-.9z"/><path d="M6 10.8V5.6l3.4 4.8V5.4"/>',
        obsidian: '<path d="M8 2.2l4 2.8-1 6.4-3 2.4-3.8-2.6 1-6z"/>',
        drive: '<path d="M6 3h4l3.5 6-2 3.5H4.5l-2-3.5z"/><path d="M4.5 12.5l3.5-6M9.5 12.5l-3.5-6"/>',
        search: '<circle cx="7" cy="7" r="4"/><path d="M10.2 10.2L13.5 13.5"/>',
        plus: '<path d="M8 3v10M3 8h10"/>',
        settings: '<circle cx="8" cy="8" r="2.2"/><path d="M8 2.3v1.4M8 12.3v1.4M2.3 8h1.4M12.3 8h1.4M4 4l1 1M11 11l1 1M12 4l-1 1M5 11l-1 1"/>',
        story: '<path d="M3 3.5h4.2c.5 0 .8.3.8.8v8.2c0-.4-.4-.7-.9-.7H3zm10 0H8.8c-.5 0-.8.3-.8.8v8.2c0-.4.4-.7.9-.7H13z"/>',
        chapter: '<path d="M4 2.5h8v11H4z"/><path d="M6.2 5.5h3.6M6.2 8h3.6M6.2 10.5h2.2"/>',
        scene: '<rect x="2.5" y="4" width="11" height="8" rx="1.2"/><path d="M2.5 6.8h11M5.5 4l-1.5 2.8M9 4l-1.5 2.8"/>',
        character: '<circle cx="8" cy="5.5" r="2.3"/><path d="M3.5 13c.5-2.3 2.2-3.5 4.5-3.5s4 1.2 4.5 3.5"/>',
        location: '<path d="M8 13.5s4-3.7 4-6.8a4 4 0 1 0-8 0c0 3.1 4 6.8 4 6.8z"/><circle cx="8" cy="6.7" r="1.4"/>',
        world: '<circle cx="8" cy="8" r="5.2"/><ellipse cx="8" cy="8" rx="2.3" ry="5.2"/><path d="M3 8h10"/>',
        timeline: '<circle cx="8" cy="8" r="5.2"/><path d="M8 5.2V8l2.2 1.4"/>',
        theme: '<path d="M8 2.5a3.8 3.8 0 0 0-2.1 7v1.5h4.2V9.5A3.8 3.8 0 0 0 8 2.5z"/><path d="M6.4 13h3.2"/>',
        research: '<path d="M6.2 3v3.5L3.3 12a1 1 0 0 0 .9 1.5h7.6a1 1 0 0 0 .9-1.5L9.8 6.5V3"/><path d="M5.2 3h5.6"/>',
        star: '<path d="M8 2.3l1.7 3.5 3.8.5-2.8 2.7.7 3.8L8 11l-3.4 1.8.7-3.8L2.5 6.3l3.8-.5z"/>',
        link: '<path d="M6.5 9.5l3-3M5.5 6.8L4.2 8.1a2.2 2.2 0 0 0 3.1 3.1l1.3-1.3M7.4 5l1.3-1.3a2.2 2.2 0 0 1 3.1 3.1l-1.3 1.3"/>',
        swap: '<path d="M3.5 5.5h8.5L9.8 3.3M12.5 10.5H4l2.2 2.2"/>',
        refresh: '<path d="M12.8 6.5A5 5 0 0 0 4 4.8M3.2 9.5A5 5 0 0 0 12 11.2"/><path d="M12.8 3.5v3h-3M3.2 12.5v-3h3"/>',
        warning: '<path d="M8 2.8l5.4 9.7H2.6z"/><path d="M8 6.5v3M8 11v.4"/>',
        close: '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>',
        sparkle: '<path d="M8 2l1.2 3.8L13 7l-3.8 1.2L8 12l-1.2-3.8L3 7l3.8-1.2z"/>',
        pin: '<path d="M5.5 3h5l-.8 3.6L11.5 9H8.6v4.5L8 14l-.6-.5V9H4.5l1.8-2.4z"/>',
        bot: '<rect x="3" y="5" width="10" height="8" rx="2"/><path d="M8 2.5v2.5M5.5 8.5h.01M10.5 8.5h.01M6 11h4"/>',
    };
    function snNavIcon(name, className = 'slate-nav-svg') {
        const body = SN_ICON_PATHS[name] || SN_ICON_PATHS.page;
        return `<svg class="${className}" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    }
    function emitStatusBarUpdate(doc, detail) {
        if (!doc || !detail) return;
        const win = doc.defaultView || window;
        try {
            win.dispatchEvent(new CustomEvent('slate-notes:status-update', { detail }));
            doc.dispatchEvent(new CustomEvent('slate-notes:status-update', { detail }));
        } catch (_) { /* ignore */ }
    }

    // R7.4: one fixed cascade order for every bridge-injected Notes sheet.
    // Features initialize lazily (navigator, panes, Page View, Settings), so
    // appending at first use made the cascade depend on timing. Each sheet now
    // takes its slot in this list; the React reader stylesheet stays first.
    const SLATE_NOTES_STYLE_ORDER = Object.freeze([
        'slate-notes-layout-styles',
        'slate-notes-phase3-nav-style',
        'slate-notes-navigator-prefs-style',
        'slate-phase9-style',
        'slate-notes-phase11-styles',
        'slate-phase9-layout-style',
        'slate-notes-loading-style',
        'slate-notes-resize-style',
        'slate-page-view-style',
        'slate-page-view-print-style',
        'slate-phase4-style',
        'slate-phase5-style',
    ]);
    function placeSlateNotesStyle(doc, style) {
        const rank = SLATE_NOTES_STYLE_ORDER.indexOf(style.id);
        const later = rank < 0 ? null : Array.from(doc.head.querySelectorAll('style[id]'))
            .find((el) => SLATE_NOTES_STYLE_ORDER.indexOf(el.id) > rank);
        if (later) doc.head.insertBefore(style, later); else doc.head.appendChild(style);
        return style;
    }
    VAM.SLATE_NOTES_STYLE_ORDER = SLATE_NOTES_STYLE_ORDER;
    VAM.placeSlateNotesStyle = placeSlateNotesStyle;

    // R7.6: styled dialogs. The React reader registers doc.__slateDialogs
    // (AppDialogHost) and every bridge alert/confirm/prompt goes through it.
    // The native fallback only runs if the reader has not mounted.
    function slateNotesDialogs(doc) {
        const api = doc && doc.__slateDialogs;
        if (api) return api;
        const win = (doc && doc.defaultView) || window;
        console.warn('[Slate Notes] styled dialogs unavailable; falling back to native dialogs');
        const text = (o) => (typeof o === 'string' ? o : [o.title, o.message].filter(Boolean).join('\n\n'));
        return {
            alert: async (o) => { win.alert(text(o)); },
            confirm: async (o) => win.confirm(text(o)),
            prompt: async (o) => win.prompt(text(o), typeof o === 'string' ? '' : (o.defaultValue || '')),
        };
    }
    VAM.slateNotesDialogs = slateNotesDialogs;

    // Phase 10 history requests are deliberately best-effort from the editor:
    // canonical note persistence remains local/provider-owned, while this
    // recovery layer may be unavailable without blocking editing.
    async function requestSlateNotesHistory(path, options = {}) {
        const response = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || `History request failed (${response.status})`);
        return payload;
    }

    const previewRequests = new Map();
    window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin || event.data?.type !== 'SLATE_NOTES_FILE_PREVIEW_RESULT') return;
        const pending = previewRequests.get(event.data.requestId);
        if (!pending) return;
        previewRequests.delete(event.data.requestId);
        clearTimeout(pending.timeout);
        if (event.data.ok) pending.resolve(event.data);
        else pending.reject(new Error(event.data.error || 'FILE_PREVIEW_REQUEST_FAILED'));
    });

    // Page View wraps the editable content in a sheet and adds rulers,
    // guides, minimap, HUD and page-break markers inside the same surface.
    // Every read that persists or compares document HTML must strip them.
    const SLATE_NOTES_CHROME_SELECTOR = '.slate-page-view-ruler-top,.slate-page-view-ruler-left,.slate-page-view-corner,.slate-page-view-guide,.slate-page-view-measure,.slate-page-view-minimap,.slate-page-view-hud,.slate-page-view-break,.slate-pv-pane-toolbar,[data-slate-chrome]';
    function serializeSlateNotesSurface(el) {
        if (!el) return '';
        const hasChrome = typeof el.querySelector === 'function' && (el.querySelector('.slate-page-view-world') || el.querySelector(SLATE_NOTES_CHROME_SELECTOR));
        if (!hasChrome) return el.innerHTML;
        const clone = el.cloneNode(true);
        clone.querySelectorAll(SLATE_NOTES_CHROME_SELECTOR).forEach((node) => node.remove());
        clone.querySelectorAll('.slate-page-view-world').forEach((world) => { while (world.firstChild) world.parentNode.insertBefore(world.firstChild, world); world.remove(); });
        return clone.innerHTML;
    }
    VAM.serializeSlateNotesSurface = serializeSlateNotesSurface;

    // W1.2: document export (Markdown / HTML / Plain text). Pure functions over
    // a DOM-like tree (nodeType, nodeName, childNodes, getAttribute, nodeValue)
    // so they run on the live editor surface and in node tests alike.
    const SLATE_EXPORT_BLOCKS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'HR', 'DL', 'DT', 'DD', 'DETAILS', 'SUMMARY']);
    const SLATE_EXPORT_SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SVG', 'CANVAS']);
    function slateExportTag(node) { return String(node && (node.tagName || node.nodeName) || '').toUpperCase(); }
    function slateExportChildren(node) { return Array.from((node && node.childNodes) || []); }
    function slateExportAttr(node, name) { return (node && typeof node.getAttribute === 'function' && node.getAttribute(name)) || ''; }
    function slateExportCollapse(text) { return String(text || '').replace(/[ \t\r\n\u00a0]+/g, ' '); }
    function slateExportMdEscape(text) { return String(text).replace(/([\\`*_\[\]])/g, '\\$1').replace(/^(\s*)([#>+-]|\d+\.)(\s)/, '$1\\$2$3'); }

    function slateNotesHtmlToMarkdown(root) {
        const inline = (node) => slateExportChildren(node).map(inlineNode).join('');
        function inlineNode(node) {
            if (node.nodeType === 3) return slateExportMdEscape(slateExportCollapse(node.nodeValue));
            if (node.nodeType !== 1) return '';
            const tag = slateExportTag(node);
            if (SLATE_EXPORT_SKIP.has(tag)) return '';
            if (tag === 'BR') return '  \n';
            if (tag === 'IMG') { const src = slateExportAttr(node, 'src'); return src ? `![${slateExportAttr(node, 'alt').replace(/[\[\]]/g, '')}](${src})` : ''; }
            const inner = inline(node);
            if (!inner.trim()) return inner;
            const wrap = (mark) => { const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/); return `${m[1]}${mark}${m[2]}${mark}${m[3]}`; };
            if (tag === 'STRONG' || tag === 'B') return wrap('**');
            if (tag === 'EM' || tag === 'I') return wrap('*');
            if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') return wrap('~~');
            if (tag === 'CODE') { const raw = node.textContent || ''; const fence = raw.includes('`') ? '``' : '`'; return `${fence}${raw}${fence}`; }
            if (tag === 'A') { const href = slateExportAttr(node, 'href'); return href && !/^javascript:/i.test(href) ? `[${inner.trim()}](${href})` : inner; }
            if (SLATE_EXPORT_BLOCKS.has(tag)) return ` ${inner} `;
            return inner;
        }
        const clean = (text) => text.replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n')).replace(/[ \t]{2,}(?!\n)/g, ' ').trim();
        function blocks(node, depth) {
            const out = [];
            let run = [];
            const flush = () => { const text = clean(run.join('')); if (text) out.push(text); run = []; };
            for (const child of slateExportChildren(node)) {
                const tag = child.nodeType === 1 ? slateExportTag(child) : '';
                if (child.nodeType === 1 && SLATE_EXPORT_SKIP.has(tag)) continue;
                if (child.nodeType !== 1 || !SLATE_EXPORT_BLOCKS.has(tag)) { run.push(inlineNode(child)); continue; }
                flush();
                const block = blockNode(child, depth);
                if (block) out.push(block);
            }
            flush();
            return out;
        }
        function list(node, depth) {
            const ordered = slateExportTag(node) === 'OL';
            let index = Number(slateExportAttr(node, 'start')) || 1;
            const indent = '   '.repeat(depth);
            return slateExportChildren(node).filter((c) => c.nodeType === 1 && slateExportTag(c) === 'LI').map((li) => {
                const marker = ordered ? `${index++}.` : '-';
                const parts = blocks(li, depth + 1);
                const [first = '', ...rest] = parts;
                const lines = [`${indent}${marker} ${first.replace(/\n/g, `\n${indent}   `)}`];
                rest.forEach((part) => lines.push(/^\s*([-*]|\d+\.) /.test(part) ? part : `${indent}   ${part.replace(/\n/g, `\n${indent}   `)}`));
                return lines.join('\n');
            }).join('\n');
        }
        function table(node) {
            const rows = [];
            const collect = (n) => slateExportChildren(n).forEach((c) => { const t = slateExportTag(c); if (t === 'TR') rows.push(c); else if (t === 'THEAD' || t === 'TBODY' || t === 'TFOOT') collect(c); });
            collect(node);
            if (!rows.length) return '';
            const cells = rows.map((tr) => slateExportChildren(tr).filter((c) => /^T[HD]$/.test(slateExportTag(c))).map((cell) => clean(inline(cell)).replace(/\|/g, '\\|').replace(/\n+/g, ' ')));
            const width = Math.max(...cells.map((r) => r.length), 1);
            const pad = (r) => Array.from({ length: width }, (_, i) => r[i] || '');
            const line = (r) => `| ${pad(r).join(' | ')} |`;
            return [line(cells[0]), `| ${Array(width).fill('---').join(' | ')} |`, ...cells.slice(1).map(line)].join('\n');
        }
        function blockNode(node, depth) {
            const tag = slateExportTag(node);
            const heading = /^H([1-6])$/.exec(tag);
            if (heading) { const text = clean(inline(node)).replace(/\n+/g, ' '); return text ? `${'#'.repeat(Number(heading[1]))} ${text}` : ''; }
            if (tag === 'UL' || tag === 'OL') return list(node, depth);
            if (tag === 'HR') return '---';
            if (tag === 'PRE') { const raw = String(node.textContent || '').replace(/\n$/, ''); const fence = raw.includes('```') ? '~~~' : '```'; return `${fence}\n${raw}\n${fence}`; }
            if (tag === 'BLOCKQUOTE') return blocks(node, depth).join('\n\n').split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
            if (tag === 'TABLE') return table(node);
            if (tag === 'LI') return list({ childNodes: [node], nodeType: 1, nodeName: 'UL', getAttribute: () => '' }, depth);
            return blocks(node, depth).join('\n\n');
        }
        return blocks(root, 0).filter(Boolean).join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
    }

    function slateNotesHtmlToText(root) {
        function inline(node) {
            if (node.nodeType === 3) return slateExportCollapse(node.nodeValue);
            if (node.nodeType !== 1) return '';
            const tag = slateExportTag(node);
            if (SLATE_EXPORT_SKIP.has(tag)) return '';
            if (tag === 'BR') return '\n';
            if (tag === 'IMG') { const alt = slateExportAttr(node, 'alt'); return alt ? `[${alt}]` : ''; }
            if (SLATE_EXPORT_BLOCKS.has(tag)) return ` ${blocks(node, 0).join(' ')} `;
            return slateExportChildren(node).map(inline).join('');
        }
        const clean = (t) => t.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').trim();
        function blocks(node, depth) {
            const out = []; let run = [];
            const flush = () => { const t = clean(run.join('')); if (t) out.push(t); run = []; };
            for (const child of slateExportChildren(node)) {
                const tag = child.nodeType === 1 ? slateExportTag(child) : '';
                if (child.nodeType === 1 && SLATE_EXPORT_SKIP.has(tag)) continue;
                if (child.nodeType !== 1 || !SLATE_EXPORT_BLOCKS.has(tag)) { run.push(inline(child)); continue; }
                flush();
                if (tag === 'UL' || tag === 'OL') {
                    let i = Number(slateExportAttr(child, 'start')) || 1;
                    const pad = '  '.repeat(depth);
                    slateExportChildren(child).filter((c) => slateExportTag(c) === 'LI').forEach((li) => {
                        const [first = '', ...rest] = blocks(li, depth + 1);
                        out.push(`${pad}${tag === 'OL' ? `${i++}.` : '-'} ${first}`);
                        rest.forEach((r) => out.push(r.startsWith(pad + '  ') ? r : `${pad}  ${r}`));
                    });
                } else if (tag === 'HR') out.push('----------');
                else if (tag === 'PRE') { const raw = String(child.textContent || '').replace(/\n$/, ''); if (raw) out.push(raw); }
                else if (tag === 'TABLE') {
                    const rows = []; const collect = (n) => slateExportChildren(n).forEach((c) => { const t = slateExportTag(c); if (t === 'TR') rows.push(c); else if (/^T(HEAD|BODY|FOOT)$/.test(t)) collect(c); });
                    collect(child);
                    const lines = rows.map((tr) => slateExportChildren(tr).filter((c) => /^T[HD]$/.test(slateExportTag(c))).map((c) => clean(inline(c)).replace(/\s+/g, ' ')).join('\t'));
                    if (lines.length) out.push(lines.join('\n'));
                } else out.push(...blocks(child, depth));
            }
            flush();
            return out;
        }
        const listy = (line) => /^\s*(-|\d+\.) /.test(line);
        const parts = blocks(root, 0);
        return parts.reduce((acc, part, i) => acc + (i === 0 ? '' : (listy(part) && listy(parts[i - 1]) ? '\n' : '\n\n')) + part, '').trim() + '\n';
    }

    function slateNotesExportFilename(title, ext) {
        const base = String(title || 'untitled').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'untitled';
        return `${base}.${ext}`;
    }
    function slateExportEscapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

    /* Builds { filename, mime, body } for one document. `html` is the editor
     * HTML (already free of Page View chrome); `title` is the document title.
     * The title is prepended only if the content does not already open with it. */
    function slateNotesBuildExport(doc, { title = 'Untitled', html = '', format = 'md' } = {}) {
        const scratch = doc.implementation.createHTMLDocument('export');
        const root = scratch.createElement('div');
        root.innerHTML = String(html || '');
        root.querySelectorAll('script,style,template,iframe,object,embed,button,input,select,textarea').forEach((n) => n.remove());
        root.querySelectorAll('*').forEach((el) => Array.from(el.attributes).forEach((a) => {
            if (/^on/i.test(a.name) || a.name === 'contenteditable' || a.name === 'spellcheck' || (a.name === 'href' && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
        }));
        const firstBlock = Array.from(root.children).find((el) => (el.textContent || '').trim());
        const opensWithTitle = !!firstBlock && /^H[1-2]$/.test(firstBlock.tagName) && firstBlock.textContent.trim().toLowerCase() === String(title).trim().toLowerCase();
        if (!opensWithTitle && String(title).trim()) {
            const h1 = scratch.createElement('h1'); h1.textContent = String(title).trim(); root.insertBefore(h1, root.firstChild);
        }
        if (format === 'md') return { filename: slateNotesExportFilename(title, 'md'), mime: 'text/markdown;charset=utf-8', body: slateNotesHtmlToMarkdown(root) };
        if (format === 'txt') return { filename: slateNotesExportFilename(title, 'txt'), mime: 'text/plain;charset=utf-8', body: slateNotesHtmlToText(root) };
        if (format === 'html') {
            const body = `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="generator" content="Slate Notes">\n<title>${slateExportEscapeHtml(String(title).trim() || 'Untitled')}</title>\n<style>\nbody{max-width:46rem;margin:2.5rem auto;padding:0 1.25rem;font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1d1d1f;background:#fff}\nh1,h2,h3,h4{line-height:1.25;margin:1.6em 0 .5em}h1{font-size:2rem;margin-top:0}\nimg{max-width:100%;height:auto}pre{background:#f5f5f7;padding:.9rem 1rem;border-radius:6px;overflow:auto}\ncode{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em}\nblockquote{margin:1em 0;padding:.1em 1em;border-left:3px solid #d2d2d7;color:#515154}\ntable{border-collapse:collapse;margin:1em 0}th,td{border:1px solid #d2d2d7;padding:.4em .7em;text-align:left}\n</style>\n</head>\n<body>\n${root.innerHTML}\n</body>\n</html>\n`;
            return { filename: slateNotesExportFilename(title, 'html'), mime: 'text/html;charset=utf-8', body };
        }
        throw new Error(`Unsupported export format: ${format}`);
    }
    function slateNotesDownload(doc, { filename, mime, body }) {
        const blob = new Blob([body], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    function slateNotesPrintDocument(doc, html) {
        doc.getElementById('slate-notes-print-frame')?.remove();
        const frame = doc.createElement('iframe');
        frame.id = 'slate-notes-print-frame';
        frame.setAttribute('aria-hidden', 'true');
        frame.setAttribute('sandbox', 'allow-modals allow-same-origin');
        frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
        frame.addEventListener('load', () => {
            const win = frame.contentWindow;
            if (!win) return;
            win.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 0));
            win.focus();
            win.print();
        }, { once: true });
        frame.srcdoc = html;
        doc.body.appendChild(frame);
    }
    /* W1.3: document status for every document (local, Notion, Google...).
     * Story Vault keeps its own storyMetadata status; this is a separate,
     * Slate-owned map keyed by "<source>:<id>", so status never touches the
     * document's content and works for read-only sources. */
    const SLATE_NOTES_DOCUMENT_STATUSES = ['Draft', 'In Progress', 'Review', 'Complete', 'Archived'];
    const SLATE_NOTES_DOCUMENT_STATUS_KEY = 'slate_notes_document_status_v1';
    function slateNotesDocumentKey(note) {
        if (!note || note.id == null || note.id === '') return null;
        const source = note.isLocal === false || (note.source && note.source !== 'local' && note.source !== 'slate-notes') ? (note.source || 'external') : 'local';
        return `${source}:${note.id}`;
    }
    function readSlateNotesDocumentStatuses(storage) {
        try { const parsed = JSON.parse(storage?.getItem(SLATE_NOTES_DOCUMENT_STATUS_KEY) || '{}'); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; } catch (_) { return {}; }
    }
    function getSlateNotesDocumentStatus(storage, note) {
        const key = slateNotesDocumentKey(note);
        const value = key ? readSlateNotesDocumentStatuses(storage)[key]?.status : null;
        return SLATE_NOTES_DOCUMENT_STATUSES.includes(value) ? value : '';
    }
    function setSlateNotesDocumentStatus(storage, note, status) {
        const key = slateNotesDocumentKey(note);
        if (!key || !storage) return false;
        if (status && !SLATE_NOTES_DOCUMENT_STATUSES.includes(status)) return false;
        const all = readSlateNotesDocumentStatuses(storage);
        if (status) all[key] = { status, updatedAt: new Date().toISOString() };
        else delete all[key];
        storage.setItem(SLATE_NOTES_DOCUMENT_STATUS_KEY, JSON.stringify(all));
        return true;
    }
    VAM.SlateNotesDocumentStatus = { statuses: SLATE_NOTES_DOCUMENT_STATUSES, storageKey: SLATE_NOTES_DOCUMENT_STATUS_KEY, keyFor: slateNotesDocumentKey, get: getSlateNotesDocumentStatus, set: setSlateNotesDocumentStatus };

    /* W1.4: reading positions and bookmarks. Slate-owned state keyed by
     * document ("<source>:<id>"), never written into the document itself.
     * Positions are per pane (A/B) so split-view sessions stay independent;
     * bookmarks are per document and there can be many. Offsets are stored as
     * a ratio of the scrollable height plus the raw scrollTop. */
    const SLATE_NOTES_READING_STATE_KEY = 'slate_notes_reading_state_v1';
    const SLATE_NOTES_MAX_BOOKMARKS = 100;
    function readSlateNotesReadingState(storage) {
        try { const parsed = JSON.parse(storage?.getItem(SLATE_NOTES_READING_STATE_KEY) || '{}'); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; } catch (_) { return {}; }
    }
    function writeSlateNotesReadingState(storage, all) {
        try { storage?.setItem(SLATE_NOTES_READING_STATE_KEY, JSON.stringify(all)); return true; } catch (_) { return false; }
    }
    function slateNotesScrollRatio(el) {
        const range = Math.max(0, (el?.scrollHeight || 0) - (el?.clientHeight || 0));
        return range > 0 ? Math.min(1, Math.max(0, (el.scrollTop || 0) / range)) : 0;
    }
    const SlateNotesReadingState = {
        storageKey: SLATE_NOTES_READING_STATE_KEY,
        getPosition(storage, docKey, paneId) {
            const entry = docKey ? readSlateNotesReadingState(storage)[docKey] : null;
            return entry?.positions?.[paneId === 'B' ? 'B' : 'A'] || null;
        },
        savePosition(storage, docKey, paneId, el, now = new Date().toISOString()) {
            if (!docKey || !el) return false;
            const all = readSlateNotesReadingState(storage);
            const entry = all[docKey] || (all[docKey] = {});
            entry.positions = entry.positions || {};
            entry.positions[paneId === 'B' ? 'B' : 'A'] = { ratio: slateNotesScrollRatio(el), scrollTop: Math.round(el.scrollTop || 0), updatedAt: now };
            return writeSlateNotesReadingState(storage, all);
        },
        listBookmarks(storage, docKey) {
            const entry = docKey ? readSlateNotesReadingState(storage)[docKey] : null;
            return Array.isArray(entry?.bookmarks) ? entry.bookmarks.slice() : [];
        },
        addBookmark(storage, docKey, bookmark) {
            if (!docKey || !bookmark) return null;
            const all = readSlateNotesReadingState(storage);
            const entry = all[docKey] || (all[docKey] = {});
            entry.bookmarks = Array.isArray(entry.bookmarks) ? entry.bookmarks : [];
            const created = {
                id: bookmark.id || `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
                label: String(bookmark.label || 'Bookmark').slice(0, 120),
                ratio: Math.min(1, Math.max(0, Number(bookmark.ratio) || 0)),
                scrollTop: Math.max(0, Math.round(Number(bookmark.scrollTop) || 0)),
                createdAt: bookmark.createdAt || new Date().toISOString(),
            };
            entry.bookmarks.push(created);
            entry.bookmarks.sort((a, b) => a.ratio - b.ratio);
            if (entry.bookmarks.length > SLATE_NOTES_MAX_BOOKMARKS) entry.bookmarks = entry.bookmarks.slice(-SLATE_NOTES_MAX_BOOKMARKS);
            return writeSlateNotesReadingState(storage, all) ? created : null;
        },
        removeBookmark(storage, docKey, bookmarkId) {
            const all = readSlateNotesReadingState(storage);
            const entry = all[docKey];
            if (!entry || !Array.isArray(entry.bookmarks)) return false;
            const before = entry.bookmarks.length;
            entry.bookmarks = entry.bookmarks.filter(b => b.id !== bookmarkId);
            return entry.bookmarks.length !== before && writeSlateNotesReadingState(storage, all);
        },
        /** Scroll target for a stored offset in the element's current layout. */
        targetScrollTop(el, saved) {
            const range = Math.max(0, (el?.scrollHeight || 0) - (el?.clientHeight || 0));
            if (!saved || range <= 0) return 0;
            return Math.round(saved.ratio > 0 ? saved.ratio * range : Math.min(saved.scrollTop || 0, range));
        },
    };
    /** Label for a bookmark: the nearest heading at or above the viewport top. */
    function slateNotesBookmarkLabel(pane) {
        if (!pane) return 'Bookmark';
        const top = pane.getBoundingClientRect().top;
        let label = '';
        for (const heading of pane.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
            if (heading.closest('[data-slate-chrome],.slate-pv-pane-toolbar')) continue;
            if (heading.getBoundingClientRect().top - top <= 24) label = heading.textContent.trim();
            else break;
        }
        return (label || `${Math.round(slateNotesScrollRatio(pane) * 100)}% through`).slice(0, 120);
    }
    VAM.SlateNotesReadingState = SlateNotesReadingState;

    /* W1.5: Universal Search uses the shared search coordinator, loaded once
     * into the shell from the same folder as this bridge. */
    let slateNotesSearchCoordinatorLoad = null;
    function loadSlateNotesSearchCoordinator() {
        if (VAM.SlateNotesSearchCoordinator) return Promise.resolve(VAM.SlateNotesSearchCoordinator);
        if (slateNotesSearchCoordinatorLoad) return slateNotesSearchCoordinatorLoad;
        slateNotesSearchCoordinatorLoad = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = './src/ui/windows/slate-notes/SlateNotesSearchCoordinator.js';
            script.async = true;
            script.onload = () => (VAM.SlateNotesSearchCoordinator ? resolve(VAM.SlateNotesSearchCoordinator) : reject(new Error('Search coordinator did not register.')));
            script.onerror = () => { slateNotesSearchCoordinatorLoad = null; reject(new Error('Search coordinator failed to load.')); };
            document.head.appendChild(script);
        });
        return slateNotesSearchCoordinatorLoad;
    }
    VAM.slateNotesHtmlToMarkdown = slateNotesHtmlToMarkdown;
    VAM.slateNotesHtmlToText = slateNotesHtmlToText;
    VAM.slateNotesExportFilename = slateNotesExportFilename;
    VAM.slateNotesBuildExport = slateNotesBuildExport;

    function requestUniversalPreview(reference = {}) {
        const path = String(reference.path || '').trim();
        if (!path || window.parent === window) return Promise.reject(new Error('AUTHORIZED_LOCAL_FILE_REFERENCE_REQUIRED'));
        const requestId = `notes-preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        return new Promise((resolve, reject) => {
            const timeout = window.setTimeout(() => {
                previewRequests.delete(requestId);
                reject(new Error('FILE_PREVIEW_REQUEST_TIMED_OUT'));
            }, 10000);
            previewRequests.set(requestId, { resolve, reject, timeout });
            window.parent.postMessage({
                type: 'SLATE_NOTES_FILE_PREVIEW_REQUEST',
                requestId,
                reference: { ...reference, path, source: 'LOCAL' },
            }, window.location.origin);
        });
    }

    /**
     * 2.1 — Central Resolver: resolveSlateNotesEditorTarget
     * Returns the exact editable document surface element, or null if no document is open.
     * Never falls back to #root or dashboard chrome.
     */
    function resolveSlateNotesEditorTarget(doc) {
        if (!doc) return null;

        // If dashboard hero header is present and no article canvas exists, return null
        const dashboardHeader = doc.getElementById('dashboard-hero-header');
        const articleCanvas = doc.getElementById('reading-article-canvas') || doc.querySelector('article');

        if (!articleCanvas) {
            return null;
        }

        // Target the inner article body container if available, or the article canvas itself
        const bodyContainer = articleCanvas.querySelector('.px-6, .sm\\:px-12, .md\\:px-20') || articleCanvas;
        return bodyContainer;
    }

    /**
     * Derive a stable per-document identity key.
     */
    function resolveDocumentIdentity(doc, surface) {
        // Check for document ID in dataset (local notes or connected docs)
        const canvasEl = doc.getElementById('reading-article-canvas') || surface;
        if (canvasEl?.dataset?.documentId) {
            const id = canvasEl.dataset.documentId;
            const src = canvasEl.dataset.source || (id.startsWith('local-note-') ? 'local' : 'google');
            return { id, source: src, key: `${DRAFT_KEY_PREFIX}:${src}:${id}` };
        }

        // Check for active note title in H1 or canvas
        const h1 = doc.querySelector('#reading-article-canvas h1, article h1, main h1');
        const titleText = (h1?.textContent || '').trim();

        if (titleText) {
            // Generate clean slug from title
            const slug = titleText.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60);
            const id = slug || 'welcome-note';
            /* R1.7: freeze the resolved identity onto the surface so later
             * H1 edits cannot fork the draft key. The first-resolved slug is
             * preserved (existing draft keys keep working); no user data is
             * migrated or rewritten. */
            try {
                if (canvasEl) {
                    canvasEl.dataset.documentId = id;
                    if (!canvasEl.dataset.source) canvasEl.dataset.source = 'local';
                }
            } catch (_) { /* read-only surface */ }
            return { id, source: 'local', key: `${DRAFT_KEY_PREFIX}:local:${id}` };
        }

        return { id: 'active-note', source: 'local', key: `${DRAFT_KEY_PREFIX}:local:active-note` };
    }

    function selectionIsInside(selection, element) {
        if (!selection || !selection.rangeCount || !element) return false;
        const range = selection.getRangeAt(0);
        return element.contains(range.commonAncestorContainer) || element === range.commonAncestorContainer;
    }

    function injectLayoutStyles(doc) {
        if (doc.getElementById('slate-notes-layout-styles')) return;
        const style = doc.createElement('style');
        style.id = 'slate-notes-layout-styles';
        style.textContent = `
            /* ============================================================ */
            /* PHASE 1 & 2: FULL-WIDTH WORKSPACE & EDITOR STYLES            */
            /* ============================================================ */

            .lg\\:flex-row,
            [class*="flex-col"][class*="lg:flex-row"] {
                display: flex !important;
                flex-direction: row !important;
                width: 100% !important;
                max-width: 100% !important;
                min-height: 0 !important;
                overflow: hidden !important;
            }

            /* R6.6: narrow windows — open sidebars become temporary overlay
             * panels instead of being hidden or squeezing the workspace.
             * Open document sessions are never discarded. */

            /* Quick sidebar toggle buttons */
            .slate-sidebar-toggle-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 22px;
                height: 22px;
                border-radius: 5px;
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.12);
                color: #A1A1A6;
                cursor: pointer;
                font-size: 11px;
                line-height: 1;
                transition: all 0.15s ease;
            }
            .slate-sidebar-toggle-btn:hover {
                background: rgba(255, 144, 56, 0.16);
                border-color: rgba(255, 144, 56, 0.45);
                color: var(--sn-accent-text, #FF9038);
            }
            .slate-left-collapse-btn, .slate-right-collapse-btn {
                flex: 0 0 28px;
                width: 28px;
                height: 28px;
                min-width: 28px;
                min-height: 28px;
                padding: 0;
                border: 0;
                border-radius: 6px;
                background: transparent;
                color: #A1A1A6;
            }
            .slate-left-collapse-btn:hover, .slate-right-collapse-btn:hover {
                background: #303033;
                border: 0;
                color: #FF9038;
            }
            .slate-left-collapse-btn svg, .slate-right-collapse-btn svg {
                width: 14px;
                height: 14px;
                fill: none;
                stroke: currentColor;
                stroke-width: 1.75;
                stroke-linecap: round;
                stroke-linejoin: round;
            }

            .slate-floating-toggle-left,
            .slate-floating-toggle-right {
                position: fixed;
                top: 66px;
                z-index: 99999;
                align-items: center;
                justify-content: center;
                width: 26px;
                height: 28px;
                background: rgba(15, 23, 42, 0.88);
                border: 1px solid rgba(147, 179, 220, 0.35);
                backdrop-filter: blur(8px);
                color: #C9C9CE;
                border-radius: 0 6px 6px 0;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(0,0,0,0.3);
                font-size: 11px;
                transition: all 0.15s ease;
            }
            .slate-floating-toggle-right { right: 0; border-radius: 6px 0 0 6px; }
            .slate-floating-toggle-left:hover, .slate-floating-toggle-right:hover {
                background: rgba(245, 158, 11, 0.25);
                color: #fff;
                border-color: rgba(245, 158, 11, 0.6);
            }

            /* ============================================================ */
            /* PHASE 3: SLATE NOTES NAVIGATOR STYLES                        */
            /* ============================================================ */

            .slate-notes-navigator {
                display: flex;
                flex-direction: column;
                font-family: 'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 12px;
                overflow: hidden;
            }

            .slate-nav-header {
                display: flex;
                flex-direction: column;
                gap: 8px;
                flex-shrink: 0;
            }

            .slate-nav-title-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
            }

            .slate-nav-title {
                font-size: 11px;
                font-weight: 700;
                letter-spacing: 0.8px;
                text-transform: uppercase;
                color: #A1A1A6;
                font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .slate-nav-title svg, .slate-nav-title span.nav-icon {
                color: var(--sn-accent);
            }

            .slate-nav-search-bar {
                position: relative;
                display: flex;
                align-items: center;
                gap: 5px;
            }
            /* R5.1: New Page button shares the search field row */
            .slate-nav-search-bar .slate-nav-compact-btn { flex: 0 0 auto; width: 26px; align-self: center; }
            .slate-nav-search-bar .slate-nav-search-input { flex: 1 1 auto; min-width: 0; }
            .slate-nav-search-bar .slate-nav-search-icon { position: static; transform: none; flex: 0 0 auto; }

            .slate-nav-search-input {
                padding: 5px 24px 5px 24px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                transition: all 0.15s ease;
            }

            .slate-nav-search-input:focus {
                border-color: rgba(245, 158, 11, 0.5);
                background: rgba(0, 0, 0, 0.5);
                box-shadow: 0 0 0 1px rgba(245, 158, 11, 0.25);
            }

            .slate-nav-search-icon {
                left: 7px;
                top: 50%;
                color: #8A8D94;
                pointer-events: none;
            }

            .slate-nav-search-clear {
                position: absolute;
                right: 6px;
                top: 50%;
                color: #8A8D94;
                border: none;
                cursor: pointer;
                font-size: 11px;
                padding: 0 2px;
                line-height: 1;
            }
            .slate-nav-search-clear:hover { color: #f87171; }
            /* R4.2: compact navigator chrome. */
            .slate-nav-compact-btn { display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; border:1px solid transparent; border-radius:6px; color:var(--sn-text-secondary,#A1A1A6); font:inherit; font-size:14px; line-height:1; cursor:pointer; }
            .slate-nav-compact-btn:hover { background:var(--sn-surface-hover,#303033); color:var(--sn-text,#F2F2F3); }
            .slate-nav-ws-label { flex: 0 0 auto; }
            /* R4.2: indentation guides for tree depth. */
            .slate-notion-tree-row, .slate-group-row, .slate-group-ref-row { --guide-color: var(--sn-border, rgba(255,255,255,.07)); }
            .slate-notion-tree-row::before, .slate-group-row::before, .slate-group-ref-row::before { content:''; position:absolute; left:calc(var(--depth, 0) * 12px); top:0; bottom:0; width:1px; background:transparent; }
            .slate-notion-tree-row[style*="--depth:1"]::before, .slate-group-row[style*="--depth:1"]::before { background:var(--guide-color); }
            /* R4.4: drop indicators — before/after edges and into highlight. */
            .slate-group-row.is-drop-above, .slate-group-row.is-drop-below { box-shadow:none; }
            .slate-group-row.is-drop-above { border-top:2px solid var(--sn-accent,#FF9038) !important; }
            .slate-group-row.is-drop-below { border-bottom:2px solid var(--sn-accent,#FF9038) !important; }
            .slate-group-row.is-drop-target { outline:1px solid var(--sn-accent-strong, rgba(255,144,56,.42)); outline-offset:-1px; }
            /* R4.2/R4.4: secondary controls reveal on hover. */
            .slate-group-actions, .slate-group-ref-remove, .slate-nav-item-action-btn { opacity:0; transition:opacity .12s ease; }
            .slate-group-row:hover .slate-group-actions, .slate-group-ref-row:hover .slate-group-ref-remove, .slate-nav-section-header:hover .slate-nav-item-action-btn { opacity:1; }
            .slate-group-row:focus-within .slate-group-actions { opacity:1; }
            /* R4.2: restrained selection — the row background is the
             * indicator; orange is a 2px left edge only. */
            .slate-nav-item.is-active-doc, .slate-notion-tree-row.is-active-doc, .slate-group-ref-row.is-active-doc { background:var(--sn-surface-hover,#303033); box-shadow:inset 2px 0 0 var(--sn-accent,#FF9038); }
            /* R4.8: source trees align with the continuous explorer. */

            .slate-nav-tree {
                flex: 1;
                overflow-x: hidden;
            }

            /* Custom thin dark scrollbar */
            .slate-nav-tree::-webkit-scrollbar { width: 5px; }
            .slate-nav-tree::-webkit-scrollbar-track { background: transparent; }
            .slate-nav-tree::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 3px; }
            .slate-nav-tree::-webkit-scrollbar-thumb:hover { background: rgba(245, 158, 11, 0.3); }

            .slate-nav-section-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                font-weight: 700;
                text-transform: uppercase;
                cursor: pointer;
                border-radius: 4px;
                transition: color 0.12s ease;
            }
            .slate-nav-section-header:hover {
                color: #C9C9CE;
                background: rgba(255, 255, 255, 0.02);
            }

            .slate-nav-section-title {
                display: flex;
                align-items: center;
                gap: 5px;
            }

            .slate-nav-chevron {
                font-size: 11px;
                transition: transform 0.15s ease;
                color: #8A8D94;
            }

            .slate-nav-section.is-collapsed .slate-nav-chevron {
                transform: rotate(-90deg);
            }
            .slate-nav-section.is-collapsed .slate-nav-section-body {
                display: none;
            }

            .slate-nav-count-badge {
                font-size: 11px;
                color: #A1A1A6;
                font-family: ui-monospace, monospace;
            }

            .slate-nav-item {
                display: flex;
                align-items: center;
                gap: 7px;
                cursor: pointer;
                transition: all 0.12s ease;
                position: relative;
            }

            .slate-nav-item:hover {
                background: rgba(255, 255, 255, 0.04);
                color: #F2F2F3;
            }

            .slate-nav-item.is-active {
                background: rgba(245, 158, 11, 0.12);
                color: #fef3c7;
                font-weight: 600;
                border-left: 2px solid #f59e0b;
                padding-left: 6px;
            }

            .slate-nav-status-badge {
                font-size: 11px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                text-transform: uppercase;
                flex-shrink: 0;
            }

            .status-local, .status-connected, .status-available {
                color: #4ade80;
                background: rgba(74, 222, 128, 0.12);
                border: 1px solid rgba(74, 222, 128, 0.25);
            }
            .status-expired, .status-auth-expired {
                color: #fbbf24;
                background: rgba(251, 191, 36, 0.12);
                border: 1px solid rgba(251, 191, 36, 0.25);
            }
            .status-degraded, .status-auth-required, .status-no-access, .status-rate-limited {
                color: #fbbf24;
                background: rgba(251, 191, 36, 0.12);
                border: 1px solid rgba(251, 191, 36, 0.25);
            }
            .status-not-connected, .status-not-configured, .status-unavailable {
                color: #8A8D94;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
            }
            .status-error {
                color: #f87171;
                background: rgba(248, 113, 113, 0.12);
                border: 1px solid rgba(248, 113, 113, 0.25);
            }

            .slate-notion-nav-panel { margin: 3px 4px 5px; border-radius: 5px; overflow: hidden; }
            .slate-notion-nav-source-row { display:flex; align-items:center; gap:5px; min-height:26px; padding:4px 6px; cursor:pointer; color:#C9C9CE; }
            .slate-notion-nav-source-row:hover, .slate-notion-nav-group-title:hover { background:rgba(255,255,255,0.04); }
            .slate-notion-refresh-btn { border:0; color:#A1A1A6; cursor:pointer; padding:1px 3px; }
            .slate-notion-refresh-btn:hover { color:#fbbf24; }
            .slate-notion-nav-body { padding:3px 5px 6px; background:rgba(0,0,0,0.12); }
            .slate-notion-search-row { display:flex; gap:4px; margin-bottom:4px; }
            .slate-notion-search-row input { flex:1; min-width:0; padding:4px 6px; color:#E3E3E7; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.1); border-radius:4px; font-size: 11px; outline:none; }
            .slate-notion-search-row button { border:0; color:#A1A1A6; cursor:pointer; }
            .slate-notion-nav-group { margin-top:3px; }
            .slate-notion-nav-group-title { width:100%; display:flex; align-items:center; gap:5px; border:0; color:#A1A1A6; cursor:pointer; font-size: 11px; letter-spacing:.5px; font-weight:700; text-align:left; }
            .slate-notion-nav-group-title .slate-nav-count-badge { margin-left:auto; }
            .slate-notion-nav-list { max-height:180px; overflow:auto; padding-left:8px; }
            .slate-notion-nav-item { width:100%; display:flex; align-items:center; gap:4px; border:0; border-left:2px solid transparent; background:transparent; color:#C9C9CE; cursor:pointer; padding:4px 4px; text-align:left; font-size: 11px; }
            .slate-notion-nav-item:hover { background:rgba(255,255,255,0.05); color:#fff; }
            .slate-notion-nav-item.is-active-doc { border-left-color:#f59e0b; background:rgba(245,158,11,0.12); color:#fef3c7; }
            .slate-notion-nav-empty, .slate-notion-nav-error { padding:5px; color:#8A8D94; font-size: 11px; }
            .slate-notion-nav-error { color:#fbbf24; }
            .slate-notion-load-more { width:100%; margin-top:3px; border:1px solid rgba(245,158,11,.3); background:rgba(245,158,11,.08); color:#fbbf24; border-radius:3px; font-size: 11px; padding:3px; cursor:pointer; }
            #reading-article-canvas .slate-notion-callout { margin:1em 0; padding:12px 14px; border-left:3px solid #f59e0b; background:rgba(245,158,11,.08); border-radius:4px; }
            #reading-article-canvas details { margin:12px 0; padding:8px 12px; border:1px solid rgba(148,163,184,.24); border-radius:5px; background:rgba(148,163,184,.05); }
            #reading-article-canvas details > summary { cursor:pointer; font-weight:700; color:inherit; }
            #reading-article-canvas table { width:100%; }
            #reading-article-canvas th, #reading-article-canvas td { padding:8px 10px; border:1px solid rgba(148,163,184,.3); text-align:left; vertical-align:top; }
            #reading-article-canvas th { background:rgba(148,163,184,.1); font-weight:700; }
            #reading-article-canvas ul, #reading-article-canvas ol { padding-left:1.6em; margin:.5em 0 1em; }

            .slate-nav-dirty-dot {
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background: #f59e0b;
                box-shadow: 0 0 6px rgba(245, 158, 11, 0.8);
                margin-left: 4px;
                flex-shrink: 0;
            }

            /* Phase 7: Sync Badges & External Sources */
            .slate-sync-badge {
                font-size: 11px;
                font-family: ui-monospace, monospace;
                padding: 1px 6px;
                border-radius: 3px;
                letter-spacing: 0.4px;
            }
            .sync-synced { color: #4ade80; background: rgba(74, 222, 128, 0.12); border: 1px solid rgba(74, 222, 128, 0.3); }
            .sync-dirty { color: #fbbf24; background: rgba(251, 191, 36, 0.12); border: 1px solid rgba(251, 191, 36, 0.3); }
            .sync-saving { color: #FF9038; background: rgba(255, 144, 56, 0.12); border: 1px solid rgba(255, 144, 56, 0.3); }
            .sync-remote-changed, .sync-conflict { color: #f87171; background: rgba(248, 113, 113, 0.15); border: 1px solid rgba(248, 113, 113, 0.4); animation: pulse 2s infinite; }
            .sync-read-only { color: #A1A1A6; background: rgba(160, 160, 160, 0.1); border: 1px solid rgba(255, 255, 255, 0.12); }
            .sync-offline, .sync-auth-required { color: #FF9038; background: rgba(255, 144, 56, 0.12); border: 1px solid rgba(255, 144, 56, 0.3); }

            .slate-conflict-modal {
                position: fixed;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(0, 0, 0, 0.75);
                backdrop-filter: blur(8px);
                z-index: 2147483600;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
            }
            .slate-conflict-dialog {
                background: #262628;
                border: 1px solid #f87171;
                border-radius: 8px;
                box-shadow: 0 20px 60px rgba(0,0,0,0.8), 0 0 20px rgba(248, 113, 113, 0.2);
                width: 100%;
                max-width: 680px;
                max-height: 85vh;
                display: flex;
                flex-direction: column;
                overflow: hidden;
            }
            .slate-conflict-header {
                padding: 12px 16px;
                background: rgba(239, 68, 68, 0.15);
                border-bottom: 1px solid rgba(239, 68, 68, 0.3);
                display: flex;
                align-items: center;
                justify-content: space-between;
            }
            .slate-conflict-body {
                padding: 16px;
                overflow-y: auto;
                flex: 1;
                font-size: 11.5px;
                color: #C9C9CE;
            }
            .slate-diff-container {
                background: #030712;
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 6px;
                font-family: ui-monospace, monospace;
                font-size: 11px;
                line-height: 1.5;
                margin: 10px 0;
                max-height: 240px;
                overflow-y: auto;
            }
            .slate-diff-row {
                padding: 2px 8px;
                white-space: pre-wrap;
                word-break: break-all;
            }
            .slate-diff-added { background: rgba(34, 197, 94, 0.15); color: #86efac; }
            .slate-diff-removed { background: rgba(239, 68, 68, 0.15); color: #fca5a5; }
            .slate-diff-unchanged { color: #8A8D94; }

            .slate-format-warning {
                padding: 6px 10px;
                border-radius: 4px;
                background: rgba(245, 158, 11, 0.1);
                border: 1px solid rgba(245, 158, 11, 0.25);
                color: #fbbf24;
                margin: 6px 0;
            }

            /* Folder nodes */
            .slate-nav-folder-header {
                display: flex;
                align-items: center;
                gap: 6px;
                padding: 3px 6px;
                border-radius: 4px;
                color: #C9C9CE;
                cursor: pointer;
                font-size: 11.5px;
                font-weight: 500;
                transition: background 0.12s ease;
            }
            .slate-nav-folder-header:hover {
                background: rgba(255, 255, 255, 0.04);
                color: #fff;
            }
            .slate-nav-folder-header .folder-chevron {
                font-size: 11px;
                color: #8A8D94;
                transition: transform 0.15s ease;
            }

            /* Tags */
            /* Context Menu */
            .slate-nav-context-menu {
                position: fixed;
                z-index: 2147483010;
                min-width: 170px;
                background: rgba(38, 38, 40, 0.96);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 8px;
                padding: 4px;
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
                backdrop-filter: blur(14px);
                font-family: inherit;
                font-size: 11px;
                color: #F2F2F3;
            }
            .slate-nav-menu-item {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 5px 8px;
                border-radius: 4px;
                cursor: pointer;
                transition: background 0.1s ease;
            }
            .slate-nav-menu-item:hover {
                background: var(--sn-surface-hover);
                color: var(--sn-text);
            }
            .slate-nav-menu-item.danger:hover {
                background: rgba(239, 68, 68, 0.25);
                color: #fca5a5;
            }
            .slate-nav-menu-divider {
                height: 1px;
                background: rgba(255, 255, 255, 0.08);
                margin: 3px 0;
            }

            /* Simple Dialog Modal */
            .slate-nav-dialog input:focus { border-color: #f59e0b; }

            /* ============================================================ */
            /* PHASE 2: EDITOR SURFACE, TOOLBAR, SLASH MENU & FORMATTING   */
            /* ============================================================ */

            .slate-notes-editor-shell {
                position: fixed;
                z-index: 2147483000;
                left: 12px;
                right: 12px;
                top: 10px;
                color: #F2F2F3;
                font: 11px 'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace;
                pointer-events: auto;
            }
            .slate-notes-editor-toolbar {
                display: flex;
                align-items: center;
                gap: 4px;
                min-height: 34px;
                padding: 4px 8px;
                border: 1px solid rgba(255, 255, 255, 0.09);
                border-radius: 10px;
                background: rgba(38, 38, 40, 0.82);
                backdrop-filter: blur(14px);
                -webkit-backdrop-filter: blur(14px);
                box-shadow: 0 10px 30px rgba(0,0,0,0.4);
            }
            .slate-notes-editor-toolbar button,
            .slate-notes-editor-toolbar select,
            .slate-notes-editor-find button {
                height: 24px;
                padding: 0 7px;
                border: 1px solid rgba(255, 255, 255, 0.09);
                border-radius: 5px;
                background: rgba(255, 255, 255, 0.045);
                color: inherit;
                cursor: pointer;
                font: inherit;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                transition: all 0.12s ease;
            }
            .slate-notes-editor-toolbar button:hover,
            .slate-notes-editor-toolbar select:hover,
            .slate-notes-editor-find button:hover {
                background: rgba(255, 144, 56, 0.15);
                border-color: rgba(255, 144, 56, 0.45);
            }
            .slate-notes-editor-toolbar button.is-active {
                background: rgba(255, 144, 56, 0.22);
                border-color: rgba(255, 144, 56, 0.65);
                color: #FFB273;
                font-weight: bold;
            }
            .slate-notes-editor-toolbar input[type=color] {
                width: 24px;
                height: 24px;
                padding: 2px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 5px;
                background: transparent;
                cursor: pointer;
            }
            .slate-notes-editor-toolbar select { max-width: 100px; }
            .slate-notes-editor-status {
                font-size: 11px;
                letter-spacing: 0.2px;
                white-space: nowrap;
                padding: 2px 6px;
                border-radius: 4px;
                background: rgba(255,255,255,0.04);
                border: 1px solid rgba(255,255,255,0.08);
            }

            /* Find / Replace Panel */
            .slate-notes-editor-find {
                display: flex;
                align-items: center;
                gap: 5px;
                justify-content: flex-end;
                padding: 6px 8px;
                background: rgba(24, 25, 27, 0.96);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-top: none;
                border-radius: 0 0 8px 8px;
                box-shadow: 0 8px 24px rgba(0,0,0,0.35);
            }
            .slate-notes-editor-find input {
                width: 130px;
                height: 24px;
                padding: 0 7px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 5px;
                background: rgba(16, 17, 18, 0.9);
                color: inherit;
                font: inherit;
            }

            /* Floating Selection Bubble */
            .slate-notes-selection-tools button:hover {
                background: rgba(255, 144, 56, 0.18);
            }

            /* Slash Command Menu */
            .slate-slash-menu {
                position: fixed;
                z-index: 2147483005;
                width: 220px;
                max-height: 280px;
                overflow-y: auto;
                background: rgba(38, 38, 40, 0.96);
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 8px;
                box-shadow: 0 12px 36px rgba(0,0,0,0.55);
                backdrop-filter: blur(12px);
                padding: 4px;
                display: flex;
                flex-direction: column;
                gap: 1px;
                font-family: inherit;
            }
            .slate-slash-item {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 6px 10px;
                border-radius: 5px;
                color: #C9C9CE;
                font-size: 11px;
                cursor: pointer;
                border: none;
                background: transparent;
                text-align: left;
                width: 100%;
                transition: background 0.1s ease;
            }
            .slate-slash-item:hover,
            .slate-slash-item.is-selected {
                background: rgba(245, 158, 11, 0.22);
                color: #fff;
            }

            /* In-document custom element styles */
            [data-slate-editor-surface="true"][contenteditable="true"] {
                outline: 2px solid rgba(245, 158, 11, 0.35);
                outline-offset: 8px;
                cursor: text !important;
            }

            /* ============================================================ */
            /* ============================================================ */
            /* PHASE 5: REAL AI WRITING ASSISTANT & CONTEXT STYLES         */
            /* ============================================================ */
            .slate-ai-status-badge {
                display: flex;
                align-items: center;
                gap: 5px;
                letter-spacing: 0.04em;
            }
            .slate-ai-status-badge.status-ready { color: #4ade80; }
            .slate-ai-status-badge.status-generating { color: #FF9038; }
            .slate-ai-status-badge.status-offline { color: #f87171; }
            .slate-ai-status-badge.status-error { color: #f87171; }

            .slate-ai-chat-box {
                max-height: 220px;
                min-height: 80px;
                overflow-y: auto;
                background: rgba(16, 17, 18, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 6px;
                padding: 8px;
                margin-bottom: 8px;
                display: flex;
                flex-direction: column;
                gap: 8px;
                scrollbar-width: thin;
            }
            .slate-ai-empty-chat {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                height: 80px;
                color: #8A8D94;
                text-align: center;
                gap: 4px;
            }

            .slate-ai-msg {
                padding: 6px 8px;
                border-radius: 5px;
                font-size: 11px;
                line-height: 1.45;
                max-width: 95%;
                word-break: break-word;
            }
            .slate-ai-msg.msg-user {
                align-self: flex-end;
                background: rgba(255, 144, 56, 0.14);
                border: 1px solid rgba(255, 144, 56, 0.3);
                color: #FFE4CC;
            }
            .slate-ai-msg.msg-assistant {
                align-self: flex-start;
                background: rgba(48, 48, 51, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.09);
                color: #F2F2F3;
            }
            .slate-ai-msg.msg-error {
                align-self: flex-start;
                background: rgba(239, 68, 68, 0.15);
                border: 1px solid rgba(239, 68, 68, 0.35);
                color: #fca5a5;
            }
            .slate-ai-view-ctx-btn {
                background: transparent;
                border: none;
                color: #FF9038;
                cursor: pointer;
                padding: 0;
                font-size: 11px;
                text-decoration: underline;
            }

            /* AI Proposal Card */
            .slate-proposal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 6px;
                padding-bottom: 4px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            .slate-proposal-badge {
                font-size: 11px;
                font-family: monospace;
                font-weight: 700;
                padding: 1px 5px;
                border-radius: 3px;
                background: rgba(245, 158, 11, 0.2);
                color: #f59e0b;
                border: 1px solid rgba(245, 158, 11, 0.4);
                text-transform: uppercase;
            }
            .slate-proposal-preview {
                font-size: 11px;
                line-height: 1.4;
                color: #F2F2F3;
                background: rgba(0, 0, 0, 0.35);
                padding: 6px 8px;
                border-radius: 4px;
                border: 1px solid rgba(255, 255, 255, 0.06);
                max-height: 140px;
                overflow-y: auto;
                margin-bottom: 6px;
                white-space: pre-wrap;
                font-family: inherit;
            }
            .slate-proposal-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
            }
            .slate-proposal-btn {
                padding: 3px 8px;
                border-radius: 4px;
                font-weight: 600;
                cursor: pointer;
                border: 1px solid rgba(255, 255, 255, 0.15);
                background: rgba(255, 255, 255, 0.06);
                color: #E3E3E7;
                transition: all 0.1s ease;
            }
            .slate-proposal-btn.btn-apply {
                background: rgba(34, 197, 94, 0.2);
                border-color: rgba(34, 197, 94, 0.5);
                color: #86efac;
            }
            .slate-proposal-btn.btn-apply:hover {
                background: rgba(34, 197, 94, 0.35);
            }
            .slate-proposal-btn.btn-discard {
                background: rgba(239, 68, 68, 0.15);
                border-color: rgba(239, 68, 68, 0.4);
                color: #fca5a5;
            }
            .slate-proposal-btn.btn-discard:hover {
                background: rgba(239, 68, 68, 0.25);
            }
            .slate-proposal-btn:hover {
                background: rgba(255, 255, 255, 0.12);
            }

            /* Quick actions popover & context pill bar */
            .slate-ai-actions-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                margin-top: 8px;
                margin-bottom: 6px;
                position: relative;
            }
            .slate-ai-actions-quick {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                flex: 1 1 auto;
                min-width: 0;
            }
            .slate-ai-actions-menu-btn {
                padding: 4px 8px;
                border-radius: 5px;
                border: 1px solid rgba(255, 144, 56, 0.35);
                background: rgba(255, 144, 56, 0.12);
                color: #FF9038;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 4px;
                flex: 0 0 auto;
                transition: background 0.12s ease, border-color 0.12s ease;
            }
            .slate-ai-actions-menu-btn:hover,
            .slate-ai-actions-menu-btn[aria-expanded="true"] {
                background: rgba(255, 144, 56, 0.22);
                border-color: rgba(255, 144, 56, 0.65);
            }
            .slate-ai-actions-popover {
                position: absolute;
                right: 0;
                bottom: calc(100% + 6px);
                width: min(296px, calc(100% + 12px));
                max-height: 320px;
                overflow-y: auto;
                z-index: 60;
                padding: 8px;
                border-radius: 10px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                background: rgba(24, 24, 26, 0.94);
                -webkit-backdrop-filter: blur(20px);
                backdrop-filter: blur(20px);
                box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);
            }
            .slate-ai-popover-group + .slate-ai-popover-group {
                margin-top: 8px;
                padding-top: 7px;
                border-top: 1px solid rgba(255, 255, 255, 0.07);
            }
            .slate-ai-popover-group-label {
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                color: #8A8D94;
                margin-bottom: 5px;
                padding: 0 2px;
            }
            .slate-ai-action-btn {
                padding: 4px 7px;
                border-radius: 5px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                background: rgba(255, 255, 255, 0.035);
                color: #C9C9CE;
                font-size: 11px;
                font-weight: 500;
                cursor: pointer;
                text-align: left;
                display: flex;
                align-items: center;
                gap: 5px;
                transition: all 0.12s ease;
            }
            .slate-ai-action-btn:hover {
                background: rgba(255, 144, 56, 0.15);
                border-color: rgba(255, 144, 56, 0.4);
                color: #F2F2F3;
            }
            .slate-ai-action-btn:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            /* Context Section */
            .slate-context-pill-bar {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 4px;
                margin-bottom: 6px;
            }
            .slate-context-pill {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                max-width: 140px;
                padding: 2px 7px;
                border-radius: 999px;
                border: 1px solid rgba(255, 144, 56, 0.3);
                background: rgba(255, 144, 56, 0.09);
                color: #F2F2F3;
                font-size: 10px;
                line-height: 1.3;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .slate-context-pill.is-muted {
                border-color: rgba(255, 255, 255, 0.1);
                background: rgba(255, 255, 255, 0.04);
                color: #A1A1A6;
            }
            .slate-context-list {
                display: flex;
                flex-direction: column;
                gap: 3px;
                margin-bottom: 6px;
            }
            .slate-context-row {
                display: flex;
                align-items: center;
                gap: 6px;
                padding: 3px 6px;
                border: 1px solid rgba(255, 255, 255, 0.06);
                border-radius: 4px;
            }
            .slate-context-row.is-active-context {
                border-color: rgba(255, 144, 56, 0.35);
                background: rgba(255, 144, 56, 0.07);
            }
            .slate-context-row input[type="checkbox"] {
                accent-color: #FF9038;
                cursor: pointer;
            }
            .slate-context-type-tag {
                font-family: monospace;
                padding: 0 4px;
                border-radius: 2px;
                background: rgba(255, 255, 255, 0.08);
                color: #A1A1A6;
                text-transform: uppercase;
            }

            /* Context Modal */
            .slate-context-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(16, 17, 18, 0.78);
                backdrop-filter: blur(8px);
                z-index: 2147483020;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
            }
            .slate-context-modal {
                background: #262628;
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 10px;
                width: 480px;
                max-width: 90vw;
                max-height: 85vh;
                display: flex;
                flex-direction: column;
                box-shadow: 0 20px 50px rgba(0,0,0,0.65);
            }
            .slate-context-modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 12px 16px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                font-weight: 700;
                color: #F2F2F3;
                font-size: 12px;
            }
            .slate-context-modal-body {
                padding: 12px 16px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 12px;
            }

            
            
            /* ============================================================ */
            /* PHASE 6: STORY VAULT STYLES                                  */
            /* ============================================================ */
            .slate-story-view-btn {
                padding: 3px 6px;
                border-radius: 4px;
                font-size: 11px;
                font-weight: 600;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #A1A1A6;
                cursor: pointer;
                transition: all 0.12s ease;
                display: inline-flex;
                align-items: center;
                gap: 3px;
            }
            .slate-story-view-btn:hover, .slate-story-view-btn.is-active {
                background: rgba(255, 144, 56, 0.16);
                border-color: rgba(255, 144, 56, 0.45);
                color: #FF9038;
            }
            /* R7 final corrections: workspace selector (replaces the floating
             * Story Vault pill) and Story View rows inside the tree. */
            .slate-nav-ws-label {
                font-size: 11px;
                color: var(--sn-text-secondary, #A1A1A6);
            }
            .slate-nav-ws-select {
                flex: 1 1 auto;
                min-width: 0;
                max-width: none;
                padding: 2px 6px;
                border-radius: 5px;
                font-size: 11px;
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.15);
                color: var(--sn-text-primary, #F2F2F3);
                cursor: pointer;
            }
            .slate-nav-ws-select:hover { border-color: rgba(255, 144, 56, 0.45); }
            .slate-nav-ws-select option { background: #262628; color: #F2F2F3; }
            .slate-nav-section-body .slate-story-view-btn {
                display: flex;
                width: 100%;
                justify-content: flex-start;
                background: transparent;
                border: 0;
                border-radius: 4px;
                padding: 3px 8px;
            }
            .slate-nav-section-body .slate-story-view-btn:hover {
                background: rgba(255, 255, 255, 0.06);
            }
            .slate-nav-section-body .slate-story-view-btn.is-active {
                background: rgba(255, 144, 56, 0.14);
                color: var(--sn-accent-text, #FF9038);
            }

            .slate-nav-story-badge {
                font-size: 11px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                text-transform: uppercase;
                margin-right: 4px;
                flex-shrink: 0;
            }
            .story-type-research { color: #A1A1A6; background: rgba(160, 160, 160, 0.15); border: 1px solid rgba(160, 160, 160, 0.3); }

            /* Story Status Badges */
            .story-status-pill {
                font-size: 11px;
                font-family: monospace;
                font-weight: 700;
                text-transform: uppercase;
            }
            .status-idea { color: #A1A1A6; background: rgba(160, 160, 160, 0.15); }
            .status-revising { color: #a855f7; background: rgba(168, 85, 247, 0.15); }

            /* Story Views Container */
            .slate-story-canvas-view {
                padding: 24px 32px;
                color: #F2F2F3;
                font-family: 'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                max-width: 900px;
                margin: 0 auto;
            }
            .slate-story-canvas-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 20px;
                padding-bottom: 12px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.07);
            }
            .slate-story-canvas-title {
                font-size: 20px;
                font-weight: 800;
                color: #FF9038;
                display: flex;
                align-items: center;
                gap: 8px;
            }

            /* Dashboard Cards Grid */
            .slate-story-stat-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
                gap: 12px;
                margin-bottom: 24px;
            }
            .slate-story-stat-card {
                background: rgba(38, 38, 40, 0.76);
                backdrop-filter: blur(12px);
                border: 1px solid rgba(255, 255, 255, 0.09);
                border-radius: 10px;
                padding: 12px 14px;
                display: flex;
                flex-direction: column;
            }
            .slate-story-stat-val {
                font-size: 22px;
                font-weight: 800;
                color: #F2F2F3;
                font-variant-numeric: tabular-nums;
                line-height: 1.1;
                margin-bottom: 4px;
            }
            .slate-story-stat-label {
                font-size: 11px;
                font-weight: 600;
                color: #A1A1A6;
                text-transform: uppercase;
                letter-spacing: 0.5px;
            }

            /* Story Grid / Index View */
            .slate-story-index-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                gap: 12px;
            }
            .slate-story-card {
                background: rgba(38, 38, 40, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 10px;
                padding: 14px;
                cursor: pointer;
                transition: all 0.15s ease;
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .slate-story-card:hover {
                border-color: rgba(255, 144, 56, 0.45);
                background: #303033;
                transform: translateY(-1px);
            }
            .slate-story-card-title {
                font-size: 13px;
                font-weight: 700;
                color: #F2F2F3;
            }
            .slate-story-card-meta {
                font-size: 11px;
                color: #A1A1A6;
                line-height: 1.4;
            }

            /* Vertical Timeline */
            .slate-story-timeline-track {
                position: relative;
                padding-left: 24px;
                border-left: 2px solid rgba(255, 144, 56, 0.35);
                display: flex;
                flex-direction: column;
                gap: 16px;
                margin-top: 16px;
            }
            .slate-story-timeline-item {
                position: relative;
                background: rgba(38, 38, 40, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 10px;
                padding: 12px 14px;
                cursor: pointer;
                transition: border-color 0.15s ease;
            }
            .slate-story-timeline-item:hover {
                border-color: rgba(255, 144, 56, 0.55);
            }
            .slate-story-timeline-item::before {
                content: '';
                position: absolute;
                left: -31px;
                top: 14px;
                width: 12px;
                height: 12px;
                border-radius: 50%;
                background: #FF9038;
                border: 2px solid #1C1C1E;
            }
            .slate-story-timeline-date {
                font-size: 11px;
                font-family: monospace;
                font-weight: 700;
                color: #fbbf24;
                margin-bottom: 4px;
            }

            /* Continuity & Findings List */

            /* Entity Extraction Proposal Card */
            .slate-entity-prop-card {
                background: rgba(15, 23, 42, 0.95);
                border: 1px solid rgba(245, 158, 11, 0.4);
                border-radius: 6px;
                padding: 8px 10px;
                margin-bottom: 8px;
                font-size: 11px;
            }

            /* R5.5: group edit popover (Graphite Glass) */
            #slate-group-edit-popover {
                position: fixed; z-index: 2147483011; width: 236px;
                background: rgba(38, 38, 40, 0.92);
                border: 1px solid rgba(255,255,255,0.10);
                border-radius: 10px; padding: 10px;
                box-shadow: 0 12px 32px rgba(0,0,0,0.6);
                backdrop-filter: blur(20px);
                font-family: inherit;
            }
            @supports not (backdrop-filter: blur(1px)) { #slate-group-edit-popover { background: #262628; } }
            .slate-gep-row { margin-bottom: 9px; }
            .slate-gep-label { display: block; font-size: 11px; font-weight: 600; color: #A1A1A6; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.4px; }
            #slate-gep-name { width: 100%; box-sizing: border-box; background: #18181A; border: 1px solid rgba(255,255,255,0.09); border-radius: 6px; color: #F2F2F3; font: inherit; font-size: 12px; padding: 5px 7px; }
            #slate-gep-name:focus { outline: none; border-color: rgba(255,144,56,0.55); }
            .slate-gep-icons { display: grid; grid-template-columns: repeat(6, 1fr); gap: 3px; }
            .slate-gep-icons button { background: transparent; border: 1px solid transparent; border-radius: 5px; font-size: 15px; padding: 2px 0; cursor: pointer; }
            .slate-gep-icons button:hover { background: #303033; }
            .slate-gep-icons button.is-on { border-color: rgba(255,144,56,0.55); background: rgba(255,144,56,0.10); }
            .slate-gep-colors { display: flex; flex-wrap: wrap; gap: 5px; }
            .slate-gep-swatch { width: 20px; height: 20px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.18); cursor: pointer; padding: 0; }
            .slate-gep-swatch.is-on { box-shadow: 0 0 0 2px rgba(255,144,56,0.65); }
            .slate-gep-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: 10px; }
            .slate-gep-btn { background: #262628; border: 1px solid rgba(255,255,255,0.10); color: #F2F2F3; border-radius: 6px; font: inherit; font-size: 12px; padding: 4px 12px; cursor: pointer; }
            .slate-gep-btn:hover { background: #303033; }
            .slate-gep-primary { background: #FF9038; border-color: #FF9038; color: #101012; font-weight: 600; }
            .slate-gep-primary:hover { background: #ffa055; }
            /* R5.2: Inspector primary tabs */
            .slate-inspector-tabbar {
                display: flex;
                gap: 2px;
                padding: 6px 10px 0;
                border-bottom: 1px solid var(--sn-border, rgba(255,255,255,0.07));
            }
            .slate-inspector-tab {
                appearance: none;
                border: none;
                border-bottom: 2px solid transparent;
                color: var(--sn-text-secondary, #A1A1A6);
                font: inherit;
                font-size: 12px;
                font-weight: 600;
                padding: 5px 10px 6px;
                cursor: pointer;
            }
            .slate-inspector-tab:hover { color: var(--sn-text, #F2F2F3); background: var(--sn-surface-hover, #303033); border-radius: 5px 5px 0 0; }
            .slate-inspector-tab.is-active { color: var(--sn-accent, #FF9038); border-bottom-color: var(--sn-accent, #FF9038); }
            .slate-outline-item.is-active { background: var(--sn-surface-hover, #303033); color: var(--sn-text, #F2F2F3); box-shadow: inset 2px 0 0 var(--sn-accent, #FF9038); }
            /* PHASE 4: SLATE NOTES INSPECTOR STYLES                        */
            /* ============================================================ */
            .slate-notes-inspector {
                display: flex;
                flex-direction: column;
                font-family: 'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 11px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: rgba(255,255,255,0.15) transparent;
                padding-bottom: 30px;
            }

            .slate-inspector-header {
                border-bottom: 1px solid rgba(255, 255, 255, 0.07);
                display: flex;
                align-items: center;
                gap: 8px;
                background: #262628;
                flex-shrink: 0;
            }

            .slate-inspector-title {
                display: flex;
                align-items: center;
                gap: 6px;
                flex: 1 1 auto;
                min-width: 0;
                font-weight: 700;
                font-size: 14px;
                text-transform: uppercase;
            }
            .slate-inspector-title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .slate-inspector-header .slate-inspector-badge { flex: 0 0 auto; }

            .slate-inspector-empty {
                padding: 24px 16px;
                text-align: center;
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                background: rgba(255, 255, 255, 0.01);
            }

            .slate-inspector-empty-title {
                font-size: 11px;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.06em;
                color: #F2F2F3;
                margin-bottom: 6px;
            }

            .slate-inspector-empty-desc {
                color: #8A8D94;
            }

            /* Accordion Section */
            .slate-inspector-section {
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            }

            .slate-inspector-section-header {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                border: none;
                color: #A1A1A6;
                font-size: 12px;
                font-weight: 700;
                letter-spacing: 0.06em;
                text-transform: uppercase;
                cursor: pointer;
                transition: background 0.1s ease, color 0.1s ease;
                text-align: left;
            }

            .slate-inspector-section-header:hover {
                background: rgba(255, 255, 255, 0.03);
                color: #F2F2F3;
            }

            .slate-inspector-section-header .section-caret {
                font-size: 11px;
                color: #8A8D94;
                transition: transform 0.15s ease;
            }

            .slate-inspector-section.is-expanded .slate-inspector-section-content {
                display: block;
            }

            /* Rows & Controls inside sections */
            .slate-inspector-row {
                margin-bottom: 8px;
            }
            .slate-inspector-row:last-child {
                margin-bottom: 0;
            }

            .slate-inspector-label {
                display: block;
                text-transform: uppercase;
                letter-spacing: 0.05em;
                margin-bottom: 3px;
                font-weight: 600;
            }

            .slate-inspector-input,
            .slate-inspector-textarea {
                width: 100%;
                background: #1C1C1E;
                border: 1px solid rgba(255, 255, 255, 0.09);
                border-radius: 5px;
                color: #F2F2F3;
                padding: 5px 8px;
                font-size: 11px;
                box-sizing: border-box;
                outline: none;
                font-family: inherit;
                transition: border-color 0.15s ease;
            }

            .slate-inspector-input:focus,
            .slate-inspector-textarea:focus {
                border-color: #FF9038;
            }

            .slate-inspector-readonly {
                font-family: monospace;
                padding: 4px 6px;
                border-radius: 4px;
                word-break: break-all;
                border: 1px solid rgba(255, 255, 255, 0.05);
            }

            /* Outline List */
            .slate-outline-list {
                display: flex;
                flex-direction: column;
                gap: 2px;
            }

            .slate-outline-item {
                display: flex;
                align-items: center;
                gap: 6px;
                padding: 4px 6px;
                border-radius: 4px;
                color: #A1A1A6;
                cursor: pointer;
                border: none;
                width: 100%;
                text-align: left;
                transition: all 0.1s ease;
            }

            .slate-outline-item:hover {
                background: rgba(245, 158, 11, 0.12);
                color: #f59e0b;
            }

            /* Backlinks & Related */

            .slate-ref-item {
                display: flex;
                flex-direction: column;
                gap: 2px;
                padding: 6px 8px;
                background: rgba(38, 38, 40, 0.7);
                border: 1px solid rgba(255, 255, 255, 0.07);
                border-radius: 6px;
                cursor: pointer;
                text-align: left;
                transition: all 0.15s ease;
            }

            .slate-ref-item:hover {
                border-color: rgba(255, 144, 56, 0.4);
                background: rgba(255, 144, 56, 0.09);
            }

            /* Status Badges */
            .slate-inspector-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 6px;
                border-radius: 4px;
                font-family: monospace;
                font-weight: 600;
                text-transform: uppercase;
            }

            .badge-local { background: rgba(16, 185, 129, 0.15); color: #34d399; }

            /* Export Buttons Grid */
            .slate-export-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 6px;
            }

            .slate-export-btn {
                padding: 6px 8px;
                background: #262628;
                border: 1px solid rgba(255, 255, 255, 0.09);
                border-radius: 6px;
                font-weight: 600;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 4px;
                transition: all 0.15s ease;
            }

            .slate-export-btn:hover {
                background: rgba(255, 144, 56, 0.14);
                border-color: rgba(255, 144, 56, 0.45);
                color: #fff;
            }

            /* AI Assistant Box */
            .slate-ai-input-row {
                display: flex;
                gap: 4px;
                margin-bottom: 6px;
            }
            .slate-ai-input-row .slate-inspector-input { min-width: 0; flex: 1 1 auto; }
            .slate-ai-input-row #btn-ai-chat-send { flex: 0 0 auto; white-space: nowrap; }

            .slate-ai-actions-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 4px;
            }

            .slate-ai-chip {
                padding: 4px 6px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 4px;
                color: #A1A1A6;
                font-size: 11px;
                cursor: pointer;
                text-align: center;
                transition: all 0.1s ease;
            }

            .slate-ai-chip:hover {
                background: rgba(255, 144, 56, 0.14);
                color: #FF9038;
                border-color: rgba(255, 144, 56, 0.35);
            }

            /* ============================================================ */
            /* PHASE 8: KNOWLEDGE GRAPH & UNIFIED RELATIONSHIPS STYLES      */
            /* ============================================================ */
            .slate-rel-category-header:hover {
                background: rgba(255, 255, 255, 0.05);
                color: #F2F2F3;
            }
            .slate-rel-item {
                display: flex;
                align-items: center;
                gap: 6px;
                padding: 4px 6px;
                border-radius: 4px;
                background: rgba(255, 255, 255, 0.025);
                border: 1px solid rgba(255, 255, 255, 0.06);
                font-size: 11px;
                transition: all 0.12s ease;
            }
            .slate-rel-item:hover {
                background: rgba(255, 255, 255, 0.06);
                border-color: rgba(255, 255, 255, 0.12);
            }
            .slate-rel-btn {
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #F2F2F3;
                font-size: 11px;
                padding: 2px 5px;
                border-radius: 3px;
                cursor: pointer;
                transition: all 0.1s ease;
            }
            .slate-rel-btn:hover {
                background: rgba(255, 255, 255, 0.15);
                color: #fff;
            }
            .slate-rel-btn-danger:hover {
                background: rgba(239, 68, 68, 0.25);
                border-color: rgba(239, 68, 68, 0.5);
                color: #fca5a5;
            }

            /* 2D Canvas Graph View */
            #slate-knowledge-canvas:active {
                cursor: grabbing;
            }
            .slate-graph-tooltip {
                position: absolute;
                pointer-events: none;
                background: rgba(38, 38, 40, 0.95);
                border: 1px solid rgba(255, 144, 56, 0.45);
                border-radius: 6px;
                padding: 6px 10px;
                font-size: 11px;
                color: #F2F2F3;
                box-shadow: 0 8px 24px rgba(0,0,0,0.6);
                z-index: 200;
                transform: translate(-50%, -120%);
                transition: opacity 0.1s ease;
                white-space: nowrap;
            }

            /* Link Menu / Dialog Modal */
            .slate-context-tab-btn:hover, .slate-context-tab-btn.is-active {
                background: rgba(255, 144, 56, 0.14);
                border-color: rgba(255, 144, 56, 0.4);
                color: #FF9038;
            }

            @media(max-width:900px){
                .slate-notes-editor-toolbar { flex-wrap: wrap; }
                .slate-notes-editor-status { display: none; }
                .slate-notes-editor-spacer { display: none; }
            }
        `;
        placeSlateNotesStyle(doc, style);
    }

    function injectPhase11Styles(doc) {
        if (doc.getElementById('slate-notes-phase11-styles')) return;
        const style = doc.createElement('style');
        style.id = 'slate-notes-phase11-styles';
        style.textContent = `
            /* R2.3 Glass material system: floating surfaces only.
               Sidebars and the document canvas stay opaque (R2.3 requirement). */
            .slate-nav-context-menu, .slate-slash-menu, .slate-phase9-overflow-menu {
                background: var(--sn-glass-bg) !important;
                border: 1px solid var(--sn-glass-border) !important;
                box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 16px 40px rgba(0, 0, 0, 0.5) !important;
                -webkit-backdrop-filter: blur(20px);
                backdrop-filter: blur(20px);
            }
            @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
                .slate-nav-context-menu, .slate-slash-menu, .slate-phase9-overflow-menu {
                    background: var(--sn-surface-elevated) !important;
                }
            }
            /* R2.5 monochrome icon system: nav/control icons render grayscale;
               user-selected document icons keep their chosen character. */
            .slate-nav-icon, .slate-nav-search-icon, .nav-icon {
                filter: grayscale(1);
                opacity: .92;
                font-size: 12px;
                line-height: 1;
            }
            .slate-notes-navigator, .slate-notes-inspector { background: var(--sn-surface); }
            .slate-nav-header { border-color: var(--sn-border); }
            .slate-inspector-header { border-color: var(--sn-border); padding: 0 12px; min-height: 36px; height: 36px; box-sizing: border-box; }
            .slate-nav-title, .slate-inspector-title { color: var(--sn-text-secondary); letter-spacing: .1em; }
            .slate-nav-title svg, .slate-nav-title span.nav-icon { color: var(--sn-accent); }
            .slate-nav-search-input, .slate-inspector-input, .slate-inspector-textarea { background: #1C1C1E; border-color: var(--sn-border); color: var(--sn-text); border-radius: var(--sn-radius-sm); }
            .slate-nav-search-input:focus, .slate-inspector-input:focus, .slate-inspector-textarea:focus { border-color: var(--sn-accent); box-shadow: 0 0 0 2px rgba(255, 144, 56, .14); }
            .slate-nav-item:hover { background: var(--sn-surface-hover); color: var(--sn-text); border-color: var(--sn-border); }
            .slate-nav-item.active, .slate-nav-item.is-active, .slate-nav-item.selected { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); color: var(--sn-text); }
            .slate-inspector-section { border-color: var(--sn-border); }
            .slate-inspector-section-header:hover { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-inspector-section-content { background: rgba(32,33,36,.6); }
            .slate-inspector-readonly, .slate-inspector-badge { color: var(--sn-text-secondary); background: rgba(255,255,255,.05); border-color: var(--sn-border); }
            .slate-notes-editor-toolbar { background: var(--sn-glass-bg); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); border-color: var(--sn-glass-border); box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 10px 28px rgba(0,0,0,.35); }
            .slate-notes-editor-toolbar button, .slate-notes-editor-toolbar select, .slate-notes-editor-find button { border-color: var(--sn-border); background: rgba(255,255,255,.05); min-width: 28px; }
            .slate-notes-editor-toolbar button:hover, .slate-notes-editor-toolbar select:hover, .slate-notes-editor-find button:hover { background: var(--sn-surface-hover); border-color: var(--sn-border-strong); }
            .slate-notes-editor-toolbar button:focus-visible, .slate-notes-editor-toolbar select:focus-visible, .slate-nav-item:focus-visible, .slate-inspector-section-header:focus-visible, .slate-phase9-tab:focus-visible, .slate-phase9-search-card button:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 2px; }
            .slate-notes-editor-status { background: rgba(131,214,166,.1); border-color: rgba(131,214,166,.3); color: var(--sn-success); border-radius: 999px; padding: 3px 8px; }
            .slate-phase9-tabs { gap: 3px; padding: 6px 10px; background: #1C1C1E; border-color: var(--sn-border); }
            .slate-phase9-tab, .slate-phase9-tab-add, .slate-phase9-split-btn { min-height: 28px; padding: 5px 9px; border-color: var(--sn-border); background: transparent; color: var(--sn-text-secondary); border-radius: var(--sn-radius-sm); }
            .slate-phase9-tab:hover, .slate-phase9-tab-add:hover, .slate-phase9-split-btn:hover { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-phase9-tab.is-active { border-color: rgba(255,255,255,.14); color: var(--sn-text); }
            .slate-phase9-tab-close { min-width: 18px; min-height: 18px; display: inline-flex; align-items: center; justify-content: center; border-radius: 4px; }
            .slate-phase9-tab-close:hover { background: rgba(244,139,139,.18); color: var(--sn-error); }
            .slate-phase9-pane.is-active-pane { box-shadow: inset 0 2px 0 0 var(--sn-accent, #FF9038); }
            .slate-phase9-search-modal, .slate-context-modal-overlay { background: rgba(16,17,18,.78); backdrop-filter: blur(8px); }
            .slate-phase9-search-card, .slate-context-modal { background: var(--sn-surface-elevated); border-color: var(--sn-border-strong); border-radius: var(--sn-radius-lg); box-shadow: 0 24px 80px rgba(0,0,0,.55); }
            .slate-phase9-result { padding: 10px 6px; border-color: var(--sn-border); }
            .slate-phase9-result:hover { background: var(--sn-surface-hover); }
            .slate-phase9-result strong { color: var(--sn-text); }
            .slate-phase9-result p { color: var(--sn-text-secondary); }
            .slate-phase9-result button, .slate-history-actions button { background: transparent; border-color: var(--sn-border); color: var(--sn-accent); border-radius: var(--sn-radius-sm); padding: 5px 8px; }
            .slate-phase9-result button:hover, .slate-history-actions button:hover { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); }
            .slate-history-row { padding: 10px; border: 1px solid var(--sn-border); border-radius: var(--sn-radius-sm); background: rgba(32,33,36,.7); color: var(--sn-text-secondary); }
            .slate-history-row:hover { background: var(--sn-surface-hover); border-color: var(--sn-border-strong); }
            .slate-history-row strong { color: var(--sn-text); }
            .slate-history-row span { display: block; margin-top: 3px; color: var(--sn-text-muted); font-size: 11px; }
            .slate-history-actions { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
            .slate-context-modal-header { border-color: var(--sn-border); color: var(--sn-text); }
            .slate-context-modal-body { color: var(--sn-text-secondary); }

            /* Editorial workspace polish: Graphite Glass presentation-only overrides. */
            #reading-article-canvas, .slate-phase9-pane {
                padding: 26px 28px !important;
                background: #1C1C1E !important;
                color: var(--sn-text) !important;
                border: 1px solid rgba(255,255,255,.07) !important;
                border-radius: var(--sn-radius-md) !important;
                box-shadow: 0 18px 42px rgba(0,0,0,.28) !important;
                line-height: 1.78 !important;
            }
            #reading-article-canvas h1, .slate-phase9-pane h1 { margin: 0 0 22px !important; font-size: clamp(25px, 2.1vw, 34px) !important; line-height: 1.12 !important; letter-spacing: -.025em; color: #F2F2F3; }
            #reading-article-canvas h2, .slate-phase9-pane h2 { margin: 30px 0 11px !important; font-size: 20px !important; line-height: 1.25 !important; color: #E4E4E7; }
            #reading-article-canvas h3, .slate-phase9-pane h3 { margin: 22px 0 8px !important; font-size: 15px !important; line-height: 1.3 !important; color: #D4D4D8; }
            #reading-article-canvas p, .slate-phase9-pane p { margin: 0 0 16px !important; line-height: 1.78 !important; color: #D4D4D8; }
            #reading-article-canvas hr, .slate-phase9-pane hr { margin: 22px 0 !important; border: 0 !important; border-top: 1px solid rgba(255,255,255,.08) !important; }
            #reading-article-canvas table, .slate-phase9-pane table { margin: 18px 0 22px !important; border: 1px solid rgba(255,255,255,.09) !important; border-radius: 6px; overflow: hidden; border-collapse: separate !important; border-spacing: 0 !important; font-size: 13px !important; }
            #reading-article-canvas th, #reading-article-canvas td, .slate-phase9-pane th, .slate-phase9-pane td { padding: 11px 13px !important; border: 0 !important; border-bottom: 1px solid rgba(255,255,255,.07) !important; text-align: left; }
            #reading-article-canvas th, .slate-phase9-pane th { background: rgba(255,144,56,.08) !important; color: #F2F2F3; font-weight: 700; }
            #reading-article-canvas tr:last-child td, .slate-phase9-pane tr:last-child td { border-bottom: 0 !important; }
            #reading-article-canvas tbody tr:hover td, .slate-phase9-pane tbody tr:hover td { background: rgba(255,144,56,.04); }
            #reading-article-canvas details, .slate-phase9-pane details { margin: 16px 0 !important; padding: 0 !important; border: 1px solid rgba(255,255,255,.08) !important; border-radius: 7px !important; background: rgba(32,33,36,.6) !important; overflow: hidden; }
            #reading-article-canvas details > summary, .slate-phase9-pane details > summary { padding: 11px 14px !important; color: #F2F2F3 !important; background: rgba(255,255,255,.03); }
            #reading-article-canvas details > :not(summary), .slate-phase9-pane details > :not(summary) { margin-left: 14px; margin-right: 14px; }
            .slate-phase9-pane.is-active-pane { outline: none !important; box-shadow: inset 0 2px 0 0 var(--sn-accent, #FF9038), 0 18px 42px rgba(0,0,0,.28) !important; }
            .slate-phase9-tabs { min-height: 38px; height: 38px; padding: 5px 10px 5px 8px !important; background: #1C1C1E !important; }
            .slate-phase9-tabs { display: flex !important; align-items: center; justify-content: space-between; gap: 10px !important; }
            .slate-phase9-tab-list { display: flex; align-items: center; gap: 4px; min-width: 0; overflow-x: auto; }
            .slate-phase9-overflow-trigger { flex: 0 0 auto; width: 28px; border: 1px solid var(--sn-border); border-radius: 4px; background: #262628; color: var(--sn-text-secondary); cursor: pointer; }
            .slate-phase9-overflow-trigger:hover { color: var(--sn-text); background: var(--sn-surface-hover); }
            .slate-phase9-overflow-menu { position: absolute; top: 34px; right: 8px; z-index: 40; min-width: 190px; max-width: 280px; max-height: 260px; overflow: auto; padding: 5px; border-radius: 6px; }
            .slate-phase9-tab-list { position: relative; }
            .slate-phase9-overflow-item { display: flex; align-items: center; gap: 7px; width: 100%; padding: 7px 8px; border: 0; border-radius: 4px; color: var(--sn-text-secondary); text-align: left; font: inherit; font-size: 11px; cursor: pointer; }
            .slate-phase9-overflow-item:hover { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-nav-empty { padding: 8px 12px; font-size: 11px; }
            .slate-nav-navigation-item:hover .slate-nav-item-action-btn { opacity: 1; }
            .slate-phase9-history-controls { display: inline-flex; flex: 0 0 auto; }
            .slate-phase9-history-btn { width: 24px; border: 1px solid var(--sn-border); border-radius: 4px; background: #262628; color: var(--sn-text-secondary); cursor: pointer; }
            .slate-phase9-history-btn:hover:not(:disabled) { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-phase9-workspace-controls { align-items: center; gap: 7px; flex: 0 0 auto; margin-left: auto; }
            .slate-phase9-breadcrumbs { display: inline-flex; align-items: center; gap: 4px; max-width: 280px; overflow: hidden; color: var(--sn-text-muted); font-size: 11px; white-space: nowrap; }
            .slate-phase9-breadcrumbs button { padding: 0; border: 0; background: transparent; color: var(--sn-text-muted); font: inherit; cursor: pointer; }
            .slate-phase9-breadcrumbs button:hover { color: var(--sn-accent); }
            .slate-phase9-breadcrumbs strong { overflow: hidden; text-overflow: ellipsis; color: var(--sn-text-secondary); font-weight: 600; }
            .slate-page-switcher-card { width: min(520px, 86vw); }
            .slate-page-switcher-list { display: flex; flex-direction: column; gap: 3px; margin-top: 9px; max-height: 52vh; overflow: auto; }
            .slate-page-switcher-row { display: grid; grid-template-columns: 18px 1fr auto; align-items: center; gap: 7px; width: 100%; padding: 9px 10px; border: 1px solid transparent; border-radius: 5px; background: transparent; color: var(--sn-text-secondary); text-align: left; cursor: pointer; }
            .slate-page-switcher-row:hover, .slate-page-switcher-row.is-selected { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); color: var(--sn-text); }
            .slate-page-switcher-row small { color: var(--sn-text-muted); font-size: 11px; }
            
            
            
            .slate-phase9-mode-control { align-items: center; width: 116px; height: 28px; padding: 2px; gap: 2px; border-radius: var(--sn-radius-sm); background: #1C1C1E; }
            .slate-phase9-mode-btn { flex: 1 1 0; font: inherit; font-size: 11px; line-height: 16px; cursor: pointer; white-space: nowrap; }
            .slate-phase9-mode-btn:hover { color: var(--sn-text); background: var(--sn-surface-hover); }
            .slate-phase9-tab, .slate-phase9-tab-add, .slate-phase9-split-btn { min-height: 28px !important; height: 28px; padding: 4px 9px !important; font-size: 11px; line-height: 18px; box-sizing: border-box; }
            .slate-nav-item.active, .slate-nav-item.is-active, .slate-nav-item.selected { border-left: 3px solid var(--sn-accent) !important; border-top-color: transparent !important; border-bottom-color: transparent !important; border-right-color: transparent !important; }
            .slate-inspector-section { border-radius: var(--sn-radius-sm); overflow: hidden; }
            .slate-inspector-section-header { padding: 10px 12px; }
            .slate-inspector-section-content { padding: 12px; }
            .slate-inspector-section button, .slate-inspector-section input, .slate-inspector-section select, .slate-inspector-section textarea { min-height: 30px; box-sizing: border-box; }
            /* Final UI finishing pass: Graphite Glass hierarchy */
            .slate-phase9-tabs { min-height: 36px !important; height: 36px !important; padding: 4px 10px !important; gap: 12px !important; }
            .slate-phase9-tab-list { gap: 6px !important; align-items: center !important; }
            .slate-phase9-history-controls { margin-right: 3px; }
            .slate-phase9-history-btn, .slate-phase9-tab, .slate-phase9-tab-add, .slate-phase9-overflow-trigger { min-height: 28px; }
            .slate-phase9-workspace-controls { gap: 9px !important; padding-right: 2px; }
            .slate-phase9-breadcrumbs { margin-right: 3px; }
            .slate-nav-section-title { font-size: 11px !important; }
            .slate-nav-item:hover { background: rgba(255,255,255,.06) !important; color: #F2F2F3 !important; }
            .slate-nav-item.is-active-doc, .slate-nav-item.is-selected { border-left-color: #FF9038 !important; background: rgba(255,144,56,.12) !important; color: #F2F2F3 !important; }
            .slate-nav-item-action-btn { transition: opacity .15s ease; }
            .slate-nav-item:hover .slate-nav-item-action-btn, .slate-nav-item:focus-within .slate-nav-item-action-btn { opacity: .9 !important; }
            .slate-phase9-split #reading-article-canvas, .slate-phase9-split .slate-phase9-pane { border: 1px solid rgba(255,255,255,.09) !important; }
            .slate-phase9-pane.is-active-pane, #reading-article-canvas.is-active-pane { outline: none !important; box-shadow: inset 0 2px 0 0 var(--sn-accent, #FF9038), 0 18px 42px rgba(0,0,0,.28) !important; }
            #reading-article-canvas:focus { outline: none !important; box-shadow: inset 0 2px 0 0 var(--sn-accent, #FF9038), 0 18px 42px rgba(0,0,0,.28) !important; }
            #reading-article-canvas:focus ~ .slate-phase9-pane.is-active-pane { outline: none !important; box-shadow: inset 0 2px 0 0 rgba(255,144,56,.45) !important; }
            .slate-phase9-pane:focus { outline: none !important; box-shadow: inset 0 2px 0 0 var(--sn-accent, #FF9038), 0 18px 42px rgba(0,0,0,.28) !important; }
            .slate-phase9-pane:not(.is-active-pane), #reading-article-canvas:not(.is-active-pane) { border-color: rgba(255,255,255,.07) !important; }
            #right-sidebar .slate-inspector-section { border-color: rgba(255,255,255,.07) !important; }
            #right-sidebar .slate-inspector-section-content { border-top: 1px solid rgba(255,255,255,.06); }
            .slate-inspector-section button:hover, .slate-phase9-tab-add:hover, .slate-phase9-history-btn:hover:not(:disabled) { border-color: rgba(255,144,56,.4) !important; }
            .slate-inspector-section button:disabled, .slate-phase9-tab:disabled, .slate-phase9-tab-add:disabled { opacity: .42 !important; cursor: default !important; }
            .slate-phase9-tab:focus-visible, .slate-phase9-history-btn:focus-visible, .slate-phase9-mode-btn:focus-visible, .slate-nav-item:focus-visible { outline: 2px solid rgba(255,144,56,.7) !important; outline-offset: 1px !important; }
            .slate-nav-empty, .slate-page-switcher-row small, .slate-inspector-label { color: #8A8D94 !important; }
            .slate-notes-navigator {
                background: #18181A !important;
                gap: 0;
            }
            .slate-nav-header {
                background: transparent;
                border: 0;
                padding: 0 0 8px;
            }
            .slate-nav-title-row {
                min-height: 36px;
                height: 36px;
                margin-bottom: 0;
                gap: 8px;
                padding: 0 12px;
                border-bottom: 1px solid var(--sn-border);
                box-sizing: border-box;
            }
            .slate-nav-title {
                color: #F2F2F3 !important;
                font-size: 14px !important;
                font-weight: 700 !important;
                letter-spacing: .1em !important;
                text-transform: uppercase !important;
            }
            .slate-nav-title .nav-icon {
                display: inline-flex !important;
                width: 27px !important;
                height: 27px !important;
                align-items: center !important;
                justify-content: center !important;
                border: 1px solid rgba(255,255,255,.09) !important;
                border-radius: 8px !important;
                background: #262628 !important;
                font-size: 14px !important;
            }
            #btn-slate-nav-new-note {
                width: 26px;
                height: 26px;
                min-height: 26px;
                padding: 0;
                border: 1px solid rgba(255,144,56,.42);
                border-radius: 6px;
                background: rgba(255,144,56,.14);
                color: #FF9038;
                font-size: 13px;
                font-weight: 600;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                flex: 0 0 26px;
            }
            #btn-slate-nav-new-note:hover { background: #FF9038; color: #101012; border-color: #FF9038; transform: none !important; }
            .slate-nav-search-bar {
                height: 34px;
                margin: 0 8px;
                padding: 0 6px;
                border: 1px solid rgba(255,255,255,.09);
                border-radius: 8px;
                background: #141517;
            }
            .slate-nav-svg {
                display: inline-block;
                vertical-align: middle;
                flex: 0 0 auto;
                color: inherit;
            }
            /* R1.3 fix: respect React's hidden attribute on the Inspector.
             * Forcing display:flex on the closed sidebar made the article
             * flow underneath it (React budgets main as if it were gone).
             * The :not(.slate-sidebar-collapsed) guard keeps the bridge's own
             * collapse class (display:none) winning regardless of sheet
             * order. */
            #right-sidebar > .slate-notes-inspector {
                flex: 1 1 auto;
                min-height: 0;
            }
            .slate-nav-search-input {
                font-size: 12px;
            }
            .slate-nav-search-input::placeholder { color: #8A8D94 !important; }
            .slate-nav-tree {
                padding: 0 8px 12px;
            }
            .slate-nav-section {
                overflow: hidden;
            }
            .slate-nav-section-header {
                color: #A1A1A6 !important;
                letter-spacing: .08em;
            }
            .slate-nav-section-title { font-size: 11px !important; }
            .slate-nav-count-badge {
                border: 1px solid rgba(255,255,255,.12);
                border-radius: 999px;
                background: transparent;
                padding: 2px 6px;
                opacity: .85 !important;
            }
            .slate-nav-section-body > * + * { border-top: 1px solid rgba(255,255,255,.05) !important; }
            .slate-nav-item, .slate-nav-source-item, .slate-nav-navigation-item {
                min-height: 35px !important;
                margin: 0 !important;
                padding: 8px 7px !important;
                border: 0 !important;
                border-left: 3px solid transparent !important;
                border-radius: 6px !important;
                color: #D4D4D8 !important;
                font-size: 12px !important;
            }
            .slate-nav-item:hover, .slate-nav-source-item:hover, .slate-nav-navigation-item:hover {
                background: rgba(255,255,255,.05) !important;
                color: #F2F2F3 !important;
            }
            .slate-nav-item.is-active-doc, .slate-nav-item.is-selected {
                border-left-color: #FF9038 !important;
                background: rgba(255,144,56,.12) !important;
                color: #F2F2F3 !important;
            }
            .slate-nav-icon { width: 17px; text-align: center; opacity: .9; }
            .slate-nav-status-badge {
                border: 1px solid rgba(255,255,255,.1);
                border-radius: 4px;
                background: rgba(255,255,255,.04) !important;
                color: #A1A1A6 !important;
                letter-spacing: .04em;
                padding: 1px 5px;
                font-size: 9px;
                opacity: .9 !important;
            }
            .slate-nav-story-badge, .story-status-pill {
                border: 1px solid rgba(255,255,255,.09);
                border-radius: 4px;
                background: rgba(255,255,255,.04) !important;
                color: #A1A1A6 !important;
                letter-spacing: .04em;
                padding: 1px 5px;
                opacity: .88 !important;
            }
            #left-sidebar .slate-nav-item .slate-nav-story-badge { display: none !important; }
            #left-sidebar .slate-nav-item .story-status-pill {
                border: none !important;
                background: transparent !important;
                padding: 0 2px !important;
                font-size: 9px !important;
                color: #8A8D94 !important;
                opacity: .72 !important;
            }
            .slate-nav-status-badge.status-connected, .slate-nav-status-badge.status-local { color: #37df90 !important; border-color: rgba(55,223,144,.32) !important; }
            .slate-nav-status-badge.status-degraded, .slate-nav-status-badge.status-expired { color: #FF9038 !important; border-color: rgba(255,144,56,.38) !important; }
            .slate-nav-item-action-btn { opacity: 0; transition: opacity .15s ease !important; }
            .slate-nav-item:hover .slate-nav-item-action-btn, .slate-nav-item:focus-within .slate-nav-item-action-btn, .slate-nav-navigation-item:hover .slate-nav-item-action-btn, .slate-nav-navigation-item:focus-within .slate-nav-item-action-btn { opacity: .9 !important; }
            
            
            
            .slate-notion-nav-group-title { min-height: 34px; padding: 7px 7px; }
            .slate-notion-nav-list { padding: 0 5px 5px !important; }
            .slate-notion-nav-item { min-height: 33px !important; border-radius: 6px !important; }
            .slate-notion-nav-search, .slate-notion-nav-search input, .slate-notion-search-input { border-radius: 8px !important; }
            .slate-notion-nav-body,
            .slate-notion-nav-group,
            .slate-notion-nav-list,
            
            .slate-notion-nav-list { padding-left: 5px !important; }
            /* Graphite Glass composition polish */
            .slate-notes-navigator { background: #18181A !important; }
            main.slate-phase9-main > #reading-article-canvas,
            main.slate-phase9-main > .slate-phase9-pane {
                background: #1C1C1E !important;
                border-color: rgba(255,255,255,.07) !important;
            }
            .slate-phase9-tabs { gap: 14px !important; }
            /* R3.1: 44px workspace header (42px control row + 2px reading progress). */
            /* R5.1: one icon size for application chrome */
            #slate-p4-toolbar .slate-p4-trigger { line-height: 1; }
            #slate-p4-toolbar .slate-p4-trigger svg { width: 16px !important; height: 16px !important; }
            #slate-p4-format-bar button { font-size: 13px; }
            #app-viewport > header .slate-phase9-workspace-controls { display: flex !important; align-items: center !important; gap: 7px !important; flex: 0 0 auto !important; margin-left: auto !important; }
            #app-viewport > header .slate-phase9-breadcrumbs { display: none !important; }
            /* R3.5/R3.1: tabs visually connected to the workspace header —
             * no strip background, no per-tab borders, orange bottom
             * indicator marks the active document. */
            #app-viewport > header .slate-phase9-tabs { height: auto !important; min-height: 0 !important; padding: 0 !important; background: transparent !important; border: 0 !important; flex: 1 1 auto !important; min-width: 0 !important; justify-content: flex-start !important; }
            #app-viewport > header .slate-phase9-tab-list { flex: 0 1 auto !important; }
            #app-viewport > header .slate-phase9-history-controls { gap: 2px !important; }
            #app-viewport > header .slate-phase9-tab { background: transparent !important; border-color: transparent !important; }
            #app-viewport > header .slate-phase9-tab:hover { background: var(--sn-surface-hover) !important; }
            #app-viewport > header .slate-phase9-tab.is-active { border-color: transparent !important; color: var(--sn-text) !important; box-shadow: inset 0 -2px 0 var(--sn-accent) !important; }
            #app-viewport > header .slate-phase9-tab-add { background: transparent !important; border-color: transparent !important; }
            #app-viewport > header .slate-phase9-tab-add:hover { background: var(--sn-surface-hover) !important; }
            .slate-phase9-overflow-sep { height: 1px; margin: 4px 6px; background: var(--sn-border); }
            #app-viewport > header .slate-phase9-tab-add, #app-viewport > header .slate-phase9-mode-btn { height: 28px; min-height: 28px; padding: 0 9px !important; border-radius: 6px; font-size: 11px !important; }
            #app-viewport > header .slate-phase9-mode-control { align-items: center !important; gap: 2px !important; padding: 2px !important; border: 1px solid rgba(255,255,255,.09); border-radius: 6px !important; background: #1C1C1E !important; }
            #app-viewport > header .slate-phase9-mode-btn { border: 0; color: #A1A1A6; }
            #app-viewport > header .slate-phase9-mode-btn.is-selected { background: rgba(255,144,56,.15) !important; color: #FF9038 !important; box-shadow: inset 0 0 0 1px rgba(255,144,56,.38); }
            .slate-phase9-tabs { justify-content: flex-start !important; min-height: 34px !important; height: 34px !important; padding: 3px 8px !important; gap: 6px !important; position: relative !important; z-index: 2 !important; background: inherit !important; border-bottom: 0 !important; }
            .slate-phase9-tabs .slate-phase9-tab-list { display: flex !important; align-items: center !important; gap: 6px !important; min-width: 0 !important; overflow-x: auto !important; scrollbar-width: none; }
            .slate-phase9-tabs { scrollbar-width: none; }
            .slate-phase9-tabs::-webkit-scrollbar,.slate-phase9-tabs .slate-phase9-tab-list::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
            .slate-phase9-tabs .slate-phase9-tab { height: 26px !important; min-height: 26px !important; padding: 0 9px !important; }
            @media (max-width: 900px) { #app-viewport > header .slate-phase9-workspace-controls { gap: 4px !important; } #app-viewport > header .slate-phase9-tab-add { width: 28px !important; overflow: hidden !important; padding: 0 !important; font-size: 0 !important; } #app-viewport > header .slate-phase9-tab-add::before { content: '⌕'; font-size: 13px; } }
            .slate-phase9-tab { border-color: rgba(255,255,255,.08) !important; color: #A1A1A6 !important; }
            .slate-phase9-tab.is-active { border-color: rgba(255,255,255,.14) !important; color: #F2F2F3 !important; }
            .slate-phase9-workspace-controls { gap: 12px !important; }
            .slate-phase9-breadcrumbs { color: #8A8D94 !important; }
            .slate-phase9-pane.is-active-pane, #reading-article-canvas.is-active-pane { box-shadow: inset 0 2px 0 0 var(--sn-accent, #FF9038), 0 14px 34px rgba(0,0,0,.22) !important; }
            .slate-phase9-pane:not(.is-active-pane), #reading-article-canvas:not(.is-active-pane) { box-shadow: none !important; }
            .slate-phase9-empty-pane { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 8px !important; height: 100% !important; min-height: 180px !important; padding: 24px !important; box-sizing: border-box !important; color: #A1A1A6 !important; text-align: center !important; }
            .slate-phase9-empty-pane-icon { display: inline-flex !important; align-items: center !important; justify-content: center !important; width: 30px !important; height: 30px !important; border: 1px solid rgba(255,255,255,.12) !important; border-radius: 8px !important; color: #8A8D94 !important; font-size: 14px !important; }
            .slate-phase9-empty-pane strong { color: #F2F2F3 !important; font-size: 13px !important; font-weight: 600 !important; }
            .slate-phase9-empty-pane-help { max-width: 220px !important; color: #8A8D94 !important; font-size: 11px !important; line-height: 1.5 !important; }
            #right-sidebar .slate-inspector-section { margin: 8px 10px !important; background: rgba(32,33,36,.5) !important; border-color: rgba(255,255,255,.07) !important; }
            #right-sidebar .slate-inspector-section + .slate-inspector-section { margin-top: 10px !important; }
            #right-sidebar .slate-inspector-section-header { min-height: 38px !important; }
            #right-sidebar button:not(.slate-right-collapse-btn), #right-sidebar input, #right-sidebar select, #right-sidebar textarea { min-height: 30px !important; }
            .slate-nav-tree, main.slate-phase9-main > #reading-article-canvas, main.slate-phase9-main > .slate-phase9-pane { scrollbar-width: thin !important; scrollbar-color: rgba(255,255,255,.2) transparent !important; }
            .slate-nav-tree::-webkit-scrollbar, main.slate-phase9-main > #reading-article-canvas::-webkit-scrollbar, main.slate-phase9-main > .slate-phase9-pane::-webkit-scrollbar { width: 6px !important; height: 6px !important; }
            .slate-nav-tree::-webkit-scrollbar-thumb, main.slate-phase9-main > #reading-article-canvas::-webkit-scrollbar-thumb, main.slate-phase9-main > .slate-phase9-pane::-webkit-scrollbar-thumb { background: rgba(255,255,255,.16) !important; border-radius: 999px !important; }
            .slate-nav-tree::-webkit-scrollbar-thumb:hover, main.slate-phase9-main > #reading-article-canvas::-webkit-scrollbar-thumb:hover, main.slate-phase9-main > .slate-phase9-pane::-webkit-scrollbar-thumb:hover { background: rgba(255,144,56,.45) !important; }
            @media (max-width: 1100px) { .slate-notes-editor-shell { left: 8px; right: 8px; } .slate-phase9-tab { max-width: 180px; overflow: hidden; text-overflow: ellipsis; } }
            @media (max-width: 760px) { .slate-phase9-pane { grid-column: 1 !important; } .slate-notes-editor-toolbar { overflow-x: auto; flex-wrap: nowrap; } }
        `;
        placeSlateNotesStyle(doc, style);
    }

    function setupLayoutControls(doc) {
        if (doc.__slateNotesLayoutInitialized) return doc.__slateNotesLayout;
        injectLayoutStyles(doc);

        let leftCollapsed = localStorage.getItem('slate_notes_nav_collapsed_v1') === 'true';
        let rightCollapsed = localStorage.getItem('slate_notes_inspector_collapsed_v1') === 'true';
        let focusMode = false;

        function getLeftSidebar() { return doc.getElementById('left-sidebar'); }
        function getRightSidebar() { return doc.getElementById('right-sidebar'); }

        let floatLeft = doc.querySelector('.slate-floating-toggle-left');
        if (!floatLeft) {
            floatLeft = doc.createElement('button');
            floatLeft.className = 'slate-floating-toggle-left';
            floatLeft.title = 'Expand Navigator';
            floatLeft.innerHTML = '<svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 3 4 4-4 4"/></svg>';
            floatLeft.addEventListener('click', () => {
                if (focusMode) toggleFocusMode(false);
                else toggleLeftSidebar(false);
            });
            doc.body.appendChild(floatLeft);
        }

        let floatRight = doc.querySelector('.slate-floating-toggle-right');
        if (!floatRight) {
            floatRight = doc.createElement('button');
            floatRight.className = 'slate-floating-toggle-right';
            floatRight.title = 'Expand Inspector';
            floatRight.innerHTML = '<svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 3-4 4 4 4"/></svg>';
            floatRight.addEventListener('click', () => {
                if (focusMode) toggleFocusMode(false);
                else toggleRightSidebar(false);
            });
            doc.body.appendChild(floatRight);
        }

        function updateFloatingButtons() {
            if (floatLeft) floatLeft.style.display = (leftCollapsed || focusMode) ? 'flex' : 'none';
            if (floatRight) floatRight.style.display = (rightCollapsed || focusMode) ? 'flex' : 'none';
        }

        function toggleLeftSidebar(forceState) {
            leftCollapsed = typeof forceState === 'boolean' ? forceState : !leftCollapsed;
            localStorage.setItem('slate_notes_nav_collapsed_v1', String(leftCollapsed));
            const leftEl = getLeftSidebar();
            if (leftEl) {
                leftEl.classList.toggle('slate-sidebar-collapsed', leftCollapsed);
            }
            updateFloatingButtons();
            /* R1.4: Navigator collapse changes the workspace width; refresh
             * split-pane columns so panes stay inside the visible area. */
            if (typeof doc.__slateNotesApplyPanelWidths === 'function') {
                try { doc.__slateNotesApplyPanelWidths(); } catch (_) { /* noop */ }
            }
        }

        function toggleRightSidebar(forceState) {
            rightCollapsed = typeof forceState === 'boolean' ? forceState : !rightCollapsed;
            localStorage.setItem('slate_notes_inspector_collapsed_v1', String(rightCollapsed));
            const rightEl = getRightSidebar();
            if (rightEl) {
                rightEl.classList.toggle('slate-sidebar-collapsed', rightCollapsed);
            }
            updateFloatingButtons();
            /* R1.4: Inspector toggle changes the workspace width; refresh
             * split-pane columns so panes stay inside the visible area. */
            if (typeof doc.__slateNotesApplyPanelWidths === 'function') {
                try { doc.__slateNotesApplyPanelWidths(); } catch (_) { /* noop */ }
            }
        }

        function toggleFocusMode(forceState) {
            focusMode = typeof forceState === 'boolean' ? forceState : !focusMode;
            doc.body.classList.toggle('slate-focus-mode', focusMode);
            updateFloatingButtons();
            doc.dispatchEvent(new CustomEvent('slate-focus-mode-change', { detail: { focusMode } }));
        }

        function ensureSidebarDecorations() {
            const leftSidebar = getLeftSidebar();
            const rightSidebar = getRightSidebar();

            // The bridge owns the visible headers. Keep each button inside its
            // header row, including after Navigator or Inspector rerenders.
            const leftRow = leftSidebar?.querySelector('.slate-nav-title-row');
            if (leftRow) {
                let btn = leftSidebar.querySelector('.slate-left-collapse-btn');
                if (!btn) {
                    btn = doc.createElement('button');
                    btn.type = 'button';
                    btn.className = 'slate-sidebar-toggle-btn slate-left-collapse-btn';
                    btn.title = 'Collapse Navigator';
                    btn.setAttribute('aria-label', 'Collapse Navigator');
                    btn.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="m8 3-4 4 4 4m3-8L7 7l4 4"/></svg>';
                    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleLeftSidebar(); });
                }
                if (btn.parentElement !== leftRow) leftRow.appendChild(btn);
            }

            const rightRow = rightSidebar?.querySelector('.slate-inspector-header');
            if (rightRow) {
                let btn = rightSidebar.querySelector('.slate-right-collapse-btn');
                if (!btn) {
                    btn = doc.createElement('button');
                    btn.type = 'button';
                    btn.className = 'slate-sidebar-toggle-btn slate-right-collapse-btn';
                    btn.title = 'Collapse Inspector';
                    btn.setAttribute('aria-label', 'Collapse Inspector');
                    btn.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="m3 3 4 4-4 4m3-8 4 4-4 4"/></svg>';
                    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleRightSidebar(); });
                }
                if (rightRow.firstElementChild !== btn) rightRow.insertBefore(btn, rightRow.firstChild);
            }

            // Phase 9 owns panel widths and the only visible resize handles.
            // This layout observer maintains collapse state across rerenders.
            if (leftSidebar) {
                leftSidebar.classList.toggle('slate-sidebar-collapsed', leftCollapsed);
            }
            if (rightSidebar) {
                rightSidebar.classList.toggle('slate-sidebar-collapsed', rightCollapsed);
            }
            updateFloatingButtons();
        }

        ensureSidebarDecorations();
        if (doc.__slateNotesLayoutObserver) doc.__slateNotesLayoutObserver.disconnect();
        const ObserverCtor = doc.defaultView?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
        const canObserve = (target) => {
            const owner = target?.ownerDocument?.defaultView || doc.defaultView;
            const NodeCtor = owner?.Node;
            return Boolean(target && NodeCtor && target instanceof NodeCtor && target.nodeType === 1 && target.isConnected);
        };
        const observerTarget = doc.body || doc.documentElement;
        const obs = typeof ObserverCtor === 'function' && canObserve(observerTarget)
            ? new ObserverCtor(() => ensureSidebarDecorations())
            : null;
        if (obs && canObserve(observerTarget)) {
            obs.observe(observerTarget, { childList: true, subtree: true });
            doc.__slateNotesLayoutObserver = obs;
        }

        doc.__slateNotesLayout = {
            toggleLeftSidebar,
            toggleRightSidebar,
            toggleFocusMode,
            isFocusMode: () => focusMode,
            isLeftCollapsed: () => leftCollapsed,
            isRightCollapsed: () => rightCollapsed
        };

        doc.defaultView?.addEventListener('message', (event) => {
            if (event.data?.type === 'SLATE_TOGGLE_FOCUS_MODE') toggleFocusMode();
            else if (event.data?.type === 'SLATE_TOGGLE_NAVIGATOR') toggleLeftSidebar();
            else if (event.data?.type === 'SLATE_TOGGLE_INSPECTOR') toggleRightSidebar();
        });
    }

    /**
     * =========================================================================
     * PHASE 3: SLATE NOTES NAVIGATOR CONTROLLER
     * =========================================================================
     */
    const LOCAL_NOTES_STORAGE_KEY = 'slate_notes_local_library_v1';
    const LEGACY_STORAGE_KEY = 'slate_local_notes_v1';
    const NAV_EXPANDED_KEY = 'slate_notes_nav_expanded_nodes_v1';
    const NAV_STATE_KEY = 'slate_notes_nav_state_v1';

    function getStoredLocalNotes() {
        try {
            const raw = localStorage.getItem(LOCAL_NOTES_STORAGE_KEY);
            let notes = raw ? JSON.parse(raw) : [];
            // Phase 6.5 Safe Migration Check: Merge any stranded notes from legacy key
            try {
                const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
                if (legacyRaw) {
                    const legacyNotes = JSON.parse(legacyRaw);
                    if (Array.isArray(legacyNotes) && legacyNotes.length > 0) {
                        const existingIds = new Set(notes.map(n => n.id));
                        let migratedCount = 0;
                        for (const leg of legacyNotes) {
                            if (leg && leg.id && !existingIds.has(leg.id)) {
                                notes.push(leg);
                                existingIds.add(leg.id);
                                migratedCount++;
                            }
                        }
                        if (migratedCount > 0) {
                            console.log(`[SlateNotes Authority] Safely migrated ${migratedCount} notes from legacy store.`);
                            localStorage.setItem(LOCAL_NOTES_STORAGE_KEY, JSON.stringify(notes));
                        }
                    }
                }
            } catch (mErr) {
                console.warn('[SlateNotes Authority] Legacy migration check non-fatal:', mErr);
            }
            return notes;
        } catch (e) { console.error('[SlateNotes] Failed to parse local notes:', e); }
        return [];
    }

    function saveStoredLocalNotes(notes) {
        try {
            localStorage.setItem(LOCAL_NOTES_STORAGE_KEY, JSON.stringify(notes));
        } catch (e) { console.error('[SlateNotes] Failed to save local notes:', e); }
    }

    function validateLocalNotesIntegrity(notes) {
        const records = Array.isArray(notes) ? notes : [];
        const seen = new Set(); const issues = [];
        records.forEach((note, index) => {
            if (!note || typeof note !== 'object') { issues.push({ code: 'MALFORMED_RECORD', index }); return; }
            const id = String(note.id || '').trim();
            if (!id) issues.push({ code: 'MISSING_ID', index });
            else if (seen.has(id)) issues.push({ code: 'DUPLICATE_ID', id, index });
            else seen.add(id);
            if (note.relationships && typeof note.relationships === 'object') ['characterIds', 'sceneIds', 'timelineEventIds', 'themeIds'].forEach(field => { if (note.relationships[field] != null && !Array.isArray(note.relationships[field])) issues.push({ code: 'INVALID_RELATIONSHIP_ARRAY', id, field }); });
        });
        return { status: issues.length ? 'WARNING' : 'HEALTHY', noteCount: records.length, uniqueIdCount: seen.size, issues };
    }

    /**
     * =========================================================================
     * PHASE 7: UNIFIED SOURCE ADAPTERS & EXTERNAL SESSIONS
     * =========================================================================
     */
    const externalSessions = (window.__slateExternalSessions = window.__slateExternalSessions || new Map());

    /**
     * Resolve the document the Inspector should describe from the canonical
     * pane-scoped identity owned by the Phase 9 session controller.
     *
     * A restored external tab (e.g. Notion after restart) is activated from the
     * tab store, not through openExternalDocument, so externalSessions can be
     * empty for it. In that case a read-only restored session is synthesised
     * from the tab's cached content rather than reporting "No Document Selected".
     *
     * Pure: does not touch the DOM or mutate its inputs.
     */
    function resolveSlateNotesInspectorDocument({ identity, localNotes = [], sessions = new Map(), surfaceContent = null, draftContent = null } = {}) {
        if (!identity || identity.documentId == null || identity.documentId === '') return null;
        const documentId = String(identity.documentId);
        const source = identity.source || 'local';
        const liveSurface = identity.loading ? null : surfaceContent;

        if (source === 'local') {
            const found = localNotes.find(n => String(n.id) === documentId);
            if (!found) return null;
            const content = liveSurface || draftContent || found.content || '';
            return { ...found, content, isLocal: true, pane: identity.pane || 'left' };
        }

        let session = sessions.get(documentId) || null;
        let restored = false;
        if (!session || (session.source && session.source !== source)) {
            const cached = identity.cachedContent || '';
            const status = identity.error ? 'LOAD_ERROR' : (identity.loading ? 'LOADING' : 'RESTORED_CACHE');
            session = {
                source,
                externalId: documentId,
                externalRevision: null,
                originalContent: cached,
                workingContent: cached,
                dirty: false,
                readOnly: source === 'notion',
                lastReadAt: null,
                syncState: status,
                title: identity.title || documentId,
                metadata: { provider: source, pageId: source === 'notion' ? documentId : undefined, readCapability: false, writeCapability: false },
                formatSafetyWarning: identity.error
                    ? `${source} read failed · ${identity.error}`
                    : (identity.loading ? 'Loading from source…' : 'Restored tab · Showing cached content until reloaded from source'),
                restored: true,
            };
            restored = true;
        }
        const content = liveSurface || session.workingContent || session.originalContent || '';
        return {
            id: session.externalId || documentId,
            title: session.title || identity.title || 'External Document',
            source,
            workspace: `External (${source})`,
            folder: '',
            tags: [`#${source}`, '#external'],
            type: 'external',
            content,
            isLocal: false,
            externalSession: session,
            metadata: session.metadata,
            pane: identity.pane || 'left',
            restored,
        };
    }
    VAM.resolveSlateNotesInspectorDocument = resolveSlateNotesInspectorDocument;

    /**
     * =========================================================================
     * PHASE 3 (UI modernization): NOTION HIERARCHY + CUSTOM GROUPS (pure)
     * =========================================================================
     */
    const NOTION_UNPLACED_KEY = '__unplaced__';

    /**
     * Build a parent→children hierarchy from the flat /api/notion/tree listing
     * plus children discovered by expanding branches (child_page /
     * child_database blocks, database rows). Discovered parentage wins because
     * many pages are parented by a block (column/toggle) whose page is only
     * known once the ancestor is expanded. Anything still unresolved lands in
     * the NOTION_UNPLACED_KEY fallback branch. Cycle-safe; does not mutate input.
     */
    function buildSlateNotesNotionHierarchy(items = [], discovered = {}) {
        const nodes = {};
        const add = (node) => {
            if (!node || node.id == null || node.id === '') return;
            const id = String(node.id);
            nodes[id] = { ...(nodes[id] || {}), ...node, id };
        };
        (Array.isArray(items) ? items : []).forEach((item) => {
            if (!item || item.id == null || item.archived || item.inTrash) return;
            add({
                id: String(item.id),
                title: String(item.title || 'Untitled'),
                kind: item.object === 'database' || item.object === 'data_source' || item.type === 'database' ? 'database' : 'page',
                icon: item.icon && item.icon.type === 'emoji' ? item.icon.value || '' : '',
                url: item.url || '',
                parent: item.parent || null,
            });
        });
        const parentOf = {};
        const unplacedReason = {};
        const discoveredOrder = {};
        Object.entries(discovered || {}).forEach(([parentId, refs]) => {
            (Array.isArray(refs) ? refs : []).forEach((ref, index) => {
                if (!ref || ref.id == null) return;
                const id = String(ref.id);
                if (!nodes[id]) add({ id, title: String(ref.title || 'Untitled'), kind: ref.kind === 'database' ? 'database' : 'page', icon: '', url: '', parent: null });
                if (id !== String(parentId) && parentOf[id] === undefined) { parentOf[id] = String(parentId); discoveredOrder[id] = index; }
            });
        });
        Object.values(nodes).forEach((node) => {
            if (parentOf[node.id] !== undefined) return;
            const parent = node.parent || {};
            const parentId = parent.pageId || parent.databaseId || null;
            if (parent.workspace || parent.type === 'workspace') parentOf[node.id] = null;
            else if (parentId && nodes[String(parentId)] && String(parentId) !== node.id) parentOf[node.id] = String(parentId);
            else { parentOf[node.id] = NOTION_UNPLACED_KEY; unplacedReason[node.id] = parent.blockId || parent.type === 'block_id' ? 'block' : 'unshared'; }
        });
        // A discovered parent that is not itself a node (e.g. expanded via search
        // result only) cannot anchor children in the tree.
        Object.keys(parentOf).forEach((id) => {
            const parentId = parentOf[id];
            if (parentId && parentId !== NOTION_UNPLACED_KEY && !nodes[parentId]) { parentOf[id] = NOTION_UNPLACED_KEY; unplacedReason[id] = 'unshared'; }
        });
        Object.keys(nodes).forEach((id) => {
            const seen = new Set([id]);
            let current = parentOf[id];
            while (current && current !== NOTION_UNPLACED_KEY) {
                if (seen.has(current)) { parentOf[id] = NOTION_UNPLACED_KEY; unplacedReason[id] = 'cycle'; break; }
                seen.add(current);
                current = parentOf[current];
            }
        });
        const children = {};
        Object.keys(nodes).forEach((id) => {
            const key = parentOf[id] === null ? '' : parentOf[id];
            (children[key] = children[key] || []).push(id);
        });
        const byTitle = (a, b) => nodes[a].title.localeCompare(nodes[b].title, undefined, { numeric: true, sensitivity: 'base' });
        Object.keys(children).forEach((key) => {
            children[key].sort((a, b) => {
                const da = discoveredOrder[a]; const db = discoveredOrder[b];
                if (da !== undefined && db !== undefined) return da - db;
                if (da !== undefined) return -1;
                if (db !== undefined) return 1;
                return byTitle(a, b);
            });
        });
        const unplaced = children[NOTION_UNPLACED_KEY] || [];
        Object.keys(unplacedReason).forEach((id) => { if (parentOf[id] !== NOTION_UNPLACED_KEY) delete unplacedReason[id]; });
        return { nodes, children, roots: children[''] || [], unplaced, unplacedReason, parentOf };
    }

    /** Collect direct child pages/databases from a page's block tree. Does not
     *  descend into a child page's own content (that is its own branch). */
    function extractSlateNotesNotionChildRefs(blocks = []) {
        const refs = [];
        const seen = new Set();
        const walk = (list) => (Array.isArray(list) ? list : []).forEach((block) => {
            if (!block) return;
            const type = block.type || block.rawType;
            if (type === 'child_page' || type === 'child_database') {
                const id = String(block.id || '');
                if (id && !seen.has(id)) { seen.add(id); refs.push({ id, title: String(block.text || block.title || 'Untitled'), kind: type === 'child_database' ? 'database' : 'page' }); }
                return;
            }
            if (Array.isArray(block.children)) walk(block.children);
        });
        walk(blocks);
        return refs;
    }

    const SLATE_NOTES_GROUPS_KEY = 'slate_notes_custom_groups_v1';
    const SLATE_NOTES_GROUPS_LAST_GOOD_KEY = 'slate_notes_custom_groups_v1_last_good';
    const SLATE_NOTES_GROUPS_VERSION = 1;

    const SlateNotesCustomGroups = {
        empty() { return { version: SLATE_NOTES_GROUPS_VERSION, groups: [], refs: [] }; },

        newId(prefix = 'grp') { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; },

        /** Normalise any input into a valid record. Never throws. */
        validate(raw) {
            const issues = [];
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { record: this.empty(), issues: raw == null ? [] : ['INVALID_RECORD'] };
            if (raw.version !== SLATE_NOTES_GROUPS_VERSION) issues.push('VERSION_MISMATCH');
            const groups = [];
            const ids = new Set();
            (Array.isArray(raw.groups) ? raw.groups : []).forEach((group, index) => {
                if (!group || typeof group.id !== 'string' || !group.id.trim()) { issues.push('INVALID_GROUP'); return; }
                if (ids.has(group.id)) { issues.push(`DUPLICATE_GROUP_ID:${group.id}`); return; }
                ids.add(group.id);
                groups.push({
                    id: group.id,
                    parentId: typeof group.parentId === 'string' && group.parentId ? group.parentId : null,
                    name: String(group.name || '').trim().slice(0, 120) || 'Untitled group',
                    icon: typeof group.icon === 'string' && group.icon ? group.icon.slice(0, 8) : '📁',
                    color: typeof group.color === 'string' ? group.color.slice(0, 32) : '',
                    sortOrder: Number.isFinite(Number(group.sortOrder)) ? Number(group.sortOrder) : index,
                    pinned: group.pinned === true,
                });
            });
            groups.forEach((group) => {
                if (group.parentId && (!ids.has(group.parentId) || group.parentId === group.id)) { issues.push(`MISSING_PARENT:${group.id}`); group.parentId = null; }
            });
            const byId = new Map(groups.map((group) => [group.id, group]));
            groups.forEach((group) => {
                const seen = new Set([group.id]);
                let current = group.parentId;
                while (current) {
                    if (seen.has(current)) { issues.push(`CYCLE:${group.id}`); group.parentId = null; break; }
                    seen.add(current);
                    current = byId.get(current)?.parentId || null;
                }
            });
            const refs = [];
            const refKeys = new Set();
            (Array.isArray(raw.refs) ? raw.refs : []).forEach((ref, index) => {
                if (!ref || !ids.has(ref.groupId) || typeof ref.source !== 'string' || !ref.source || ref.documentId == null || ref.documentId === '') { issues.push('INVALID_REF'); return; }
                const key = `${ref.groupId}|${ref.source}|${ref.documentId}`;
                if (refKeys.has(key)) { issues.push(`DUPLICATE_REF:${key}`); return; }
                refKeys.add(key);
                refs.push({
                    groupId: ref.groupId,
                    source: ref.source,
                    documentId: String(ref.documentId),
                    sortOrder: Number.isFinite(Number(ref.sortOrder)) ? Number(ref.sortOrder) : index,
                    titleSnapshot: typeof ref.titleSnapshot === 'string' ? ref.titleSnapshot.slice(0, 200) : '',
                });
            });
            return { record: { version: SLATE_NOTES_GROUPS_VERSION, groups, refs }, issues };
        },

        clone(record) { return JSON.parse(JSON.stringify(record || this.empty())); },

        childrenOf(record, parentId = null) {
            return record.groups.filter((group) => (group.parentId || null) === (parentId || null))
                .sort((a, b) => (b.pinned - a.pinned) || (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));
        },

        refsOf(record, groupId) {
            return record.refs.filter((ref) => ref.groupId === groupId).sort((a, b) => a.sortOrder - b.sortOrder);
        },

        descendantIds(record, groupId) {
            const out = new Set();
            const walk = (id) => record.groups.forEach((group) => { if (group.parentId === id && !out.has(group.id)) { out.add(group.id); walk(group.id); } });
            walk(groupId);
            return out;
        },

        createGroup(record, { name, parentId = null, icon, color, id } = {}) {
            const next = this.clone(record);
            if (parentId && !next.groups.some((group) => group.id === parentId)) throw new Error('Parent group not found.');
            const groupId = id || this.newId();
            if (next.groups.some((group) => group.id === groupId)) throw new Error('Group id already exists.');
            const siblings = next.groups.filter((group) => (group.parentId || null) === (parentId || null));
            const group = { id: groupId, parentId: parentId || null, name: String(name || '').trim().slice(0, 120) || 'New group', icon: icon || '📁', color: color || '', sortOrder: siblings.length ? Math.max(...siblings.map((item) => item.sortOrder)) + 1 : 0, pinned: false };
            next.groups.push(group);
            return { record: next, group };
        },

        updateGroup(record, groupId, patch = {}) {
            const next = this.clone(record);
            const group = next.groups.find((item) => item.id === groupId);
            if (!group) throw new Error('Group not found.');
            if (patch.name !== undefined) group.name = String(patch.name || '').trim().slice(0, 120) || group.name;
            if (patch.icon !== undefined) group.icon = String(patch.icon || '📁').slice(0, 8);
            if (patch.color !== undefined) group.color = String(patch.color || '').slice(0, 32);
            if (patch.pinned !== undefined) group.pinned = patch.pinned === true;
            return next;
        },

        reparentGroup(record, groupId, newParentId = null) {
            const next = this.clone(record);
            const group = next.groups.find((item) => item.id === groupId);
            if (!group) throw new Error('Group not found.');
            if (newParentId) {
                if (newParentId === groupId) throw new Error('A group cannot contain itself.');
                if (!next.groups.some((item) => item.id === newParentId)) throw new Error('Target group not found.');
                if (this.descendantIds(next, groupId).has(newParentId)) throw new Error('A group cannot move inside its own subgroup.');
            }
            const siblings = next.groups.filter((item) => item.id !== groupId && (item.parentId || null) === (newParentId || null));
            group.parentId = newParentId || null;
            group.sortOrder = siblings.length ? Math.max(...siblings.map((item) => item.sortOrder)) + 1 : 0;
            return next;
        },

        /** R4.4: manual ordering — move a group before a sibling within the
         *  same parent. beforeId=null moves it to the end. */
        reorderGroup(record, groupId, beforeId = null) {
            const next = this.clone(record);
            const group = next.groups.find((item) => item.id === groupId);
            if (!group) throw new Error('Group not found.');
            if (beforeId === groupId) return next;
            const parentId = group.parentId || null;
            const siblings = next.groups.filter((item) => item.id !== groupId && (item.parentId || null) === parentId)
                .sort((a, b) => (b.pinned - a.pinned) || (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));
            if (beforeId && !siblings.some((item) => item.id === beforeId)) throw new Error('Reorder target is not a sibling.');
            const ordered = [];
            let inserted = false;
            for (const sibling of siblings) {
                if (beforeId && sibling.id === beforeId) { ordered.push(group); inserted = true; }
                ordered.push(sibling);
            }
            if (!inserted) ordered.push(group);
            let order = 0;
            ordered.forEach((item) => { item.sortOrder = order; order += 1; });
            return next;
        },

        /** Removes the group and its references. Subgroups move up to the
         *  deleted group's parent so no other organization is lost. Source
         *  documents are never touched. */
        deleteGroup(record, groupId) {
            const next = this.clone(record);
            const group = next.groups.find((item) => item.id === groupId);
            if (!group) return next;
            next.groups.forEach((item) => { if (item.parentId === groupId) item.parentId = group.parentId || null; });
            next.groups = next.groups.filter((item) => item.id !== groupId);
            next.refs = next.refs.filter((ref) => ref.groupId !== groupId);
            return next;
        },

        addRefs(record, groupId, documents = []) {
            const next = this.clone(record);
            if (!next.groups.some((group) => group.id === groupId)) throw new Error('Group not found.');
            let order = Math.max(-1, ...next.refs.filter((ref) => ref.groupId === groupId).map((ref) => ref.sortOrder));
            let added = 0; let duplicates = 0;
            documents.forEach((document) => {
                if (!document || !document.source || document.documentId == null || document.documentId === '') return;
                const documentId = String(document.documentId);
                if (next.refs.some((ref) => ref.groupId === groupId && ref.source === document.source && ref.documentId === documentId)) { duplicates += 1; return; }
                order += 1;
                next.refs.push({ groupId, source: document.source, documentId, sortOrder: order, titleSnapshot: String(document.title || '').slice(0, 200) });
                added += 1;
            });
            return { record: next, added, duplicates };
        },

        removeRef(record, groupId, source, documentId) {
            const next = this.clone(record);
            next.refs = next.refs.filter((ref) => !(ref.groupId === groupId && ref.source === source && ref.documentId === String(documentId)));
            return next;
        },

        load(storage) {
            const read = (key) => { try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (_) { return undefined; } };
            const primary = read(SLATE_NOTES_GROUPS_KEY);
            if (primary === undefined) {
                // Corrupt JSON: fall back to the last good copy rather than
                // silently presenting an empty organization.
                const fallback = read(SLATE_NOTES_GROUPS_LAST_GOOD_KEY);
                const result = this.validate(fallback || null);
                return { ...result, issues: ['CORRUPT_PRIMARY_RECOVERED_FROM_LAST_GOOD', ...result.issues], recovered: true };
            }
            return { ...this.validate(primary), recovered: false };
        },

        save(storage, record) {
            const { record: valid } = this.validate(record);
            const previous = storage.getItem(SLATE_NOTES_GROUPS_KEY);
            if (previous) { try { JSON.parse(previous); storage.setItem(SLATE_NOTES_GROUPS_LAST_GOOD_KEY, previous); } catch (_) {} }
            storage.setItem(SLATE_NOTES_GROUPS_KEY, JSON.stringify(valid));
            return valid;
        },

        exportPayload(record) {
            return { kind: 'slate-notes-custom-groups', exportedAt: new Date().toISOString(), ...this.validate(record).record };
        },

        /** Import replaces the organization only; returns issues for display. */
        importPayload(payload) {
            if (!payload || payload.kind !== 'slate-notes-custom-groups') return { record: null, issues: ['NOT_A_GROUPS_EXPORT'] };
            return this.validate({ version: payload.version, groups: payload.groups, refs: payload.refs });
        },
    };

    /**
     * =========================================================================
     * PHASE 4 (UI modernization): PAGE VIEW GEOMETRY + READ WIDTHS (pure)
     * =========================================================================
     * All Page View measurement goes through document coordinates (CSS px at
     * 96 dpi, zoom 1, origin at the page's top-left). Screen coordinates are
     * relative to the pane viewport: screen = doc * zoom + pan.
     */
    const SlateNotesPageGeometry = {
        UNIT_PX: { in: 96, cm: 96 / 2.54, mm: 96 / 25.4, px: 1 },
        PRESETS: { letter: [816, 1056], a4: [210 / 25.4 * 96, 297 / 25.4 * 96], legal: [816, 1344], tabloid: [1056, 1632] },
        MARGIN_PRESETS: {
            normal: { top: 96, right: 96, bottom: 96, left: 96 },
            narrow: { top: 48, right: 48, bottom: 48, left: 48 },
            moderate: { top: 96, right: 72, bottom: 96, left: 72 },
            wide: { top: 96, right: 192, bottom: 96, left: 192 },
        },
        RULER_SIZE: 26,

        dimensions(state = {}) {
            const custom = [Number(state.customWidth) || 816, Number(state.customHeight) || 1056];
            let [w, h] = state.preset === 'custom' ? custom : (this.PRESETS[state.preset] || this.PRESETS.letter);
            if (state.orientation === 'landscape') [w, h] = [h, w];
            return { w, h };
        },

        /** Clamp margins so the printable area is at least 1 inch each way. */
        margins(state = {}) {
            const { w, h } = this.dimensions(state);
            const raw = state.margins || this.MARGIN_PRESETS.normal;
            const n = (value, fallback) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : fallback);
            let m = { top: n(raw.top, 96), right: n(raw.right, 96), bottom: n(raw.bottom, 96), left: n(raw.left, 96) };
            const fit = (a, b, total) => { const max = Math.max(0, total - 96); if (a + b <= max) return [a, b]; const k = max / (a + b || 1); return [Math.floor(a * k), Math.floor(b * k)]; };
            [m.left, m.right] = fit(m.left, m.right, w);
            [m.top, m.bottom] = fit(m.top, m.bottom, h);
            return m;
        },

        marginPresetName(margins) {
            if (!margins) return 'normal';
            const match = Object.entries(this.MARGIN_PRESETS).find(([, p]) => ['top', 'right', 'bottom', 'left'].every((k) => Number(margins[k]) === p[k]));
            return match ? match[0] : 'custom';
        },

        pageCount(contentHeight, pageHeight) {
            const h = Number(pageHeight) || 1;
            return Math.max(1, Math.ceil((Number(contentHeight) || 0) / h - 1e-6));
        },

        /** Page boundaries for a continuous sheet: each page k spans [k*h, (k+1)*h). */
        pages(state, contentHeight) {
            const { w, h } = this.dimensions(state);
            const count = this.pageCount(contentHeight, h);
            return { w, h, count, totalHeight: count * h, breaks: Array.from({ length: count - 1 }, (_, i) => (i + 1) * h) };
        },

        toDoc(screen, pan, zoom) { return (screen - pan) / (zoom || 1); },
        toScreen(docValue, pan, zoom) { return docValue * (zoom || 1) + pan; },

        /** Labelled ruler ticks for the visible span. pos is relative to the
         *  ruler element, which is inset by RULER_SIZE from the viewport. */
        rulerTicks({ length, pan = 0, zoom = 1, units = 'in', viewportLength = 0, inset = this.RULER_SIZE } = {}) {
            const unitPx = this.UNIT_PX[units] || 96;
            const steps = { in: [0.125, 0.25, 0.5, 1, 2, 5, 10], cm: [0.5, 1, 2, 5, 10, 20], mm: [5, 10, 20, 50, 100, 200], px: [25, 50, 100, 200, 500, 1000] }[units] || [1];
            const step = steps.find((s) => s * unitPx * zoom >= 48) || steps[steps.length - 1];
            const stepDoc = step * unitPx;
            const firstDoc = Math.max(0, this.toDoc(inset, pan, zoom));
            const lastDoc = Math.min(length, this.toDoc(viewportLength, pan, zoom));
            const ticks = [];
            for (let i = Math.ceil(firstDoc / stepDoc - 1e-9); i * stepDoc <= lastDoc + 1e-6 && ticks.length < 400; i += 1) {
                const value = +(i * step).toFixed(3);
                ticks.push({ pos: this.toScreen(i * stepDoc, pan, zoom) - inset, label: String(value) });
            }
            return { step, minorPx: stepDoc * zoom / (units === 'in' ? 8 : 5), ticks };
        },

        formatLength(docPx, units = 'in') {
            const unitPx = this.UNIT_PX[units] || 96;
            const v = docPx / unitPx;
            return units === 'px' ? `${Math.round(v)} px` : units === 'mm' ? `${v.toFixed(1)} mm` : `${v.toFixed(2)} ${units}`;
        },

        /** Measure stored in document coordinates. */
        measureFromScreen(start, end, pan, zoom) {
            return { x1: this.toDoc(start.x, pan.x, zoom), y1: this.toDoc(start.y, pan.y, zoom), x2: this.toDoc(end.x, pan.x, zoom), y2: this.toDoc(end.y, pan.y, zoom) };
        },
        measureLength(m) { return m ? Math.hypot(m.x2 - m.x1, m.y2 - m.y1) : 0; },

        /** Minimap anchored to the whole document (all pages); the viewport
         *  rectangle moves over it. */
        minimap({ pageW, pageH, count = 1, viewportW, viewportH, panX, panY, zoom, boxW = 116, boxH = 82, pad = 6 }) {
            const totalH = pageH * count;
            const scale = Math.min((boxW - pad * 2) / pageW, (boxH - pad * 2) / totalH);
            const ox = (boxW - pageW * scale) / 2;
            const oy = (boxH - totalH * scale) / 2;
            const pages = Array.from({ length: count }, (_, i) => ({ x: ox, y: oy + i * pageH * scale, w: pageW * scale, h: pageH * scale }));
            const vx = ox + this.toDoc(0, panX, zoom) * scale;
            const vy = oy + this.toDoc(0, panY, zoom) * scale;
            const vw = (viewportW / zoom) * scale;
            const vh = (viewportH / zoom) * scale;
            const clip = (a, size, max) => { const x0 = Math.max(0, Math.min(max, a)); const x1 = Math.max(0, Math.min(max, a + size)); return [x0, Math.max(2, x1 - x0)]; };
            const [cx, cw] = clip(vx, vw, boxW); const [cy, ch] = clip(vy, vh, boxH);
            return { scale, ox, oy, pages, view: { x: cx, y: cy, w: cw, h: ch } };
        },

        /** Pan that centres the viewport on the document point under a minimap click. */
        panForMinimapPoint({ x, y, scale, ox, oy, viewportW, viewportH, zoom }) {
            const docX = (x - ox) / scale; const docY = (y - oy) / scale;
            return { panX: Math.round(viewportW / 2 - docX * zoom), panY: Math.round(viewportH / 2 - docY * zoom) };
        },

        /** Print CSS independent of screen size: paper size and margins in inches. */
        printCss(state = {}) {
            const { w, h } = this.dimensions(state);
            const m = this.margins(state);
            const inch = (px) => `${(px / 96).toFixed(3)}in`;
            return `@page { size: ${inch(w)} ${inch(h)}; margin: ${inch(m.top)} ${inch(m.right)} ${inch(m.bottom)} ${inch(m.left)}; }`;
        },
    };

    // Standard keeps the pre-Phase 4 reading width (920px).
    const SLATE_NOTES_READ_WIDTHS = { narrow: 680, standard: 920, wide: 1200, full: null };
    function slateNotesReadWidthCss(width) {
        const key = Object.prototype.hasOwnProperty.call(SLATE_NOTES_READ_WIDTHS, width) ? width : 'standard';
        const px = SLATE_NOTES_READ_WIDTHS[key];
        return { key, px, maxWidth: px ? `min(100%, ${px}px)` : '100%' };
    }

    /** Pane-aware tab strip. In split mode a tab can be shown in pane A, B or
     *  neither; "active" always means the focused pane's document. */
    function slateNotesTabPaneState({ identity, splitMode, activePane, leftId, rightId }) {
        const inA = identity === leftId;
        const inB = !!splitMode && identity === rightId;
        const focusedId = splitMode && activePane === 'right' ? rightId : leftId;
        return { inA: inA && !!splitMode, inB, active: identity === focusedId, badge: splitMode ? (inA && inB ? 'A·B' : inA ? 'A' : inB ? 'B' : '') : '' };
    }
    /** Clicking a tab focuses the pane already showing it; otherwise it opens
     *  in the focused pane (single mode: always the left pane). */
    function resolveSlateNotesTabClick({ identity, splitMode, activePane, leftId, rightId }) {
        if (!splitMode) return { action: 'open', pane: 'left' };
        const focused = activePane === 'right' ? 'right' : 'left';
        const focusedId = focused === 'right' ? rightId : leftId;
        if (identity === focusedId) return { action: 'focus', pane: focused };
        if (identity === leftId) return { action: 'focus', pane: 'left' };
        if (identity === rightId) return { action: 'focus', pane: 'right' };
        return { action: 'open', pane: focused };
    }
    VAM.slateNotesTabPaneState = slateNotesTabPaneState;
    VAM.resolveSlateNotesTabClick = resolveSlateNotesTabClick;
    VAM.SlateNotesPageGeometry = SlateNotesPageGeometry;
    VAM.slateNotesReadWidthCss = slateNotesReadWidthCss;
    VAM.buildSlateNotesNotionHierarchy = buildSlateNotesNotionHierarchy;
    VAM.extractSlateNotesNotionChildRefs = extractSlateNotesNotionChildRefs;
    VAM.SlateNotesCustomGroups = SlateNotesCustomGroups;

    const SlateNotesSourceAdapters = {
        obsidian: {
            id: 'obsidian',
            name: 'Obsidian',
            async getHealth() {
                try {
                    const res = await fetch('/api/file-organizer/roots');
                    if (res.ok) {
                        const data = await res.json();
                        const provider = data.sources?.obsidian || {};
                        return { available: Boolean(provider.available), status: provider.available ? 'CONNECTED' : 'UNAVAILABLE', vaultCount: provider.vaultCount || 0, reason: provider.reason || null };
                    }
                } catch (_) {}
                return { available: false, status: 'UNAVAILABLE' };
            },
            async getRoots() {
                try {
                    const res = await fetch('/api/file-organizer/roots');
                    if (res.ok) {
                        const data = await res.json();
                        return (data.roots || []).filter((root) => root.source === 'OBSIDIAN');
                    }
                } catch (_) {}
                return [];
            },
            async list(path) {
                try {
                    const res = await fetch('/api/obsidian/list', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ path })
                    });
                    if (res.ok) {
                        const data = await res.json();
                        return data.entries || [];
                    }
                } catch (_) {}
                return [];
            },
            async read(path) {
                const res = await fetch('/api/obsidian/preview', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ path })
                });
                if (!res.ok) throw new Error('Unable to read Obsidian note.');
                const data = await res.json();
                return {
                    id: path,
                    title: data.entry?.name || 'Obsidian Note',
                    content: data.text || '',
                    revision: data.entry?.modifiedAt,
                    metadata: data.entry?.metadata?.obsidian || {}
                };
            },
            async save(path, content, expectedMtime) {
                const res = await fetch('/api/obsidian/save', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ path, content, expectedMtime })
                });
                if (res.status === 409) {
                    const errData = await res.json();
                    const err = new Error('REMOTE_CHANGED');
                    err.code = 'REMOTE_CHANGED';
                    err.currentContent = errData.currentContent;
                    err.currentMtime = errData.currentMtime;
                    throw err;
                }
                if (!res.ok) throw new Error('Failed to save Obsidian note.');
                return await res.json();
            }
        },
        google: {
            id: 'google',
            name: 'Google Docs',
            async getHealth() {
                try {
                    const res = await fetch('/api/google/status');
                    if (res.ok) {
                        const data = await res.json();
                        return {
                            available: data.status === 'CONNECTED',
                            status: data.status,
                            account: data.account,
                            scopes: data.scopes
                        };
                    }
                } catch (_) {}
                return { available: false, status: 'NOT CONNECTED' };
            },
            async read(documentId) {
                const res = await fetch('/api/google/docs/read', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ documentId })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || data.ok === false) {
                    /* W1.6: keep the route's precise state (AUTH_REQUIRED,
                     * SCOPE_NOT_GRANTED, PERMISSION_DENIED, NOT_FOUND, ...). */
                    const err = new Error(data.error || `Failed to read Google Doc (HTTP ${res.status}).`);
                    err.code = data.code || null;
                    err.status = res.status;
                    throw err;
                }
                const bodyHtml = data.document?.html
                    || (data.document?.bodyText || '').split(/\n+/).filter(Boolean).map(line => `<p>${escapeHtml(line)}</p>`).join('');
                return {
                    id: data.document?.id || documentId,
                    title: data.document?.title || 'Google Doc',
                    content: `<h1>${escapeHtml(data.document?.title || 'Google Doc')}</h1>${bodyHtml}`,
                    revision: data.document?.revisionId || 'rev-1',
                    metadata: data.document?.metadata || {}
                };
            }
        },
        notion: {
            id: 'notion',
            name: 'Notion',
            async request(path, options = {}) {
                const res = await fetch(path, options);
                const data = await res.json().catch(() => ({}));
                if (!res.ok && !data.status) throw new Error(data.message || `Notion request failed (${res.status})`);
                return data;
            },
            async getHealth() {
                try {
                    const data = await this.request('/api/notion/health?force=true');
                    const statusMap = { LIVE: 'CONNECTED', DEGRADED: 'DEGRADED', NO_TOKEN: 'AUTH_REQUIRED', NO_ACCESS: 'NO_ACCESS', OFFLINE: 'OFFLINE', RATE_LIMITED: 'RATE_LIMITED' };
                    const status = statusMap[data.status] || data.status || 'ERROR';
                    return { available: status === 'CONNECTED' || status === 'DEGRADED', status, message: data.message || '', actor: data.actor || null, mode: data.mode || null };
                } catch (error) {
                    return { available: false, status: 'OFFLINE', message: error.message };
                }
            },
            async search(query, cursor = '') {
                const params = new URLSearchParams({ q: query || '', page_size: '25' });
                if (cursor) params.set('cursor', cursor);
                return this.request(`/api/notion/search?${params}`);
            },
            async read(pageId) {
                const [pagePayload, blockPayload] = await Promise.all([
                    this.request(`/api/notion/page/${encodeURIComponent(pageId)}`),
                    this.request(`/api/notion/blocks/${encodeURIComponent(pageId)}`),
                ]);
                if (pagePayload.status !== 'LIVE' || blockPayload.status !== 'LIVE') throw new Error(pagePayload.message || blockPayload.message || 'Notion page unavailable.');
                return { page: pagePayload.page, blocks: blockPayload.blocks || [], fetchedAt: new Date().toISOString() };
            },
            async listDatabases(query = '', cursor = '') {
                const params = new URLSearchParams({ q: query || '', page_size: '25' });
                if (cursor) params.set('cursor', cursor);
                return this.request(`/api/notion/databases?${params}`);
            },
            async tree(force = false) {
                return this.request(`/api/notion/tree${force ? '?force=true' : ''}`);
            },
            async childBlocks(pageId, cursor = '') {
                const params = new URLSearchParams({ page_size: '100' });
                if (cursor) params.set('cursor', cursor);
                return this.request(`/api/notion/blocks/${encodeURIComponent(pageId)}?${params}`);
            },
            async databaseRows(databaseId, cursor = '') {
                const params = new URLSearchParams({ page_size: '50' });
                if (cursor) params.set('cursor', cursor);
                return this.request(`/api/notion/database/${encodeURIComponent(databaseId)}/rows?${params}`);
            },
            async readDatabase(databaseId) {
                const [metadata, rows] = await Promise.all([
                    this.request(`/api/notion/database/${encodeURIComponent(databaseId)}`),
                    this.request(`/api/notion/database/${encodeURIComponent(databaseId)}/rows`),
                ]);
                return { database: metadata.database, rows: rows.rows || [], nextCursor: rows.nextCursor || null, hasMore: !!rows.hasMore };
            }
        },
        localFile: {
            id: 'local-file',
            name: 'Local Files',
            async getHealth() {
                try {
                    const res = await fetch('/api/file-organizer/roots');
                    if (res.ok) return { available: true, status: 'AVAILABLE' };
                } catch (_) {}
                return { available: false, status: 'UNAVAILABLE' };
            }
        }
    };

    function computeTextDiff(oldText, newText) {
        const oldLines = String(oldText || '').split('\n');
        const newLines = String(newText || '').split('\n');
        const diffRows = [];
        
        let i = 0, j = 0;
        while (i < oldLines.length || j < newLines.length) {
            if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
                diffRows.push({ type: 'unchanged', text: `  ${oldLines[i]}` });
                i++; j++;
            } else if (j < newLines.length && (!oldLines.includes(newLines[j]) || i >= oldLines.length)) {
                diffRows.push({ type: 'added', text: `+ ${newLines[j]}` });
                j++;
            } else if (i < oldLines.length) {
                diffRows.push({ type: 'removed', text: `- ${oldLines[i]}` });
                i++;
            } else {
                break;
            }
        }
        return diffRows;
    }

    function getNavExpandedState() {
        try {
            const raw = localStorage.getItem(NAV_EXPANDED_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) { /* ignore */ }
        const defaults = {
            'section-sources': true,
            'section-nav': true,
            'sec-story': true,
            'sec-chapters': true,
            'sec-scenes': true,
            'sec-characters': true,
            'sec-locations': true,
            'sec-worldbuilding': true,
            'sec-timeline': true,
            'sec-themes': true
        };
        saveNavExpandedState(defaults);
        return defaults;
    }

    function saveNavExpandedState(state) {
        try {
            localStorage.setItem(NAV_EXPANDED_KEY, JSON.stringify(state));
        } catch (e) { /* ignore */ }
    }

    
    /**
     * =========================================================================
     * PHASE 6: STORY VAULT SEED DATA & CONSTANTS
     * =========================================================================
     */
    const STORY_WORKSPACE_NAME = 'Osiris Story Vault';
    const STORY_TYPES = [
        'story',
        'chapter',
        'scene',
        'character',
        'location',
        'worldbuilding',
        'timeline-event',
        'theme',
        'research',
        'general-note'
    ];

    const STORY_STATUSES = ['IDEA', 'OUTLINE', 'DRAFT', 'REVISING', 'COMPLETE'];

    /** Story Inspector only for Story Vault notes and real story types.
     *  External (Notion/Obsidian/Drive) and general notes use the Notes Inspector. */
    function isSlateNotesStoryNote(note) {
        if (!note) return false;
        if (note.workspace === STORY_WORKSPACE_NAME) return true;
        return STORY_TYPES.includes(note.type) && note.type !== 'general-note';
    }
    VAM.isSlateNotesStoryNote = isSlateNotesStoryNote;

    // R7.4: the Graphite Glass --sn-* tokens are defined once, in the React reader
    // (apps/slate-notes/src/styles/tokens.css). The bridge no longer injects a copy.

    /** Phase 5 settings: Page View defaults and Navigator preferences. */
    const SlateNotesSettingsPrefs = {
        PAGE_VIEW_KEY: 'slate_notes_page_view_defaults_v1',
        NAVIGATOR_KEY: 'slate_notes_navigator_prefs_v1',
        PAGE_VIEW_FIELDS: { preset: ['letter', 'a4', 'legal', 'tabloid'], orientation: ['portrait', 'landscape'], marginPreset: ['normal', 'narrow', 'moderate', 'wide'], paper: ['white', 'cream', 'graphite'], units: ['in', 'cm', 'mm', 'px'] },
        PAGE_VIEW_TOGGLES: ['rulers', 'grid', 'guides', 'minimap'],
        NAV_SECTIONS: [['notion', 'Notion Workspace', '.slate-nav-notion-root'], ['groups', 'Custom Groups', '[data-section-id="section-groups"]'], ['favorites', 'Favorites', '[data-section-id="section-favorites"]'], ['recent', 'Recent', '[data-section-id="section-recent"]'], ['sources', 'Other Sources', '[data-section-id="section-sources"]']],
        DEFAULT_RESTORE_LIMIT: 4,
        read(storage, key) { try { const v = JSON.parse(storage?.getItem(key) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (_) { return {}; } },
        sanitizePageViewDefaults(raw = {}) {
            const out = {};
            Object.entries(this.PAGE_VIEW_FIELDS).forEach(([k, allowed]) => { if (allowed.includes(raw[k])) out[k] = raw[k]; });
            this.PAGE_VIEW_TOGGLES.forEach((k) => { if (typeof raw[k] === 'boolean') out[k] = raw[k]; });
            return out;
        },
        pageViewDefaults(storage) { return this.sanitizePageViewDefaults(this.read(storage, this.PAGE_VIEW_KEY)); },
        savePageViewDefaults(storage, patch) { const next = this.sanitizePageViewDefaults({ ...this.pageViewDefaults(storage), ...patch }); try { storage?.setItem(this.PAGE_VIEW_KEY, JSON.stringify(next)); } catch (_) {} return next; },
        sanitizeNavigator(raw = {}) {
            const ids = this.NAV_SECTIONS.map((sec) => sec[0]);
            const hiddenSections = Array.isArray(raw.hiddenSections) ? [...new Set(raw.hiddenSections.filter((id) => ids.includes(id)))] : [];
            const v = raw.notionRestoreLimit; const n = Number(v);
            const notionRestoreLimit = v !== null && v !== undefined && v !== '' && Number.isFinite(n) ? Math.max(0, Math.min(12, Math.round(n))) : this.DEFAULT_RESTORE_LIMIT;
            return { hiddenSections, notionRestoreLimit };
        },
        navigatorPrefs(storage) { return this.sanitizeNavigator(this.read(storage, this.NAVIGATOR_KEY)); },
        saveNavigatorPrefs(storage, patch) { const next = this.sanitizeNavigator({ ...this.navigatorPrefs(storage), ...patch }); try { storage?.setItem(this.NAVIGATOR_KEY, JSON.stringify(next)); } catch (_) {} return next; },
        navigatorCss(prefs) { return (prefs?.hiddenSections || []).map((id) => { const sec = this.NAV_SECTIONS.find((x) => x[0] === id); return sec ? `.slate-notes-navigator ${sec[2]}{display:none!important}` : ''; }).filter(Boolean).join('\n'); },
    };
    VAM.SlateNotesSettingsPrefs = SlateNotesSettingsPrefs;

    /* R6.5: authoritative preference facade over the existing storage keys.
     * Visual/layout preferences only — documents, drafts, custom groups,
     * open-tab sessions and external credentials are deliberately not listed,
     * so restoring any category can never touch user data. */
    const SlateNotesPrefs = {
        CATEGORIES: {
            appearance: ['stylo_theme', 'stylo_font_size', 'stylo_line_height', 'stylo_margin_width', 'stylo_bionic_intensity', 'stylo_rsvp_wpm', 'stylo_ai_context_menu', 'stylo_settings_groups_v1'],
            navigator: ['slate_notes_navigator_prefs_v1', 'slate_notes_nav_width_v1', 'slate_notes_nav_collapsed_v1', 'slate_notes_notion_tree_expanded_v1'],
            inspector: ['slate_notes_inspector_width_v1', 'slate_notes_inspector_collapsed_v1', 'slate_notes_inspector_tab_v1', 'slate_inspector_sections_v1'],
            reading: ['slate_notes_read_width_v1'],
            pageview: ['slate_notes_page_view_defaults_v1'],
            workspace: ['slate_notes_workspace_v1'],
        },
        keysFor(category) { return (this.CATEGORIES[category] || []).slice(); },
        resetCategory(storage, category) {
            const keys = this.CATEGORIES[category] || []; const removed = [];
            keys.forEach((k) => { try { storage?.removeItem(k); removed.push(k); } catch (_) { /* ignore */ } });
            return removed;
        },
        exportAll(storage) {
            const out = {};
            Object.keys(this.CATEGORIES).forEach((cat) => { this.CATEGORIES[cat].forEach((k) => { try { const v = storage?.getItem(k); if (v !== null && v !== undefined) out[k] = v; } catch (_) { /* ignore */ } }); });
            return out;
        },
    };
    VAM.SlateNotesPrefs = SlateNotesPrefs;

    function getInitialStorySeedNotes() {
        const now = new Date().toISOString();
        const storyId = 'local-note-story-osiris';
        const chap1Id = 'local-note-chap-1';
        const chap2Id = 'local-note-chap-2';
        const scene1Id = 'local-note-scene-1-1';
        const scene2Id = 'local-note-scene-1-2';
        const char1Id = 'local-note-char-vance';
        const char2Id = 'local-note-char-reyes';
        const loc1Id = 'local-note-loc-osiris-station';
        const loc2Id = 'local-note-loc-sensor-bay';
        const world1Id = 'local-note-world-fold-gate';
        const time1Id = 'local-note-time-first-signal';
        const theme1Id = 'local-note-theme-curiosity';

        return [
            {
                id: storyId,
                title: 'Osiris: Signal from Sector 4',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: '',
                tags: ['#story', '#scifi', '#osiris'],
                type: 'story',
                status: 'DRAFT',
                favorite: true,
                pinned: true,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    summary: 'A deep-space research platform uncovers an anomalous quantum harmonic resonance on the edge of uncharted space.'
                },
                relationships: {
                    chapterIds: [chap1Id, chap2Id],
                    characterIds: [char1Id, char2Id],
                    locationIds: [loc1Id, loc2Id]
                },
                content: '<h1>Osiris: Signal from Sector 4</h1><p><strong>Logline:</strong> When deep-space station Osiris intercepts an impossible quantum frequency from Sector 4, two researchers must decide whether the signal is an invitation to discovery or a cosmic tripwire.</p><p><strong>Core Conflict:</strong> Scientific breakthrough vs. existential security protocol.</p>'
            },
            {
                id: chap1Id,
                title: 'Chapter 1: The First Resonance',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Chapters',
                tags: ['#chapter', '#act1'],
                type: 'chapter',
                status: 'DRAFT',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    chapterNumber: 1,
                    summary: 'Sensor arrays in Sector 4 register impossible gravitational harmonics, sparking an urgent briefing.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id, scene2Id]
                },
                content: '<h1>Chapter 1: The First Resonance</h1><p>Deep space is never silent; it hums with stellar static. But at 04:15 UTC, Subspace Sensor Bay 4 registered something that didn\'t belong to the stars.</p>'
            },
            {
                id: chap2Id,
                title: 'Chapter 2: The Void Gate',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Chapters',
                tags: ['#chapter', '#act1'],
                type: 'chapter',
                status: 'OUTLINE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    chapterNumber: 2,
                    summary: 'The science team analyzes the frequency data while military forces prepare defensive perimeters.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: []
                },
                content: '<h1>Chapter 2: The Void Gate</h1><p>Outline for Chapter 2: The science division works to triangulate the transmission origin point while Commander Reyes orders defense fleet standby.</p>'
            },
            {
                id: scene1Id,
                title: 'Scene 1.1: Sector 4 Anomaly',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Scenes',
                tags: ['#scene', '#intro'],
                type: 'scene',
                status: 'DRAFT',
                favorite: true,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    pov: 'Dr. Elena Vance',
                    timelineOrder: 1,
                    summary: 'Dr. Vance discovers the repeating subspace harmonic pulse in Sensor Bay 4.'
                },
                relationships: {
                    storyId: storyId,
                    chapterId: chap1Id,
                    characterIds: [char1Id, char2Id],
                    locationId: loc2Id,
                    timelineEventIds: [time1Id],
                    themeIds: [theme1Id]
                },
                content: '<h1>Scene 1.1: Sector 4 Anomaly</h1><p>The amber telemetry graphs on Elena\'s terminal trembled with rhythmic precision. Three pulses, spaced exactly 4.12 seconds apart, vibrating along a dimensional axis that classical physics claimed could not exist.</p><p>"Check array three calibration again," Elena told her automated diagnostics. The confirmation tone was immediate: zero sensor drift. The signal was real, coherent, and moving toward the perimeter.</p>'
            },
            {
                id: scene2Id,
                title: 'Scene 1.2: Briefing Room Confrontation',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Scenes',
                tags: ['#scene', '#conflict'],
                type: 'scene',
                status: 'DRAFT',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    pov: 'Commander Marcus Reyes',
                    timelineOrder: 2,
                    summary: 'Elena presents the telemetry to Commander Reyes, who insists on raising defense shields.'
                },
                relationships: {
                    storyId: storyId,
                    chapterId: chap1Id,
                    characterIds: [char2Id, char1Id],
                    locationId: loc1Id,
                    themeIds: [theme1Id]
                },
                content: '<h1>Scene 1.2: Briefing Room Confrontation</h1><p>Commander Reyes stared at the holographic frequency projection, his expression rigid. "You\'re telling me this wave has no heat signature, no mass displacement, yet it\'s folding spacetime around our outer buoys?"</p><p>"It\'s not a weapon, Marcus," Elena insisted. "It\'s structured communication."</p><p>"Everything is unknown until it fires, Doctor," Reyes replied, reaching for the yellow alert trigger.</p>'
            },
            {
                id: char1Id,
                title: 'Dr. Elena Vance',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Characters',
                tags: ['#character', '#protagonist'],
                type: 'character',
                status: 'COMPLETE',
                favorite: true,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    role: 'Protagonist',
                    aliases: ['Elena', 'Dr. Vance'],
                    status: 'Active',
                    summary: 'Lead Quantum Astrophysicist aboard Deep Station Osiris.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id, scene2Id]
                },
                content: '<h1>Dr. Elena Vance</h1><p><strong>Role:</strong> Lead Quantum Astrophysicist.</p><p><strong>Background:</strong> Pioneer of subspace harmonic theory. Recruited to Station Osiris to oversee deep-field gravitational mapping.</p><p><strong>Core Goal:</strong> Understand the origin and intelligence behind the Sector 4 quantum resonance.</p>'
            },
            {
                id: char2Id,
                title: 'Commander Marcus Reyes',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Characters',
                tags: ['#character', '#deuteragonist'],
                type: 'character',
                status: 'COMPLETE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    role: 'Deuteragonist / Tactical Leader',
                    aliases: ['Marcus', 'Commander Reyes'],
                    status: 'Active',
                    summary: 'Tactical Commander responsible for Station Osiris perimeter defenses.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id, scene2Id]
                },
                content: '<h1>Commander Marcus Reyes</h1><p><strong>Role:</strong> Tactical Commander.</p><p><strong>Background:</strong> Decorated fleet veteran of the Outer Rim pacification campaigns.</p><p><strong>Core Goal:</strong> Prevent station breach and ensure crew survival at all costs.</p>'
            },
            {
                id: loc1Id,
                title: 'Deep Station Osiris',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Locations',
                tags: ['#location', '#station'],
                type: 'location',
                status: 'COMPLETE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    locationType: 'Station',
                    parentLocation: 'Epsilon Eridani Sector'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene2Id]
                },
                content: '<h1>Deep Station Osiris</h1><p>A multi-tiered modular orbital platform maintaining deep-space sensor arrays along the boundary of the Veil Nebula.</p>'
            },
            {
                id: loc2Id,
                title: 'Subspace Sensor Bay 4',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Locations',
                tags: ['#location', '#laboratory'],
                type: 'location',
                status: 'COMPLETE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    locationType: 'Laboratory / Room',
                    parentLocation: 'Deep Station Osiris'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id]
                },
                content: '<h1>Subspace Sensor Bay 4</h1><p>Cryogenically cooled quantum interferometer laboratory located on the ventral spire of Station Osiris.</p>'
            },
            {
                id: world1Id,
                title: 'Fold Gate Resonance Mechanics',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Worldbuilding',
                tags: ['#worldbuilding', '#technology'],
                type: 'worldbuilding',
                status: 'COMPLETE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    summary: 'Physical rules governing subspace dimensional folding and harmonic stability.'
                },
                relationships: {
                    storyId: storyId
                },
                content: '<h1>Fold Gate Resonance Mechanics</h1><p>Dimensional folding requires precise harmonic synchronization. If resonance drifts beyond 0.04 Hz from equilibrium, the localized gravity field collapses into an event boundary.</p>'
            },
            {
                id: time1Id,
                title: 'Event: First Signal Detection',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Timeline',
                tags: ['#timeline', '#inciting-incident'],
                type: 'timeline-event',
                status: 'COMPLETE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    timelineOrder: 1,
                    timelineDate: '2184-04-12 04:15 UTC',
                    summary: 'Initial pulse detected by Elena in Sensor Bay 4.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id],
                    characterIds: [char1Id],
                    locationId: loc2Id
                },
                content: '<h1>Event: First Signal Detection</h1><p><strong>Timestamp:</strong> 2184-04-12 04:15 UTC</p><p>Subspace sensor array 4 captures first anomalous pulse sequence from Sector 4.</p>'
            },
            {
                id: theme1Id,
                title: 'Theme: Curiosity vs Survival',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: 'Themes',
                tags: ['#theme'],
                type: 'theme',
                status: 'COMPLETE',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {
                    summary: 'Exploration of humanity\'s instinct to reach into the unknown despite existential peril.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id, scene2Id]
                },
                content: '<h1>Theme: Curiosity vs Survival</h1><p>The philosophical central core of the story: When faced with a potentially omnipotent intelligence, is understanding the ultimate safeguard or the ultimate danger?</p>'
            }
        ];
    }

    function setupNavigator(doc, bridgeApi) {
        const leftSidebar = doc.getElementById('left-sidebar');
        if (!leftSidebar) return null;

        let localNotes = getStoredLocalNotes();
        const hasStoryVaultSeed = Array.isArray(localNotes) && localNotes.some(
            n => n && (n.workspace === STORY_WORKSPACE_NAME || String(n.id || '').startsWith('local-note-story-osiris'))
        );
        if (!localNotes || localNotes.length === 0 || !hasStoryVaultSeed) {
            const existingIds = new Set((localNotes || []).map(n => String(n.id || '')));
            const seed = getInitialStorySeedNotes().filter(item => !existingIds.has(String(item.id)));
            localNotes = [...(localNotes || []), ...seed];
            saveStoredLocalNotes(localNotes);
        }


        if (!doc.getElementById('slate-notes-phase3-nav-style')) {
            const style = doc.createElement('style');
            style.id = 'slate-notes-phase3-nav-style';
            style.textContent = `
            .slate-notes-navigator .slate-nav-tree.is-continuous .slate-nav-section { border: 0; }
            .slate-notes-navigator .slate-nav-tree.is-continuous > .slate-nav-section,
            .slate-notes-navigator .slate-nav-tree.is-continuous > .slate-nav-settings-row { border-top: 1px solid var(--sn-border, rgba(255,255,255,.07)) !important; }
            .slate-notes-navigator .slate-nav-tree.is-continuous .slate-nav-section-header { border: 0; min-height: 28px; padding: 6px 8px; gap: 6px; }
            .slate-notes-navigator .slate-nav-tree.is-continuous .slate-nav-section-body { padding: 0 2px 6px; }
            .slate-notes-navigator .slate-nav-tree.is-continuous .slate-nav-section-body > * + * { border-top: 0 !important; }
            .slate-notes-navigator .slate-nav-tree.is-continuous .slate-nav-notion-root .slate-notion-nav-panel { border: 0; }
            .slate-notion-tree, .slate-groups-tree { display: flex; flex-direction: column; gap: 1px; padding: 2px 0; }
            .slate-notion-tree-row, .slate-group-row, .slate-group-ref-row {
                display: flex; align-items: center; gap: 4px; min-height: 28px; padding: 2px 6px 2px calc(4px + var(--depth, 0) * 14px);
                border-radius: var(--sn-radius-sm, 6px); color: var(--sn-text-secondary, #A1A1A6); font-size: 11.5px; line-height: 1.3;
                cursor: pointer; position: relative; outline: none; user-select: none;
            }
            .slate-notion-tree-row:hover, .slate-group-row:hover, .slate-group-ref-row:hover { background: var(--sn-surface-hover, #303033); color: var(--sn-text, #F2F2F3); }
            .slate-notion-tree-row.is-active-doc, .slate-group-ref-row.is-active-doc { background: var(--sn-surface-selected, rgba(255,144,56,.14)); color: var(--sn-text, #F2F2F3); box-shadow: inset 2px 0 0 var(--sn-accent, #FF9038); }
            .slate-notion-tree-row:focus-visible, .slate-group-row:focus-visible, .slate-group-ref-row:focus-visible, .slate-nav-settings-row:focus-visible { box-shadow: inset 0 0 0 1px var(--sn-accent, #FF9038); }
            .slate-notes-navigator .is-multi-selected { background: rgba(255,144,56,.09) !important; box-shadow: inset 0 0 0 1px rgba(255,144,56,.45) !important; }
            .slate-notes-navigator .is-drop-target { background: rgba(255,144,56,.18) !important; box-shadow: inset 0 0 0 1px var(--sn-accent, #FF9038) !important; }
            .slate-notion-tree-row > .truncate, .slate-group-row .truncate, .slate-group-ref-row > .truncate { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .slate-notion-tree-twisty { width: 16px; height: 16px; flex: none; display: inline-flex; align-items: center; justify-content: center; border: 0; font-size: 11px; cursor: pointer; opacity: .75; }
            .slate-notion-tree-twisty:disabled { visibility: hidden; }
            .slate-notion-tree-note { padding: 3px 6px 3px calc(24px + var(--depth, 0) * 14px); font-size: 11px; color: var(--sn-text-muted, #8A8D94); }
            .slate-notion-tree-note.is-error { color: var(--sn-error, #f48b8b); }
            .slate-notion-tree-note button, .slate-notion-tree-more, .slate-group-selection button { border: 0; background: transparent; color: var(--sn-accent, #FF9038); cursor: pointer; font-size: 11px; padding: 0 2px; text-decoration: underline; }
            .slate-notion-tree-more { text-align: left; padding: 3px 6px 3px calc(24px + var(--depth, 0) * 14px); }
            .slate-notion-tree-row.is-fallback { color: var(--sn-text-muted, #8A8D94); font-style: italic; }
            .slate-group-row { border-left: 2px solid var(--group-color, transparent); }
            .slate-group-row.is-pinned .slate-group-name { color: var(--sn-text, #F2F2F3); }
            .slate-group-actions { display: none; gap: 1px; flex: none; }
            .slate-group-row:hover .slate-group-actions, .slate-group-row:focus-within .slate-group-actions, .slate-group-row:focus .slate-group-actions { display: inline-flex; }
            .slate-group-actions button, .slate-group-header-actions button, .slate-group-ref-remove {
                width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 4px;
                background: transparent; color: var(--sn-text-secondary, #A1A1A6); cursor: pointer; font-size: 11px; padding: 0;
            }
            .slate-group-actions button:hover, .slate-group-header-actions button:hover, .slate-group-ref-remove:hover { background: rgba(255,255,255,.08); color: var(--sn-text, #F2F2F3); }
            .slate-group-actions button:focus-visible, .slate-group-header-actions button:focus-visible, .slate-group-ref-remove:focus-visible { outline: 1px solid var(--sn-accent, #FF9038); }
            .slate-group-header-actions { display: inline-flex; gap: 1px; }
            .slate-group-ref-remove { visibility: hidden; flex: none; }
            .slate-group-ref-row:hover .slate-group-ref-remove, .slate-group-ref-row:focus-within .slate-group-ref-remove, .slate-group-ref-row:focus .slate-group-ref-remove { visibility: visible; }
            .slate-group-ref-row.is-unavailable { opacity: .6; cursor: default; }
            .slate-group-ref-state { flex: none; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; padding: 1px 5px; border-radius: 999px; border: 1px solid rgba(244,139,139,.35); color: var(--sn-error, #f48b8b); }
            .slate-group-name-input { flex: 1; min-width: 0; height: 22px; border: 1px solid var(--sn-accent, #FF9038); border-radius: 4px; background: var(--sn-bg, #101012); color: var(--sn-text, #F2F2F3); font-size: 11.5px; padding: 0 6px; outline: none; }
            .slate-group-notice, .slate-group-selection { margin: 2px 4px 4px; padding: 5px 8px; border-radius: 6px; font-size: 11px; color: var(--sn-text-secondary, #A1A1A6); background: rgba(255,255,255,.04); }
            .slate-group-selection { color: var(--sn-accent, #FF9038); background: rgba(255,144,56,.08); }
            .slate-nav-settings-row { width: 100%; display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 6px 12px; border: 0; color: var(--sn-text-secondary, #A1A1A6); font-size: 11.5px; cursor: pointer; text-align: left; }
            .slate-nav-settings-row:hover { background: var(--sn-surface-hover, #303033); color: var(--sn-text, #F2F2F3); }
            `;
            placeSlateNotesStyle(doc, style);
        }
        let expandedNodes = getNavExpandedState();
        let activeDocId = null;
        let activeDocSource = 'local';
        let lastLocalDocId = null;
        let searchQuery = '';
        let selectedFilter = 'all'; // 'all', 'workspace:Osiris Story Vault', etc.
        let activeStoryView = null;
        
        let sourceStatuses = {
            slate: { status: 'LOCAL', class: 'status-local' },
            obsidian: { status: 'CHECKING', class: 'status-not-configured' },
            google: { status: 'CHECKING', class: 'status-not-configured' },
            notion: { status: 'NOT CONNECTED', class: 'status-not-connected' },
            localFiles: { status: 'AVAILABLE', class: 'status-available' }
        };

        // Live Notion navigator state is intentionally kept in memory on the
        // document so a React sidebar remount does not lose the current list.
        // It is never persisted as provider authority or copied into the local
        // note store; the Notion API remains the source of truth.
        const notionNavState = doc.__slateNotesNotionNavigatorState || (doc.__slateNotesNotionNavigatorState = {
            pages: [], databases: [], query: '', pageCursor: '', databaseCursor: '',
            pagesHasMore: false, databasesHasMore: false, expanded: false, viewMode: 'pages',
            pagesExpanded: true, databasesExpanded: false, loading: false,
            databasesLoading: false, request: null, databaseRequest: null,
            error: '',
            // Phase 3 hierarchy: flat listing + branches discovered on expand.
            treeItems: [], treeLoaded: false, treeLoading: false, treeRequest: null,
            treeError: '', treeMode: '', treeHasMore: false,
            discovered: {}, branchStatus: {}, branchError: {}, branchCursor: {},
            branchRequests: {}
        });
        if (expandedNodes['notion-workspace'] === true && !notionNavState.expanded) {
            notionNavState.expanded = true;
            setTimeout(() => {
                if (!notionNavState.pages.length && !notionNavState.loading) { loadNotionNavigator(); loadNotionDatabases(); }
                if (!notionNavState.treeLoaded && !notionNavState.treeLoading) loadNotionTree();
            }, 0);
        }
        const NOTION_TREE_EXPANDED_KEY = 'slate_notes_notion_tree_expanded_v1';
        let notionTreeExpanded = new Set();
        try { const saved = JSON.parse(localStorage.getItem(NOTION_TREE_EXPANDED_KEY) || '[]'); if (Array.isArray(saved)) notionTreeExpanded = new Set(saved.map(String).slice(0, 500)); } catch (_) {}
        const saveNotionTreeExpanded = () => { try { localStorage.setItem(NOTION_TREE_EXPANDED_KEY, JSON.stringify([...notionTreeExpanded].slice(0, 500))); } catch (_) {} };

        async function loadNotionTree({ force = false } = {}) {
            if (notionNavState.treeRequest) return notionNavState.treeRequest;
            notionNavState.treeLoading = true;
            notionNavState.treeError = '';
            notionNavState.treeRequest = (async () => {
                try {
                    const payload = await SlateNotesSourceAdapters.notion.tree(force);
                    if (payload.status && !['LIVE', 'DEGRADED'].includes(payload.status)) {
                        notionNavState.treeError = payload.message || payload.status;
                        notionNavState.treeItems = [];
                    } else {
                        notionNavState.treeItems = Array.isArray(payload.items) ? payload.items : [];
                        notionNavState.treeMode = payload.mode || '';
                        notionNavState.treeHasMore = !!payload.hasMore;
                    }
                    notionNavState.treeLoaded = true;
                    if (force) { notionNavState.discovered = {}; notionNavState.branchStatus = {}; notionNavState.branchError = {}; notionNavState.branchCursor = {}; }
                } catch (error) {
                    notionNavState.treeError = error?.message || 'Notion workspace tree unavailable.';
                } finally {
                    notionNavState.treeLoading = false;
                    notionNavState.treeRequest = null;
                    renderSourceRows();
                }
                // Re-open branches the user had expanded before a restart.
                // Restored expansion: only fetch branches that would otherwise
                // look empty, and cap the burst. Others keep their listing
                // children and re-check for nested pages when re-expanded.
                const restoredHierarchy = buildSlateNotesNotionHierarchy(notionNavState.treeItems, notionNavState.discovered);
                const needsFetch = [...notionTreeExpanded]
                    .filter((id) => !String(id).startsWith(NOTION_UNPLACED_KEY) && restoredHierarchy.nodes[id] && !notionNavState.branchStatus[id] && !(restoredHierarchy.children[id] || []).length);
                const restoreCap = SlateNotesSettingsPrefs.navigatorPrefs(localStorage).notionRestoreLimit; needsFetch.slice(0, restoreCap).forEach((id) => loadNotionBranch(id));
                // Beyond the cap, collapse rather than show an open-but-empty branch.
                if (needsFetch.length > restoreCap) { needsFetch.slice(restoreCap).forEach((id) => notionTreeExpanded.delete(id)); saveNotionTreeExpanded(); renderSourceRows(); }
                return notionNavState.treeItems;
            })();
            return notionNavState.treeRequest;
        }

        function notionTreeNodeKind(id) {
            const item = notionNavState.treeItems.find((entry) => String(entry.id) === String(id));
            if (item) return item.object === 'database' || item.object === 'data_source' ? 'database' : 'page';
            for (const refs of Object.values(notionNavState.discovered)) {
                const ref = (refs || []).find((entry) => String(entry.id) === String(id));
                if (ref) return ref.kind === 'database' ? 'database' : 'page';
            }
            return 'page';
        }

        // Block reads recurse server-side and can be slow; keep at most two in
        // flight so expanding many branches does not flood the Notion API.
        const notionBranchQueue = { active: 0, waiting: [] };
        const withBranchSlot = (task) => new Promise((resolve, reject) => {
            const run = () => { notionBranchQueue.active += 1; task().then(resolve, reject).finally(() => { notionBranchQueue.active -= 1; const next = notionBranchQueue.waiting.shift(); if (next) next(); }); };
            if (notionBranchQueue.active < 2) run(); else notionBranchQueue.waiting.push(run);
        });

        async function loadNotionBranch(id, { append = false } = {}) {
            const key = String(id);
            if (notionNavState.branchRequests[key]) return notionNavState.branchRequests[key];
            notionNavState.branchStatus[key] = 'loading';
            delete notionNavState.branchError[key];
            renderSourceRows();
            notionNavState.branchRequests[key] = withBranchSlot(async () => {
                try {
                    const cursor = append ? (notionNavState.branchCursor[key] || '') : '';
                    let refs = []; let nextCursor = null;
                    if (notionTreeNodeKind(key) === 'database') {
                        const payload = await SlateNotesSourceAdapters.notion.databaseRows(key, cursor);
                        if (payload.status && !['LIVE', 'DEGRADED'].includes(payload.status)) throw new Error(payload.message || payload.status);
                        refs = (payload.rows || []).map((row) => ({ id: String(row.id), title: String(row.title || row.name || 'Untitled'), kind: 'page' }));
                        nextCursor = payload.nextCursor || null;
                    } else {
                        const payload = await SlateNotesSourceAdapters.notion.childBlocks(key, cursor);
                        if (payload.status && !['LIVE', 'DEGRADED'].includes(payload.status)) throw new Error(payload.message || payload.status);
                        refs = extractSlateNotesNotionChildRefs(payload.blocks || []);
                        nextCursor = payload.nextCursor || null;
                    }
                    const existing = append ? (notionNavState.discovered[key] || []) : [];
                    const seen = new Set(existing.map((ref) => ref.id));
                    notionNavState.discovered[key] = [...existing, ...refs.filter((ref) => !seen.has(ref.id))];
                    notionNavState.branchCursor[key] = nextCursor || '';
                    notionNavState.branchStatus[key] = 'loaded';
                } catch (error) {
                    notionNavState.branchStatus[key] = 'error';
                    notionNavState.branchError[key] = error?.message || 'Branch unavailable.';
                } finally {
                    delete notionNavState.branchRequests[key];
                    renderSourceRows();
                }
            });
            return notionNavState.branchRequests[key];
        }

        function normalizeNotionItem(item, kind = 'page') {
            if (!item || !item.id) return null;
            const title = item.title || item.name || item.properties?.title ||
                item.properties?.Name?.title?.[0]?.plain_text || 'Untitled';
            return {
                id: String(item.id), source: 'notion', type: kind,
                title: String(title || 'Untitled'), url: item.url || '',
                parent: item.parent || null, properties: item.properties || {},
                lastEditedTime: item.lastEditedTime || item.last_edited_time || null,
                createdTime: item.createdTime || item.created_time || null,
                object: item.object || (kind === 'database' ? 'data_source' : 'page')
            };
        }

        async function loadNotionNavigator({ append = false, query = notionNavState.query, refresh = false } = {}) {
            if (notionNavState.request) return notionNavState.request;
            notionNavState.query = String(query || '');
            notionNavState.loading = true;
            notionNavState.error = '';
            if (!append) notionNavState.pageCursor = '';
            notionNavState.request = (async () => {
                try {
                    const payload = await SlateNotesSourceAdapters.notion.search(notionNavState.query, append ? notionNavState.pageCursor : '');
                    const raw = payload.items || payload.results || [];
                    const incoming = raw.map((item) => normalizeNotionItem(item, 'page')).filter(Boolean);
                    notionNavState.pages = append ? [...notionNavState.pages, ...incoming] : incoming;
                    notionNavState.pageCursor = payload.nextCursor || payload.next_cursor || '';
                    notionNavState.pagesHasMore = Boolean(payload.hasMore || payload.has_more || notionNavState.pageCursor);
                    notionNavState.error = payload.status && !['LIVE', 'DEGRADED'].includes(payload.status) ? (payload.message || payload.status) : '';
                } catch (error) {
                    notionNavState.error = error?.message || 'Notion pages unavailable.';
                    if (!append) notionNavState.pages = [];
                } finally {
                    notionNavState.loading = false;
                    notionNavState.request = null;
                    renderSourceRows();
                }
                return notionNavState.pages;
            })();
            return notionNavState.request;
        }

        async function loadNotionDatabases({ append = false } = {}) {
            if (notionNavState.databaseRequest) return notionNavState.databaseRequest;
            notionNavState.databasesLoading = true;
            if (!append) notionNavState.databaseCursor = '';
            notionNavState.databaseRequest = (async () => {
                try {
                    const payload = await SlateNotesSourceAdapters.notion.listDatabases('', append ? notionNavState.databaseCursor : '');
                    const raw = payload.items || payload.results || [];
                    const incoming = raw.map((item) => normalizeNotionItem(item, 'database')).filter(Boolean);
                    notionNavState.databases = append ? [...notionNavState.databases, ...incoming] : incoming;
                    notionNavState.databaseCursor = payload.nextCursor || payload.next_cursor || '';
                    notionNavState.databasesHasMore = Boolean(payload.hasMore || payload.has_more || notionNavState.databaseCursor);
                } catch (error) {
                    notionNavState.error = error?.message || 'Notion databases unavailable.';
                    if (!append) notionNavState.databases = [];
                } finally {
                    notionNavState.databasesLoading = false;
                    notionNavState.databaseRequest = null;
                    renderSourceRows();
                }
                return notionNavState.databases;
            })();
            return notionNavState.databaseRequest;
        }

        function notionActiveIdentity() {
            const phase9 = doc.__slateNotesPhase9;
            const pane = phase9?.getActivePane?.() || 'left';
            const target = doc.getElementById(pane === 'right' ? 'slate-phase9-right-pane' : 'reading-article-canvas');
            return { source: target?.dataset?.source || activeDocSource, id: target?.dataset?.documentId || activeDocId };
        }

        // ---- Phase 3: custom groups (presentation-only organization) ----------
        const GROUPS_EXPANDED_KEY = 'slate_notes_custom_groups_expanded_v1';
        const groupsLoad = SlateNotesCustomGroups.load(localStorage);
        let groupsRecord = groupsLoad.record;
        let groupsNotice = groupsLoad.issues.length ? `${groupsLoad.recovered ? 'Groups recovered from the last good save. ' : ''}${groupsLoad.issues.length} issue(s) repaired.` : '';
        let groupsCollapsed = new Set();
        try { const saved = JSON.parse(localStorage.getItem(GROUPS_EXPANDED_KEY) || '[]'); if (Array.isArray(saved)) groupsCollapsed = new Set(saved.map(String)); } catch (_) {}
        const saveGroupsCollapsed = () => { try { localStorage.setItem(GROUPS_EXPANDED_KEY, JSON.stringify([...groupsCollapsed])); } catch (_) {} };
        let editingGroupId = null;
        const navSelection = new Map(); // `${source}:${id}` -> { source, documentId, title }

        function commitGroups(next, notice = '') {
            try {
                groupsRecord = SlateNotesCustomGroups.save(localStorage, next);
                groupsNotice = notice;
            } catch (error) {
                groupsNotice = `Groups were not saved: ${error?.message || 'storage error'}`;
            }
            renderTree();
        }

        function groupAction(mutator, successNotice = '') {
            try { commitGroups(mutator(groupsRecord), successNotice); }
            catch (error) { groupsNotice = error?.message || 'Group change rejected.'; renderTree(); }
        }

        function sourceAvailability(source) {
            if (source === 'local') return { ok: true, label: 'Slate Notes' };
            const entry = sourceStatuses[source === 'google' ? 'google' : source];
            const status = entry?.status || 'UNKNOWN';
            if (status === 'CHECKING') return { ok: true, label: 'Checking' };
            const ok = status === 'CONNECTED' || status === 'DEGRADED';
            return { ok, label: ok ? status : status.replace(/_/g, ' ') };
        }

        function resolveGroupRef(ref) {
            if (ref.source === 'local') {
                const note = localNotes.find((item) => String(item.id) === ref.documentId);
                if (!note) return { title: ref.titleSnapshot || ref.documentId, available: false, reason: 'Missing' };
                if (note.trashed) return { title: note.title, available: false, reason: 'In trash' };
                return { title: note.title, available: true, reason: '' };
            }
            const availability = sourceAvailability(ref.source);
            let title = ref.titleSnapshot || ref.documentId;
            if (ref.source === 'notion') {
                const item = notionNavState.treeItems.find((entry) => String(entry.id) === ref.documentId);
                const discoveredRef = !item && Object.values(notionNavState.discovered).flat().find((entry) => entry && entry.id === ref.documentId);
                title = item?.title || discoveredRef?.title || title;
            }
            return { title, available: availability.ok, reason: availability.ok ? '' : availability.label };
        }

        function openGroupRef(ref) {
            if (ref.source === 'local') {
                const note = localNotes.find((item) => String(item.id) === ref.documentId);
                if (note && !note.trashed) openDocument(note, false);
                return;
            }
            if (ref.source === 'notion') {
                const item = notionNavState.treeItems.find((entry) => String(entry.id) === ref.documentId) || { id: ref.documentId, title: resolveGroupRef(ref).title };
                const page = normalizeNotionItem(item, 'page');
                if (page) openDocument(page, false);
                return;
            }
            doc.__slateNotesPhase9Navigation?.openIdentity?.(`${ref.source}:${ref.documentId}`);
        }

        function renderGroupsMarkup() {
            const G = SlateNotesCustomGroups;
            const renderGroup = (group, depth) => {
                const collapsed = groupsCollapsed.has(group.id);
                const subgroups = G.childrenOf(groupsRecord, group.id);
                const refs = G.refsOf(groupsRecord, group.id);
                const count = refs.length;
                const nameMarkup = editingGroupId === group.id
                    ? `<input class="slate-group-name-input" data-group-rename-input="${escapeHtml(group.id)}" value="${escapeHtml(group.name)}" maxlength="120" aria-label="Group name" />`
                    : `<span class="truncate slate-group-name">${escapeHtml(group.name)}</span>`;
                const groupIconMarkup = (group.icon && group.icon !== '📁') ? escapeHtml(group.icon) : snNavIcon('folder');
                const row = `<div class="slate-group-row ${group.pinned ? 'is-pinned' : ''}" role="treeitem" aria-level="${depth + 1}" aria-expanded="${!collapsed}" tabindex="0" style="--depth:${depth};${group.color ? `--group-color:${escapeHtml(group.color)}` : ''}" draggable="${editingGroupId === group.id ? 'false' : 'true'}" data-group-id="${escapeHtml(group.id)}" data-drop-group="${escapeHtml(group.id)}" title="${escapeHtml(group.name)}">
                        <button type="button" class="slate-notion-tree-twisty" data-group-toggle="${escapeHtml(group.id)}" tabindex="-1" aria-hidden="true">${collapsed ? '▸' : '▾'}</button>
                        <span class="slate-nav-icon">${groupIconMarkup}</span>${nameMarkup}
                        <span class="slate-nav-count-badge">${count}</span>
                        <span class="slate-group-actions">
                            ${navSelection.size ? `<button type="button" data-group-add-selection="${escapeHtml(group.id)}" title="Add ${navSelection.size} selected page(s) to this group" aria-label="Add selected pages to ${escapeHtml(group.name)}">+</button>` : ''}
                            <button type="button" data-group-menu="${escapeHtml(group.id)}" title="Group actions" aria-label="Actions for ${escapeHtml(group.name)}" aria-haspopup="menu">⋯</button>
                        </span>
                    </div>`;
                if (collapsed) return row;
                const refRows = refs.map((ref) => {
                    const resolved = resolveGroupRef(ref);
                    const key = `${ref.groupId}|${ref.source}|${ref.documentId}`;
                    const isActive = activeDocId != null && String(activeDocId) === ref.documentId && (activeDocSource || 'local') === ref.source;
                    const sourceIcon = { local: snNavIcon('note'), notion: snNavIcon('page'), obsidian: snNavIcon('obsidian'), google: snNavIcon('drive') }[ref.source] || snNavIcon('page');
                    return `<div class="slate-group-ref-row ${resolved.available ? '' : 'is-unavailable'} ${isActive ? 'is-active-doc' : ''}" role="treeitem" aria-level="${depth + 2}" tabindex="0" style="--depth:${depth + 1}" draggable="true" data-group-ref="${escapeHtml(key)}" data-drag-source="${escapeHtml(ref.source)}" data-drag-id="${escapeHtml(ref.documentId)}" data-drag-title="${escapeHtml(resolved.title)}" title="${escapeHtml(resolved.title)}${resolved.available ? '' : ` — unavailable (${escapeHtml(resolved.reason)})`}">
                            <span class="slate-nav-icon">${sourceIcon}</span><span class="truncate">${escapeHtml(resolved.title)}</span>
                            ${resolved.available ? '' : `<span class="slate-group-ref-state">${escapeHtml(resolved.reason)}</span>`}
                            <button type="button" class="slate-group-ref-remove" data-group-ref-remove="${escapeHtml(key)}" title="Remove from group (page is not deleted)" aria-label="Remove ${escapeHtml(resolved.title)} from group">${snNavIcon('close')}</button>
                        </div>`;
                }).join('');
                return `${row}<div role="group">${subgroups.map((child) => renderGroup(child, depth + 1)).join('')}${refRows}${!subgroups.length && !refs.length ? `<div class="slate-notion-tree-note" style="--depth:${depth + 1}">Drop pages here</div>` : ''}</div>`;
            };
            const roots = G.childrenOf(groupsRecord, null);
            const collapsedSection = expandedNodes['section-groups'] === false;
            return `<div class="slate-nav-section slate-nav-groups-section ${collapsedSection ? 'is-collapsed' : ''}" data-section-id="section-groups" data-drop-group-root="true">
                    <div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Custom Groups</span></div>
                        <span class="slate-group-header-actions">
                            <button type="button" data-group-new-root title="New group" aria-label="New group">${snNavIcon('plus')}</button>
                            <button type="button" data-group-header-menu title="More group actions" aria-label="More group actions" aria-haspopup="menu">⋯</button>
                        </span>
                    </div>
                    <div class="slate-nav-section-body">
                        ${groupsNotice ? `<div class="slate-group-notice" role="status">${escapeHtml(groupsNotice)}</div>` : ''}
                        ${navSelection.size ? `<div class="slate-group-selection" role="status">${navSelection.size} selected · drag onto a group <button type="button" data-group-clear-selection>Clear</button></div>` : ''}
                        <div class="slate-groups-tree" role="tree" aria-label="Custom groups">${roots.map((group) => renderGroup(group, 0)).join('') || '<div class="slate-nav-empty">No groups yet. Use + to create one.</div>'}</div>
                    </div>
                </div>`;
        }

        function renderNotionNavigatorMarkup() {
            const active = notionActiveIdentity();
            const pageMatches = notionNavState.pages.filter((page) => !notionNavState.query || page.title.toLowerCase().includes(notionNavState.query.toLowerCase()));
            const focusedPane = doc.__slateNotesPhase9?.getActivePane?.() === 'right' ? doc.getElementById('slate-phase9-right-pane') : doc.getElementById('reading-article-canvas');
            /* R5.6: the Navigator OUTLINE view was retired; the Inspector's
             * Outline tab (active-pane-bound, R5.3) owns heading navigation. */
            const pageRows = pageMatches.map((page) => `
                <button type="button" class="slate-notion-nav-item ${active.source === 'notion' && active.id === page.id ? 'is-active-doc' : ''}" data-notion-nav-page="${escapeHtml(page.id)}" draggable="true" data-drag-source="notion" data-drag-id="${escapeHtml(page.id)}" data-drag-title="${escapeHtml(page.title)}" title="${escapeHtml(page.title)}">
                    <span class="slate-nav-icon">${snNavIcon('page')}</span><span class="truncate">${escapeHtml(page.title)}</span>
                </button>`).join('');
            const hierarchy = buildSlateNotesNotionHierarchy(notionNavState.treeItems, notionNavState.discovered);
            const renderTreeNode = (id, depth, trail) => {
                const node = hierarchy.nodes[id];
                if (!node || trail.has(id) || depth > 24) return '';
                const nextTrail = new Set(trail); nextTrail.add(id);
                const known = hierarchy.children[id] || [];
                const status = notionNavState.branchStatus[id];
                const expanded = notionTreeExpanded.has(id);
                const expandable = known.length > 0 || status !== 'loaded';
                const isActive = active.source === 'notion' && String(active.id) === id;
                const iconMarkup = node.icon && !['📄', '🗃️', '🗂️'].includes(node.icon)
                    ? escapeHtml(node.icon)
                    : snNavIcon(node.kind === 'database' ? 'database' : 'page');
                const row = `<div class="slate-notion-tree-row ${isActive ? 'is-active-doc' : ''}" role="treeitem" aria-level="${depth + 1}" ${expandable ? `aria-expanded="${expanded}"` : ''} aria-selected="${isActive}" tabindex="-1" style="--depth:${depth}" draggable="true" data-notion-tree-node="${escapeHtml(id)}" data-notion-tree-kind="${node.kind}" data-drag-source="notion" data-drag-id="${escapeHtml(id)}" data-drag-title="${escapeHtml(node.title)}" title="${escapeHtml(node.title)}">
                        <button type="button" class="slate-notion-tree-twisty" data-notion-tree-toggle="${escapeHtml(id)}" tabindex="-1" aria-hidden="true" ${expandable ? '' : 'disabled'}>${expandable ? (expanded ? '▾' : '▸') : ''}</button>
                        <span class="slate-nav-icon">${iconMarkup}</span><span class="truncate">${escapeHtml(node.title)}</span>
                    </div>`;
                if (!expanded) return row;
                let body = known.map((childId) => renderTreeNode(childId, depth + 1, nextTrail)).join('');
                if (status === 'loading') body += `<div class="slate-notion-tree-note" style="--depth:${depth + 1}">Loading…</div>`;
                else if (status === 'error') body += `<div class="slate-notion-tree-note is-error" style="--depth:${depth + 1}">${escapeHtml(notionNavState.branchError[id] || 'Unavailable')} <button type="button" data-notion-tree-retry="${escapeHtml(id)}">Retry</button></div>`;
                else if (status === 'loaded' && !known.length) body += `<div class="slate-notion-tree-note" style="--depth:${depth + 1}">No subpages</div>`;
                if (status === 'loaded' && notionNavState.branchCursor[id]) body += `<button type="button" class="slate-notion-tree-more" style="--depth:${depth + 1}" data-notion-tree-more="${escapeHtml(id)}">Load more</button>`;
                return `${row}<div role="group">${body}</div>`;
            };
            const treeRows = notionNavState.treeLoading && !notionNavState.treeItems.length
                ? '<div class="slate-notion-nav-empty">Loading workspace…</div>'
                : notionNavState.treeError
                    ? `<div class="slate-notion-nav-error">${escapeHtml(notionNavState.treeError)}</div>`
                    : (hierarchy.roots.map((id) => renderTreeNode(id, 0, new Set())).join('') || '<div class="slate-notion-nav-empty">No top-level pages shared with this integration</div>')
                      + (() => {
                          /* R5.1: diagnostics and unplaced pages live in one
                           * collapsible overflow group at the tree tail; the
                           * documents stay reachable by expanding it. */
                          const reasons = [['block', 'Inside blocks not yet expanded', 'These pages sit inside a toggle, column or other block. Expand the page that contains them to place them in the tree.'], ['unshared', 'Parent page not shared', 'The parent page is not shared with the Slate Notion integration.'], ['cycle', 'Unresolved parent', 'Parent references form a loop.']];
                          const overflowKey = NOTION_UNPLACED_KEY + ':__overflow__';
                          const overflowOpen = notionTreeExpanded.has(overflowKey);
                          const total = hierarchy.unplaced.length + (notionNavState.treeHasMore ? 1 : 0);
                          if (!total) return '';
                          const inner = reasons.map(([reason, label, help]) => {
                              const ids = hierarchy.unplaced.filter((id) => (hierarchy.unplacedReason[id] || 'unshared') === reason);
                              if (!ids.length) return '';
                              const key = `${NOTION_UNPLACED_KEY}:${reason}`;
                              const open = notionTreeExpanded.has(key);
                              return `<div class="slate-notion-tree-row is-fallback" role="treeitem" aria-level="2" aria-expanded="${open}" tabindex="-1" style="--depth:1" data-notion-tree-node="${key}" title="${escapeHtml(help)}"><button type="button" class="slate-notion-tree-twisty" data-notion-tree-toggle="${key}" tabindex="-1" aria-hidden="true">${open ? '▾' : '▸'}</button><span class="slate-nav-icon">${snNavIcon('folder')}</span><span class="truncate">${escapeHtml(label)}</span><span class="slate-nav-count-badge">${ids.length}</span></div>${open ? `<div role="group">${ids.map((id) => renderTreeNode(id, 2, new Set())).join('')}</div>` : ''}`;
                          }).join('');
                          const innerMore = notionNavState.treeHasMore ? '<div class="slate-notion-nav-empty">Listing capped by Notion search; use Search for older pages.</div>' : '';
                          return `<div class="slate-notion-tree-row is-fallback" role="treeitem" aria-level="1" aria-expanded="${overflowOpen}" tabindex="-1" style="--depth:0" data-notion-tree-node="${overflowKey}" title="Unplaced pages and listing diagnostics"><button type="button" class="slate-notion-tree-twisty" data-notion-tree-toggle="${overflowKey}" tabindex="-1" aria-hidden="true">${overflowOpen ? '▾' : '▸'}</button><span class="slate-nav-icon">${snNavIcon('folder')}</span><span class="truncate">Unplaced &amp; older pages</span><span class="slate-nav-count-badge">${total}</span></div>${overflowOpen ? `<div role="group">${inner}${innerMore}</div>` : ''}`;
                      })();
            const databaseRows = notionNavState.databases.map((database) => `
                <button type="button" class="slate-notion-nav-item" data-notion-nav-database="${escapeHtml(database.id)}" title="${escapeHtml(database.title)}">
                    <span class="slate-nav-icon">${snNavIcon('database')}</span><span class="truncate">${escapeHtml(database.title)}</span>
                </button>`).join('');
            return `
                <div class="slate-notion-nav-panel ${notionNavState.expanded ? 'is-expanded' : ''}">
                    <div class="slate-notion-nav-source-row" data-notion-nav-toggle>
                        <span class="slate-nav-chevron">${notionNavState.expanded ? '▼' : '▶'}</span><span class="slate-nav-icon">${snNavIcon('notion')}</span><span class="truncate">Notion Workspace</span>
                        <span class="slate-nav-status-badge ${sourceStatuses.notion.class}">${sourceStatuses.notion.status}</span>
                        <button type="button" class="slate-notion-refresh-btn" data-notion-bot-review title="Review Notion with Bot" aria-label="Review Notion with Bot">${snNavIcon('bot')}</button>
                        <button type="button" class="slate-notion-refresh-btn" data-notion-nav-refresh title="Refresh Notion" aria-label="Refresh Notion">${snNavIcon('refresh')}</button>
                    </div>
                    ${notionNavState.expanded ? `<div class="slate-notion-nav-body">
                        ${notionNavState.viewMode === 'pages' ? `<div class="slate-notion-nav-group ${notionNavState.pagesExpanded ? 'is-expanded' : ''}"><button type="button" class="slate-notion-nav-group-title" data-notion-pages-toggle><span>${notionNavState.pagesExpanded ? '▼' : '▶'}</span><span>${notionNavState.query ? 'RESULTS' : 'PAGES'}</span><span class="slate-nav-count-badge">${notionNavState.query ? pageMatches.length : Object.keys(hierarchy.nodes).length}</span></button>${notionNavState.pagesExpanded ? `${notionNavState.query ? `<div class="slate-notion-nav-list">${notionNavState.loading ? '<div class="slate-notion-nav-empty">Searching…</div>' : pageRows || '<div class="slate-notion-nav-empty">No pages found</div>'}${notionNavState.pagesHasMore ? '<button type="button" class="slate-notion-load-more" data-notion-nav-more>LOAD MORE</button>' : ''}</div>` : `<div class="slate-notion-tree" role="tree" aria-label="Notion workspace">${treeRows}</div>`}` : ''}</div>` : ''}
                        <div class="slate-notion-nav-group ${notionNavState.databasesExpanded ? 'is-expanded' : ''}"><button type="button" class="slate-notion-nav-group-title" data-notion-databases-toggle><span>${notionNavState.databasesExpanded ? '▼' : '▶'}</span><span>DATABASES</span><span class="slate-nav-count-badge">${notionNavState.databases.length}</span></button>${notionNavState.databasesExpanded ? `<div class="slate-notion-nav-list">${notionNavState.databasesLoading ? '<div class="slate-notion-nav-empty">Loading databases…</div>' : databaseRows || '<div class="slate-notion-nav-empty">No databases found</div>'}${notionNavState.databasesHasMore ? '<button type="button" class="slate-notion-load-more" data-notion-db-more>LOAD MORE</button>' : ''}</div>` : ''}</div>
                        ${notionNavState.error ? `<div class="slate-notion-nav-error">${escapeHtml(notionNavState.error)}</div>` : ''}
                    </div>` : ''}
                </div>`;
        }

        async function checkSourceHealth() {
            try {
                const gRes = await fetch('/api/google/status');
                if (gRes.ok) {
                    const gData = await gRes.json();
                    if (gData.status === 'EXPIRED') sourceStatuses.google = { status: 'AUTH EXPIRED', class: 'status-expired' };
                    else if (gData.status === 'ACTIVE' || gData.connected) sourceStatuses.google = { status: 'CONNECTED', class: 'status-connected' };
                    else sourceStatuses.google = { status: 'NOT CONNECTED', class: 'status-not-connected' };
                }
            } catch (e) { sourceStatuses.google = { status: 'NOT CONNECTED', class: 'status-not-connected' }; }

            // The file-organizer roots list can contain a catalog entry even when
            // the Obsidian adapter is not mounted. Use the adapter health endpoint
            // as the source of truth so the navigator never shows a false CONNECTED
            // badge or offers an external session that cannot be opened.
            try {
                const oHealth = await SlateNotesSourceAdapters.obsidian.getHealth();
                if (oHealth.available) sourceStatuses.obsidian = { status: 'CONNECTED', class: 'status-connected' };
                else sourceStatuses.obsidian = { status: oHealth.status || 'UNAVAILABLE', class: 'status-unavailable' };
            } catch (e) { sourceStatuses.obsidian = { status: 'UNAVAILABLE', class: 'status-unavailable' }; }

            try {
                const nHealth = await SlateNotesSourceAdapters.notion.getHealth();
                const classMap = {
                    CONNECTED: 'status-connected', DEGRADED: 'status-degraded', AUTH_REQUIRED: 'status-auth-required',
                    NO_ACCESS: 'status-no-access', RATE_LIMITED: 'status-rate-limited', OFFLINE: 'status-unavailable'
                };
                sourceStatuses.notion = { status: nHealth.status || 'OFFLINE', class: classMap[nHealth.status] || 'status-unavailable', message: nHealth.message, actor: nHealth.actor, mode: nHealth.mode };
            } catch (e) { sourceStatuses.notion = { status: 'OFFLINE', class: 'status-unavailable' }; }

            renderSourceRows();
            doc.__slateNotesPushStatusBar?.();
        }

        function getPresetItems() {
            const presetButtons = Array.from(doc.querySelectorAll('[id^="btn-select-preset-reg-"]'));
            if (presetButtons.length > 0) {
                return presetButtons.map(btn => {
                    const id = btn.id.replace('btn-select-preset-reg-', '');
                    const titleEl = btn.querySelector('.text-xs') || btn;
                    const catEl = btn.querySelector('.text-\\[9px\\]');
                    const title = (titleEl?.textContent || '').trim();
                    const category = (catEl?.textContent || 'Workspace').trim();
                    return {
                        id: `reg-${id}`,
                        numericId: id,
                        title: title || `Note ${id}`,
                        source: 'notion',
                        workspace: category,
                        folder: '',
                        type: 'general-note',
                        tags: [`#${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`],
                        favorite: false,
                        pinned: false,
                        trashed: false,
                        buttonEl: btn
                    };
                });
            }
            return [];
        }

        let navContainer = leftSidebar.querySelector('.slate-notes-navigator');
        if (!navContainer) {
            const oldCards = Array.from(leftSidebar.children).filter(c => !c.classList.contains('slate-sidebar-toggle-btn') && !c.classList.contains('cursor-col-resize'));
            oldCards.forEach(c => {
                c.style.display = 'none';
                c.setAttribute('aria-hidden', 'true');
            });

            navContainer = doc.createElement('div');
            navContainer.className = 'slate-notes-navigator';
            leftSidebar.insertBefore(navContainer, leftSidebar.firstChild);
        }

        navContainer.innerHTML = `
            <div class="slate-nav-header">
                <div class="slate-nav-title-row">
                    <label class="slate-nav-ws-label" for="slate-nav-workspace-select">Workspace</label>
                    <select id="slate-nav-workspace-select" class="slate-nav-ws-select" aria-label="Workspace selector">
                        <option value="personal">Personal</option>
                        <option value="story">Osiris Story Vault</option>
                    </select>
                </div>

                <div class="slate-nav-search-bar">
                    <button type="button" class="slate-nav-compact-btn" id="btn-slate-nav-new-note" title="Create a new note" aria-label="Create a new note">${snNavIcon('plus')}</button>
                    <span class="slate-nav-search-icon">${snNavIcon('search')}</span>
                    <input type="text" class="slate-nav-search-input" id="slate-nav-search-input" placeholder="Search documents…" value="${escapeHtml(searchQuery)}" />
                    <button type="button" class="slate-nav-search-clear" id="btn-slate-nav-search-clear" style="display: ${searchQuery ? 'block' : 'none'};">${snNavIcon('close')}</button>
                </div>
            </div>
            <div class="slate-nav-tree" id="slate-nav-tree-body"></div>
        `;

        const searchInput = navContainer.querySelector('#slate-nav-search-input');
        const searchClear = navContainer.querySelector('#btn-slate-nav-search-clear');
        const newNoteBtn = navContainer.querySelector('#btn-slate-nav-new-note');
        const workspaceSelect = navContainer.querySelector('#slate-nav-workspace-select');
        const treeBody = navContainer.querySelector('#slate-nav-tree-body');

        workspaceSelect.addEventListener('change', () => {
            selectedFilter = workspaceSelect.value === 'story' ? 'workspace:Osiris Story Vault' : 'all';
            if (selectedFilter !== 'workspace:Osiris Story Vault') activeStoryView = null;
            renderTree();
        });

        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim().toLowerCase();
            searchClear.style.display = searchQuery ? 'block' : 'none';
            renderTree();
        });

        /* R4.7: the navigator search filters trees instantly; Enter hands
         * the query to the provider-backed universal search. */
        searchInput.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            const q = searchInput.value.trim();
            if (!q) return;
            doc.__slateNotesPhase9?.showSearch?.();
            const modal = doc.getElementById('slate-phase9-search');
            const input = modal?.querySelector('#slate-phase9-search-input');
            if (input) { input.value = q; input.dispatchEvent(new Event('input', { bubbles: true })); }
        });

        searchClear.addEventListener('click', () => {
            searchQuery = '';
            searchInput.value = '';
            searchClear.style.display = 'none';
            searchInput.focus();
            renderTree();
        });

        newNoteBtn.addEventListener('click', () => {
            if (isStoryVaultActive()) {
                showStoryCreateMenu(newNoteBtn);
            } else {
                createNewLocalNote();
            }
        });


        function isStoryVaultActive() {
            if (selectedFilter === 'workspace:Osiris Story Vault') return true;
            const currentNote = localNotes.find(n => n.id === activeDocId);
            return currentNote && (currentNote.workspace === STORY_WORKSPACE_NAME || (currentNote.type && currentNote.type !== 'general-note'));
        }

        function createNewLocalNote(initialTitle = 'Untitled Note', workspace = 'Personal', type = 'general-note') {
            const now = new Date().toISOString();
            const newId = `local-note-${Date.now()}`;
            const newNote = {
                id: newId,
                title: initialTitle,
                source: 'local',
                workspace: workspace || 'Personal',
                folder: '',
                tags: ['#notes'],
                type: type,
                status: 'DRAFT',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: {},
                relationships: {},
                content: `<h1>${escapeHtml(initialTitle)}</h1><p>Start writing your note here...</p>`
            };

            localNotes.unshift(newNote);
            saveStoredLocalNotes(localNotes);
            openDocument(newNote, true);
            renderTree();
            return newNote;
        }

        function createNewStoryNote(type, initialTitle = null, workspace = STORY_WORKSPACE_NAME, storyMetadata = {}, relationships = {}) {
            const now = new Date().toISOString();
            const newId = `local-note-${type}-${Date.now()}`;
            const defaultTitles = {
                'story': 'New Story Premise',
                'chapter': `Chapter ${localNotes.filter(n => n.type === 'chapter').length + 1}`,
                'scene': `Scene ${localNotes.filter(n => n.type === 'scene').length + 1}`,
                'character': 'New Character',
                'location': 'New Location',
                'worldbuilding': 'New Worldbuilding Note',
                'timeline-event': 'New Timeline Event',
                'theme': 'New Theme',
                'research': 'New Research Note'
            };

            const title = initialTitle || defaultTitles[type] || 'New Story Item';
            const defaultFolders = {
                'chapter': 'Chapters',
                'scene': 'Scenes',
                'character': 'Characters',
                'location': 'Locations',
                'worldbuilding': 'Worldbuilding',
                'timeline-event': 'Timeline',
                'theme': 'Themes',
                'research': 'Research'
            };

            const newNote = {
                id: newId,
                title: title,
                source: 'local',
                workspace: workspace || STORY_WORKSPACE_NAME,
                folder: defaultFolders[type] || '',
                tags: [`#${type}`],
                type: type,
                status: 'DRAFT',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                storyMetadata: { ...storyMetadata },
                relationships: { ...relationships },
                content: `<h1>${escapeHtml(title)}</h1><p>Start developing ${escapeHtml(type)} details here...</p>`
            };

            localNotes.unshift(newNote);
            saveStoredLocalNotes(localNotes);
            openDocument(newNote, true);
            renderTree();
            return newNote;
        }

        function showStoryCreateMenu(anchorEl) {
            hideContextMenu();
            const rect = anchorEl.getBoundingClientRect();
            const menu = doc.createElement('div');
            menu.id = 'slate-nav-active-context-menu';
            menu.className = 'slate-nav-context-menu';
            menu.style.left = `${rect.left}px`;
            menu.style.top = `${rect.bottom + 4}px`;

            menu.innerHTML = `
                <div style="font-weight:700;color:var(--sn-text,#F2F2F3);font-size: 11px;padding:4px 8px;border-bottom:1px solid var(--sn-divider,rgba(255,255,255,0.08));">Create Story Item</div>
                <div class="slate-nav-menu-item" data-create-type="story">${snNavIcon('story')} New Story</div>
                <div class="slate-nav-menu-item" data-create-type="chapter">${snNavIcon('chapter')} New Chapter</div>
                <div class="slate-nav-menu-item" data-create-type="scene">${snNavIcon('scene')} New Scene</div>
                <div class="slate-nav-menu-item" data-create-type="character">${snNavIcon('character')} New Character</div>
                <div class="slate-nav-menu-item" data-create-type="location">${snNavIcon('location')} New Location</div>
                <div class="slate-nav-menu-item" data-create-type="worldbuilding">${snNavIcon('world')} New Worldbuilding</div>
                <div class="slate-nav-menu-item" data-create-type="timeline-event">${snNavIcon('timeline')} New Timeline Event</div>
                <div class="slate-nav-menu-item" data-create-type="theme">${snNavIcon('theme')} New Theme</div>
                <div class="slate-nav-menu-item" data-create-type="research">${snNavIcon('research')} New Research Note</div>
            `;

            menu.addEventListener('click', (e) => {
                const item = e.target.closest('[data-create-type]');
                if (item) {
                    const t = item.dataset.createType;
                    hideContextMenu();
                    createNewStoryNote(t);
                }
            });

            doc.body.appendChild(menu);
            setTimeout(() => {
                const closeHandler = (ev) => {
                    if (!menu.contains(ev.target)) {
                        hideContextMenu();
                        doc.removeEventListener('click', closeHandler);
                    }
                };
                doc.addEventListener('click', closeHandler);
            }, 10);
        }

        function setDashboardHostVisibility(visible) {
            const main = doc.querySelector('main');
            const hero = doc.getElementById('dashboard-hero-header');
            const dashboardHost = hero ? hero.closest('main > div') : null;
            if (dashboardHost) dashboardHost.style.display = visible ? '' : 'none';
            if (hero) hero.style.display = visible ? '' : 'none';
        }

        function openDocument(docItem, enterEditMode = false) {
            bridgeApi?.phase9OnOpen?.(docItem);
            activeDocId = docItem.id;
            activeDocSource = docItem.source || 'local';
            if (activeDocSource === 'local') lastLocalDocId = docItem.id;
            activeStoryView = null;
            setDashboardHostVisibility(false);

            if (docItem.source === 'local') {
                let canvas = doc.getElementById('reading-article-canvas');
                if (!canvas) {
                    const main = doc.querySelector('main');
                    if (main) {
                        const existingHero = doc.getElementById('dashboard-hero-header');
                        if (existingHero) existingHero.style.display = 'none';
                        canvas = doc.createElement('article');
                        canvas.id = 'reading-article-canvas';
                        canvas.className = 'w-full max-w-[600px] print-container transition-all duration-300 bg-white text-[#121212] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.65)] rounded-sm overflow-hidden border border-black/5 dark:border-white/5';
                        main.appendChild(canvas);
                    }
                }

                if (canvas) {
                    canvas.style.display = 'block';
                    canvas.dataset.documentId = docItem.id;
                    canvas.dataset.source = 'local';
                    
                    const draftKey = `${DRAFT_KEY_PREFIX}:local:${docItem.id}`;
                    const savedDraft = localStorage.getItem(draftKey);
                    
                    // The pane-scoped phase-9 loader clears the previous
                    // surface before an identity change. Leave its loading
                    // placeholder in place until the guarded session commit.
                    if (canvas.dataset.slateLoading !== 'true') {
                        canvas.innerHTML = savedDraft || docItem.content || `<h1>${escapeHtml(docItem.title)}</h1><p></p>`;
                    }
                }

                if (enterEditMode && bridgeApi?.setMode) {
                    bridgeApi.setMode('edit');
                }
            } else if (docItem.source === 'notion') {
                const opener = doc.__slateNotesOpenExternal || doc.defaultView?.__slateNotesOpenExternal || window.__slateNotesOpenExternal;
                Promise.resolve(opener?.('notion', docItem.id, { ...docItem, __phase9Started: true })).catch((error) => console.error('Failed to open Notion page:', error));
            }

            updateActiveItemHighlight();
            doc.__slateNotesInspector?.refresh?.();
        }

        function renderNotionBlocks(blocks = []) {
            const blockId = (block) => ` data-notion-block-id="${escapeHtml(block?.id || '')}"`;
            const renderRichText = (block) => {
                const parts = block?.richText || block?.rich_text || block?.richTextParts;
                if (!Array.isArray(parts) || !parts.length) return escapeHtml(block?.text || '');
                return parts.map((part) => {
                    const value = part?.plainText ?? part?.plain_text ?? part?.text?.content ?? part?.text ?? '';
                    let html = escapeHtml(value).replace(/\n/g, '<br>');
                    const annotations = part?.annotations || {};
                    if (annotations.code) html = `<code>${html}</code>`;
                    if (annotations.bold) html = `<strong>${html}</strong>`;
                    if (annotations.italic) html = `<em>${html}</em>`;
                    if (annotations.underline) html = `<u>${html}</u>`;
                    if (annotations.strikethrough) html = `<s>${html}</s>`;
                    const href = part?.href || part?.text?.link?.url || '';
                    if (/^https?:\/\//i.test(String(href))) html = `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${html}</a>`;
                    return html;
                }).join('');
            };
            const safeHtmlLike = (value) => {
                const source = String(value || '').trim();
                if (!/^<(?:p|h[1-6]|ul|ol|li|blockquote|pre|table|details|summary|hr|div|strong|em|b|i|u|s|br)\b/i.test(source)) return null;
                const template = doc.createElement('template');
                template.innerHTML = source;
                const allowed = new Set(['P','BR','STRONG','EM','B','I','U','S','H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','PRE','CODE','TABLE','THEAD','TBODY','TR','TH','TD','DETAILS','SUMMARY','HR','A']);
                const clean = (node) => {
                    if (node.nodeType === 3) return escapeHtml(node.nodeValue || '');
                    if (node.nodeType !== 1 || !allowed.has(node.tagName)) return Array.from(node.childNodes || []).map(clean).join('');
                    const attrs = node.tagName === 'A' && /^https?:\/\//i.test(node.getAttribute('href') || '') ? ` href="${escapeHtml(node.getAttribute('href'))}" target="_blank" rel="noreferrer"` : '';
                    return `<${node.tagName.toLowerCase()}${attrs}>${Array.from(node.childNodes).map(clean).join('')}</${node.tagName.toLowerCase()}>`;
                };
                return Array.from(template.content.childNodes).map(clean).join('');
            };
            const render = (items) => (items || []).map((block) => {
                const type = block?.type || block?.rawType || 'unknown';
                const text = renderRichText(block);
                const children = block?.children?.length ? render(block.children) : '';
                const attrs = blockId(block);
                if (type === 'paragraph') {
                    // Notion can return a paragraph's structural source as
                    // rich_text parts. Try the combined plain source first so
                    // tables/details are normalized identically in every pane;
                    // ordinary annotated paragraphs still use renderRichText.
                    const richParts = block?.richText || block?.rich_text || block?.richTextParts;
                    const structuralSource = block?.text || (Array.isArray(richParts) ? richParts.map((part) => part?.plainText ?? part?.plain_text ?? part?.text?.content ?? part?.text ?? '').join('') : '');
                    if (/^<\/?details>$/i.test(String(structuralSource || '').trim())) return '';
                    const structured = safeHtmlLike(structuralSource);
                    return structured ? `<div${attrs}>${structured}</div>` : `<p${attrs}>${text || '&nbsp;'}</p>`;
                }
                if (type === 'heading_1' || type === 'heading_2' || type === 'heading_3') {
                    const headingTag = { heading_1: 'h1', heading_2: 'h2', heading_3: 'h3' }[type];
                    return `<${headingTag}${attrs}>${text}</${headingTag}>${children}`;
                }
                if (type === 'bulleted_list_item') return `<li${attrs}>${text}${children}</li>`;
                if (type === 'numbered_list_item') return `<li${attrs}>${text}${children}</li>`;
                if (type === 'to_do') return `<label${attrs} style="display:block;margin:6px 0;"><input type="checkbox" disabled ${block.checked ? 'checked' : ''}> ${text}</label>${children}`;
                if (type === 'toggle') return `<details${attrs}><summary>${text || 'Toggle'}</summary>${children}</details>`;
                if (type === 'quote') return `<blockquote${attrs}>${text}${children}</blockquote>`;
                if (type === 'callout') return `<aside${attrs} class="slate-notion-callout">${block.icon?.emoji ? `${escapeHtml(block.icon.emoji)} ` : ''}${text}${children}</aside>`;
                if (type === 'code') return `<pre${attrs}><code>${text}</code></pre>`;
                if (type === 'divider') return `<hr${attrs}>`;
                if (type === 'image' || type === 'file' || type === 'pdf' || type === 'video' || type === 'audio') {
                    const url = /^https?:\/\//i.test(String(block.url || '')) ? String(block.url) : '';
                    return url ? `<figure${attrs}><a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${type.toUpperCase()}: ${escapeHtml(url)}</a>${text ? `<figcaption>${text}</figcaption>` : ''}</figure>` : `<div${attrs} class="slate-notion-unsupported">${type} block unavailable${text ? `: ${text}` : ''}</div>`;
                }
                if (type === 'bookmark' || type === 'embed' || type === 'link_preview') {
                    const url = /^https?:\/\//i.test(String(block.url || '')) ? String(block.url) : '';
                    return `<p${attrs} class="slate-notion-link-block">${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a>` : 'External link unavailable'}</p>`;
                }
                if (type === 'child_page' || type === 'child_database') return `<div${attrs} class="slate-notion-child-reference"><strong>${type === 'child_page' ? 'Child page' : 'Child database'}:</strong> ${text}</div>`;
                if (type === 'table') return `<table${attrs}><tbody>${children}</tbody></table>`;
                if (type === 'table_row') return `<tr${attrs}>${(block.cells || []).map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`;
                return `<div${attrs} class="slate-notion-unsupported"><strong>Unsupported Notion block:</strong> ${escapeHtml(type)} · ${escapeHtml(block?.id || 'unknown')}${text ? ` · ${text}` : ''}${children}</div>`;
            }).join('');
            const html = render(blocks);
            return html
                .replace(/(<li[\s\S]*?<\/li>)+/g, (group) => `<ul>${group}</ul>`)
                // Some cached Notion exports contain closing markup as its own
                // paragraph. It is renderer syntax, not document content.
                .replace(/<p(?:\s[^>]*)?>&lt;\/?details&gt;<\/p>/gi, '');
        }

        async function openExternalDocument(source, externalId, presetData = {}) {
            let title = presetData.title || `${source} note`;
            let content = presetData.content || '';
            let revision = presetData.revision || 1;
            let metadata = presetData.metadata || {};
            let formatSafetyWarning = presetData.formatSafetyWarning || '';
            let loadError = '';

            // Search/result actions can invoke the external opener directly,
            // without passing through openDocument(). Establish the pane-local
            // loading state before any provider work in that case.
            if (!presetData.__phase9Started) {
                bridgeApi?.phase9OnOpen?.({ id: externalId, source, title, metadata });
            }

            if (source === 'obsidian' && !presetData.content) {
                try {
                    const readData = await SlateNotesSourceAdapters.obsidian.read(externalId);
                    title = readData.title;
                    content = readData.content;
                    revision = readData.revision;
                    metadata = readData.metadata;
                } catch (e) {
                    console.error('Failed to read Obsidian note:', e);
                }
            } else if (source === 'google' && !presetData.content) {
                try {
                    const readData = await SlateNotesSourceAdapters.google.read(externalId);
                    title = readData.title;
                    content = readData.content;
                    revision = readData.revision;
                    metadata = readData.metadata;
                    formatSafetyWarning = 'Read-only Google Doc · headings, lists, links and tables converted; images and comments are not shown';
                } catch (e) {
                    console.error('Failed to read Google Doc:', e);
                    /* W1.6: show why the document is unavailable instead of an empty page. */
                    content = `<h1>${escapeHtml(title || 'Google Doc')}</h1><p role="alert"><strong>Couldn’t open this Google Doc.</strong> ${escapeHtml(e?.message || 'Google Docs is unavailable.')}</p>`;
                }
            } else if (source === 'notion' && !presetData.content) {
                try {
                    const readData = await SlateNotesSourceAdapters.notion.read(externalId);
                    const page = readData.page || {};
                    title = page.title || title;
                    content = `<h1>${escapeHtml(title)}</h1>${renderNotionBlocks(readData.blocks || [])}`;
                    revision = page.lastEditedTime || readData.fetchedAt;
                    metadata = {
                        ...(presetData.metadata || {}),
                        provider: 'notion',
                        pageId: page.id || externalId,
                        url: page.url || presetData.url || '',
                        parent: page.parent || null,
                        properties: page.properties || [],
                        lastEdited: page.lastEditedTime || null,
                        fetchedAt: readData.fetchedAt,
                        readCapability: true,
                        writeCapability: false,
                    };
                    formatSafetyWarning = 'Remote Notion page · Read only';
                } catch (e) {
                    formatSafetyWarning = `Notion read failed · ${e.message}`;
                    loadError = formatSafetyWarning;
                    metadata = { ...(presetData.metadata || {}), provider: 'notion', pageId: externalId, readCapability: false, writeCapability: false };
                }
            } else if (source === 'google') {
                formatSafetyWarning = 'Plain text sync · Rich formatting preservation not guaranteed';
            }

            const session = {
                source,
                externalId,
                externalRevision: revision,
                originalContent: content,
                workingContent: content,
                dirty: false,
                readOnly: source === 'notion',
                lastReadAt: Date.now(),
                syncState: source === 'notion' ? 'REMOTE_READ_ONLY' : 'SYNCED',
                title,
                metadata,
                formatSafetyWarning
            };
            externalSessions.set(externalId, session);

            activeDocId = externalId;
            activeDocSource = source;
            activeStoryView = null;

            // When a split-open targets Pane B, the phase-9 pane/session
            // callback below is the canonical mount. Do not write the remote
            // payload into Pane A first, or the two pane bindings can cross.
            const phase9TargetIsRight = doc.__slateNotesPhase9?.getActivePane?.() === 'right' && !!doc.getElementById('slate-phase9-right-pane');
            let canvas = doc.getElementById('reading-article-canvas');
            if (!canvas) {
                const main = doc.querySelector('main');
                if (main) {
                    const existingHero = doc.getElementById('dashboard-hero-header');
                    if (existingHero) existingHero.style.display = 'none';
                    canvas = doc.createElement('article');
                    canvas.id = 'reading-article-canvas';
                    canvas.className = 'w-full max-w-[600px] print-container transition-all duration-300 bg-white text-[#121212] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.65)] rounded-sm overflow-hidden border border-black/5 dark:border-white/5';
                    main.appendChild(canvas);
                }
            }

            const paneLoading = canvas?.dataset.slateLoading === 'true';
            if (canvas && !phase9TargetIsRight && !paneLoading) {
                canvas.style.display = 'block';
                canvas.dataset.documentId = externalId;
                canvas.dataset.source = source;
                canvas.innerHTML = content || `<h1>${escapeHtml(title)}</h1><p></p>`;
            }

            // Register the remote document with the existing per-pane tab
            // controller so its surface is not mistaken for the prior local
            // document during the phase-9 restore pass.
            bridgeApi?.phase9OnOpen?.({ id: externalId, source, title, content, metadata, error: loadError });

            updateActiveItemHighlight();
            doc.__slateNotesInspector?.refresh?.();
        }

        doc.__slateNotesOpenExternal = openExternalDocument;
        window.__slateNotesOpenExternal = openExternalDocument;
        // The navigator handlers execute against the embedded Notes document;
        // expose the same opener on that window as well as the host window so
        // result clicks cannot fall through to a stale local surface.
        if (doc?.defaultView) doc.defaultView.__slateNotesOpenExternal = openExternalDocument;

        function addNotionToAiContext(noteData) {
            const session = noteData?.externalSession;
            if (!session || session.source !== 'notion') return false;
            const id = `notion:${session.externalId}`;
            if (!manualContextNotes.some(item => item.id === id)) {
                manualContextNotes.push({ id, title: session.title, content: session.workingContent || '', source: 'notion', metadata: session.metadata || {} });
            }
            doc.__slateNotesInspector?.refresh?.();
            return true;
        }

        function importNotionToSlateNotes() {
            const currentData = doc.__slateNotesInspector?.getActiveNoteData?.();
            const session = currentData?.externalSession;
            if (!session || session.source !== 'notion') return null;
            const pageId = session.metadata?.pageId || session.externalId;
            const existing = localNotes.find(note => note.externalSource?.pageId === pageId || (note.origin?.source === 'notion' && note.origin?.externalId === pageId));
            if (existing) { doc.defaultView?.alert?.(`Already imported as “${existing.title}”.`); return existing; }
            const imported = saveCopyCurrentNote();
            if (imported) {
                imported.title = session.title;
                imported.tags = ['#imported', '#from-notion'];
                imported.externalSource = { provider: 'notion', pageId, url: session.metadata?.url || '', importedAt: new Date().toISOString() };
                imported.origin = { source: 'notion', externalId: pageId, importedAt: imported.externalSource.importedAt };
                saveStoredLocalNotes(localNotes);
                renderTree();
                doc.__slateNotesInspector?.refresh?.();
            }
            return imported;
        }

        function linkNotionReference() {
            const currentData = doc.__slateNotesInspector?.getActiveNoteData?.();
            const session = currentData?.externalSession;
            if (!session || session.source !== 'notion') return false;
            const localTarget = localNotes.find(note => note.id === lastLocalDocId && note.source === 'local');
            if (!localTarget) { doc.defaultView?.alert?.('Open a local Slate Notes document first, then link this Notion page.'); return false; }
            localTarget.contextLinks = Array.isArray(localTarget.contextLinks) ? localTarget.contextLinks : [];
            const pageId = session.metadata?.pageId || session.externalId;
            if (!localTarget.contextLinks.some(link => link.targetId === pageId && link.targetSource === 'notion')) {
                localTarget.contextLinks.push({ linkId: `notion-ref-${Date.now()}`, targetType: 'external-page', targetId: pageId, targetSource: 'notion', relationType: 'references', category: 'EXPLICIT', status: 'ACTIVE', label: session.title, metadata: { url: session.metadata?.url || '' }, createdAt: new Date().toISOString() });
                saveStoredLocalNotes(localNotes);
            }
            return true;
        }
        window.__slateNotesAddExternalContext = () => addNotionToAiContext(doc.__slateNotesInspector?.getActiveNoteData?.());
        window.__slateNotesImportExternal = importNotionToSlateNotes;
        window.__slateNotesLinkExternal = linkNotionReference;

        function saveCopyCurrentNote() {
            const currentData = doc.__slateNotesInspector?.getActiveNoteData?.();
            if (!currentData) return null;
            const surface = resolveSlateNotesEditorTarget(doc);
            const content = serializeSlateNotesSurface(surface) || currentData.content || '';
            const title = (surface?.querySelector('h1')?.textContent || currentData.title || 'Untitled Note').trim();
            const now = new Date().toISOString();
            const newId = `local-note-${Date.now()}`;

            const newNote = {
                id: newId,
                title: `Copy of ${title}`,
                source: 'local',
                workspace: 'Personal',
                folder: '',
                tags: ['#copied', `#from-${currentData.source || 'external'}`],
                type: 'general-note',
                status: 'DRAFT',
                favorite: false,
                pinned: false,
                trashed: false,
                createdAt: now,
                updatedAt: now,
                origin: {
                    source: currentData.source || 'external',
                    externalId: currentData.id,
                    importedAt: now
                },
                content: content.startsWith('<h1>') ? content : `<h1>Copy of ${escapeHtml(title)}</h1>${content}`
            };

            localNotes.unshift(newNote);
            saveStoredLocalNotes(localNotes);
            openDocument(newNote, true);
            renderTree();
            doc.__slateNotesInspector?.refresh?.();
            return newNote;
        }

        window.__slateSaveCopyCurrentNote = saveCopyCurrentNote;

        function showConflictModal(conflictInfo) {
            const existing = doc.getElementById('slate-active-conflict-modal');
            if (existing) existing.remove();

            const modal = doc.createElement('div');
            modal.id = 'slate-active-conflict-modal';
            modal.className = 'slate-conflict-modal';

            const localText = conflictInfo.localContent || '';
            const remoteText = conflictInfo.remoteContent || '';
            const diffRows = computeTextDiff(remoteText, localText);

            modal.innerHTML = `
                <div class="slate-conflict-dialog">
                    <div class="slate-conflict-header">
                        <div style="display:flex;align-items:center;gap:8px;">
                            <span style="display:inline-flex;color:#f87171;">${snNavIcon('warning')}</span>
                            <span style="font-weight:700;color:#f87171;font-size:12px;letter-spacing:0.3px;">Conflict Detected — Remote Document Changed</span>
                        </div>
                        <button type="button" class="slate-sidebar-toggle-btn" id="btn-conflict-cancel" style="background:transparent;border:none;color:#A1A1A6;cursor:pointer;display:inline-flex;align-items:center;" aria-label="Close conflict dialog">${snNavIcon('close')}</button>
                    </div>
                    <div class="slate-conflict-body">
                        <p style="margin-bottom:8px;color:#E3E3E7;">
                            The external document <strong>${escapeHtml(conflictInfo.externalId)}</strong> was modified outside of Slate Notes since it was opened.
                        </p>
                        
                        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-compare" style="background:rgba(255,144,56,0.16);border-color:rgba(255,144,56,0.38);color:#FF9038;">
                                Compare Diff
                            </button>
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-keep-local" style="background:rgba(245,158,11,0.16);border-color:rgba(245,158,11,0.35);color:#fbbf24;">
                                Keep Local
                            </button>
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-keep-remote" style="background:rgba(160,160,160,0.14);border-color:rgba(255,255,255,0.14);color:#F2F2F3;">
                                Reload Remote
                            </button>
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-save-copy" style="background:rgba(34,197,94,0.16);border-color:rgba(34,197,94,0.35);color:#4ade80;">
                                Save as Copy
                            </button>
                        </div>

                        <div id="slate-conflict-diff-panel" style="display:none;">
                            <div style="font-weight:700;font-size: 11px;color:#A1A1A6;margin-bottom:4px;text-transform:uppercase;">Diff Preview (- Remote / + Local)</div>
                            <div class="slate-diff-container">
                                ${diffRows.map(r => `<div class="slate-diff-row slate-diff-${r.type}">${escapeHtml(r.text)}</div>`).join('')}
                            </div>
                        </div>
                    </div>
                </div>
            `;

            modal.addEventListener('click', (e) => {
                if (e.target === modal || e.target.closest('#btn-conflict-cancel')) modal.remove();
                if (e.target.closest('#btn-conflict-compare')) {
                    const diffPanel = modal.querySelector('#slate-conflict-diff-panel');
                    if (diffPanel) diffPanel.style.display = diffPanel.style.display === 'none' ? 'block' : 'none';
                }
                if (e.target.closest('#btn-conflict-save-copy')) {
                    modal.remove();
                    saveCopyCurrentNote();
                }
                if (e.target.closest('#btn-conflict-keep-local')) {
                    modal.remove();
                    if (conflictInfo.onKeepLocal) conflictInfo.onKeepLocal();
                }
                if (e.target.closest('#btn-conflict-keep-remote')) {
                    modal.remove();
                    if (conflictInfo.onKeepRemote) conflictInfo.onKeepRemote();
                }
            });

            doc.body.appendChild(modal);
        }

        window.__slateShowConflictModal = showConflictModal;

        function openStoryCanvasView(viewType) {
            activeStoryView = viewType;
            activeDocId = null;
            setDashboardHostVisibility(viewType === 'dashboard');

            treeBody.querySelectorAll('[data-story-view]').forEach(btn => {
                btn.classList.toggle('is-active', btn.dataset.storyView === viewType);
            });

            let canvas = doc.getElementById('reading-article-canvas');
            if (!canvas) {
                const main = doc.querySelector('main');
                if (main) {
                    canvas = doc.createElement('article');
                    canvas.id = 'reading-article-canvas';
                    canvas.className = 'w-full max-w-[760px] print-container transition-all duration-300 bg-[#1C1C1E] text-[#F2F2F3] shadow-2xl rounded-lg overflow-hidden border border-white/[0.07]';
                    main.appendChild(canvas);
                }
            }

            if (!canvas) return;
            canvas.style.display = 'block';
            canvas.dataset.documentId = `story-view-${viewType}`;
            canvas.dataset.source = 'story-view';

            const storyNotes = localNotes.filter(n => n.workspace === STORY_WORKSPACE_NAME && !n.trashed);
            const chapters = storyNotes.filter(n => n.type === 'chapter');
            const scenes = storyNotes.filter(n => n.type === 'scene');
            const characters = storyNotes.filter(n => n.type === 'character');
            const locations = storyNotes.filter(n => n.type === 'location');
            const timelineEvents = storyNotes.filter(n => n.type === 'timeline-event').sort((a,b) => (a.storyMetadata?.timelineOrder || 0) - (b.storyMetadata?.timelineOrder || 0));
            const worldbuilding = storyNotes.filter(n => n.type === 'worldbuilding');
            const themes = storyNotes.filter(n => n.type === 'theme');

            if (viewType === 'dashboard') {
                const unlinkedScenes = scenes.filter(s => !s.relationships?.chapterId);
                canvas.innerHTML = `
                    <div class="slate-story-canvas-view">
                        <div class="slate-story-canvas-header">
                            <div class="slate-story-canvas-title">Story Vault Dashboard</div>
                            <div style="display:flex;align-items:center;gap:6px;">
                                <button type="button" class="slate-proposal-btn" id="btn-dash-run-story-bot" style="display:inline-flex;align-items:center;gap:5px;" title="Open Story Assistant in Bot Center">${snNavIcon('bot')} Story Bot</button>
                                <button type="button" class="slate-proposal-btn" id="btn-dash-create-scene">+ New Scene</button>
                            </div>
                        </div>

                        <div class="slate-story-stat-grid">
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:var(--sn-text,#F2F2F3);">${chapters.length}</div>
                                <div class="slate-story-stat-label">Chapters</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:var(--sn-text,#F2F2F3);">${scenes.length}</div>
                                <div class="slate-story-stat-label">Scenes</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:var(--sn-text,#F2F2F3);">${characters.length}</div>
                                <div class="slate-story-stat-label">Characters</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:var(--sn-text,#F2F2F3);">${locations.length}</div>
                                <div class="slate-story-stat-label">Locations</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:var(--sn-text,#F2F2F3);">${timelineEvents.length}</div>
                                <div class="slate-story-stat-label">Timeline Events</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:var(--sn-text,#F2F2F3);">${worldbuilding.length + themes.length}</div>
                                <div class="slate-story-stat-label">Lore &amp; Themes</div>
                            </div>
                        </div>

                        ${unlinkedScenes.length > 0 ? `
                            <div style="background:rgba(255,144,56,0.09);border:1px solid rgba(255,144,56,0.28);border-radius:8px;padding:12px;margin-bottom:20px;">
                                <div style="display:flex;align-items:center;gap:6px;font-weight:700;color:#FF9038;font-size:12px;margin-bottom:6px;">${snNavIcon('warning')} <span>Unlinked Scenes (${unlinkedScenes.length})</span></div>
                                <div style="font-size:11px;color:#A1A1A6;">The following scenes have no parent chapter assigned:</div>
                                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                                    ${unlinkedScenes.map(s => `
                                        <button type="button" class="slate-story-view-btn" data-open-doc="${s.id}">${snNavIcon('scene')} <span>${escapeHtml(s.title)}</span></button>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        <div style="font-weight:700;color:#C9C9CE;font-size:13px;margin-bottom:10px;">Recently Edited Story Notes</div>
                        <div class="slate-story-index-grid">
                            ${storyNotes.slice(0, 6).map(n => `
                                <div class="slate-story-card" data-open-doc="${n.id}">
                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                        <span class="slate-nav-story-badge story-type-${n.type}">${n.type}</span>
                                        <span class="story-status-pill status-${(n.status||'draft').toLowerCase()}">${n.status||'DRAFT'}</span>
                                    </div>
                                    <div class="slate-story-card-title">${escapeHtml(n.title)}</div>
                                    <div class="slate-story-card-meta">${escapeHtml(n.storyMetadata?.summary || 'No summary')}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else if (viewType === 'bible') {
                canvas.innerHTML = `
                    <div class="slate-story-canvas-view">
                        <div class="slate-story-canvas-header">
                            <div class="slate-story-canvas-title">Story Bible</div>
                        </div>

                        <!-- Story Overview -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:700;color:#FF9038;font-size:12px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;">1. Core Premise &amp; Overview</div>
                            ${storyNotes.filter(n => n.type === 'story').map(s => `
                                <div class="slate-story-card" data-open-doc="${s.id}" style="margin-bottom:8px;">
                                    <div class="slate-story-card-title">${escapeHtml(s.title)}</div>
                                    <div style="font-size:12px;color:#C9C9CE;margin-top:4px;">${s.content.replace(/<[^>]*>?/gm, '').slice(0, 200)}...</div>
                                </div>
                            `).join('')}
                        </div>

                        <!-- Cast of Characters -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:700;color:#FF9038;font-size:12px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;">2. Cast of Characters (${characters.length})</div>
                            <div class="slate-story-index-grid">
                                ${characters.map(c => `
                                    <div class="slate-story-card" data-open-doc="${c.id}">
                                        <div style="display:flex;align-items:center;justify-content:space-between;">
                                            <span style="font-size: 11px;font-weight:700;color:#FF9038;">${escapeHtml(c.storyMetadata?.role || 'Character')}</span>
                                            <span style="font-size: 11px;color:#A1A1A6;">${(c.relationships?.sceneIds || []).length} scenes</span>
                                        </div>
                                        <div class="slate-story-card-title">${escapeHtml(c.title)}</div>
                                        <div class="slate-story-card-meta">${escapeHtml(c.storyMetadata?.summary || 'No summary')}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Locations -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:700;color:#FF9038;font-size:12px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;">3. Key Locations (${locations.length})</div>
                            <div class="slate-story-index-grid">
                                ${locations.map(l => `
                                    <div class="slate-story-card" data-open-doc="${l.id}">
                                        <div style="font-size: 11px;font-weight:700;color:#A1A1A6;">${escapeHtml(l.storyMetadata?.locationType || 'Location')}</div>
                                        <div class="slate-story-card-title">${escapeHtml(l.title)}</div>
                                        <div class="slate-story-card-meta">Parent: ${escapeHtml(l.storyMetadata?.parentLocation || 'Root')}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- World Rules -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:700;color:#FF9038;font-size:12px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;">4. World Rules &amp; Lore (${worldbuilding.length})</div>
                            <div class="slate-story-index-grid">
                                ${worldbuilding.map(w => `
                                    <div class="slate-story-card" data-open-doc="${w.id}">
                                        <div class="slate-story-card-title">${escapeHtml(w.title)}</div>
                                        <div class="slate-story-card-meta">${w.content.replace(/<[^>]*>?/gm, '').slice(0, 120)}...</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    </div>
                `;
            } else if (viewType === 'timeline') {
                canvas.innerHTML = `
                    <div class="slate-story-canvas-view">
                        <div class="slate-story-canvas-header">
                            <div class="slate-story-canvas-title">Story Timeline</div>
                            <button type="button" class="slate-proposal-btn" id="btn-create-timeline-event">+ Add Event</button>
                        </div>
                        <div class="slate-story-timeline-track">
                            ${timelineEvents.map((t, idx) => `
                                <div class="slate-story-timeline-item" data-open-doc="${t.id}">
                                    <div class="slate-story-timeline-date">${escapeHtml(t.storyMetadata?.timelineDate || `Order #${idx+1}`)}</div>
                                    <div style="font-weight:700;font-size:13px;color:#F2F2F3;margin-bottom:4px;">${escapeHtml(t.title)}</div>
                                    <div style="font-size:11px;color:#A1A1A6;">${escapeHtml(t.storyMetadata?.summary || t.content.replace(/<[^>]*>?/gm, '').slice(0, 140))}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else if (viewType === 'characters') {
                canvas.innerHTML = `
                    <div class="slate-story-canvas-view">
                        <div class="slate-story-canvas-header">
                            <div class="slate-story-canvas-title">Cast Index</div>
                            <button type="button" class="slate-proposal-btn" id="btn-create-char-item">+ Add Character</button>
                        </div>
                        <div class="slate-story-index-grid">
                            ${characters.map(c => `
                                <div class="slate-story-card" data-open-doc="${c.id}">
                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                        <span class="slate-nav-story-badge story-type-character">CHARACTER</span>
                                        <span class="story-status-pill status-${(c.storyMetadata?.status || 'active').toLowerCase()}">${c.storyMetadata?.status || 'Active'}</span>
                                    </div>
                                    <div class="slate-story-card-title">${escapeHtml(c.title)}</div>
                                    <div style="font-size:11px;color:#FF9038;font-weight:600;">${escapeHtml(c.storyMetadata?.role || 'Role')}</div>
                                    <div class="slate-story-card-meta">${escapeHtml(c.storyMetadata?.summary || 'No bio recorded.')}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else if (viewType === 'locations') {
                canvas.innerHTML = `
                    <div class="slate-story-canvas-view">
                        <div class="slate-story-canvas-header">
                            <div class="slate-story-canvas-title">Places Index</div>
                            <button type="button" class="slate-proposal-btn" id="btn-create-loc-item">+ Add Location</button>
                        </div>
                        <div class="slate-story-index-grid">
                            ${locations.map(l => `
                                <div class="slate-story-card" data-open-doc="${l.id}">
                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                        <span class="slate-nav-story-badge story-type-location">LOCATION</span>
                                        <span style="font-size: 11px;color:#A1A1A6;">${escapeHtml(l.storyMetadata?.locationType || 'Station')}</span>
                                    </div>
                                    <div class="slate-story-card-title">${escapeHtml(l.title)}</div>
                                    <div class="slate-story-card-meta">Parent: ${escapeHtml(l.storyMetadata?.parentLocation || 'Root Sector')}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }

            canvas.addEventListener('click', (e) => {
                const openBtn = e.target.closest('[data-open-doc]');
                if (openBtn) {
                    const docId = openBtn.dataset.openDoc;
                    const found = localNotes.find(n => n.id === docId);
                    if (found) openDocument(found, false);
                }

                if (e.target.closest('#btn-dash-create-scene')) createNewStoryNote('scene');
                if (e.target.closest('#btn-dash-run-story-bot')) {
                    const win = doc.defaultView || window;
                    win.dispatchEvent(new CustomEvent('slate-notes:open-bot-center', {
                        detail: { tab: 'overview', botId: 'bot-story-assistant', workspace: STORY_WORKSPACE_NAME }
                    }));
                }
                if (e.target.closest('#btn-create-timeline-event')) createNewStoryNote('timeline-event');
                if (e.target.closest('#btn-create-char-item')) createNewStoryNote('character');
                if (e.target.closest('#btn-create-loc-item')) createNewStoryNote('location');
            });

            updateActiveItemHighlight();
            doc.__slateNotesInspector?.refresh?.();
        }

        function updateActiveItemHighlight() {
            treeBody.querySelectorAll('.slate-nav-item').forEach(el => {
                el.classList.toggle('is-active-doc', el.dataset.id === activeDocId);
            });
        }

        function renderSourceRows() {
            renderTree();
        }

        /* R7 final corrections: renderConnectedSourcesMarkup() retired — the
         * legacy "Connected Sources" boxed section was removed from the Story
         * Vault tree, which now reuses the Notion-first Navigator shell. */

        function renderStoryNoteItem(note) {
            const typeIconKey = {
                story: 'story',
                chapter: 'chapter',
                scene: 'scene',
                character: 'character',
                location: 'location',
                worldbuilding: 'world',
                'timeline-event': 'timeline',
                theme: 'theme',
                research: 'research',
                'general-note': 'note'
            }[note.type || 'general-note'] || 'note';

            return `
                <div class="slate-nav-item ${note.id === activeDocId ? 'is-active-doc' : ''}" data-id="${note.id}" data-is-local="true" title="${escapeHtml(note.title)}">
                    <span class="slate-nav-icon">${snNavIcon(typeIconKey)}</span>
                    <span class="truncate" style="flex:1;">${escapeHtml(note.title)}</span>
                    <button type="button" class="slate-nav-item-action-btn" data-action="delete-note" data-id="${note.id}" title="Delete Note" aria-label="Delete Note">${snNavIcon('close')}</button>
                </div>
            `;
        }

        function renderTree() {
            const storyMode = isStoryVaultActive();
            if (workspaceSelect) workspaceSelect.value = storyMode ? 'story' : 'personal';
            /* R4.2: the oversized NEW NOTE button became a compact ＋ icon; the navigator heading is retired as redundant branding. */

            const presetItems = getPresetItems();
            let allNotes = [...localNotes, ...presetItems];

            if (searchQuery) {
                allNotes = allNotes.filter(n => {
                    const titleMatch = (n.title || '').toLowerCase().includes(searchQuery);
                    const tagMatch = (n.tags || []).some(t => t.toLowerCase().includes(searchQuery));
                    const wsMatch = (n.workspace || '').toLowerCase().includes(searchQuery);
                    const typeMatch = (n.type || '').toLowerCase().includes(searchQuery);
                    const roleMatch = (n.storyMetadata?.role || '').toLowerCase().includes(searchQuery);
                    return titleMatch || tagMatch || wsMatch || typeMatch || roleMatch;
                });
            }

            if (storyMode) {
                const storyNotes = allNotes.filter(n => (n.workspace === STORY_WORKSPACE_NAME || (n.type && n.type !== 'general-note')) && !n.trashed);
                /* R7 final corrections: Dashboard/Bible/Timeline/Cast/Places
                 * moved into the tree (previously a boxed button bar) and the
                 * Story Vault tree shares the normal Notion-first shell. */
                const storyViewRows = [
                    ['dashboard', 'Dashboard'],
                    ['bible', 'Bible'],
                    ['timeline', 'Timeline'],
                    ['characters', 'Cast'],
                    ['locations', 'Places']
                ].map(function (pair) {
                    const active = activeStoryView === pair[0] ? ' is-active' : '';
                    return '<button type="button" class="slate-story-view-btn' + active + '" data-story-view="' + pair[0] + '"><span>' + pair[1] + '</span></button>';
                }).join('');
                const storyViewsSection = '<div class="slate-nav-section' + (expandedNodes['sec-storyviews'] === false ? ' is-collapsed' : '') + '" data-section-id="sec-storyviews"><div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Story Views</span></div></div><div class="slate-nav-section-body">' + storyViewRows + '</div></div>';

                const stories = storyNotes.filter(n => n.type === 'story');
                const chapters = storyNotes.filter(n => n.type === 'chapter').sort((a,b) => (a.storyMetadata?.chapterNumber || 0) - (b.storyMetadata?.chapterNumber || 0));
                const scenes = storyNotes.filter(n => n.type === 'scene');
                const characters = storyNotes.filter(n => n.type === 'character');
                const locations = storyNotes.filter(n => n.type === 'location');
                const worldbuilding = storyNotes.filter(n => n.type === 'worldbuilding');
                const timelineEvents = storyNotes.filter(n => n.type === 'timeline-event');
                const themes = storyNotes.filter(n => n.type === 'theme');
                const research = storyNotes.filter(n => n.type === 'research');

                treeBody.innerHTML = `
                    <div class="slate-nav-notion-root">${renderNotionNavigatorMarkup()}</div>
                    ${renderGroupsMarkup()}
                    ${storyViewsSection}
                    <div class="slate-nav-section ${expandedNodes['sec-story'] === false ? 'is-collapsed' : ''}" data-section-id="sec-story">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Story Overview</span>
                            </div>
                            <span class="slate-nav-count-badge">${stories.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${stories.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 2. Chapters -->
                    <div class="slate-nav-section ${expandedNodes['sec-chapters'] === false ? 'is-collapsed' : ''}" data-section-id="sec-chapters">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Chapters</span>
                            </div>
                            <span class="slate-nav-count-badge">${chapters.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${chapters.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 3. Scenes -->
                    <div class="slate-nav-section ${expandedNodes['sec-scenes'] === false ? 'is-collapsed' : ''}" data-section-id="sec-scenes">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Scenes</span>
                            </div>
                            <span class="slate-nav-count-badge">${scenes.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${scenes.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 4. Characters -->
                    <div class="slate-nav-section ${expandedNodes['sec-characters'] === false ? 'is-collapsed' : ''}" data-section-id="sec-characters">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Characters</span>
                            </div>
                            <span class="slate-nav-count-badge">${characters.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${characters.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 5. Locations -->
                    <div class="slate-nav-section ${expandedNodes['sec-locations'] === false ? 'is-collapsed' : ''}" data-section-id="sec-locations">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Locations</span>
                            </div>
                            <span class="slate-nav-count-badge">${locations.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${locations.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 6. Worldbuilding -->
                    <div class="slate-nav-section ${expandedNodes['sec-worldbuilding'] === false ? 'is-collapsed' : ''}" data-section-id="sec-worldbuilding">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Worldbuilding</span>
                            </div>
                            <span class="slate-nav-count-badge">${worldbuilding.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${worldbuilding.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 7. Timeline -->
                    <div class="slate-nav-section ${expandedNodes['sec-timeline'] === false ? 'is-collapsed' : ''}" data-section-id="sec-timeline">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Timeline Events</span>
                            </div>
                            <span class="slate-nav-count-badge">${timelineEvents.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${timelineEvents.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- 8. Themes & Research -->
                    <div class="slate-nav-section ${expandedNodes['sec-themes'] === false ? 'is-collapsed' : ''}" data-section-id="sec-themes">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Themes &amp; Research</span>
                            </div>
                            <span class="slate-nav-count-badge">${themes.length + research.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${themes.map(renderStoryNoteItem).join('')}
                            ${research.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>
                `;

                /* R7: the "Back to All Workspaces" button was retired — the
                 * header Story Vault toggle exits Story Vault mode. */

            } else {
                const activeNotes = allNotes.filter(n => !n.trashed);
                const workspaces = Array.from(new Set(activeNotes.map(n => n.workspace || 'Personal'))).sort();
                const tags = Array.from(new Set(activeNotes.flatMap(n => n.tags || []))).sort();
                const navSnapshot = doc.__slateNotesPhase9Navigation?.getSnapshot?.() || { recent: [], pinned: [], tabs: [] };
                const resolveNavigationIdentity = (identity) => {
                    const tab = (navSnapshot.tabs || []).find(item => item.identity === identity);
                    if (tab) return tab;
                    const [source, ...idParts] = String(identity || '').split(':');
                    const id = idParts.join(':');
                    return activeNotes.find(note => String(note.id) === id && (!source || source === 'local')) || null;
                };
                const renderNavigationRows = (identities, emptyLabel) => {
                    const seen = new Set();
                    const rows = (identities || []).map(identity => {
                        if (!identity || seen.has(identity)) return '';
                        seen.add(identity);
                        const item = resolveNavigationIdentity(identity);
                        if (!item) return '';
                        const title = item.title || item.id || identity;
                        return `<div class="slate-nav-item slate-nav-navigation-item" data-navigation-identity="${escapeHtml(identity)}" title="${escapeHtml(title)}"><span class="slate-nav-icon">${(navSnapshot.pinned || []).includes(identity) ? snNavIcon('star') : snNavIcon('page')}</span><span class="truncate" style="flex:1;">${escapeHtml(title)}</span><button type="button" class="slate-nav-item-action-btn" data-navigation-other="${escapeHtml(identity)}" title="Open in Other Pane" aria-label="Open in Other Pane">${snNavIcon('swap')}</button></div>`;
                    }).filter(Boolean).slice(0, 8).join('');
                    return rows || `<div class="slate-nav-empty">${escapeHtml(emptyLabel)}</div>`;
                };
                /* R4.6: favorites and recent — compact, collapsible, persistent. */
                const favoriteIdentities = [...(navSnapshot.pinned || []), ...activeNotes.filter((note) => note.favorite && (note.source === 'local' || !note.source)).map((note) => `local:${note.id}`)];
                const favoritesSection = `<div class="slate-nav-section slate-nav-navigation-section ${expandedNodes['section-favorites'] === false ? 'is-collapsed' : ''}" data-section-id="section-favorites"><div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Favorites</span></div></div><div class="slate-nav-section-body">${renderNavigationRows(favoriteIdentities, 'Pin a tab or favorite a note to keep it here')}</div></div>`;
                const recentSection = `<div class="slate-nav-section slate-nav-navigation-section ${expandedNodes['section-recent'] === false ? 'is-collapsed' : ''}" data-section-id="section-recent"><div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Recent</span></div></div><div class="slate-nav-section-body">${renderNavigationRows(navSnapshot.recent, 'No recently opened pages')}</div></div>`;

                /* R4.8: secondary providers sit below the primary Notion tree
                 * and Custom Groups as independent expandable trees. Local
                 * documents come from the local store; Obsidian and Google
                 * Drive list documents already opened in this workspace plus
                 * a provider-scoped search affordance — no bulk remote
                 * listing merely to fill the tree. Connection setup lives in
                 * unified Settings. */
                const externalDocsFor = (source) => (doc.__slateNotesPhase9?.getTabs?.() || []).filter((tab) => tab.source === source && tab.id);
                const externalRow = (tab) => `<div class="slate-nav-item" data-external-identity="${escapeHtml(`${tab.source}:${tab.id}`)}" title="${escapeHtml(tab.title || tab.id)}"><span class="slate-nav-icon">${snNavIcon(tab.source === 'obsidian' ? 'obsidian' : 'drive')}</span><span class="truncate">${escapeHtml(tab.title || tab.id)}</span></div>`;
                const sourceTree = (key, icon, label, status, rowsMarkup, emptyHint, sourceKey) => {
                    const collapsed = expandedNodes[key] === false;
                    const searchBtn = `<button type="button" class="slate-nav-item-action-btn" data-source-search="${sourceKey}" title="Search ${escapeHtml(label)}" aria-label="Search ${escapeHtml(label)}">${snNavIcon('search')}</button>`;
                    return `<div class="slate-nav-section slate-nav-source-tree ${collapsed ? 'is-collapsed' : ''}" data-section-id="${key}">
                        <div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span class="slate-nav-icon">${icon}</span><span>${escapeHtml(label)}</span></div>${searchBtn}<span class="slate-nav-status-badge ${status.class}">${escapeHtml(status.status)}</span></div>
                        <div class="slate-nav-section-body">${rowsMarkup || `<div class="slate-nav-empty">${escapeHtml(emptyHint)}</div>`}</div>
                    </div>`;
                };
                const localDocs = activeNotes.filter((note) => note.source === 'local' || !note.source);
                const sourcesSection = `
                    ${sourceTree('section-local', snNavIcon('note'), 'Slate Local Documents', sourceStatuses.slate, localDocs.map((note) => renderStoryNoteItem(note)).join(''), localDocs.length ? '' : 'No local documents yet. Use + to create one.', 'local')}
                    ${sourceTree('section-obsidian', snNavIcon('obsidian'), 'Obsidian Vault', sourceStatuses.obsidian, externalDocsFor('obsidian').map(externalRow).join(''), sourceStatuses.obsidian.status === 'CONNECTED' ? 'Open an Obsidian note (via Search) to see it here.' : 'Not connected — set up in Settings.', 'obsidian')}
                    ${sourceTree('section-google', snNavIcon('drive'), 'Google Drive', sourceStatuses.google, externalDocsFor('google').map(externalRow).join(''), sourceStatuses.google.status === 'CONNECTED' ? 'Open a Google Doc (via Search) to see it here.' : 'Not connected — set up in Settings.', 'google')}
                `;
                /* Legacy fallback: registry documents are only listable here
                 * when the Notion connection cannot provide the tree. */
                const presetFallback = (!sourceStatuses.notion || sourceStatuses.notion.status !== 'CONNECTED') && presetItems.length
                    ? sourceTree('section-preset', snNavIcon('page'), 'Registry documents', sourceStatuses.slate, presetItems.map((note) => renderStoryNoteItem(note)).join(''), '', 'local')
                    : '';

                treeBody.innerHTML = `
                    <div class="slate-nav-notion-root">${renderNotionNavigatorMarkup()}</div>
                    ${renderGroupsMarkup()}
                    ${favoritesSection}
                    ${recentSection}
                    ${sourcesSection}
                    ${presetFallback}
                    <button type="button" class="slate-nav-settings-row" data-nav-open-settings><span class="slate-nav-icon">${snNavIcon('settings')}</span><span>Settings</span></button>
                `;
            }
            treeBody.classList.add('is-continuous');
            /* R4.5: reveal the active document in the tree. */
            treeBody.querySelector('.is-active-doc')?.scrollIntoView({ block: 'nearest' });
            /* R4.8: open external source documents by their phase9 identity. */
            treeBody.querySelectorAll('[data-external-identity]').forEach((row) => row.addEventListener('click', () => { doc.__slateNotesPhase9?.openTabInWorkspace?.(row.dataset.externalIdentity); }));
            /* R7 final corrections: Story Views tree rows open the canvas views. */
            treeBody.querySelectorAll('[data-story-view]').forEach(btn => btn.addEventListener('click', (event) => { event.stopPropagation(); openStoryCanvasView(btn.dataset.storyView); }));
            /* R4.7: source-scoped search affordance opens the unified search. */
            treeBody.querySelectorAll('[data-source-search]').forEach((btn) => btn.addEventListener('click', (event) => { event.stopPropagation(); doc.__slateNotesPhase9?.showSearch?.(); const modal = doc.getElementById('slate-phase9-search'); const filter = modal?.querySelector('#slate-phase9-source-filter'); if (filter) { filter.value = btn.dataset.sourceSearch === 'local' ? 'all' : btn.dataset.sourceSearch; filter.dispatchEvent(new Event('change', { bubbles: true })); } modal?.querySelector('input')?.focus(); }));

            treeBody.querySelectorAll('.slate-nav-section-header').forEach(header => {
                header.addEventListener('click', (event) => {
                    if (event.target.closest('.slate-group-header-actions')) return;
                    const sec = header.closest('.slate-nav-section');
                    const secId = sec.dataset.sectionId;
                    const isCollapsed = sec.classList.toggle('is-collapsed');
                    expandedNodes[secId] = !isCollapsed;
                    saveNavExpandedState(expandedNodes);
                });
            });

            treeBody.querySelectorAll('.slate-nav-item[data-id]').forEach(item => {
                const docId = item.dataset.id;
                const isLocal = item.dataset.isLocal === 'true';

                item.addEventListener('click', (e) => {
                    if (e.target.closest('.slate-nav-item-action-btn')) return;
                    const found = allNotes.find(n => n.id === docId);
                    if (found) openDocument(found, false);
                });

                item.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    const note = allNotes.find(n => n.id === docId);
                    showContextMenu(e.clientX, e.clientY, docId, isLocal, note);
                });
            });

            treeBody.querySelectorAll('[data-filter]').forEach(item => {
                item.addEventListener('click', () => {
                    const f = item.dataset.filter;
                    selectedFilter = (selectedFilter === f) ? 'all' : f;
                    renderTree();
                });
            });

            treeBody.querySelectorAll('[data-navigation-identity]').forEach(item => item.addEventListener('click', (event) => {
                if (event.target.closest('[data-navigation-other]')) return;
                doc.__slateNotesPhase9Navigation?.openIdentity?.(item.dataset.navigationIdentity);
            }));
            treeBody.querySelectorAll('[data-navigation-other]').forEach(item => item.addEventListener('click', (event) => {
                event.stopPropagation();
                doc.__slateNotesPhase9Navigation?.openInOtherPane?.(item.dataset.navigationOther);
            }));

            const notionPanel = treeBody.querySelector('.slate-notion-nav-panel');
            if (notionPanel) {
                notionPanel.querySelector('[data-notion-nav-toggle]')?.addEventListener('click', (event) => {
                    if (event.target.closest('[data-notion-nav-refresh]') || event.target.closest('[data-notion-bot-review]')) return;
                    notionNavState.expanded = !notionNavState.expanded;
                    expandedNodes['notion-workspace'] = notionNavState.expanded;
                    saveNavExpandedState(expandedNodes);
                    renderSourceRows();
                    if (notionNavState.expanded && !notionNavState.pages.length && !notionNavState.loading) {
                        loadNotionNavigator();
                        loadNotionDatabases();
                    }
                    if (notionNavState.expanded && !notionNavState.treeLoaded && !notionNavState.treeLoading) loadNotionTree();
                });
                notionPanel.querySelectorAll('[data-notion-bot-review]').forEach((button) => button.addEventListener('click', (event) => {
                    event.stopPropagation();
                    const win = doc.defaultView || window;
                    win.dispatchEvent(new CustomEvent('slate-notes:open-bot-center', {
                        detail: { tab: 'overview', botId: 'bot-notion-manager', documentSource: 'notion' }
                    }));
                }));
                notionPanel.querySelectorAll('[data-notion-nav-refresh]').forEach((button) => button.addEventListener('click', (event) => {
                    event.stopPropagation();
                    notionNavState.expanded = true;
                    Promise.all([checkSourceHealth(), loadNotionNavigator({ refresh: true }), loadNotionDatabases(), loadNotionTree({ force: true })]);
                }));
                notionPanel.querySelector('[data-notion-pages-toggle]')?.addEventListener('click', () => {
                    notionNavState.pagesExpanded = !notionNavState.pagesExpanded;
                    renderSourceRows();
                });
                notionPanel.querySelector('[data-notion-databases-toggle]')?.addEventListener('click', () => {
                    notionNavState.databasesExpanded = !notionNavState.databasesExpanded;
                    renderSourceRows();
                    if (notionNavState.databasesExpanded && !notionNavState.databases.length && !notionNavState.databasesLoading) loadNotionDatabases();
                });
                notionPanel.querySelectorAll('[data-notion-outline-index]').forEach((button) => button.addEventListener('click', () => { const pane = doc.__slateNotesPhase9?.getActivePane?.() === 'right' ? doc.getElementById('slate-phase9-right-pane') : doc.getElementById('reading-article-canvas'); const heading = pane?.querySelectorAll('h1,h2,h3')?.[Number(button.dataset.notionOutlineIndex)]; heading?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }));
                const notionSearch = notionPanel.querySelector('[data-notion-nav-search]');
                if (notionSearch) {
                    notionSearch.addEventListener('input', () => {
                        notionNavState.query = notionSearch.value.trim();
                        clearTimeout(notionNavState.searchTimer);
                        notionNavState.searchTimer = setTimeout(() => loadNotionNavigator({ query: notionNavState.query }), 250);
                    });
                }
                notionPanel.querySelector('[data-notion-nav-more]')?.addEventListener('click', () => loadNotionNavigator({ append: true }));
                notionPanel.querySelector('[data-notion-db-more]')?.addEventListener('click', () => loadNotionDatabases({ append: true }));
                notionPanel.querySelectorAll('[data-notion-nav-page]').forEach((button) => button.addEventListener('click', () => {
                    const page = notionNavState.pages.find((item) => item.id === button.dataset.notionNavPage);
                    if (page) openDocument(page, false);
                }));
                notionPanel.querySelectorAll('[data-notion-nav-database]').forEach((button) => button.addEventListener('click', () => {
                    const database = notionNavState.databases.find((item) => item.id === button.dataset.notionNavDatabase);
                    if (database) openNotionDatabase(database);
                }));
                bindNotionTree(notionPanel);
            }
            bindGroupsAndSelection();

            updateActiveItemHighlight();
        }

        async function openNotionDatabase(database) {
                    if (!database) return;
                    try {
                        const data = await SlateNotesSourceAdapters.notion.readDatabase(database.id);
                        const rows = (data.rows || []).map((row) => `<tr><td>${escapeHtml(row.title || row.name || row.id || '')}</td></tr>`).join('');
                        const databaseNote = { id: database.id, source: 'notion', title: database.title, url: database.url, content: `<h1>${escapeHtml(database.title)}</h1><p>Read-only Notion database view</p><table><tbody>${rows}</tbody></table>`, metadata: { provider: 'notion', databaseId: database.id, readCapability: true, writeCapability: false } };
                        openDocument(databaseNote, false);
                    } catch (error) {
                        notionNavState.error = error?.message || 'Notion database unavailable.';
                        renderSourceRows();
                    }
        }

        function openNotionTreeNode(id) {
            const hierarchy = buildSlateNotesNotionHierarchy(notionNavState.treeItems, notionNavState.discovered);
            const node = hierarchy.nodes[id];
            if (!node) return;
            if (node.kind === 'database') { openNotionDatabase({ id: node.id, title: node.title, url: node.url }); return; }
            const source = notionNavState.treeItems.find((item) => String(item.id) === id) || { id, title: node.title, url: node.url, parent: node.parent };
            const page = normalizeNotionItem(source, 'page');
            if (page) openDocument(page, false);
        }

        function toggleNotionTreeNode(id, force) {
            const open = typeof force === 'boolean' ? force : !notionTreeExpanded.has(id);
            if (open) notionTreeExpanded.add(id); else notionTreeExpanded.delete(id);
            saveNotionTreeExpanded();
            if (open && !String(id).startsWith(NOTION_UNPLACED_KEY) && !notionNavState.branchStatus[id]) loadNotionBranch(id);
            else renderSourceRows();
        }

        const DRAG_MIME = 'application/x-slate-notes';
        function docFromRow(row) {
            if (!row) return null;
            if (row.dataset.dragSource && row.dataset.dragId) return { source: row.dataset.dragSource, documentId: row.dataset.dragId, title: row.dataset.dragTitle || '' };
            return null;
        }
        function annotateDraggableRows() {
            // Local notes and navigation rows predate Phase 3: tag them so they
            // share drag and multi-select behaviour with Notion tree rows.
            treeBody.querySelectorAll('.slate-nav-item[data-id]').forEach((row) => {
                if (row.dataset.isLocal !== 'true') return;
                const note = localNotes.find((item) => String(item.id) === row.dataset.id);
                row.draggable = true; row.dataset.dragSource = 'local'; row.dataset.dragId = row.dataset.id; row.dataset.dragTitle = note?.title || row.textContent.trim();
            });
            treeBody.querySelectorAll('[data-navigation-identity]').forEach((row) => {
                const [source, ...rest] = String(row.dataset.navigationIdentity).split(':');
                const id = rest.join(':');
                if (!source || !id) return;
                row.draggable = true; row.dataset.dragSource = source; row.dataset.dragId = id; row.dataset.dragTitle = row.getAttribute('title') || row.textContent.trim();
            });
            treeBody.querySelectorAll('[data-drag-source][data-drag-id]').forEach((row) => {
                row.classList.toggle('is-multi-selected', navSelection.has(`${row.dataset.dragSource}:${row.dataset.dragId}`));
            });
        }
        function downloadGroupsExport() {
            const payload = SlateNotesCustomGroups.exportPayload(groupsRecord);
            const blob = new (doc.defaultView.Blob || Blob)([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = (doc.defaultView.URL || URL).createObjectURL(blob);
            const anchorEl = doc.createElement('a');
            anchorEl.href = url; anchorEl.download = `slate-notes-groups-${new Date().toISOString().slice(0, 10)}.json`;
            doc.body.appendChild(anchorEl); anchorEl.click(); anchorEl.remove();
            setTimeout(() => (doc.defaultView.URL || URL).revokeObjectURL(url), 1000);
        }
        function importGroupsFromFile() {
            const input = doc.createElement('input');
            input.type = 'file'; input.accept = 'application/json,.json';
            input.addEventListener('change', async () => {
                const file = input.files?.[0];
                if (!file) return;
                try {
                    const result = SlateNotesCustomGroups.importPayload(JSON.parse(await file.text()));
                    if (!result.record) { groupsNotice = 'Import rejected: not a Slate Notes groups export.'; renderTree(); return; }
                    const ok = await slateNotesDialogs(doc).confirm({ title: 'Replace your groups with the imported ones?', message: `Current: ${groupsRecord.groups.length} groups, ${groupsRecord.refs.length} references.\nImported: ${result.record.groups.length} groups, ${result.record.refs.length} references.\n\nOnly the organization is replaced. Pages are not affected.`, confirmLabel: 'Replace groups' });
                    if (!ok) return;
                    commitGroups(result.record, result.issues.length ? `Imported with ${result.issues.length} repaired issue(s).` : 'Groups imported.');
                } catch (error) { groupsNotice = `Import failed: ${error?.message || 'invalid file'}`; renderTree(); }
            });
            input.click();
        }
        function openNotesSettings() {
            const gear = doc.querySelector('[data-slate-notes-settings], button[aria-label="Settings"], button[title="Settings"], button[aria-label*="settings" i], button[title*="settings" i]');
            if (doc.__slatePhase5?.openCategory) doc.__slatePhase5.openCategory('navigator');
            else if (gear && !treeBody.contains(gear)) gear.click();
            else { groupsNotice = 'Settings control not found in this view.'; renderTree(); }
        }
        function startRename(groupId) { editingGroupId = groupId; renderTree(); }
        function finishRename(input, commit) {
            const groupId = input.dataset.groupRenameInput;
            if (editingGroupId !== groupId) return;
            editingGroupId = null;
            if (commit) groupAction((record) => SlateNotesCustomGroups.updateGroup(record, groupId, { name: input.value }));
            else renderTree();
        }
        async function deleteGroupWithConfirm(groupId) {
            const group = groupsRecord.groups.find((item) => item.id === groupId);
            if (!group) return;
            const refs = groupsRecord.refs.filter((ref) => ref.groupId === groupId).length;
            const subs = groupsRecord.groups.filter((item) => item.parentId === groupId).length;
            const ok = await slateNotesDialogs(doc).confirm({ title: `Delete group "${group.name}"?`, message: `${refs} reference(s) will be removed from this group. ${subs ? `${subs} subgroup(s) will move up one level. ` : ''}The pages themselves are not changed or deleted.`, confirmLabel: 'Delete group', tone: 'danger' });
            if (ok) groupAction((record) => SlateNotesCustomGroups.deleteGroup(record, groupId), `Deleted group "${group.name}".`);
        }
        function parseRefKey(key) { const [groupId, source, ...rest] = String(key).split('|'); return { groupId, source, documentId: rest.join('|') }; }

        function bindGroupsAndSelection() {
            annotateDraggableRows();
            const renameInput = treeBody.querySelector('[data-group-rename-input]');
            if (renameInput) { renameInput.focus(); renameInput.select(); }
            if (treeBody.dataset.phase3GroupsBound) return;
            treeBody.dataset.phase3GroupsBound = 'true';

            // Ctrl/Cmd-click toggles multi-selection before row open handlers run.
            treeBody.addEventListener('click', (event) => {
                if (!(event.ctrlKey || event.metaKey)) return;
                const row = event.target.closest('[data-drag-source][data-drag-id]');
                if (!row || event.target.closest('button')) return;
                event.preventDefault(); event.stopPropagation();
                const entry = docFromRow(row);
                const key = `${entry.source}:${entry.documentId}`;
                if (navSelection.has(key)) navSelection.delete(key); else navSelection.set(key, entry);
                renderTree();
            }, true);

            /* R5.5: Graphite Glass group editor popover — replaces the
             * prompt()-based icon/color selection. Refs only; never touches
             * source documents. */
            const GROUP_ICON_CHOICES = ['📁', '📂', '🗂️', '📚', '✍️', '🌍', '🧭', '🔎', '⭐', '🧩', '🗒️', '📎'];
            const GROUP_COLOR_CHOICES = ['', '#FF9038', '#E5484D', '#F5B942', '#46A758', '#3E9BD6', '#8E7CE6', '#E668B8', '#A1A1A6'];
            function closeGroupEditPopover() { doc.getElementById('slate-group-edit-popover')?.remove(); doc.removeEventListener('click', onPopoverOutside, true); }
            function onPopoverOutside(event) { const pop = doc.getElementById('slate-group-edit-popover'); if (pop && !pop.contains(event.target)) closeGroupEditPopover(); }
            function openGroupEditPopover(groupId, event) {
                closeGroupEditPopover();
                const group = groupsRecord.groups.find((item) => item.id === groupId);
                if (!group) return;
                const pop = doc.createElement('div');
                pop.id = 'slate-group-edit-popover';
                pop.setAttribute('role', 'dialog');
                pop.setAttribute('aria-label', 'Edit group ' + (group.name || ''));
                pop.innerHTML = `
                    <div class="slate-gep-row"><label class="slate-gep-label" for="slate-gep-name">Name</label>
                    <input type="text" id="slate-gep-name" maxlength="120" value="${escapeHtml(group.name || '')}" /></div>
                    <div class="slate-gep-row"><span class="slate-gep-label">Icon</span>
                    <div class="slate-gep-icons">${GROUP_ICON_CHOICES.map((ic) => `<button type="button" data-gep-icon="${ic}" class="${group.icon === ic ? 'is-on' : ''}" aria-label="Icon ${ic}">${ic}</button>`).join('')}</div></div>
                    <div class="slate-gep-row"><span class="slate-gep-label">Color</span>
                    <div class="slate-gep-colors">${GROUP_COLOR_CHOICES.map((c) => `<button type="button" data-gep-color="${c}" class="slate-gep-swatch ${group.color === c ? 'is-on' : ''}" style="background:${c || 'transparent'};${c ? '' : 'border-style:dashed;'}" aria-label="Color ${c || 'none'}"></button>`).join('')}</div></div>
                    <div class="slate-gep-actions"><button type="button" class="slate-gep-btn" data-gep-cancel>Cancel</button>
                    <button type="button" class="slate-gep-btn slate-gep-primary" data-gep-save>Save</button></div>`;
                doc.body.appendChild(pop);
                const rect = (event?.target?.getBoundingClientRect?.()) || doc.querySelector(`[data-group-id="${groupId}"]`)?.getBoundingClientRect();
                const pw = 236, ph = 264;
                const x = Math.max(6, Math.min((doc.defaultView.innerWidth || 800) - pw - 6, (rect?.left ?? 40)));
                const y = Math.max(6, Math.min((doc.defaultView.innerHeight || 600) - ph - 6, (rect?.bottom ?? 40) + 4));
                pop.style.left = x + 'px'; pop.style.top = y + 'px';
                let picked = { icon: group.icon || '', color: group.color || '' };
                pop.addEventListener('click', (e) => {
                    const iconBtn = e.target.closest('[data-gep-icon]');
                    if (iconBtn) { picked.icon = iconBtn.dataset.gepIcon; pop.querySelectorAll('[data-gep-icon]').forEach(b => b.classList.toggle('is-on', b === iconBtn)); return; }
                    const colorBtn = e.target.closest('[data-gep-color]');
                    if (colorBtn) { picked.color = colorBtn.dataset.gepColor; pop.querySelectorAll('[data-gep-color]').forEach(b => b.classList.toggle('is-on', b === colorBtn)); return; }
                    if (e.target.closest('[data-gep-cancel]')) { closeGroupEditPopover(); return; }
                    if (e.target.closest('[data-gep-save]')) {
                        const name = pop.querySelector('#slate-gep-name').value.trim();
                        groupAction((record) => {
                            let next = record;
                            const updates = {};
                            if (name && name !== group.name) updates.name = name;
                            if (picked.icon !== (group.icon || '')) updates.icon = picked.icon;
                            if (picked.color !== (group.color || '')) updates.color = picked.color;
                            if (Object.keys(updates).length) next = SlateNotesCustomGroups.updateGroup(next, groupId, updates);
                            return next;
                        }, 'Group updated.');
                        closeGroupEditPopover();
                    }
                });
                pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeGroupEditPopover(); } });
                setTimeout(() => doc.addEventListener('click', onPopoverOutside, true), 0);
                pop.querySelector('#slate-gep-name')?.focus();
            }

            treeBody.addEventListener('click', (event) => {
                const t = event.target;
                const pick = (attr) => t.closest(`[${attr}]`)?.getAttribute(attr);
                let value;
                if (t.closest('[data-group-rename-input]')) return;
                if ((value = pick('data-group-toggle')) != null) { if (groupsCollapsed.has(value)) groupsCollapsed.delete(value); else groupsCollapsed.add(value); saveGroupsCollapsed(); renderTree(); return; }
                if (t.closest('[data-group-new-root]')) { expandedNodes['section-groups'] = true; const r = SlateNotesCustomGroups.createGroup(groupsRecord, { name: 'New group' }); editingGroupId = r.group.id; commitGroups(r.record); return; }
                if ((value = pick('data-group-menu')) != null) { const r = t.closest('[data-group-menu]').getBoundingClientRect(); openGroupActionsMenu(value, r.left, r.bottom + 4); return; }
                if (t.closest('[data-group-header-menu]')) { const r = t.closest('[data-group-header-menu]').getBoundingClientRect(); openGroupHeaderMenu(r.left, r.bottom + 4); return; }
                if ((value = pick('data-group-new-sub')) != null) { groupsCollapsed.delete(value); saveGroupsCollapsed(); try { const r = SlateNotesCustomGroups.createGroup(groupsRecord, { name: 'New group', parentId: value }); editingGroupId = r.group.id; commitGroups(r.record); } catch (error) { groupsNotice = error.message; renderTree(); } return; }
                if ((value = pick('data-group-rename')) != null) { startRename(value); return; }
                if ((value = pick('data-group-pin')) != null) { const g = groupsRecord.groups.find((item) => item.id === value); groupAction((record) => SlateNotesCustomGroups.updateGroup(record, value, { pinned: !g?.pinned })); return; }
                if ((value = pick('data-group-delete')) != null) { deleteGroupWithConfirm(value); return; }
                if ((value = pick('data-group-add-selection')) != null) {
                    try { const r = SlateNotesCustomGroups.addRefs(groupsRecord, value, [...navSelection.values()]); navSelection.clear(); groupsCollapsed.delete(value); saveGroupsCollapsed(); commitGroups(r.record, `Added ${r.added}${r.duplicates ? `, ${r.duplicates} already in group` : ''}.`); }
                    catch (error) { groupsNotice = error.message; renderTree(); }
                    return;
                }
                if (t.closest('[data-group-clear-selection]')) { navSelection.clear(); renderTree(); return; }
                if (t.closest('[data-group-collapse-all]')) { groupsRecord.groups.forEach((g) => groupsCollapsed.add(g.id)); saveGroupsCollapsed(); renderTree(); return; }
                if (t.closest('[data-group-expand-all]')) { groupsRecord.groups.forEach((g) => groupsCollapsed.delete(g.id)); saveGroupsCollapsed(); renderTree(); return; }
                if ((value = pick('data-group-icon') || pick('data-group-color')) != null) { openGroupEditPopover(value, event); return; }
                if ((value = pick('data-group-ref-remove')) != null) { const ref = parseRefKey(value); groupAction((record) => SlateNotesCustomGroups.removeRef(record, ref.groupId, ref.source, ref.documentId)); return; }
                if (t.closest('[data-group-export]')) { downloadGroupsExport(); return; }
                if (t.closest('[data-group-import]')) { importGroupsFromFile(); return; }
                if (t.closest('[data-nav-open-settings]')) { openNotesSettings(); return; }
                const refRow = t.closest('[data-group-ref]');
                if (refRow) { const ref = parseRefKey(refRow.dataset.groupRef); if (!refRow.classList.contains('is-unavailable')) openGroupRef(ref); return; }
                const groupRow = t.closest('[data-group-id]');
                if (groupRow && !t.closest('button')) { const id = groupRow.dataset.groupId; if (groupsCollapsed.has(id)) groupsCollapsed.delete(id); else groupsCollapsed.add(id); saveGroupsCollapsed(); renderTree(); }
            });

            /* R4.4: group context menu — rename, icon, color, subgroup,
             * pin, delete. Right-click only; the row click still toggles. */
            /* R7 final corrections: one shared menu builder backs the row
             * overflow (⋯) button, the header overflow button and the
             * right-click context menu. */
            function openGroupActionsMenu(groupId, x, y) {
                const group = groupsRecord.groups.find((item) => item.id === groupId);
                if (!group) return;
                hideContextMenu();
                const menu = doc.createElement('div');
                menu.id = 'slate-nav-active-context-menu';
                menu.className = 'slate-nav-context-menu';
                menu.style.left = String(Math.min(x, doc.defaultView.innerWidth - 190)) + 'px';
                menu.style.top = String(Math.min(y, doc.defaultView.innerHeight - 240)) + 'px';
                menu.innerHTML = `
                    <div class="slate-nav-menu-item" data-gctx="rename">Rename</div>
                    <div class="slate-nav-menu-item" data-gctx="icon">Change icon…</div>
                    <div class="slate-nav-menu-item" data-gctx="color">Change color…</div>
                    <div class="slate-nav-menu-item" data-gctx="subgroup">New subgroup</div>
                    <div class="slate-nav-menu-item" data-gctx="pin">${group.pinned ? 'Unpin' : 'Pin to top'}</div>
                    <div class="slate-nav-menu-item" data-gctx="run-bot">Organize with Bot…</div>
                    <div class="slate-nav-menu-divider"></div>
                    <div class="slate-nav-menu-item danger" data-gctx="delete">Delete group</div>
                `;
                menu.addEventListener('click', (e) => {
                    const item = e.target.closest('[data-gctx]');
                    if (!item) return;
                    const action = item.dataset.gctx;
                    hideContextMenu();
                    if (action === 'rename') startRename(groupId);
                    else if (action === 'icon' || action === 'color') openGroupEditPopover(groupId, { target: doc.querySelector(`[data-group-id="${groupId}"]`) });
                    else if (action === 'subgroup') { groupsCollapsed.delete(groupId); saveGroupsCollapsed(); try { const r = SlateNotesCustomGroups.createGroup(groupsRecord, { name: 'New subgroup', parentId: groupId }); editingGroupId = r.group.id; commitGroups(r.record, 'Subgroup created.'); } catch (error) { groupsNotice = error.message; renderTree(); } }
                    else if (action === 'pin') groupAction((record) => SlateNotesCustomGroups.updateGroup(record, groupId, { pinned: !group.pinned }));
                    else if (action === 'run-bot') {
                        const win = doc.defaultView || window;
                        win.dispatchEvent(new CustomEvent('slate-notes:open-bot-center', {
                            detail: { tab: 'workflows', botId: 'bot-data-organizer', documentTitle: `Group: ${group.name}`, documentSource: 'local' }
                        }));
                    }
                    else if (action === 'delete') deleteGroupWithConfirm(groupId);
                });
                doc.body.appendChild(menu);
                setTimeout(() => { const close = (ev) => { if (!menu.contains(ev.target)) { hideContextMenu(); doc.removeEventListener('click', close); } }; doc.addEventListener('click', close); }, 10);
            }

            function openGroupHeaderMenu(x, y) {
                hideContextMenu();
                const menu = doc.createElement('div');
                menu.id = 'slate-nav-active-context-menu';
                menu.className = 'slate-nav-context-menu';
                menu.style.left = String(Math.min(x, doc.defaultView.innerWidth - 190)) + 'px';
                menu.style.top = String(Math.min(y, doc.defaultView.innerHeight - 240)) + 'px';
                menu.innerHTML = [
                    '<div class="slate-nav-menu-item" data-gctx="run-bot">Organize with Bot…</div>',
                    '<div class="slate-nav-menu-divider"></div>',
                    '<div class="slate-nav-menu-item" data-gctx="export">Export groups (JSON)</div>',
                    '<div class="slate-nav-menu-item" data-gctx="import">Import groups…</div>',
                    '<div class="slate-nav-menu-item" data-gctx="expand-all">Expand all</div>',
                    '<div class="slate-nav-menu-item" data-gctx="collapse-all">Collapse all</div>'
                ].join('');
                menu.addEventListener('click', (e) => {
                    const item = e.target.closest('[data-gctx]');
                    if (!item) return;
                    const action = item.dataset.gctx;
                    hideContextMenu();
                    if (action === 'run-bot') {
                        const win = doc.defaultView || window;
                        win.dispatchEvent(new CustomEvent('slate-notes:open-bot-center', {
                            detail: { tab: 'workflows', botId: 'bot-data-organizer', documentTitle: 'Custom Groups', documentSource: 'local' }
                        }));
                    }
                    else if (action === 'export') downloadGroupsExport();
                    else if (action === 'import') importGroupsFromFile();
                    else if (action === 'expand-all') { groupsRecord.groups.forEach((g) => groupsCollapsed.delete(g.id)); saveGroupsCollapsed(); renderTree(); }
                    else if (action === 'collapse-all') { groupsRecord.groups.forEach((g) => groupsCollapsed.add(g.id)); saveGroupsCollapsed(); renderTree(); }
                });
                doc.body.appendChild(menu);
                setTimeout(() => { const close = (ev) => { if (!menu.contains(ev.target)) { hideContextMenu(); doc.removeEventListener('click', close); } }; doc.addEventListener('click', close); }, 10);
            }

            treeBody.addEventListener('contextmenu', (event) => {
                const groupRow = event.target.closest?.('[data-group-id]');
                if (!groupRow || event.target.closest('button,input')) return;
                event.preventDefault();
                openGroupActionsMenu(groupRow.dataset.groupId, event.clientX, event.clientY);
            });

            treeBody.addEventListener('dblclick', (event) => {
                const groupRow = event.target.closest('[data-group-id]');
                if (groupRow && !event.target.closest('button')) startRename(groupRow.dataset.groupId);
            });

            treeBody.addEventListener('keydown', (event) => {
                const input = event.target.closest?.('[data-group-rename-input]');
                if (input) {
                    if (event.key === 'Enter') { event.preventDefault(); finishRename(input, true); }
                    else if (event.key === 'Escape') { event.preventDefault(); finishRename(input, false); }
                    return;
                }
                const groupRow = event.target.closest?.('[data-group-id]');
                if (groupRow && event.target === groupRow) {
                    const id = groupRow.dataset.groupId;
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (groupsCollapsed.has(id)) groupsCollapsed.delete(id); else groupsCollapsed.add(id); saveGroupsCollapsed(); renderTree(); }
                    else if (event.key === 'F2') { event.preventDefault(); startRename(id); }
                    else if (event.key === 'Delete') { event.preventDefault(); deleteGroupWithConfirm(id); }
                    return;
                }
                const refRow = event.target.closest?.('[data-group-ref]');
                if (refRow && event.target === refRow) {
                    const ref = parseRefKey(refRow.dataset.groupRef);
                    if (event.key === 'Enter') { event.preventDefault(); if (!refRow.classList.contains('is-unavailable')) openGroupRef(ref); }
                    else if (event.key === 'Delete') { event.preventDefault(); groupAction((record) => SlateNotesCustomGroups.removeRef(record, ref.groupId, ref.source, ref.documentId)); }
                }
            });
            treeBody.addEventListener('focusout', (event) => {
                const input = event.target.closest?.('[data-group-rename-input]');
                if (input) finishRename(input, true);
            });

            treeBody.addEventListener('dragstart', (event) => {
                const groupRow = event.target.closest?.('[data-group-id]');
                if (groupRow && !event.target.closest('[data-group-ref]')) {
                    event.dataTransfer.setData(DRAG_MIME, JSON.stringify({ kind: 'group', groupId: groupRow.dataset.groupId }));
                    event.dataTransfer.effectAllowed = 'move';
                    return;
                }
                const row = event.target.closest?.('[data-drag-source][data-drag-id]');
                const entry = docFromRow(row);
                if (!entry) return;
                const key = `${entry.source}:${entry.documentId}`;
                const docs = navSelection.has(key) ? [...navSelection.values()] : [entry];
                const fromRef = row.dataset.groupRef ? parseRefKey(row.dataset.groupRef) : null;
                event.dataTransfer.setData(DRAG_MIME, JSON.stringify({ kind: 'docs', docs, fromGroup: fromRef ? fromRef.groupId : null }));
                event.dataTransfer.setData('text/plain', docs.map((item) => item.title || item.documentId).join('\n'));
                event.dataTransfer.effectAllowed = 'copyMove';
            });
            const dropTargetFor = (event) => event.target.closest?.('[data-drop-group]') || event.target.closest?.('[data-drop-group-root] > .slate-nav-section-header');
            /* R4.4: edge zones on group rows — top edge = place before,
             * bottom edge = place after (sibling reorder), middle = move into
             * (reparent). The groups header stays a drop-to-root target. */
            const dropZone = (target, event) => {
                if (!target || !target.hasAttribute?.('data-drop-group')) return { target, zone: 'into' };
                const rect = target.getBoundingClientRect();
                const y = event.clientY - rect.top;
                if (rect.height > 0 && y < rect.height * 0.28) return { target, zone: 'before' };
                if (rect.height > 0 && y > rect.height * 0.72) return { target, zone: 'after' };
                return { target, zone: 'into' };
            };
            const clearDropMarks = () => treeBody.querySelectorAll('.is-drop-target,.is-drop-above,.is-drop-below').forEach((el) => el.classList.remove('is-drop-target', 'is-drop-above', 'is-drop-below'));
            treeBody.addEventListener('dragover', (event) => {
                if (!event.dataTransfer?.types?.includes(DRAG_MIME)) return;
                const hit = dropZone(dropTargetFor(event), event);
                if (!hit.target) return;
                event.preventDefault();
                clearDropMarks();
                if (hit.zone === 'before') hit.target.classList.add('is-drop-above');
                else if (hit.zone === 'after') hit.target.classList.add('is-drop-below');
                else hit.target.classList.add('is-drop-target');
            });
            treeBody.addEventListener('dragleave', (event) => {
                const target = dropTargetFor(event);
                if (target && !target.contains(event.relatedTarget)) target.classList.remove('is-drop-target', 'is-drop-above', 'is-drop-below');
            });
            treeBody.addEventListener('dragend', () => clearDropMarks());
            treeBody.addEventListener('drop', (event) => {
                const hit = dropZone(dropTargetFor(event), event);
                const target = hit.target;
                clearDropMarks();
                if (!target) return;
                let payload = null;
                try { payload = JSON.parse(event.dataTransfer.getData(DRAG_MIME) || 'null'); } catch (_) {}
                if (!payload) return;
                event.preventDefault();
                const groupId = hit.zone === 'into' ? (target.dataset.dropGroup || null) : null;
                if (payload.kind === 'group') {
                    if (payload.groupId === groupId) return;
                    try {
                        if (hit.zone === 'into') {
                            groupAction((record) => SlateNotesCustomGroups.reparentGroup(record, payload.groupId, groupId), groupId ? 'Group moved.' : 'Group moved to top level.');
                        } else {
                            const targetId = target.dataset.dropGroup || null;
                            /* R4.4: sibling placement — reparent next to the
                             * target, then order before it (or before the
                             * target's next sibling for 'after'). */
                            groupAction((record) => SlateNotesCustomGroups.reparentGroup(record, payload.groupId, record.groups.find((item) => item.id === targetId)?.parentId || null), 'Group moved.');
                            const nextSibling = (() => {
                                const siblings = SlateNotesCustomGroups.childrenOf(groupsRecord, groupsRecord.groups.find((item) => item.id === targetId)?.parentId || null);
                                const idx = siblings.findIndex((item) => item.id === targetId);
                                return idx >= 0 && siblings[idx + 1] ? siblings[idx + 1].id : null;
                            })();
                            groupAction((record) => SlateNotesCustomGroups.reorderGroup(record, payload.groupId, hit.zone === 'before' ? targetId : nextSibling), 'Group reordered.');
                        }
                    } catch (error) { groupsNotice = error.message; renderTree(); }
                    return;
                }
                if (payload.kind === 'docs' && groupId) {
                    try {
                        let r = SlateNotesCustomGroups.addRefs(groupsRecord, groupId, payload.docs || []);
                        let next = r.record;
                        // Dragging a reference out of another group moves it; hold Ctrl/Cmd to copy.
                        if (payload.fromGroup && payload.fromGroup !== groupId && !(event.ctrlKey || event.metaKey)) {
                            (payload.docs || []).forEach((item) => { next = SlateNotesCustomGroups.removeRef(next, payload.fromGroup, item.source, item.documentId); });
                        }
                        navSelection.clear();
                        groupsCollapsed.delete(groupId); saveGroupsCollapsed();
                        commitGroups(next, `Added ${r.added}${r.duplicates ? `, ${r.duplicates} already in group` : ''}.`);
                    } catch (error) { groupsNotice = error.message; renderTree(); }
                }
            });
        }

        function bindNotionTree(panel) {
            const tree = panel.querySelector('.slate-notion-tree');
            if (!tree) return;
            const rows = () => [...tree.querySelectorAll('[data-notion-tree-node]')];
            const focusRow = (row) => { if (!row) return; rows().forEach((item) => item.setAttribute('tabindex', '-1')); row.setAttribute('tabindex', '0'); row.focus(); };
            const current = rows().find((row) => row.classList.contains('is-active-doc')) || rows()[0];
            if (current) current.setAttribute('tabindex', '0');
            tree.addEventListener('click', (event) => {
                const retry = event.target.closest('[data-notion-tree-retry]');
                if (retry) { loadNotionBranch(retry.dataset.notionTreeRetry); return; }
                const more = event.target.closest('[data-notion-tree-more]');
                if (more) { loadNotionBranch(more.dataset.notionTreeMore, { append: true }); return; }
                const toggle = event.target.closest('[data-notion-tree-toggle]');
                if (toggle) { event.stopPropagation(); if (!toggle.disabled) toggleNotionTreeNode(toggle.dataset.notionTreeToggle); return; }
                const row = event.target.closest('[data-notion-tree-node]');
                if (!row) return;
                const id = row.dataset.notionTreeNode;
                if (String(id).startsWith(NOTION_UNPLACED_KEY)) { toggleNotionTreeNode(id); return; }
                if (event.ctrlKey || event.metaKey || event.shiftKey) return; // multi-select handled by the navigator
                openNotionTreeNode(id);
            });
            tree.addEventListener('keydown', (event) => {
                const row = event.target.closest('[data-notion-tree-node]');
                if (!row) return;
                const list = rows();
                const index = list.indexOf(row);
                const id = row.dataset.notionTreeNode;
                const expanded = row.getAttribute('aria-expanded') === 'true';
                const expandable = row.hasAttribute('aria-expanded');
                if (event.key === 'ArrowDown') { event.preventDefault(); focusRow(list[index + 1]); }
                else if (event.key === 'ArrowUp') { event.preventDefault(); focusRow(list[index - 1]); }
                else if (event.key === 'Home') { event.preventDefault(); focusRow(list[0]); }
                else if (event.key === 'End') { event.preventDefault(); focusRow(list[list.length - 1]); }
                else if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    if (expandable && !expanded) { toggleNotionTreeNode(id, true); setTimeout(() => focusRow(tree.querySelector(`[data-notion-tree-node="${CSS.escape(id)}"]`) || panel.ownerDocument.querySelector(`.slate-notion-tree [data-notion-tree-node="${CSS.escape(id)}"]`)), 0); }
                    else if (expanded) focusRow(list[index + 1]);
                } else if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    if (expanded) { toggleNotionTreeNode(id, false); setTimeout(() => focusRow(panel.ownerDocument.querySelector(`.slate-notion-tree [data-notion-tree-node="${CSS.escape(id)}"]`)), 0); }
                    else {
                        const level = Number(row.getAttribute('aria-level') || 1);
                        for (let i = index - 1; i >= 0; i -= 1) if (Number(list[i].getAttribute('aria-level') || 1) < level) { focusRow(list[i]); break; }
                    }
                } else if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    if (String(id).startsWith(NOTION_UNPLACED_KEY)) toggleNotionTreeNode(id); else openNotionTreeNode(id);
                }
            });
        }

        function renderStoryNoteItem(n) {
            const isLocal = n.source === 'local' || !n.source;
            const isStory = n.workspace === STORY_WORKSPACE_NAME || (n.type && n.type !== 'general-note');
            const statusBadge = isStory && n.status ? `<span class="story-status-pill status-${n.status.toLowerCase()}">${n.status}</span>` : '';
            const typeIconKey = n.pinned ? 'pin' : (n.favorite ? 'star' : (n.type === 'story' ? 'story' : n.type === 'chapter' ? 'chapter' : n.type === 'scene' ? 'scene' : n.type === 'character' ? 'character' : n.type === 'location' ? 'location' : n.type === 'worldbuilding' ? 'world' : n.type === 'timeline-event' ? 'timeline' : n.type === 'theme' ? 'theme' : n.type === 'research' ? 'research' : 'note'));

            return `
                <div class="slate-nav-item note-item ${n.id === activeDocId ? 'is-active-doc is-selected' : ''}" data-id="${n.id}" data-is-local="${isLocal}" title="${escapeHtml(n.title)}${n.type ? ` (${escapeHtml(n.type)})` : ''}">
                    <span class="slate-nav-icon">${snNavIcon(typeIconKey)}</span>
                    <span class="truncate" style="flex:1;">${escapeHtml(n.title)}</span>
                    ${statusBadge}
                    <span class="slate-nav-dirty-dot" data-dirty-id="${n.id}" style="display:none;"></span>
                </div>
            `;
        }

        function showContextMenu(x, y, docId, isLocal, note) {
            hideContextMenu();
            const menu = doc.createElement('div');
            menu.id = 'slate-nav-active-context-menu';
            menu.className = 'slate-nav-context-menu';
            menu.style.left = `${Math.min(x, doc.defaultView.innerWidth - 180)}px`;
            menu.style.top = `${Math.min(y, doc.defaultView.innerHeight - 200)}px`;

            menu.innerHTML = `
                <div class="slate-nav-menu-item" data-menu="open"> Open Note</div>
                <div class="slate-nav-menu-item" data-menu="edit"> Edit Note</div>
                <div class="slate-nav-menu-divider"></div>
                <div class="slate-nav-menu-item" data-menu="favorite"> Toggle Favorite</div>
                <div class="slate-nav-menu-item" data-menu="pin"> Toggle Pin</div>
                <div class="slate-nav-menu-item" data-menu="duplicate"> Duplicate Note</div>
                <div class="slate-nav-menu-item" data-menu="run-bot"> Run Bot…</div>
                <div class="slate-nav-menu-divider"></div>
                <div class="slate-nav-menu-item" data-menu="rename"> Rename Note</div>
                <div class="slate-nav-menu-item danger" data-menu="trash"> Move to Trash</div>
            `;

            menu.addEventListener('click', (e) => {
                const item = e.target.closest('[data-menu]');
                if (!item) return;
                const action = item.dataset.menu;
                hideContextMenu();

                if (action === 'open') {
                    const target = localNotes.find(n => n.id === docId) || getPresetItems().find(n => n.id === docId);
                    if (target) openDocument(target, false);
                } else if (action === 'edit') {
                    const target = localNotes.find(n => n.id === docId);
                    if (target) openDocument(target, true);
                } else if (action === 'favorite') {
                    toggleFavoriteNote(docId);
                } else if (action === 'pin') {
                    togglePinNote(docId);
                } else if (action === 'duplicate') {
                    duplicateLocalNote(docId);
                } else if (action === 'run-bot') {
                    const target = localNotes.find(n => n.id === docId) || getPresetItems().find(n => n.id === docId) || note;
                    const win = doc.defaultView || window;
                    const suggestedBotId = target?.source === 'notion'
                        ? 'bot-notion-manager'
                        : (target?.workspace === STORY_WORKSPACE_NAME ? 'bot-story-assistant' : 'bot-document-editor');
                    win.dispatchEvent(new CustomEvent('slate-notes:open-bot-center', {
                        detail: {
                            tab: 'overview',
                            botId: suggestedBotId,
                            documentId: docId,
                            documentTitle: target?.title || 'Note',
                            documentSource: isLocal ? 'local' : (target?.source || 'notion'),
                            documentContent: target?.content || target?.markdown || '',
                            workspace: target?.workspace || currentWorkspace,
                        }
                    }));
                } else if (action === 'rename') {
                    promptRenameNote(docId);
                } else if (action === 'trash') {
                    trashLocalNote(docId);
                }
            });

            doc.body.appendChild(menu);
            setTimeout(() => {
                const closeHandler = (ev) => {
                    if (!menu.contains(ev.target)) {
                        hideContextMenu();
                        doc.removeEventListener('click', closeHandler);
                    }
                };
                doc.addEventListener('click', closeHandler);
            }, 10);
        }

        function hideContextMenu() {
            const existing = doc.getElementById('slate-nav-active-context-menu');
            if (existing) existing.remove();
        }

        function toggleFavoriteNote(id) {
            const note = localNotes.find(n => n.id === id);
            if (note) {
                note.favorite = !note.favorite;
                note.updatedAt = new Date().toISOString();
                saveStoredLocalNotes(localNotes);
                renderTree();
            }
        }

        function togglePinNote(id) {
            const note = localNotes.find(n => n.id === id);
            if (note) {
                note.pinned = !note.pinned;
                note.updatedAt = new Date().toISOString();
                saveStoredLocalNotes(localNotes);
                renderTree();
            }
        }

        function duplicateLocalNote(id) {
            const note = localNotes.find(n => n.id === id);
            if (note) {
                const clone = {
                    ...note,
                    id: `local-note-${Date.now()}`,
                    title: `Copy of ${note.title}`,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                };
                localNotes.unshift(clone);
                saveStoredLocalNotes(localNotes);
                renderTree();
                openDocument(clone);
            }
        }

        function trashLocalNote(id) {
            const note = localNotes.find(n => n.id === id);
            if (note) {
                note.trashed = true;
                note.updatedAt = new Date().toISOString();
                saveStoredLocalNotes(localNotes);
                renderTree();
            }
        }

        async function promptRenameNote(id) {
            const note = localNotes.find(n => n.id === id);
            if (!note) return;
            const newTitle = await slateNotesDialogs(doc).prompt({ title: 'Rename note', inputLabel: 'Title', defaultValue: note.title, confirmLabel: 'Rename' });
            if (newTitle && newTitle.trim()) {
                note.title = newTitle.trim();
                note.updatedAt = new Date().toISOString();
                saveStoredLocalNotes(localNotes);
                const h1 = doc.querySelector('#reading-article-canvas h1, article h1');
                if (h1 && activeDocId === id) h1.textContent = note.title;
                renderTree();
                doc.__slateNotesInspector?.refresh?.();
            }
        }

        checkSourceHealth();
        renderTree();
        // Prime live metadata once per navigator instance. Results remain
        // document-scoped so sidebar replacement can reuse them without
        // creating a second provider or backend runtime.
        if (!notionNavState.pages.length && !notionNavState.loading) loadNotionNavigator();
        if (!notionNavState.databases.length && !notionNavState.databasesLoading) loadNotionDatabases();

        const applyNavigatorPrefs = () => {
            let prefStyle = doc.getElementById('slate-notes-navigator-prefs-style');
            if (!prefStyle) { prefStyle = doc.createElement('style'); prefStyle.id = 'slate-notes-navigator-prefs-style'; placeSlateNotesStyle(doc, prefStyle); }
            const css = SlateNotesSettingsPrefs.navigatorCss(SlateNotesSettingsPrefs.navigatorPrefs(localStorage));
            if (prefStyle.textContent !== css) prefStyle.textContent = css;
        };
        applyNavigatorPrefs();
        return {
            applyPrefs: applyNavigatorPrefs,
            refreshNotionTree: () => loadNotionTree({ force: true }),
            collapseNotionTree: () => { notionTreeExpanded.clear(); saveNotionTreeExpanded(); renderSourceRows(); },
            exportGroups: () => downloadGroupsExport(),
            importGroups: () => importGroupsFromFile(),
            renderTree,
            createNewLocalNote,
            createNewStoryNote,
            openDocument,
            openStoryCanvasView,
            isStoryVaultActive,
            setDirty: (docId, isDirty) => {
                const dot = treeBody.querySelector(`[data-dirty-id="${docId}"]`);
                if (dot) dot.style.display = isDirty ? 'inline-block' : 'none';
            },
            getLocalNotes: () => localNotes,
            getActiveDocId: () => activeDocId,
            getActiveDocSource: () => activeDocSource,
            getSourceStatuses: () => sourceStatuses
        };
    }

    /**
     * =========================================================================
     * PHASE 6: SLATE NOTES CONTEXTUAL INSPECTOR WITH STORY VAULT ENGINE
     * =========================================================================
     */
    function setupInspector(doc, bridgeApi, navigatorCtrl) {
        const rightSidebar = doc.getElementById('right-sidebar');
        if (!rightSidebar) return null;

        function getInspectorSectionsState() {
            try {
                return JSON.parse(localStorage.getItem('slate_inspector_sections_v1') || '{}');
            } catch (e) {
                return {};
            }
        }
        function saveInspectorSectionsState(st) {
            try {
                localStorage.setItem('slate_inspector_sections_v1', JSON.stringify(st));
            } catch (e) {}
        }
        let sectionStates = getInspectorSectionsState();

        const oldTabsBar = rightSidebar.querySelector('#sidebar-tabs-bar');
        const oldControlsBoard = rightSidebar.querySelector('#reader-controls-board');
        if (oldTabsBar) oldTabsBar.style.display = 'none';
        if (oldControlsBoard) oldControlsBoard.style.display = 'none';

        let inspectorContainer = rightSidebar.querySelector('.slate-notes-inspector');
        if (!inspectorContainer) {
            inspectorContainer = doc.createElement('div');
            inspectorContainer.className = 'slate-notes-inspector';
            rightSidebar.appendChild(inspectorContainer);
        }

        let aiSessionRegistry = new Map();
        /* R5.3: the surface belonging to the active identity's pane. The
         * outline previously read resolveSlateNotesEditorTarget(doc), which
         * always resolves the left pane, so split view showed Properties
         * from the active pane and Outline from pane A. */
        let activePaneSurface = null;
        let excludedContextIds = new Set();
        let manualContextNotes = [];
        let aiProviderStatus = { ok: true, status: 'ready', displayName: 'Slate Local AI', model: 'gpt-oss:20b' };

        async function checkProviderStatus() {
            try {
                const res = await fetch('/api/ai/status');
                if (res.ok) {
                    const data = await res.json();
                    aiProviderStatus = {
                        ok: !!data.ok,
                        status: data.status || 'ready',
                        displayName: data.displayName || 'Slate Local AI',
                        model: data.model || 'gpt-oss:20b',
                        error: data.lastError || data.error
                    };
                } else {
                    aiProviderStatus = { ok: false, status: 'offline', displayName: 'Ollama / Local AI', model: 'Unavailable', error: 'HTTP error' };
                }
            } catch (e) {
                aiProviderStatus = { ok: false, status: 'offline', displayName: 'Ollama / Local AI', model: 'Unavailable', error: e.message };
            }
            updateAiStatusBadge();
        }

        /* R5.4: conversations persist per document across window reopen. */
        const AI_CHAT_STORE_KEY = 'slate_notes_ai_chats_v1';
        function persistAiSessions() {
            if (doc.__slateNotesResetting) return; /* R7.6: Settings is resetting Notes data */
            try {
                let out = {};
                try { out = JSON.parse(doc.defaultView.localStorage.getItem(AI_CHAT_STORE_KEY) || '{}') || {}; } catch (_) { out = {}; }
                aiSessionRegistry.forEach((session, id) => {
                    if (!session.messages?.length) return;
                    out[id] = session.messages.slice(-50).map(m => ({ role: m.role, content: m.content, timestamp: m.timestamp }));
                });
                doc.defaultView.localStorage.setItem(AI_CHAT_STORE_KEY, JSON.stringify(out));
            } catch (_) {}
        }

        /* W1.7: a conversation belongs to one pane and one canonical document
         * ("A|local:123", "B|notion:abc"), so the same document in both split
         * panes keeps two independent chats and a reply that finishes after
         * the user switched documents stays in the chat that asked for it.
         * Histories saved by R5.4 under the bare document id seed a pane's
         * conversation the first time it is opened. */
        function aiConversationKey(noteData) {
            if (!noteData || noteData.id == null || noteData.id === '') return null;
            const pane = noteData.pane === 'right' ? 'B' : 'A';
            const source = noteData.isLocal ? 'local' : (noteData.source || 'external');
            return `${pane}|${source}:${noteData.id}`;
        }
        let visibleAiConversationKey = null;
        const isVisibleAiSession = (session) => !!session && session.conversationKey === visibleAiConversationKey;
        function getOrCreateAiSession(noteData) {
            const key = typeof noteData === 'string' ? `A|local:${noteData}` : aiConversationKey(noteData);
            if (!key) return null;
            const docId = typeof noteData === 'string' ? noteData : String(noteData.id);
            if (!aiSessionRegistry.has(key)) {
                let restored = [];
                try {
                    const all = JSON.parse(doc.defaultView.localStorage.getItem(AI_CHAT_STORE_KEY) || '{}');
                    if (Array.isArray(all[key])) restored = all[key];
                    else if (Array.isArray(all[docId])) restored = all[docId].slice();
                } catch (_) {}
                aiSessionRegistry.set(key, {
                    sessionId: `notes-ai:${key}:${Date.now()}`,
                    conversationKey: key,
                    docId,
                    messages: restored,
                    isGenerating: false,
                    abortController: null,
                    activeProposal: null,
                    lastTrace: null
                });
            }
            return aiSessionRegistry.get(key);
        }

        function estimateTokens(text) {
            if (!text) return 0;
            return Math.ceil(text.length / 4);
        }

        function toggleSection(sectionId, forceState) {
            const isCurrentlyExpanded = !!sectionStates[sectionId];
            const newState = typeof forceState === 'boolean' ? forceState : !isCurrentlyExpanded;
            sectionStates[sectionId] = newState;
            saveInspectorSectionsState(sectionStates);
            const secEl = inspectorContainer.querySelector(`#${sectionId}`);
            if (secEl) secEl.classList.toggle('is-expanded', newState);
        }

        function getActiveNoteData() {
            const localNotesAll = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            // Canonical path: the Phase 9 controller's {pane, source, documentId}.
            const identity = bridgeApi?.phase9GetActiveIdentity?.() || null;
            if (identity) {
                const surface = identity.pane === 'right'
                    ? doc.getElementById('slate-phase9-right-pane')
                    : resolveSlateNotesEditorTarget(doc);
                activePaneSurface = surface;
                const surfaceMatches = surface && (!surface.dataset?.documentId || String(surface.dataset.documentId) === String(identity.documentId)) && surface.dataset?.slateLoading !== 'true';
                const resolved = resolveSlateNotesInspectorDocument({
                    identity,
                    localNotes: localNotesAll,
                    sessions: externalSessions,
                    surfaceContent: surfaceMatches ? serializeSlateNotesSurface(surface) : null,
                    draftContent: identity.source === 'local' ? localStorage.getItem(`${DRAFT_KEY_PREFIX}:local:${identity.documentId}`) : null,
                });
                // A restored session is derived on every refresh (not stored),
                // so its LOADING / RESTORED_CACHE / LOAD_ERROR state tracks the
                // pane instead of freezing in externalSessions.
                if (resolved) return resolved;
            }

            // Legacy fallback (controller not mounted yet).
            const activeId = bridgeApi?.phase9GetActiveDocId?.() || (navigatorCtrl?.getActiveDocId ? navigatorCtrl.getActiveDocId() : null);
            if (!activeId) { activePaneSurface = null; return null; }
            activePaneSurface = resolveSlateNotesEditorTarget(doc);

            const localNotes = localNotesAll;
            const found = localNotes.find(n => n.id === activeId);
            if (found) {
                const surface = resolveSlateNotesEditorTarget(doc);
                const draftKey = `${DRAFT_KEY_PREFIX}:local:${found.id}`;
                const content = serializeSlateNotesSurface(surface) || localStorage.getItem(draftKey) || found.content || '';
                return { ...found, content, isLocal: true };
            }

            if (externalSessions.has(activeId)) {
                const session = externalSessions.get(activeId);
                const surface = resolveSlateNotesEditorTarget(doc);
                const content = serializeSlateNotesSurface(surface) || session.workingContent || session.originalContent || '';
                return {
                    id: session.externalId,
                    title: session.title || 'External Document',
                    source: session.source,
                    workspace: `External (${session.source})`,
                    folder: '',
                    tags: [`#${session.source}`, '#external'],
                    type: 'external',
                    content,
                    isLocal: false,
                    externalSession: session,
                    metadata: session.metadata
                };
            }
            return null;
        }

        async function historyRequest(path, options = {}) {
            return requestSlateNotesHistory(path, options);
        }

        async function renderHistory(noteData, epoch) {
            const list = inspectorContainer.querySelector('#slate-history-list');
            if (!list || !noteData) return;
            const isStale = () => (typeof epoch === 'number' && epoch !== renderEpoch) || !inspectorContainer.contains(list);
            try {
                const query = new URLSearchParams({ source: noteData.source || 'local', documentId: noteData.id });
                const payload = await historyRequest(`/api/slate-notes/history?${query}`);
                if (isStale()) return;
                const snapshots = payload.snapshots || [];
                const filter = inspectorContainer.querySelector('#slate-history-filter')?.value || 'ALL';
                const visible = filter === 'ALL' ? snapshots : snapshots.filter(snapshot => snapshot.reason === filter);
                list.innerHTML = visible.length ? visible.map(snapshot => `<div class="slate-history-row" data-snapshot-id="${escapeHtml(snapshot.snapshotId)}"><div><strong>${escapeHtml(snapshot.label || snapshot.reason)}</strong><span>${new Date(snapshot.createdAt).toLocaleString()} · ${snapshot.size} bytes</span></div><div class="slate-history-actions"><button type="button" data-history-preview="${escapeHtml(snapshot.snapshotId)}">PREVIEW</button><button type="button" data-history-compare="${escapeHtml(snapshot.snapshotId)}">COMPARE</button><button type="button" data-history-restore="${escapeHtml(snapshot.snapshotId)}">RESTORE</button><button type="button" data-history-copy="${escapeHtml(snapshot.snapshotId)}">RESTORE AS COPY</button></div></div>`).join('') : '<div class="slate-inspector-empty-desc">No snapshots yet.</div>';
                inspectorContainer.querySelector('#slate-history-filter')?.addEventListener('change', () => renderHistory(noteData, epoch));
                list.querySelectorAll('[data-history-preview]').forEach(button => button.addEventListener('click', async () => {
                    const snapshot = (await historyRequest(`/api/slate-notes/history/snapshots/${button.dataset.historyPreview}?source=${encodeURIComponent(noteData.source || 'local')}&documentId=${encodeURIComponent(noteData.id)}`)).snapshot;
                    const modal = doc.createElement('div'); modal.className = 'slate-context-modal-overlay'; modal.innerHTML = `<div class="slate-context-modal"><div class="slate-context-modal-header"><span>VERSION PREVIEW</span><button type="button" data-close-history>✕</button></div><div class="slate-context-modal-body"><strong>${escapeHtml(snapshot.label || snapshot.reason)}</strong><p>${escapeHtml(new Date(snapshot.createdAt).toLocaleString())} · ${snapshot.size} bytes</p><pre style="white-space:pre-wrap;max-height:320px;overflow:auto">${escapeHtml(snapshot.content)}</pre><button type="button" data-history-modal-compare>COMPARE TO CURRENT</button></div></div>`; modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close-history]')) modal.remove(); }); doc.body.appendChild(modal);
                }));
                list.querySelectorAll('[data-history-compare]').forEach(button => button.addEventListener('click', async () => {
                    const result = await historyRequest('/api/slate-notes/history/compare', { method: 'POST', body: JSON.stringify({ source: noteData.source || 'local', documentId: noteData.id, snapshotId: button.dataset.historyCompare, currentContent: serializeSlateNotesSurface(resolveSlateNotesEditorTarget(doc)) || noteData.content || '' }) });
                    void slateNotesDialogs(doc).alert({ title: 'Compared with this snapshot', message: `${result.comparison.changedLines} line(s) differ from the current note.` });
                }));
                list.querySelectorAll('[data-history-restore]').forEach(button => button.addEventListener('click', async () => {
                    if (noteData.source && noteData.source !== 'local') { void slateNotesDialogs(doc).alert({ title: "Can't restore over this page", message: 'Pages from an external source need revision validation before a restore. Use Restore as copy instead.' }); return; }
                    const snapshot = (await historyRequest(`/api/slate-notes/history/snapshots/${button.dataset.historyRestore}?source=${encodeURIComponent(noteData.source || 'local')}&documentId=${encodeURIComponent(noteData.id)}`)).snapshot;
                    const current = serializeSlateNotesSurface(resolveSlateNotesEditorTarget(doc)) || noteData.content || '';
                    const before = await historyRequest('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: noteData.source || 'local', id: noteData.id }, title: noteData.title, content: current, metadata: noteData.storyMetadata, storyRelationships: noteData.relationships, reason: 'BEFORE_RESTORE' }) });
                    const surface = resolveSlateNotesEditorTarget(doc); if (surface) surface.innerHTML = snapshot.content;
                    if (noteData.isLocal) { const local = navigatorCtrl.getLocalNotes().find(n => n.id === noteData.id); if (local) { local.content = snapshot.content; local.storyMetadata = snapshot.metadata || local.storyMetadata; local.relationships = snapshot.storyRelationships || local.relationships; local.updatedAt = new Date().toISOString(); saveStoredLocalNotes(navigatorCtrl.getLocalNotes()); } }
                    doc.__slateNotesLastRestore = { beforeSnapshotId: before.snapshot.snapshotId, documentId: noteData.id };
                    const undo = doc.createElement('div'); undo.className = 'slate-context-modal-overlay'; undo.innerHTML = '<div class="slate-context-modal"><div class="slate-context-modal-header"><span>VERSION RESTORED</span><button type="button" data-close-restore>✕</button></div><div class="slate-context-modal-body"><p>Snapshot restored safely.</p><button type="button" data-command="undo" data-undo-restore>UNDO RESTORE</button><button type="button" data-command="redo" hidden>REDO</button></div></div>';
                    undo.addEventListener('click', async e => { if (e.target.closest('[data-close-restore]') || e.target === undo) { undo.remove(); return; } if (e.target.closest('[data-undo-restore]')) { const prior = (await historyRequest(`/api/slate-notes/history/snapshots/${before.snapshot.snapshotId}?source=local&documentId=${encodeURIComponent(noteData.id)}`)).snapshot; const target = resolveSlateNotesEditorTarget(doc); if (target) target.innerHTML = prior.content; const local = navigatorCtrl.getLocalNotes().find(n => n.id === noteData.id); if (local) { local.content = prior.content; local.storyMetadata = prior.metadata || local.storyMetadata; local.relationships = prior.storyRelationships || local.relationships; saveStoredLocalNotes(navigatorCtrl.getLocalNotes()); } undo.remove(); navigatorCtrl.renderTree?.(); doc.__slateNotesInspector?.refresh?.(); } });
                    doc.body.appendChild(undo);
                    fetch('/api/slate-notes/graph/rebuild', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes: navigatorCtrl.getLocalNotes?.() || [] }) }).catch(() => {});
                    navigatorCtrl.renderTree?.(); doc.__slateNotesInspector?.refresh?.();
                }));
                list.querySelectorAll('[data-history-copy]').forEach(button => button.addEventListener('click', async () => {
                    const snapshot = (await historyRequest(`/api/slate-notes/history/snapshots/${button.dataset.historyCopy}?source=${encodeURIComponent(noteData.source || 'local')}&documentId=${encodeURIComponent(noteData.id)}`)).snapshot;
                    const copy = navigatorCtrl.createNewLocalNote?.();
                    if (copy) { copy.title = `${snapshot.title} (restored copy)`; copy.content = snapshot.content; copy.restoredFromSnapshot = snapshot.snapshotId; saveStoredLocalNotes(navigatorCtrl.getLocalNotes()); navigatorCtrl.renderTree?.(); }
                }));
            } catch (error) { if (isStale()) return; list.textContent = `History unavailable: ${error.message}`; }
        }

        function extractOutline(surface) {
            if (!surface) return [];
            const headings = surface.querySelectorAll('h1, h2, h3, h4, h5, h6');
            return Array.from(headings).map((h, i) => {
                const level = parseInt(h.tagName.substring(1), 10);
                const text = (h.textContent || '').trim();
                return { id: `heading-${i}`, level, text, el: h };
            });
        }

        function extractBacklinks(activeNoteData) {
            if (!activeNoteData) return [];
            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            const backlinks = [];

            allLocalNotes.forEach(other => {
                if (other.id === activeNoteData.id || other.trashed) return;
                
                const isExplicitlyLinked = (
                    other.relationships?.chapterId === activeNoteData.id ||
                    (other.relationships?.characterIds || []).includes(activeNoteData.id) ||
                    other.relationships?.locationId === activeNoteData.id ||
                    (other.relationships?.sceneIds || []).includes(activeNoteData.id) ||
                    (other.relationships?.timelineEventIds || []).includes(activeNoteData.id) ||
                    (other.relationships?.themeIds || []).includes(activeNoteData.id)
                );

                const mentionsTitle = (other.content || '').toLowerCase().includes(activeNoteData.title.toLowerCase());

                if (isExplicitlyLinked || mentionsTitle) {
                    backlinks.push({
                        id: other.id,
                        title: other.title,
                        workspace: other.workspace,
                        type: other.type,
                        isExplicit: isExplicitlyLinked,
                        excerpt: isExplicitlyLinked ? `[Explicit ${other.type || 'Story'} Link]` : `Mentions "${activeNoteData.title}"`
                    });
                }
            });

            return backlinks;
        }

        // Phase 8 view model: derive a bounded, disposable graph from the
        // canonical local note records. Relationship edits still go through
        // the existing note/Story Vault fields; this section is read-only.
        function getPhase8Neighbors(activeNoteData, depth = 1) {
            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            const byId = new Map(allLocalNotes.map(n => [String(n.id), n]));
            const edges = [];
            const add = (toId, relationType, category = 'EXPLICIT', label = relationType) => {
                if (!toId || String(toId) === String(activeNoteData.id)) return;
                const target = byId.get(String(toId));
                edges.push({
                    relationId: `rel-${activeNoteData.id}-${toId}-${relationType}`,
                    from: { type: activeNoteData.type || 'note', id: activeNoteData.id, source: 'slate-notes' },
                    to: { type: target?.type || 'note', id: String(toId), source: 'slate-notes' },
                    relationType, category, status: target ? 'ACTIVE' : 'BROKEN', label,
                    metadata: {}, createdAt: activeNoteData.updatedAt || new Date().toISOString(), updatedAt: activeNoteData.updatedAt || new Date().toISOString()
                });
            };
            (activeNoteData.contextLinks || []).forEach(link => add(link.targetId, link.relationType || 'related-to', 'EXPLICIT', link.label || 'Related'));
            (activeNoteData.links || []).forEach(id => add(id, 'links-to', 'EXPLICIT', 'Wiki link'));
            const rel = activeNoteData.relationships || {};
            ['chapterId', 'storyId', 'locationId'].forEach(field => add(rel[field], field.replace(/Id$/, ''), 'EXPLICIT', field));
            ['characterIds', 'sceneIds', 'timelineEventIds', 'themeIds'].forEach(field => (rel[field] || []).forEach(id => add(id, field.replace(/Ids$/, ''), 'EXPLICIT', field)));
            const groups = allLocalNotes.filter(n => n.id !== activeNoteData.id && !n.trashed && n.workspace === activeNoteData.workspace).slice(0, 100);
            groups.forEach(n => add(n.id, 'same-workspace', 'DERIVED', 'Same workspace'));
            const unique = new Map(); edges.forEach(edge => unique.set(`${edge.to.type}:${edge.to.id}:${edge.relationType}`, edge));
            return Array.from(unique.values()).slice(0, 100);
        }

        function extractRelatedNotes(activeNoteData) {
            if (!activeNoteData) return [];
            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            const related = [];

            allLocalNotes.forEach(other => {
                if (other.id === activeNoteData.id || other.trashed) return;

                let score = 0;
                let reasons = [];

                if (other.workspace === activeNoteData.workspace) {
                    score += 1;
                    reasons.push('Same workspace');
                }

                if (other.type && activeNoteData.type && other.type === activeNoteData.type) {
                    score += 2;
                    reasons.push(`Same type (${other.type})`);
                }

                const sharedTags = (other.tags || []).filter(t => (activeNoteData.tags || []).includes(t));
                if (sharedTags.length > 0) {
                    score += sharedTags.length * 2;
                    reasons.push(`Shared tags: ${sharedTags.join(', ')}`);
                }

                if (score > 0) {
                    related.push({
                        id: other.id,
                        title: other.title,
                        workspace: other.workspace,
                        type: other.type,
                        score,
                        reason: reasons.join(' • ')
                    });
                }
            });

            return related.sort((a, b) => b.score - a.score).slice(0, 5);
        }

        function compileContextItems(noteData) {
            const items = [];
            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();

            // 1. Selected text
            const sel = doc.defaultView?.getSelection();
            const selectedText = sel ? sel.toString().trim() : '';
            if (selectedText) {
                items.push({
                    id: 'ctx-selected-text',
                    type: 'SELECTED TEXT',
                    title: `"${selectedText.slice(0, 40)}${selectedText.length > 40 ? '...' : ''}"`,
                    content: selectedText,
                    chars: selectedText.length,
                    tokens: estimateTokens(selectedText),
                    enabled: !excludedContextIds.has('ctx-selected-text')
                });
            }

            // 2. Current note
            if (noteData) {
                const plainContent = (noteData.content || '').replace(/<[^>]*>?/gm, '').trim();
                items.push({
                    id: 'ctx-current-note',
                    type: noteData.type ? `CURRENT ${noteData.type.toUpperCase()}` : 'CURRENT NOTE',
                    title: noteData.title,
                    content: plainContent,
                    chars: plainContent.length,
                    tokens: estimateTokens(plainContent),
                    enabled: !excludedContextIds.has('ctx-current-note')
                });

                // 3. Parent Chapter
                if (noteData.relationships?.chapterId) {
                    const parentChapter = allLocalNotes.find(n => n.id === noteData.relationships.chapterId);
                    if (parentChapter) {
                        const chapText = (parentChapter.content || '').replace(/<[^>]*>?/gm, '').trim();
                        items.push({
                            id: `ctx-chapter-${parentChapter.id}`,
                            type: 'PARENT CHAPTER',
                            title: parentChapter.title,
                            content: chapText,
                            chars: chapText.length,
                            tokens: estimateTokens(chapText),
                            enabled: !excludedContextIds.has(`ctx-chapter-${parentChapter.id}`)
                        });
                    }
                }

                // 4. Characters in scene
                if (noteData.relationships?.characterIds && noteData.relationships.characterIds.length > 0) {
                    noteData.relationships.characterIds.forEach(charId => {
                        const charNote = allLocalNotes.find(n => n.id === charId);
                        if (charNote) {
                            const charText = (charNote.content || '').replace(/<[^>]*>?/gm, '').trim();
                            items.push({
                                id: `ctx-char-${charNote.id}`,
                                type: 'CHARACTER',
                                title: `${charNote.title} (${charNote.storyMetadata?.role || 'Cast'})`,
                                content: charText,
                                chars: charText.length,
                                tokens: estimateTokens(charText),
                                enabled: !excludedContextIds.has(`ctx-char-${charNote.id}`)
                            });
                        }
                    });
                }

                // 5. Location
                if (noteData.relationships?.locationId) {
                    const locNote = allLocalNotes.find(n => n.id === noteData.relationships.locationId);
                    if (locNote) {
                        const locText = (locNote.content || '').replace(/<[^>]*>?/gm, '').trim();
                        items.push({
                            id: `ctx-loc-${locNote.id}`,
                            type: 'LOCATION',
                            title: locNote.title,
                            content: locText,
                            chars: locText.length,
                            tokens: estimateTokens(locText),
                            enabled: !excludedContextIds.has(`ctx-loc-${locNote.id}`)
                        });
                    }
                }

                // 6. Timeline Events
                if (noteData.relationships?.timelineEventIds && noteData.relationships.timelineEventIds.length > 0) {
                    noteData.relationships.timelineEventIds.forEach(timeId => {
                        const timeNote = allLocalNotes.find(n => n.id === timeId);
                        if (timeNote) {
                            const timeText = (timeNote.content || '').replace(/<[^>]*>?/gm, '').trim();
                            items.push({
                                id: `ctx-time-${timeNote.id}`,
                                type: 'TIMELINE EVENT',
                                title: timeNote.title,
                                content: timeText,
                                chars: timeText.length,
                                tokens: estimateTokens(timeText),
                                enabled: !excludedContextIds.has(`ctx-time-${timeNote.id}`)
                            });
                        }
                    });
                }

                // 7. Workspace metadata
                if (noteData.workspace) {
                    const wsContent = `Workspace: ${noteData.workspace}`;
                    items.push({
                        id: 'ctx-workspace',
                        type: 'WORKSPACE',
                        title: wsContent,
                        content: wsContent,
                        chars: wsContent.length,
                        tokens: estimateTokens(wsContent),
                        enabled: !excludedContextIds.has('ctx-workspace')
                    });
                }

                // 8. Tags metadata
                if (noteData.tags && noteData.tags.length > 0) {
                    const tagsContent = `Tags: ${noteData.tags.join(', ')}`;
                    items.push({
                        id: 'ctx-tags',
                        type: 'TAGS',
                        title: tagsContent,
                        content: tagsContent,
                        chars: tagsContent.length,
                        tokens: estimateTokens(tagsContent),
                        enabled: !excludedContextIds.has('ctx-tags')
                    });
                }
            }

            // 9. Manually added notes
            manualContextNotes.forEach(m => {
                const plain = (m.content || '').replace(/<[^>]*>?/gm, '').trim();
                const id = `ctx-manual-${m.id}`;
                items.push({
                    id,
                    type: 'MANUAL CONTEXT',
                    title: m.title,
                    content: plain,
                    chars: plain.length,
                    tokens: estimateTokens(plain),
                    enabled: !excludedContextIds.has(id)
                });
            });

            return items;
        }

        function updateContextTokenBar() {
            const noteData = getActiveNoteData();
            if (!noteData) return;

            const items = compileContextItems(noteData);
            const enabledItems = items.filter(i => i.enabled);
            const totalChars = enabledItems.reduce((acc, i) => acc + (i.content?.length || 0), 0);
            const totalTokens = estimateTokens(enabledItems.map(i => i.content).join('\n'));

            const countBadge = inspectorContainer.querySelector('#slate-context-header-count');
            if (countBadge) countBadge.textContent = `(${enabledItems.length})`;

            const tokenEl = inspectorContainer.querySelector('#slate-context-token-count');
            if (tokenEl) tokenEl.textContent = `~${totalTokens.toLocaleString()} tokens`;

            const charEl = inspectorContainer.querySelector('#slate-context-char-count');
            if (charEl) charEl.textContent = `${totalChars.toLocaleString()} chars`;

            const ctxListEl = inspectorContainer.querySelector('#slate-context-items-list');
            if (ctxListEl) {
                ctxListEl.innerHTML = items.map(item => `
                    <div class="slate-context-row ${item.enabled ? 'is-active-context' : ''}">
                        <input type="checkbox" ${item.enabled ? 'checked' : ''} data-ctx-id="${item.id}" />
                        <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                        <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                        <span style="color: #8A8D94; font-size: 11px;">~${item.tokens} tok</span>
                    </div>
                `).join('');
            }
        }

        function updateAiStatusBadge() {
            const badge = inspectorContainer.querySelector('#slate-ai-status-badge');
            if (!badge) return;

            if (!aiProviderStatus.ok) {
                badge.className = 'slate-ai-status-badge status-offline';
                badge.textContent = `${aiProviderStatus.displayName} · OFFLINE`;
            } else {
                badge.className = 'slate-ai-status-badge status-ready';
                badge.textContent = `${aiProviderStatus.displayName} · ONLINE`;
            }
        }

        async function runAiAction(actionName, promptOverride = null) {
            const noteData = getActiveNoteData();
            if (!noteData) return;

            const session = getOrCreateAiSession(noteData);
            if (!session) return;

            if (session.isGenerating) {
                if (session.abortController) session.abortController.abort();
                session.isGenerating = false;
                if (typeof persistAiSessions === 'function') persistAiSessions();
            }

            const contextItems = compileContextItems(noteData).filter(i => i.enabled);
            const contextText = contextItems.map(item => `[${item.type}: ${item.title}]\n${item.content}`).join('\n\n');

            let userPrompt = promptOverride;
            let actionType = 'insert';

            if (!userPrompt) {
                if (actionName === 'continue' || actionName === 'continue-scene') {
                    userPrompt = `Continue the following story scene text naturally from where it leaves off. Maintain character voices, tone, and pacing. Return ONLY the continuation text to insert:`;
                    actionType = 'insert';
                } else if (actionName === 'rewrite' || actionName === 'improve-dialogue') {
                    userPrompt = `Rewrite the following dialogue or narrative passage to be sharper, more immersive, and emotionally authentic. Return ONLY the rewritten replacement text:`;
                    actionType = 'replace';
                } else if (actionName === 'describe-setting') {
                    userPrompt = `Enrich the environmental setting, sensory details, and atmosphere for this location. Return ONLY the descriptive paragraph:`;
                    actionType = 'insert';
                } else if (actionName === 'character-check') {
                    userPrompt = `Analyze this scene against the linked character records. Check voice authenticity, goals, known facts, and behavior. Return a structured critique list (Character, Finding, Evidence, Suggestion).`;
                    actionType = 'answer';
                } else if (actionName === 'continuity-check') {
                    userPrompt = `Perform a thorough story continuity check on this scene. Check character presence, location consistency, timeline sequence, and world rules. Return findings labeled INFO, WARNING, or CONTRADICTION with cited evidence.`;
                    actionType = 'answer';
                } else if (actionName === 'plot-alternatives') {
                    userPrompt = `Generate 3 compelling alternative narrative directions for where this scene/chapter could go next. Label them OPTION A, OPTION B, OPTION C.`;
                    actionType = 'answer';
                } else if (actionName === 'scene-summary') {
                    userPrompt = `Provide a concise 2-sentence summary of the main plot progression and character revelations in this scene.`;
                    actionType = 'answer';
                } else if (actionName === 'chapter-outline') {
                    userPrompt = `Generate a structured scene-by-scene outline for this chapter based on the story goals and character arcs.`;
                    actionType = 'new-note';
                } else if (actionName === 'extract-characters') {
                    userPrompt = `Identify all characters mentioned in this text. For each, list Name, Evidence, and Suggested Role:`;
                    actionType = 'extract-character';
                } else if (actionName === 'extract-locations') {
                    userPrompt = `Identify all locations or rooms mentioned in this text. List Name, Evidence, and Suggested Type:`;
                    actionType = 'extract-location';
                } else if (actionName === 'extract-timeline') {
                    userPrompt = `Identify chronological story events in this scene. List Event Title, Timestamp/Order, and Summary:`;
                    actionType = 'extract-timeline';
                } else if (actionName === 'find-contradictions') {
                    userPrompt = `Scan this note against the story bible and linked context for any factual or chronological contradictions. Report any discrepancies clearly.`;
                    actionType = 'answer';
                } else {
                    userPrompt = `Please assist with this note based on the provided context.`;
                    actionType = 'answer';
                }
            }

            const fullSystemPrompt = `You are Slate AI, a professional literary editor and story development partner. You operate strictly on the provided context documents.\n\n=== CONTEXT DOCUMENTS ===\n${contextText}\n=========================\nBe precise, helpful, and never fabricate external lore not implied by the context.`;

            session.messages.push({
                role: 'user',
                content: promptOverride || `[${actionName.toUpperCase()}] ${userPrompt}`,
                timestamp: new Date().toISOString()
            });

            session.isGenerating = true;
            session.abortController = new AbortController();

            const assistantMsg = {
                role: 'assistant',
                content: '',
                isStreaming: true,
                timestamp: new Date().toISOString(),
                contextSnapshot: {
                    model: aiProviderStatus.model,
                    provider: aiProviderStatus.displayName,
                    docId: noteData.id,
                    docTitle: noteData.title,
                    action: actionName,
                    itemCount: contextItems.length,
                    items: contextItems.map(i => ({ type: i.type, title: i.title, tokens: i.tokens }))
                }
            };
            session.messages.push(assistantMsg);

            renderAiChat(session, noteData.id);
            persistAiSessions();

            try {
                const response = await fetch('/api/ai/chat/stream', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        messages: [
                            { role: 'system', content: fullSystemPrompt },
                            ...session.messages.slice(0, -1).map(m => ({ role: m.role, content: m.content })),
                            { role: 'user', content: userPrompt }
                        ]
                    }),
                    signal: session.abortController.signal
                });

                if (!response.ok) {
                    throw new Error(`AI Gateway returned HTTP ${response.status}`);
                }

                const reader = response.body.getReader();
                const decoder = new TextDecoder('utf-8');
                let buffer = '';

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';

                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed || trimmed.startsWith(':')) continue;

                        if (trimmed.startsWith('data: ')) {
                            const dataStr = trimmed.slice(6);
                            if (dataStr === '[DONE]') break;

                            try {
                                const parsed = JSON.parse(dataStr);
                                const token = parsed.choices?.[0]?.delta?.content || parsed.message || parsed.content || '';
                                assistantMsg.content += token;
                                renderStreamingProgress(session, assistantMsg.content, noteData.id);
                            } catch (_e) {
                                assistantMsg.content += dataStr;
                                renderStreamingProgress(session, assistantMsg.content, noteData.id);
                            }
                        }
                    }
                }

                assistantMsg.isStreaming = false;
                session.isGenerating = false;
                if (typeof persistAiSessions === 'function') persistAiSessions();

                if (actionType !== 'none' && assistantMsg.content.trim()) {
                    const sourcePane = noteData.pane === 'right' ? 'B' : 'A';
                    const paneSessions = [...(doc.__slateNotesPhase9Sessions?.values?.() || [])].filter(s => String(s.documentId) === String(noteData.id));
                    const sourceSession = paneSessions.find(s => s.paneId === sourcePane) || paneSessions[0] || null;
                    session.activeProposal = {
                        proposalId: `prop-${Date.now()}`,
                        action: actionType,
                        sourceDocId: noteData.id,
                        sourceDocTitle: noteData.title,
                        sourcePaneId: sourceSession?.paneId || sourcePane,
                        sourceSessionId: sourceSession?.sessionId || null,
                        generatedContent: assistantMsg.content.trim(),
                        status: 'PROPOSED',
                        createdAt: new Date().toISOString()
                    };
                }

                renderAiChat(session, noteData.id);

            } catch (err) {
                if (err.name === 'AbortError') {
                    assistantMsg.content += ' [Generation Cancelled]';
                    assistantMsg.isStreaming = false;
                    session.isGenerating = false;
                    if (typeof persistAiSessions === 'function') persistAiSessions();
                if (typeof persistAiSessions === 'function') persistAiSessions();
                    renderAiChat(session, noteData.id);
                } else {
                    assistantMsg.role = 'error';
                    assistantMsg.content = `AI Provider Error: ${err.message || 'Service unavailable'}. Please verify Slate AI Gateway is online.`;
                    assistantMsg.isStreaming = false;
                    session.isGenerating = false;
                    if (typeof persistAiSessions === 'function') persistAiSessions();
                if (typeof persistAiSessions === 'function') persistAiSessions();
                    renderAiChat(session, noteData.id);
                }
            }
        }

        function renderStreamingProgress(session, text, docId) {
            if (!isVisibleAiSession(session)) return;
            const streamBox = inspectorContainer.querySelector('#slate-ai-streaming-preview');
            if (streamBox) {
                streamBox.textContent = text;
                streamBox.scrollTop = streamBox.scrollHeight;
            }
        }

        function renderAiChat(session, currentDocId) {
            if (session && !isVisibleAiSession(session)) return;
            const chatBox = inspectorContainer.querySelector('#slate-ai-chat-messages');
            if (!chatBox) return;

            if (!session || session.messages.length === 0) {
                chatBox.innerHTML = `
                    <div class="slate-ai-empty-chat">
                        
                        <span>Ask about this note or select a quick action below.</span>
                    </div>
                `;
                return;
            }

            chatBox.innerHTML = session.messages.map((m, idx) => {
                const isUser = m.role === 'user';
                const isErr = m.role === 'error';
                return `
                    <div class="slate-ai-msg ${isUser ? 'msg-user' : (isErr ? 'msg-error' : 'msg-assistant')}">
                        <div>${escapeHtml(m.content)}</div>
                        <div style="font-size: 11px; color: rgba(255,255,255,0.4); margin-top: 3px; display: flex; justify-content: space-between;">
                            <span>${new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            ${m.contextSnapshot ? `<button type="button" class="slate-ai-view-ctx-btn" data-view-ctx="${idx}">[ Context ]</button>` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            const streamStatusBox = inspectorContainer.querySelector('#slate-ai-stream-status');
            const stopBtn = inspectorContainer.querySelector('#btn-ai-stop-gen');
            if (streamStatusBox && stopBtn) {
                if (session.isGenerating) {
                    streamStatusBox.style.display = 'block';
                    stopBtn.style.display = 'inline-block';
                } else {
                    streamStatusBox.style.display = 'none';
                    stopBtn.style.display = 'none';
                }
            }

            const propContainer = inspectorContainer.querySelector('#slate-ai-proposal-container');
            if (propContainer) {
                if (session.activeProposal && session.activeProposal.status === 'PROPOSED') {
                    const prop = session.activeProposal;
                    
                    if (prop.action.startsWith('extract-')) {
                        const entityType = prop.action.replace('extract-', '');
                        propContainer.innerHTML = `
                            <div class="slate-entity-prop-card sn-ai-diff-card">
                                <div class="sn-ai-diff-header">
                                    <span>Extracted ${escapeHtml(entityType)}</span>
                                    <span class="slate-proposal-badge">PROPOSAL</span>
                                </div>
                                <div class="slate-proposal-preview" style="margin:8px;">${escapeHtml(prop.generatedContent)}</div>
                                <div class="slate-proposal-actions" style="padding:0 8px 8px;">
                                    <button type="button" class="slate-proposal-btn btn-apply" data-create-entity="${entityType}">+ Create ${entityType}</button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="discard">Dismiss</button>
                                </div>
                            </div>
                        `;
                    } else {
                        const surfaceNow = activePaneSurface || resolveSlateNotesEditorTarget(doc);
                        const selObj = doc.defaultView?.getSelection?.();
                        const selText = (prop.action === 'replace' && selObj && !selObj.isCollapsed) ? String(selObj.toString() || '').trim() : '';
                        const beforeText = selText || String(surfaceNow?.innerText || '').trim().slice(-240);
                        const diffRows = prop.action === 'replace'
                            ? computeTextDiff(beforeText, prop.generatedContent)
                            : String(prop.generatedContent || '').split('\n').map(line => ({ type: 'added', text: `+ ${line}` }));
                        const diffMarkup = diffRows.slice(0, 28).map((row) => {
                            const cls = row.type === 'added' ? 'sn-diff-line-add' : row.type === 'removed' ? 'sn-diff-line-del' : 'sn-diff-line-eq';
                            const glyph = row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' ';
                            const text = row.text.replace(/^[+\- ] /, '');
                            return `<div class="sn-diff-line ${cls}"><span class="sn-diff-gutter">${glyph}</span><span>${escapeHtml(text || ' ')}</span></div>`;
                        }).join('');
                        propContainer.innerHTML = `
                            <div class="slate-ai-proposal sn-ai-diff-card">
                                <div class="sn-ai-diff-header">
                                    <span>${snNavIcon('sparkle')} Proposed Edit</span>
                                    <span class="slate-proposal-badge">${escapeHtml(prop.action)}</span>
                                </div>
                                <div class="sn-ai-diff-body">${diffMarkup}</div>
                                <div class="slate-proposal-actions" style="padding:8px;border-top:1px solid rgba(255,255,255,0.06);">
                                    <button type="button" class="slate-proposal-btn btn-apply" data-proposal-action="apply">
                                        ${prop.action === 'replace' ? 'Apply Replace' : (prop.action === 'new-note' ? 'Create Note' : 'Apply Insert')}
                                    </button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="regenerate">Regenerate</button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="copy">Copy</button>
                                    <button type="button" class="slate-proposal-btn btn-discard" data-proposal-action="discard">Discard</button>
                                </div>
                            </div>
                        `;
                    }
                } else {
                    propContainer.innerHTML = '';
                }
            }

            chatBox.scrollTop = chatBox.scrollHeight;
        }

        function applyProposal(proposal) {
            if (!proposal || proposal.status !== 'PROPOSED') return;

            const noteData = getActiveNoteData();
            if (!noteData) {
                void slateNotesDialogs(doc).alert({ title: 'No note is open', message: 'Open the note this proposal was made for, then apply it.' });
                return;
            }

            const activePane = noteData.pane === 'right' ? 'B' : 'A';
            const docSessions = [...(doc.__slateNotesPhase9Sessions?.values?.() || [])].filter(s => String(s.documentId) === String(noteData.id));
            const activeSession = docSessions.find(s => s.paneId === activePane) || docSessions[0] || null;
            if (noteData.id !== proposal.sourceDocId
                || (proposal.sourceSessionId && activeSession?.sessionId !== proposal.sourceSessionId)
                || (proposal.sourcePaneId && activeSession?.paneId !== proposal.sourcePaneId)) {
                void slateNotesDialogs(doc).alert({ title: 'Proposal not applied', message: `It was made for pane ${proposal.sourcePaneId || 'A'}, document ${proposal.sourceDocId}, which is not the active editor session. Switch to that note and try again.` });
                return;
            }

            if (proposal.action === 'new-note') {
                if (navigatorCtrl?.createNewStoryNote) {
                    navigatorCtrl.createNewStoryNote('general-note', `AI Note - ${noteData.title}`, noteData.workspace, {}, {});
                } else {
                    navigatorCtrl?.createNewLocalNote(`AI Note - ${noteData.title}`, noteData.workspace);
                }
                proposal.status = 'APPLIED';
                const session = getOrCreateAiSession(noteData);
                if (session) {
                    session.activeProposal = null;
                    renderAiChat(session, noteData.id);
                }
                return;
            }

            const surface = resolveSlateNotesEditorTarget(doc);
            if (!surface) return;

            if (String(proposal.generatedContent || '').length >= 500) {
                requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: noteData.source || 'local', id: noteData.id }, title: noteData.title, content: serializeSlateNotesSurface(surface), metadata: noteData.storyMetadata, storyRelationships: noteData.relationships, reason: 'BEFORE_AI_APPLY', editorSessionId: activeSession?.sessionId || null }) }).catch(() => {});
            }

            if (proposal.action === 'replace') {
                const sel = doc.defaultView?.getSelection();
                if (sel && sel.rangeCount > 0 && !sel.isCollapsed && selectionIsInside(sel, surface)) {
                    const range = sel.getRangeAt(0);
                    range.deleteContents();
                    const textNode = doc.createTextNode(proposal.generatedContent);
                    range.insertNode(textNode);
                } else {
                    surface.innerHTML += `<p>${escapeHtml(proposal.generatedContent)}</p>`;
                }
            } else {
                const newParagraph = doc.createElement('p');
                newParagraph.textContent = proposal.generatedContent;
                surface.appendChild(newParagraph);
            }

            surface.dispatchEvent(new Event('input', { bubbles: true }));

            proposal.status = 'APPLIED';
            const session = getOrCreateAiSession(noteData);
            if (session) {
                session.activeProposal = null;
                renderAiChat(session, noteData.id);
            }
        }

        function showContextModal() {
            const existing = doc.getElementById('slate-context-manager-modal');
            if (existing) existing.remove();

            const noteData = getActiveNoteData();
            if (!noteData) return;

            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            const items = compileContextItems(noteData);

            const modal = doc.createElement('div');
            modal.id = 'slate-context-manager-modal';
            modal.className = 'slate-context-modal-overlay';

            modal.innerHTML = `
                <div class="slate-context-modal">
                    <div class="slate-context-modal-header">
                        <span>Context Manager</span>
                        <button type="button" class="slate-export-btn" id="btn-close-ctx-modal" style="padding: 2px 6px;">${snNavIcon('close')}</button>
                    </div>
                    <div class="slate-context-modal-body">
                        <div>
                            <div style="font-weight: 700; color: #FF9038; font-size: 11px; margin-bottom: 6px;">INCLUDED CONTEXT</div>
                            <div class="slate-context-list" id="modal-included-list">
                                ${items.map(item => `
                                    <div class="slate-context-row ${item.enabled ? 'is-active-context' : ''}">
                                        <input type="checkbox" ${item.enabled ? 'checked' : ''} data-modal-ctx="${item.id}" />
                                        <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                                        <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                                        <span style="color: #8A8D94; font-size: 11px;">~${item.tokens} tok</span>
                                    </div>
                                `)}
                            </div>
                        </div>

                        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
                            <div style="font-weight: 700; color: #A1A1A6; font-size: 11px; margin-bottom: 6px;">ADD LOCAL NOTE TO CONTEXT</div>
                            <div style="display: flex; gap: 6px; margin-bottom: 8px;">
                                <select class="slate-inspector-input" id="modal-select-add-note">
                                    <option value="">-- Choose Note --</option>
                                    ${allLocalNotes.filter(n => n.id !== noteData.id && !n.trashed).map(n => `
                                        <option value="${n.id}">${escapeHtml(n.title)} (${escapeHtml(n.workspace)})</option>
                                    `)}
                                </select>
                                <button type="button" class="slate-proposal-btn" id="btn-modal-add-note">Add</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            modal.addEventListener('click', (e) => {
                if (e.target === modal || e.target.closest('#btn-close-ctx-modal')) {
                    modal.remove();
                    updateContextTokenBar();
                }

                const ctxCheckbox = e.target.closest('[data-modal-ctx]');
                if (ctxCheckbox) {
                    const id = ctxCheckbox.dataset.modalCtx;
                    if (ctxCheckbox.checked) excludedContextIds.delete(id);
                    else excludedContextIds.add(id);
                    updateContextTokenBar();
                }

                if (e.target.closest('#btn-modal-add-note')) {
                    const sel = modal.querySelector('#modal-select-add-note');
                    const noteId = sel?.value;
                    const found = allLocalNotes.find(n => n.id === noteId);
                    if (found && !manualContextNotes.some(m => m.id === found.id)) {
                        manualContextNotes.push(found);
                        modal.remove();
                        showContextModal();
                        updateContextTokenBar();
                    }
                }
            });

            doc.body.appendChild(modal);
        }

        function showContextTraceModal(snapshot) {
            const existing = doc.getElementById('slate-context-trace-modal');
            if (existing) existing.remove();
            if (!snapshot) return;

            const modal = doc.createElement('div');
            modal.id = 'slate-context-trace-modal';
            modal.className = 'slate-context-modal-overlay';

            modal.innerHTML = `
                <div class="slate-context-modal" style="max-width: 480px;">
                    <div class="slate-context-modal-header">
                        <span>AI Context Trace</span>
                        <button type="button" class="slate-export-btn" id="btn-close-trace-modal" style="padding: 2px 6px;">${snNavIcon('close')}</button>
                    </div>
                    <div class="slate-context-modal-body" style="font-size: 11px;">
                        <div><strong>Model:</strong> <span style="color: #FF9038;">${escapeHtml(snapshot.model)}</span> (${escapeHtml(snapshot.provider)})</div>
                        <div><strong>Document:</strong> ${escapeHtml(snapshot.docTitle)} (<code>${escapeHtml(snapshot.docId)}</code>)</div>
                        <div><strong>Action:</strong> <span style="color: #fbbf24;">${escapeHtml(snapshot.action)}</span></div>
                        
                        <div style="font-weight: 700; color: #E3E3E7; font-size: 11px; margin-top: 4px;">Context Items Used:</div>
                        <div class="slate-context-list">
                            ${(snapshot.items || []).map(item => `
                                <div class="slate-context-row is-active-context">
                                    <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                                    <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                                    <span style="color: #8A8D94; font-size: 11px;">~${item.tokens} tok</span>
                                </div>
                            `)}
                        </div>
                    </div>
                </div>
            `;

            modal.addEventListener('click', (e) => {
                if (e.target === modal || e.target.closest('#btn-close-trace-modal')) modal.remove();
            });

            doc.body.appendChild(modal);
        }

        /* R5.3: monotonically increasing render generation. Async
         * continuations (history fetch, snapshots) capture the epoch and
         * discard their results when the active document changed. */
        let renderEpoch = 0;

        function render() {
            const noteData = getActiveNoteData();
            const epoch = ++renderEpoch;

            if (!noteData) {
                inspectorContainer.innerHTML = `
                    <div class="slate-inspector-header">
                        <div class="slate-inspector-title">
                            
                            <span>Notes Inspector</span>
                        </div>
                    </div>
                    <div class="slate-inspector-empty">
                        <div class="slate-inspector-empty-icon">${snNavIcon('note')}</div>
                        <div class="slate-inspector-empty-title">No Document Selected</div>
                        <div class="slate-inspector-empty-desc">
                            Select a note in Navigator or create a new note to view metadata, AI writing tools, outline, and context.
                        </div>
                    </div>
                `;
                return;
            }

            const surface = activePaneSurface || resolveSlateNotesEditorTarget(doc);
            const outline = extractOutline(surface);
            const backlinks = extractBacklinks(noteData);
            const related = extractRelatedNotes(noteData);
            const graphNeighbors = getPhase8Neighbors(noteData, 1);
            const session = getOrCreateAiSession(noteData);
            visibleAiConversationKey = session?.conversationKey || null;
            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();

            const contextItems = compileContextItems(noteData);
            const enabledContextItems = contextItems.filter(i => i.enabled);
            const totalChars = enabledContextItems.reduce((acc, i) => acc + (i.content?.length || 0), 0);
            const totalTokens = estimateTokens(enabledContextItems.map(i => i.content).join('\n'));

            const isStoryNote = isSlateNotesStoryNote(noteData);

            inspectorContainer.innerHTML = `
                <!-- Header -->
                <div class="slate-inspector-header">
                    <div class="slate-inspector-title">
                        
                        <span>${isStoryNote ? 'Story Inspector' : 'Notes Inspector'}</span>
                    </div>
                    <span class="slate-inspector-badge ${noteData.isLocal ? 'badge-local' : 'badge-connected'}">${noteData.type ? noteData.type.toUpperCase() : 'LOCAL'}</span>
                </div>

                <!-- 1. AI ASSISTANT -->
                <div class="slate-inspector-section ${sectionStates['section-ai'] !== false ? 'is-expanded' : ''}" id="section-ai">
                    <div class="slate-inspector-section-header" data-toggle="section-ai">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>AI Assistant</span>
                        </div>
                        <span id="slate-ai-status-badge" class="slate-ai-status-badge status-ready">${aiProviderStatus.displayName} · ONLINE</span>
                    </div>
                    <div class="slate-inspector-section-content">
                        <!-- Chat Box -->
                        <div class="slate-ai-chat-box" id="slate-ai-chat-messages"></div>

                        <!-- Streaming Status Box -->
                        <div id="slate-ai-stream-status" style="display:none;padding:6px;background:rgba(255,144,56,0.1);border:1px solid rgba(255,144,56,0.3);border-radius:4px;margin-bottom:6px;font-size: 11px;color:#FF9038;">
                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                <span>Generating response...</span>
                                <button type="button" class="slate-proposal-btn" id="btn-ai-stop-gen" style="background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.4);color:#fca5a5;">Stop</button>
                            </div>
                            <div id="slate-ai-streaming-preview" style="max-height:60px;overflow-y:auto;margin-top:4px;font-family:monospace;font-size: 11px;color:#F2F2F3;"></div>
                        </div>

                        <!-- Proposal Card Injection Box -->
                        <div id="slate-ai-proposal-container"></div>

                        <!-- Prompt Input -->
                        <div class="slate-ai-input-row">
                            <input type="text" class="slate-inspector-input" id="slate-ai-chat-input" placeholder="${isStoryNote ? 'Ask about this scene or story...' : 'Ask about this note...'}" />
                            <button type="button" class="slate-proposal-btn" id="btn-ai-chat-send" style="padding: 4px 10px;">Send</button>
                        </div>

                        <!-- Categorized AI Actions Header + Frosted Popover -->
                        <div class="slate-ai-actions-header">
                            <div class="slate-ai-actions-quick">
                                ${isStoryNote ? `
                                    <button type="button" class="slate-ai-action-btn" data-quick-action="continue-scene">Continue Scene</button>
                                    <button type="button" class="slate-ai-action-btn" data-quick-action="improve-dialogue">Improve Dialogue</button>
                                ` : `
                                    <button type="button" class="slate-ai-action-btn" data-quick-action="continue">Continue</button>
                                    <button type="button" class="slate-ai-action-btn" data-quick-action="rewrite">Rewrite</button>
                                `}
                            </div>
                            <div style="display:flex;align-items:center;gap:4px;">
                                <button type="button" class="slate-ai-actions-menu-btn" id="btn-inspector-bot-center" title="Open Bot Center">
                                    ${snNavIcon('bot')} Bots
                                </button>
                                <button type="button" class="slate-ai-actions-menu-btn" id="btn-ai-actions-menu" aria-haspopup="menu" aria-expanded="false">
                                    ${snNavIcon('sparkle')} Actions ▾
                                </button>
                            </div>
                            <div id="slate-ai-actions-popover" class="slate-ai-actions-popover" hidden>
                                ${isStoryNote ? `
                                    <div class="slate-ai-popover-group">
                                        <div class="slate-ai-popover-group-label">Draft &amp; Edit</div>
                                        <div class="slate-ai-actions-grid">
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="continue-scene">Continue Scene</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="improve-dialogue">Improve Dialogue</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="describe-setting">Describe Setting</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="plot-alternatives">Plot Alternatives</button>
                                        </div>
                                    </div>
                                    <div class="slate-ai-popover-group">
                                        <div class="slate-ai-popover-group-label">Analyze &amp; Review</div>
                                        <div class="slate-ai-actions-grid">
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="character-check">Character Check</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="continuity-check">Continuity Check</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="scene-summary">Scene Summary</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="chapter-outline">Chapter Outline</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="find-contradictions">Contradictions</button>
                                        </div>
                                    </div>
                                    <div class="slate-ai-popover-group">
                                        <div class="slate-ai-popover-group-label">Story Extraction</div>
                                        <div class="slate-ai-actions-grid">
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="extract-characters">Extract Characters</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="extract-locations">Extract Locations</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="extract-timeline">Extract Timeline</button>
                                        </div>
                                    </div>
                                ` : `
                                    <div class="slate-ai-popover-group">
                                        <div class="slate-ai-popover-group-label">Draft &amp; Edit</div>
                                        <div class="slate-ai-actions-grid">
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="continue">Continue</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="rewrite">Rewrite</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="expand">Expand</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="shorten">Shorten</button>
                                        </div>
                                    </div>
                                    <div class="slate-ai-popover-group">
                                        <div class="slate-ai-popover-group-label">Analyze &amp; Review</div>
                                        <div class="slate-ai-actions-grid">
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="summarize">Summarize</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="outline">Outline</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="critique">Critique</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="ask-about-note">Ask Note</button>
                                        </div>
                                    </div>
                                    <div class="slate-ai-popover-group">
                                        <div class="slate-ai-popover-group-label">Extract &amp; Ideate</div>
                                        <div class="slate-ai-actions-grid">
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="brainstorm">Brainstorm</button>
                                            <button type="button" class="slate-ai-action-btn" data-quick-action="extract-tasks">Extract Tasks</button>
                                        </div>
                                    </div>
                                `}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 2. CONTEXT BUILDER -->
                <div class="slate-inspector-section ${sectionStates['section-context'] !== false ? 'is-expanded' : ''}" id="section-context">
                    <div class="slate-inspector-section-header" data-toggle="section-context">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Context <span id="slate-context-header-count">(${enabledContextItems.length})</span></span>
                        </div>
                        <button type="button" class="slate-proposal-btn" id="btn-manage-context" style="padding: 1px 6px; font-size: 11px;">Manage</button>
                    </div>
                    <div class="slate-inspector-section-content">
                        <div class="slate-context-pill-bar">
                            ${enabledContextItems.slice(0, 3).map(item => `<span class="slate-context-pill" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>`).join('')}
                            ${enabledContextItems.length > 3 ? `<span class="slate-context-pill is-muted">+${enabledContextItems.length - 3} more</span>` : ''}
                            <span class="slate-context-pill is-muted" id="slate-context-token-count">~${totalTokens.toLocaleString()} tokens</span>
                        </div>

                        <!-- Context Checkbox List -->
                        <div class="slate-context-list" id="slate-context-items-list">
                            ${contextItems.map(item => `
                                <div class="slate-context-row ${item.enabled ? 'is-active-context' : ''}">
                                    <input type="checkbox" ${item.enabled ? 'checked' : ''} data-ctx-id="${item.id}" />
                                    <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                                    <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                                    <span style="color: #8A8D94; font-size: 11px;">~${item.tokens} tok</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>

                <!-- 3. PROPERTIES & STORY METADATA -->
                <div class="slate-inspector-section ${sectionStates['section-properties'] !== false ? 'is-expanded' : ''}" id="section-properties">
                    <div class="slate-inspector-section-header" data-toggle="section-properties">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>${isStoryNote ? 'Story Properties' : 'Properties'}</span>
                        </div>
                    </div>
                    <div class="slate-inspector-section-content">
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">Title</label>
                            <input type="text" class="slate-inspector-input" id="prop-input-title" value="${escapeHtml(noteData.title)}" />
                        </div>

                        ${isStoryNote ? `
                            <div class="slate-inspector-row">
                                <label class="slate-inspector-label">Story Status</label>
                                <select class="slate-inspector-input" id="prop-select-story-status">
                                    ${STORY_STATUSES.map(s => `<option value="${s}" ${noteData.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                                </select>
                            </div>

                            ${noteData.type === 'chapter' ? `
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Chapter Number</label>
                                    <input type="number" class="slate-inspector-input" id="prop-input-chapter-num" value="${escapeHtml(noteData.storyMetadata?.chapterNumber || 1)}" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Chapter Summary</label>
                                    <textarea class="slate-inspector-textarea" id="prop-input-chapter-summary" rows="2">${escapeHtml(noteData.storyMetadata?.summary || '')}</textarea>
                                </div>
                            ` : ''}

                            ${noteData.type === 'scene' ? `
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Parent Chapter</label>
                                    <select class="slate-inspector-input" id="prop-select-scene-chapter">
                                        <option value="">-- Select Chapter --</option>
                                        ${allLocalNotes.filter(n => n.type === 'chapter' && !n.trashed).map(c => `
                                            <option value="${c.id}" ${noteData.relationships?.chapterId === c.id ? 'selected' : ''}>${escapeHtml(c.title)}</option>
                                        `).join('')}
                                    </select>
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Location</label>
                                    <select class="slate-inspector-input" id="prop-select-scene-location">
                                        <option value="">-- Select Location --</option>
                                        ${allLocalNotes.filter(n => n.type === 'location' && !n.trashed).map(l => `
                                            <option value="${l.id}" ${noteData.relationships?.locationId === l.id ? 'selected' : ''}>${escapeHtml(l.title)}</option>
                                        `).join('')}
                                    </select>
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">POV Character</label>
                                    <input type="text" class="slate-inspector-input" id="prop-input-scene-pov" value="${escapeHtml(noteData.storyMetadata?.pov || '')}" placeholder="e.g. Dr. Vance" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Timeline Order</label>
                                    <input type="number" class="slate-inspector-input" id="prop-input-scene-timeline-order" value="${escapeHtml(noteData.storyMetadata?.timelineOrder || 1)}" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Scene Summary</label>
                                    <textarea class="slate-inspector-textarea" id="prop-input-scene-summary" rows="2">${escapeHtml(noteData.storyMetadata?.summary || '')}</textarea>
                                </div>
                            ` : ''}

                            ${noteData.type === 'character' ? `
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Role</label>
                                    <input type="text" class="slate-inspector-input" id="prop-input-char-role" value="${escapeHtml(noteData.storyMetadata?.role || 'Protagonist')}" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Aliases</label>
                                    <input type="text" class="slate-inspector-input" id="prop-input-char-aliases" value="${escapeHtml((noteData.storyMetadata?.aliases || []).join(', '))}" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Character Status</label>
                                    <select class="slate-inspector-input" id="prop-select-char-status">
                                        <option value="Active" ${noteData.storyMetadata?.status === 'Active' ? 'selected' : ''}>Active</option>
                                        <option value="Deceased" ${noteData.storyMetadata?.status === 'Deceased' ? 'selected' : ''}>Deceased</option>
                                        <option value="Missing" ${noteData.storyMetadata?.status === 'Missing' ? 'selected' : ''}>Missing</option>
                                    </select>
                                </div>
                            ` : ''}

                            ${noteData.type === 'location' ? `
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Location Type</label>
                                    <input type="text" class="slate-inspector-input" id="prop-input-loc-type" value="${escapeHtml(noteData.storyMetadata?.locationType || 'Station')}" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Parent Location / Sector</label>
                                    <input type="text" class="slate-inspector-input" id="prop-input-loc-parent" value="${escapeHtml(noteData.storyMetadata?.parentLocation || 'Root')}" />
                                </div>
                            ` : ''}

                            ${noteData.type === 'timeline-event' ? `
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Timeline Date / Timestamp</label>
                                    <input type="text" class="slate-inspector-input" id="prop-input-timeline-date" value="${escapeHtml(noteData.storyMetadata?.timelineDate || '')}" />
                                </div>
                                <div class="slate-inspector-row">
                                    <label class="slate-inspector-label">Order Index</label>
                                    <input type="number" class="slate-inspector-input" id="prop-input-timeline-order" value="${escapeHtml(noteData.storyMetadata?.timelineOrder || 1)}" />
                                </div>
                            ` : ''}
                        ` : ''}

                        ${isStoryNote ? '' : `
                            <div class="slate-inspector-row">
                                <label class="slate-inspector-label" for="prop-select-document-status">Status</label>
                                <select class="slate-inspector-input" id="prop-select-document-status">
                                    <option value="">No status</option>
                                    ${SLATE_NOTES_DOCUMENT_STATUSES.map(s => `<option value="${s}" ${getSlateNotesDocumentStatus(doc.defaultView?.localStorage, noteData) === s ? 'selected' : ''}>${s}</option>`).join('')}
                                </select>
                            </div>
                        `}
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">Workspace</label>
                            <input type="text" class="slate-inspector-input" id="prop-input-workspace" value="${escapeHtml(noteData.workspace)}" />
                        </div>
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">Folder</label>
                            <input type="text" class="slate-inspector-input" id="prop-input-folder" value="${escapeHtml(noteData.folder)}" />
                        </div>
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">Tags (comma separated)</label>
                            <input type="text" class="slate-inspector-input" id="prop-input-tags" value="${escapeHtml((noteData.tags || []).join(', '))}" />
                        </div>
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">Document ID</label>
                            <div class="slate-inspector-readonly" id="prop-val-id">${escapeHtml(noteData.id)}</div>
                        </div>
                    </div>
                </div>

                <!-- W1.4 BOOKMARKS -->
                ${(() => {
                    const docKey = slateNotesDocumentKey(noteData);
                    const marks = SlateNotesReadingState.listBookmarks(doc.defaultView?.localStorage, docKey);
                    return `<div class="slate-inspector-section ${sectionStates['section-bookmarks'] !== false ? 'is-expanded' : ''}" id="section-bookmarks">
                    <div class="slate-inspector-section-header" data-toggle="section-bookmarks">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Bookmarks</span>
                        </div>
                        <span class="slate-nav-count-badge">${marks.length}</span>
                    </div>
                    <div class="slate-inspector-section-content">
                        <button type="button" class="slate-export-btn" id="btn-bookmark-add">＋ Bookmark this position</button>
                        ${marks.length ? `<ul class="slate-inspector-bookmarks" style="list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;">${marks.map(m => `
                            <li style="display:flex;align-items:center;gap:6px;">
                                <button type="button" class="slate-inspector-readonly" data-bookmark-go="${escapeHtml(m.id)}" title="Jump to this bookmark" style="flex:1;min-width:0;font-family:inherit;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(m.label)} <span style="opacity:.55;">· ${Math.round(m.ratio * 100)}%</span></button>
                                <button type="button" class="slate-export-btn" data-bookmark-remove="${escapeHtml(m.id)}" aria-label="Remove bookmark ${escapeHtml(m.label)}" title="Remove bookmark">×</button>
                            </li>`).join('')}</ul>` : '<div class="slate-inspector-readonly" style="margin-top:8px;opacity:.7;font-family:inherit;">No bookmarks yet.</div>'}
                    </div>
                </div>`;
                })()}

                <!-- 4. OUTLINE -->
                <div class="slate-inspector-section ${sectionStates['section-outline'] !== false ? 'is-expanded' : ''}" id="section-outline">
                    <div class="slate-inspector-section-header" data-toggle="section-outline">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Document Outline</span>
                        </div>
                        <span class="slate-nav-count-badge">${outline.length}</span>
                    </div>
                    <div class="slate-inspector-section-content">
                        ${outline.length === 0 ? `
                            <div style="color: #8A8D94; font-size: 11px; font-style: italic;">No headings found in this document.</div>
                        ` : `
                            <div class="slate-outline-list">
                                ${outline.map(item => `
                                    <div class="slate-outline-item" data-heading-index="${item.id}" style="padding-left: ${(item.level - 1) * 10 + 6}px;">
                                        <span style="font-size: 11px; color: #8A8D94; font-family: monospace;">H${item.level}</span>
                                        <span class="truncate">${escapeHtml(item.text)}</span>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>

                <!-- 5. BACKLINKS & RELATED -->
                <div class="slate-inspector-section ${sectionStates['section-backlinks'] !== false ? 'is-expanded' : ''}" id="section-backlinks">
                    <div class="slate-inspector-section-header" data-toggle="section-backlinks">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Relationships &amp; Backlinks</span>
                        </div>
                        <span class="slate-nav-count-badge">${backlinks.length}</span>
                    </div>
                    <div class="slate-inspector-section-content">
                        ${backlinks.length === 0 ? `
                            <div style="color: #8A8D94; font-size: 11px; font-style: italic;">No incoming links or story references found.</div>
                        ` : `
                            <div style="display:flex;flex-direction:column;gap:4px;">
                                ${backlinks.map(b => `
                                    <div class="slate-context-row" data-open-note="${b.id}" style="cursor:pointer;">
                                        <span class="slate-context-type-tag">${escapeHtml(b.type || 'LINK')}</span>
                                        <span class="truncate" style="flex:1;font-weight:600;">${escapeHtml(b.title)}</span>
                                        <span style="font-size: 11px;color:#A1A1A6;">${escapeHtml(b.excerpt)}</span>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>

                <!-- 6. PHASE 8 GRAPH VIEW (derived, read-only) -->
                <div class="slate-inspector-section ${sectionStates['section-graph'] !== false ? 'is-expanded' : ''}" id="section-graph">
                    <div class="slate-inspector-section-header" data-toggle="section-graph">
                        <div class="slate-inspector-section-title"><span class="slate-inspector-chevron">▼</span><span>Graph View</span></div>
                        <span class="slate-nav-count-badge">${graphNeighbors.length}${graphNeighbors.length >= 100 ? '+' : ''}</span>
                    </div>
                    <div class="slate-inspector-section-content">
                        <div style="font-size: 11px;color:#8A8D94;margin-bottom:6px;">Depth 1 · derived from canonical note fields · view only</div>
                        ${graphNeighbors.length === 0 ? '<div style="color:#8A8D94;font-size: 11px;font-style:italic;">No graph neighbors found.</div>' : `
                            <div style="display:flex;flex-direction:column;gap:4px;">
                                ${graphNeighbors.map(edge => {
                                    const target = allLocalNotes.find(n => String(n.id) === String(edge.to.id));
                                    return `<div class="slate-context-row" ${target ? `data-open-note="${escapeHtml(String(edge.to.id))}"` : ''} style="cursor:${target ? 'pointer' : 'default'};">
                                        <span class="slate-context-type-tag">${escapeHtml(edge.category)}</span>
                                        <span class="truncate" style="flex:1;font-weight:600;">${escapeHtml(target?.title || edge.to.id)}</span>
                                        <span style="font-size: 11px;color:${edge.status === 'ACTIVE' ? '#A1A1A6' : '#fca5a5'};">${escapeHtml(edge.label)} · ${escapeHtml(edge.status)}</span>
                                        ${target ? `<button type="button" class="slate-phase9-mini-btn" data-graph-new="${escapeHtml(String(edge.to.id))}">＋</button><button type="button" class="slate-phase9-mini-btn" data-graph-split="${escapeHtml(String(edge.to.id))}">⇄</button>` : ''}
                                    </div>`;
                                }).join('')}
                            </div>
                        `}
                    </div>
                </div>

                <!-- 7. SOURCE / SYNC -->
                <div class="slate-inspector-section ${sectionStates['section-source-sync'] !== false ? 'is-expanded' : ''}" id="section-source-sync">
                    <div class="slate-inspector-section-header" data-toggle="section-source-sync">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Source / Sync</span>
                        </div>
                        <span class="slate-sync-badge sync-${(noteData.externalSession?.syncState || (noteData.isLocal ? 'synced' : 'connected')).toLowerCase().replace(/_/g, '-')}">
                            ${escapeHtml(noteData.externalSession?.syncState || (noteData.isLocal ? 'LOCAL DB' : 'CONNECTED'))}
                        </span>
                    </div>
                    <div class="slate-inspector-section-content">
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">Authority</label>
                            <div class="slate-inspector-readonly">${noteData.isLocal ? 'Slate Local Database' : `${(noteData.source || 'external').toUpperCase()} Authority`}</div>
                        </div>
                        <div class="slate-inspector-row">
                            <label class="slate-inspector-label">External ID</label>
                            <div class="slate-inspector-readonly" style="font-size: 11px;word-break:break-all;">${escapeHtml(noteData.externalSession?.externalId || (noteData.isLocal ? noteData.id : 'N/A'))}</div>
                        </div>
                        ${noteData.externalSession?.externalRevision ? `
                            <div class="slate-inspector-row">
                                <label class="slate-inspector-label">Revision</label>
                                <div class="slate-inspector-readonly">${escapeHtml(String(noteData.externalSession.externalRevision))}</div>
                            </div>
                        ` : ''}
                        ${noteData.externalSession?.formatSafetyWarning ? `
                            <div class="slate-format-warning">
                                ${snNavIcon('warning')} ${escapeHtml(noteData.externalSession.formatSafetyWarning)}
                            </div>
                        ` : ''}
                        ${noteData.origin ? `
                            <div class="slate-inspector-row">
                                <label class="slate-inspector-label">Origin</label>
                                <div class="slate-inspector-readonly" style="font-size: 11px;">
                                    ${escapeHtml(noteData.origin.source)} · ${escapeHtml(noteData.origin.externalId)}
                                </div>
                            </div>
                        ` : ''}
                        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
                            <button type="button" class="slate-proposal-btn" id="btn-inspector-save-copy" style="background:rgba(255,144,56,0.12);border-color:rgba(255,144,56,0.35);color:#FF9038;justify-content:center;">
                                ${noteData.source === 'notion' ? 'Import to Slate Notes' : 'Save Copy to Slate Notes'}
                            </button>
                            ${noteData.source === 'notion' ? `
                                <div style="display:flex;gap:4px;">
                                    <button type="button" class="slate-proposal-btn" id="btn-notion-ai-context" style="flex:1;justify-content:center;">+ AI Context</button>
                                    <button type="button" class="slate-proposal-btn" id="btn-notion-link" style="flex:1;justify-content:center;">${snNavIcon('link')} Link</button>
                                </div>
                                ${noteData.externalSession?.metadata?.url ? `<a class="slate-proposal-btn" href="${escapeHtml(noteData.externalSession.metadata.url)}" target="_blank" rel="noreferrer" style="justify-content:center;text-decoration:none;">Open in Notion ↗</a>` : ''}
                            ` : ''}
                            ${!noteData.isLocal ? `
                                <div style="display:flex;gap:4px;">
                                    ${noteData.source === 'notion' ? '' : '<button type="button" class="slate-proposal-btn" id="btn-inspector-save-source" style="flex:1;justify-content:center;">Save to Source</button>'}
                                    <button type="button" class="slate-proposal-btn" id="btn-inspector-reload-source" style="flex:1;justify-content:center;">
                                        ${snNavIcon('refresh')} Reload
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                </div>

                <!-- 8. EXPORT -->
                <div class="slate-inspector-section is-expanded" id="section-history">
                    <div class="slate-inspector-section-header" data-toggle="section-history">
                        <div class="slate-inspector-section-title"><span>VERSION HISTORY</span></div>
                    </div>
                    <div class="slate-inspector-section-content">
                        <button type="button" class="slate-proposal-btn" id="btn-create-snapshot" style="width:100%;justify-content:center;">CREATE SNAPSHOT</button>
                        <select id="slate-history-filter" aria-label="History filter" data-style="history" style="margin-top:6px;"><option value="ALL">All versions</option><option value="AUTO">Automatic</option><option value="MANUAL">Manual</option><option value="BEFORE_RESTORE">Before restore</option><option value="BEFORE_AI_APPLY">Before AI apply</option><option value="BEFORE_DESTRUCTIVE_EDIT">Before destructive edit</option><option value="RECOVERY">Recovery</option></select>
                        <div id="slate-history-list" style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">Loading history…</div>
                    </div>
                </div>

                <div class="slate-inspector-section ${sectionStates['section-export'] !== false ? 'is-expanded' : ''}" id="section-export">
                    <div class="slate-inspector-section-header" data-toggle="section-export">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Export</span>
                        </div>
                    </div>
                    <div class="slate-inspector-section-content">
                        <div class="slate-export-grid">
                            <button type="button" class="slate-export-btn" id="btn-export-markdown"> Markdown</button>
                            <button type="button" class="slate-export-btn" id="btn-export-html"> HTML</button>
                            <button type="button" class="slate-export-btn" id="btn-export-txt"> Plain Text</button>
                            <button type="button" class="slate-export-btn" id="btn-export-print"> Print / PDF</button>
                        </div>
                    </div>
                </div>
            `;

            renderAiChat(session, noteData.id);
            buildInspectorTabs(epoch);
            bindInspectorEvents(noteData, session, epoch);
            const snapshotButton = inspectorContainer.querySelector('#btn-create-snapshot');
            if (snapshotButton) snapshotButton.addEventListener('click', async () => {
                const named = await slateNotesDialogs(doc).prompt({ title: 'Create snapshot', inputLabel: 'Name (optional)', placeholder: 'Untitled snapshot', confirmLabel: 'Create snapshot' });
                if (named === null) return;
                const label = named.trim() || null;
                const surfaceNow = resolveSlateNotesEditorTarget(doc);
                await historyRequest('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: noteData.source || 'local', id: noteData.id }, title: noteData.title, content: serializeSlateNotesSurface(surfaceNow) || noteData.content || '', metadata: noteData.storyMetadata, storyRelationships: noteData.relationships, reason: 'MANUAL', label, editorSessionId: doc.__slateNotesPhase9?.getActivePane?.() || null }) });
                renderHistory(noteData, epoch);
            });
            renderHistory(noteData, epoch);
        }

        /* R5.2: three primary tabs. Sections keep their internal bindings;
         * grouping is a DOM move performed after every render. */
        const INSPECTOR_TABS = [
            ['details', 'Details', ['section-properties', 'section-backlinks', 'section-graph', 'section-source-sync', 'section-history', 'section-export']],
            ['outline', 'Outline', ['section-outline']],
            ['ai', 'AI', ['section-ai', 'section-context']],
        ];
        let inspectorTabState = { active: 'details' };
        try { const saved = JSON.parse(doc.defaultView.localStorage.getItem('slate_notes_inspector_tab_v1') || 'null'); if (saved && INSPECTOR_TABS.some(t => t[0] === saved.active)) inspectorTabState = saved; } catch (_) {}

        function buildInspectorTabs(epoch) {
            if (epoch !== renderEpoch) return;
            const header = inspectorContainer.querySelector('.slate-inspector-header');
            if (!header) return;
            inspectorContainer.querySelector('.slate-inspector-tabbar')?.remove();
            inspectorContainer.querySelectorAll('.slate-inspector-tabpane').forEach(p => p.remove());
            const bar = doc.createElement('div');
            bar.className = 'slate-inspector-tabbar';
            bar.setAttribute('role', 'tablist');
            bar.setAttribute('aria-label', 'Inspector sections');
            INSPECTOR_TABS.forEach(([id, label]) => {
                const b = doc.createElement('button');
                b.type = 'button';
                b.className = 'slate-inspector-tab';
                b.dataset.itab = id;
                b.setAttribute('role', 'tab');
                b.textContent = label;
                b.setAttribute('aria-selected', String(inspectorTabState.active === id));
                b.addEventListener('click', () => {
                    inspectorTabState.active = id;
                    try { doc.defaultView.localStorage.setItem('slate_notes_inspector_tab_v1', JSON.stringify(inspectorTabState)); } catch (_) {}
                    bar.querySelectorAll('.slate-inspector-tab').forEach(t => { const on = t.dataset.itab === id; t.classList.toggle('is-active', on); t.setAttribute('aria-selected', String(on)); });
                    inspectorContainer.querySelectorAll('.slate-inspector-tabpane').forEach(p => { p.style.display = p.dataset.itab === id ? '' : 'none'; });
                    /* R7 final corrections: activating the Outline tab never
                     * shows a collapsed (apparently empty) section — a
                     * persisted collapse is lifted on explicit activation. */
                    if (id === 'outline' && sectionStates['section-outline'] === false) toggleSection('section-outline', true);
                });
                bar.appendChild(b);
            });
            header.after(bar);
            const activePane = doc.createElement('div');
            activePane.className = 'slate-inspector-tabpane';
            activePane.dataset.itab = inspectorTabState.active;
            if (inspectorTabState.active !== 'details') activePane.style.display = 'none';
            bar.after(activePane);
            let insertionPoint = activePane;
            let cursor = bar.nextSibling;
            const moved = new Set();
            INSPECTOR_TABS.forEach(([id, , sectionIds]) => {
                const pane = id === inspectorTabState.active ? activePane : doc.createElement('div');
                if (pane !== activePane) {
                    pane.className = 'slate-inspector-tabpane';
                    pane.dataset.itab = id;
                    pane.style.display = 'none';
                }
                sectionIds.forEach(sid => {
                    const sec = inspectorContainer.querySelector('#' + sid);
                    if (sec) { pane.appendChild(sec); moved.add(sid); }
                });
                if (pane !== activePane) { insertionPoint.after(pane); insertionPoint = pane; }
            });
            // Any section not in the tab map (future/legacy) stays visible in Details.
            inspectorContainer.querySelectorAll('.slate-inspector-section').forEach(sec => {
                if (!moved.has(sec.id)) activePane.appendChild(sec);
            });
            // Sync the visible tab button state.
            bar.querySelectorAll('.slate-inspector-tab').forEach(t => {
                const on = t.dataset.itab === inspectorTabState.active;
                t.classList.toggle('is-active', on);
                t.setAttribute('aria-selected', String(on));
            });
            bindOutlineSpy();
        }

        /* R5.2: active heading highlighting for the Outline tab. The scroll
         * listener is bound to the pane surface element; re-renders replace
         * the surface content but the element itself persists, so the old
         * listener is replaced via the epoch stamp. */
        let outlineSpyEpoch = 0;
        function bindOutlineSpy() {
            const surface = activePaneSurface;
            if (!surface) return;
            const myEpoch = ++outlineSpyEpoch;
            if (surface.__slateOutlineSpy) surface.removeEventListener('scroll', surface.__slateOutlineSpy);
            const items = Array.from(inspectorContainer.querySelectorAll('.slate-outline-item'));
            const headings = Array.from(surface.querySelectorAll('h1, h2, h3, h4, h5, h6'));
            if (!items.length || !headings.length) return;
            const onScroll = () => {
                if (myEpoch !== outlineSpyEpoch) { surface.removeEventListener('scroll', onScroll); return; }
                const top = surface.getBoundingClientRect().top;
                let current = 0;
                headings.forEach((h, i) => { if (h.getBoundingClientRect().top - top <= 80) current = i; });
                items.forEach((item, i) => item.classList.toggle('is-active', i === current));
            };
            surface.__slateOutlineSpy = onScroll;
            surface.addEventListener('scroll', onScroll, { passive: true });
            onScroll();
        }

        function bindInspectorEvents(noteData, session, epoch) {
            inspectorContainer.querySelectorAll('[data-toggle]').forEach(header => {
                header.addEventListener('click', () => {
                    const secId = header.dataset.toggle;
                    toggleSection(secId);
                });
            });

            inspectorContainer.querySelectorAll('.slate-outline-item').forEach((item, idx) => {
                item.addEventListener('click', () => {
                    const surface = activePaneSurface || resolveSlateNotesEditorTarget(doc);
                    const headings = surface?.querySelectorAll('h1, h2, h3, h4, h5, h6');
                    if (headings && headings[idx]) {
                        headings[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                });
            });

            inspectorContainer.querySelectorAll('[data-open-note]').forEach(item => {
                item.addEventListener('click', () => {
                    const noteId = item.dataset.openNote;
                    const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
                    const target = allLocalNotes.find(n => n.id === noteId);
                    if (target) navigatorCtrl?.openDocument(target);
                });
            });
            inspectorContainer.querySelectorAll('[data-graph-new]').forEach(btn => btn.addEventListener('click', (e) => {
                e.stopPropagation(); const target = (navigatorCtrl?.getLocalNotes?.() || []).find(n => String(n.id) === btn.dataset.graphNew); if (target) { doc.__slateNotesPhase9?.activateTab?.(`${target.source || 'local'}:${target.id}`); navigatorCtrl?.openDocument?.(target); }
            }));
            inspectorContainer.querySelectorAll('[data-graph-split]').forEach(btn => btn.addEventListener('click', (e) => {
                e.stopPropagation(); const target = (navigatorCtrl?.getLocalNotes?.() || []).find(n => String(n.id) === btn.dataset.graphSplit); if (target) { doc.__slateNotesPhase9?.openInSplit?.(target); }
            }));

            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            const targetNote = allLocalNotes.find(n => n.id === noteData.id);

            const bookmarkPane = () => (noteData.pane === 'right' ? doc.getElementById('slate-phase9-right-pane') : doc.getElementById('reading-article-canvas'));
            const bookmarkKey = slateNotesDocumentKey(noteData);
            inspectorContainer.querySelector('#btn-bookmark-add')?.addEventListener('click', () => {
                const pane = bookmarkPane();
                if (!pane || !bookmarkKey) return;
                SlateNotesReadingState.addBookmark(doc.defaultView?.localStorage, bookmarkKey, { label: slateNotesBookmarkLabel(pane), ratio: slateNotesScrollRatio(pane), scrollTop: pane.scrollTop });
                render();
            });
            inspectorContainer.querySelectorAll('[data-bookmark-go]').forEach(btn => btn.addEventListener('click', () => {
                const pane = bookmarkPane();
                const mark = SlateNotesReadingState.listBookmarks(doc.defaultView?.localStorage, bookmarkKey).find(m => m.id === btn.dataset.bookmarkGo);
                if (pane && mark) pane.scrollTo({ top: SlateNotesReadingState.targetScrollTop(pane, mark), behavior: 'smooth' });
            }));
            inspectorContainer.querySelectorAll('[data-bookmark-remove]').forEach(btn => btn.addEventListener('click', () => {
                SlateNotesReadingState.removeBookmark(doc.defaultView?.localStorage, bookmarkKey, btn.dataset.bookmarkRemove);
                render();
            }));
            inspectorContainer.querySelector('#prop-select-document-status')?.addEventListener('change', (event) => {
                setSlateNotesDocumentStatus(doc.defaultView?.localStorage, noteData, event.target.value);
                navigatorCtrl?.renderTree?.();
            });
            const bindPropInput = (selector, field, isMeta = false, isRel = false) => {
                const el = inspectorContainer.querySelector(selector);
                if (!el || !targetNote) return;
                el.addEventListener('change', () => {
                    if (isMeta) {
                        targetNote.storyMetadata = targetNote.storyMetadata || {};
                        targetNote.storyMetadata[field] = el.value;
                    } else if (isRel) {
                        targetNote.relationships = targetNote.relationships || {};
                        targetNote.relationships[field] = el.value;
                    } else if (field === 'tags') {
                        targetNote.tags = el.value.split(',').map(t => t.trim()).filter(Boolean);
                    } else {
                        targetNote[field] = el.value;
                    }
                    targetNote.updatedAt = new Date().toISOString();
                    saveStoredLocalNotes(allLocalNotes);
                    navigatorCtrl?.renderTree();
                });
            };

            bindPropInput('#prop-input-title', 'title');
            bindPropInput('#prop-input-workspace', 'workspace');
            bindPropInput('#prop-input-folder', 'folder');
            bindPropInput('#prop-input-tags', 'tags');
            bindPropInput('#prop-select-story-status', 'status');

            bindPropInput('#prop-input-chapter-num', 'chapterNumber', true);
            bindPropInput('#prop-input-chapter-summary', 'summary', true);

            bindPropInput('#prop-select-scene-chapter', 'chapterId', false, true);
            bindPropInput('#prop-select-scene-location', 'locationId', false, true);
            bindPropInput('#prop-input-scene-pov', 'pov', true);
            bindPropInput('#prop-input-scene-timeline-order', 'timelineOrder', true);
            bindPropInput('#prop-input-scene-summary', 'summary', true);

            bindPropInput('#prop-input-char-role', 'role', true);
            bindPropInput('#prop-select-char-status', 'status', true);

            bindPropInput('#prop-input-loc-type', 'locationType', true);
            bindPropInput('#prop-input-loc-parent', 'parentLocation', true);

            bindPropInput('#prop-input-timeline-date', 'timelineDate', true);
            bindPropInput('#prop-input-timeline-order', 'timelineOrder', true);

            const chatInput = inspectorContainer.querySelector('#slate-ai-chat-input');
            const sendBtn = inspectorContainer.querySelector('#btn-ai-chat-send');
            if (chatInput && sendBtn) {
                const doSend = () => {
                    const val = chatInput.value.trim();
                    if (!val) return;
                    chatInput.value = '';
                    runAiAction('custom-prompt', val);
                };
                sendBtn.addEventListener('click', doSend);
                chatInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') doSend();
                });
            }

            const stopBtn = inspectorContainer.querySelector('#btn-ai-stop-gen');
            if (stopBtn) {
                stopBtn.addEventListener('click', () => {
                    if (session && session.abortController) {
                        session.abortController.abort();
                    }
                });
            }

            const actionsMenuBtn = inspectorContainer.querySelector('#btn-ai-actions-menu');
            const actionsPopover = inspectorContainer.querySelector('#slate-ai-actions-popover');
            if (actionsMenuBtn && actionsPopover) {
                actionsMenuBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const nextOpen = actionsPopover.hidden;
                    actionsPopover.hidden = !nextOpen;
                    actionsMenuBtn.setAttribute('aria-expanded', String(nextOpen));
                });
                doc.addEventListener('click', (e) => {
                    if (!actionsPopover.hidden && !actionsPopover.contains(e.target) && !actionsMenuBtn.contains(e.target)) {
                        actionsPopover.hidden = true;
                        actionsMenuBtn.setAttribute('aria-expanded', 'false');
                    }
                });
                doc.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape' && !actionsPopover.hidden) {
                        actionsPopover.hidden = true;
                        actionsMenuBtn.setAttribute('aria-expanded', 'false');
                        actionsMenuBtn.focus();
                    }
                });
            }

            const inspectorBotBtn = inspectorContainer.querySelector('#btn-inspector-bot-center');
            if (inspectorBotBtn) {
                inspectorBotBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const win = doc.defaultView || window;
                    win.dispatchEvent(new CustomEvent('slate-notes:open-bot-center', {
                        detail: {
                            tab: 'overview',
                            botId: isStoryNote ? 'bot-story-assistant' : 'bot-document-editor',
                            documentId: noteData?.id,
                            documentTitle: noteData?.title,
                            documentSource: noteData?.source || 'local',
                        }
                    }));
                });
            }

            inspectorContainer.querySelectorAll('[data-quick-action]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (actionsPopover && !actionsPopover.hidden) {
                        actionsPopover.hidden = true;
                        actionsMenuBtn?.setAttribute('aria-expanded', 'false');
                    }
                    const action = btn.dataset.quickAction;
                    runAiAction(action);
                });
            });

            inspectorContainer.querySelectorAll('[data-view-ctx]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.dataset.viewCtx, 10);
                    const msg = session?.messages[idx];
                    if (msg && msg.contextSnapshot) showContextTraceModal(msg.contextSnapshot);
                });
            });

            inspectorContainer.querySelectorAll('[data-ctx-id]').forEach(cb => {
                cb.addEventListener('change', () => {
                    const id = cb.dataset.ctxId;
                    if (cb.checked) excludedContextIds.delete(id);
                    else excludedContextIds.add(id);
                    updateContextTokenBar();
                });
            });

            const manageBtn = inspectorContainer.querySelector('#btn-manage-context');
            if (manageBtn) manageBtn.addEventListener('click', () => showContextModal());

            inspectorContainer.querySelectorAll('[data-proposal-action]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const act = btn.dataset.proposalAction;
                    if (!session?.activeProposal) return;

                    if (act === 'apply') {
                        applyProposal(session.activeProposal);
                    } else if (act === 'discard') {
                        session.activeProposal.status = 'DISCARDED';
                        session.activeProposal = null;
                        renderAiChat(session, noteData.id);
                    } else if (act === 'copy') {
                        navigator.clipboard.writeText(session.activeProposal.generatedContent);
                        btn.textContent = 'Copied!';
                        setTimeout(() => btn.textContent = 'Copy', 1500);
                    } else if (act === 'regenerate') {
                        runAiAction(session.activeProposal.action || 'continue');
                    }
                });
            });

            inspectorContainer.querySelectorAll('[data-create-entity]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const entType = btn.dataset.createEntity;
                    if (!session?.activeProposal) return;
                    
                    const excerpt = session.activeProposal.generatedContent;
                    const cleanTitle = `Extracted ${entType} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
                    
                    if (navigatorCtrl?.createNewStoryNote) {
                        const newEnt = navigatorCtrl.createNewStoryNote(entType, cleanTitle, STORY_WORKSPACE_NAME, { summary: excerpt }, { sceneIds: [noteData.id] });
                        
                        if (entType === 'character') {
                            noteData.relationships = noteData.relationships || {};
                            noteData.relationships.characterIds = noteData.relationships.characterIds || [];
                            if (!noteData.relationships.characterIds.includes(newEnt.id)) {
                                noteData.relationships.characterIds.push(newEnt.id);
                                saveStoredLocalNotes(allLocalNotes);
                            }
                        } else if (entType === 'location') {
                            noteData.relationships = noteData.relationships || {};
                            noteData.relationships.locationId = newEnt.id;
                            saveStoredLocalNotes(allLocalNotes);
                        }

                        session.activeProposal.status = 'APPLIED';
                        session.activeProposal = null;
                        renderAiChat(session, noteData.id);
                        render();
                    }
                });
            });

            /* W1.2: Markdown / HTML / Plain text export. Content is read at
             * click time from the active pane (live editor HTML, unsaved edits
             * included), falling back to the stored copy. */
            const runExport = async (format) => {
                const live = getActiveNoteData() || noteData;
                const html = live.content || noteData.content || '';
                if (!String(html).replace(/<[^>]*>/g, '').trim()) {
                    await slateNotesDialogs(doc).alert({ title: 'Nothing to export yet', message: live.loading || noteData.loading ? 'This document is still loading. Try again once its content appears.' : 'This document has no content to export.' });
                    return;
                }
                try {
                    if (format === 'print') { slateNotesPrintDocument(doc, slateNotesBuildExport(doc, { title: live.title || noteData.title, html, format: 'html' }).body); return; }
                    slateNotesDownload(doc, slateNotesBuildExport(doc, { title: live.title || noteData.title, html, format }));
                } catch (error) {
                    await slateNotesDialogs(doc).alert({ title: 'Export failed', message: error?.message || String(error) });
                }
            };
            [['#btn-export-markdown', 'md'], ['#btn-export-html', 'html'], ['#btn-export-txt', 'txt']].forEach(([selector, format]) => {
                inspectorContainer.querySelector(selector)?.addEventListener('click', () => { void runExport(format); });
            });

            /* W1.2: Print / Save as PDF prints only the active pane's document,
             * rendered from the same standalone HTML as the HTML export, so split
             * view, sidebars and Page View chrome never reach the printout. */
            inspectorContainer.querySelector('#btn-export-print')?.addEventListener('click', () => { void runExport('print'); });

            const saveCopyBtn = inspectorContainer.querySelector('#btn-inspector-save-copy');
            if (saveCopyBtn) {
                saveCopyBtn.addEventListener('click', () => {
                    if (noteData.source === 'notion') importNotionToSlateNotes();
                    else if (window.__slateSaveCopyCurrentNote) window.__slateSaveCopyCurrentNote();
                });
            }

            const notionContextBtn = inspectorContainer.querySelector('#btn-notion-ai-context');
            if (notionContextBtn) notionContextBtn.addEventListener('click', () => addNotionToAiContext(noteData));
            const notionLinkBtn = inspectorContainer.querySelector('#btn-notion-link');
            if (notionLinkBtn) notionLinkBtn.addEventListener('click', () => linkNotionReference());

            const saveSourceBtn = inspectorContainer.querySelector('#btn-inspector-save-source');
            if (saveSourceBtn) {
                saveSourceBtn.addEventListener('click', async () => {
                    const session = noteData.externalSession;
                    if (!session) return;
                    const surface = resolveSlateNotesEditorTarget(doc);
                    const content = serializeSlateNotesSurface(surface) || session.workingContent;
                    session.syncState = 'SAVING';
                    render();
                    try {
                        if (session.source === 'obsidian') {
                            const res = await SlateNotesSourceAdapters.obsidian.save(session.externalId, content, session.externalRevision);
                            session.externalRevision = res.modifiedAt;
                            session.originalContent = content;
                            session.workingContent = content;
                            session.dirty = false;
                            session.syncState = 'SYNCED';
                        }
                    } catch (e) {
                        if (e.code === 'REMOTE_CHANGED') {
                            session.syncState = 'CONFLICT';
                            if (window.__slateShowConflictModal) {
                                window.__slateShowConflictModal({
                                    source: session.source,
                                    externalId: session.externalId,
                                    localContent: content,
                                    remoteContent: e.currentContent || '',
                                    onKeepLocal: async () => {
                                        const forceRes = await SlateNotesSourceAdapters.obsidian.save(session.externalId, content, null);
                                        session.externalRevision = forceRes.modifiedAt;
                                        session.syncState = 'SYNCED';
                                        session.dirty = false;
                                        render();
                                    },
                                    onKeepRemote: () => {
                                        session.workingContent = e.currentContent;
                                        session.originalContent = e.currentContent;
                                        session.externalRevision = e.currentMtime;
                                        session.syncState = 'SYNCED';
                                        session.dirty = false;
                                        if (surface) surface.innerHTML = e.currentContent;
                                        render();
                                    }
                                });
                            }
                        } else {
                            session.syncState = 'ERROR';
                        }
                    }
                    render();
                });
            }
        }

        checkProviderStatus();
        render();
        const _persistOnUnload = () => persistAiSessions();
        doc.defaultView.addEventListener('beforeunload', _persistOnUnload);

        return {
            refresh: () => render(),
            getActiveNoteData: () => getActiveNoteData(),
            runAiAction: (action, prompt) => runAiAction(action, prompt),
            showContextModal: () => showContextModal(),
            getAiSession: (docOrNoteData) => getOrCreateAiSession(docOrNoteData),
            getVisibleAiConversationKey: () => visibleAiConversationKey
        };
    }

    function setupPhase9Workspace(doc, bridgeApi, navigatorCtrl) {
        const main = doc.querySelector('main');
        if (!main || !navigatorCtrl) return null;
        if (!doc.getElementById('slate-phase9-style')) {
            const style = doc.createElement('style'); style.id = 'slate-phase9-style'; style.textContent = `.slate-phase9-tabs{overflow-x:auto}.slate-phase9-tab,.slate-phase9-tab-add,.slate-phase9-split-btn{border:1px solid rgba(255,255,255,.09);background:#262628;color:#A1A1A6;border-radius:5px;padding:4px 7px;font-size: 11px;white-space:nowrap;cursor:pointer}.slate-phase9-tab-close{margin-left:6px;color:#8A8D94}.slate-phase9-split #reading-article-canvas{grid-column:1}.slate-phase9-pane{grid-column:2;overflow:auto}.slate-phase9-empty-pane{color:#8A8D94;font-size:12px;padding:30px}.slate-phase9-search-modal{position:fixed;inset:0;background:rgba(16,17,18,.78);z-index:1200;display:flex;justify-content:center;align-items:flex-start;padding-top:8vh}.slate-phase9-search-card{width:min(720px,90vw);max-height:80vh;overflow:auto;background:#262628;color:#F2F2F3;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:12px;box-shadow:0 25px 80px rgba(0,0,0,.65)}.slate-phase9-search-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.slate-phase9-search-head button{background:none;border:0;color:#A1A1A6;font-size:18px;cursor:pointer}.slate-phase9-search-card input,.slate-phase9-search-card select{background:#151618;color:#F2F2F3;border:1px solid rgba(255,255,255,.1);border-radius:5px;padding:7px;font-size:12px}.slate-phase9-search-card input{width:100%;box-sizing:border-box}.slate-phase9-search-filters{display:flex;gap:6px;margin:8px 0}.slate-phase9-search-status{font-size: 11px;color:#A1A1A6;margin:8px 0}.slate-phase9-result{border-top:1px solid rgba(255,255,255,.07);padding:9px 2px}.slate-phase9-result strong{display:block;color:#F2F2F3}.slate-phase9-result span,.slate-phase9-result small{font-size: 11px;color:#A1A1A6}.slate-phase9-result p{font-size:11px;margin:5px 0;color:#D4D4D8}.slate-phase9-result button{font-size: 11px;margin-right:5px;background:rgba(255,144,56,.14);color:#FF9038;border:1px solid rgba(255,144,56,.4);border-radius:4px;padding:3px 6px;cursor:pointer}.slate-phase9-no-results{padding:18px;color:#A1A1A6;font-size:11px}`; placeSlateNotesStyle(doc, style); injectPhase11Styles(doc);
            const layoutStyle = doc.createElement('style'); layoutStyle.id = 'slate-phase9-layout-style'; layoutStyle.textContent = `main.slate-phase9-main>.slate-phase9-tabs{flex:0 0 auto;width:100%;box-sizing:border-box}main.slate-phase9-main>#reading-article-canvas{flex:1 1 auto;min-height:0;width:100%!important;max-width:none!important;height:auto!important;overflow:auto;background:var(--sn-surface,#1C1C1E)!important;box-shadow:none!important}main.slate-phase9-main:not(.slate-phase9-split)>#reading-article-canvas{height:auto!important;max-width:min(100%,920px)!important;align-self:center}main.slate-phase9-main.slate-phase9-split>.slate-phase9-tabs{grid-column:1/-1;grid-row:1}main.slate-phase9-main.slate-phase9-split>#reading-article-canvas{grid-column:1;grid-row:2;height:100%!important}main.slate-phase9-main.slate-phase9-split>.slate-phase9-pane{grid-column:2;grid-row:2;height:100%!important;min-height:0;padding:26px 28px!important;overflow:auto!important;border-radius:8px!important;background:var(--sn-surface,#1C1C1E)!important;box-shadow:none!important}`; placeSlateNotesStyle(doc, layoutStyle);
        }
        main.classList.add('slate-phase9-main');
        main.parentElement?.classList.add('slate-phase9-shell');
        const storageKey = 'slate_notes_open_tabs_v1';
        const activeKey = 'slate_notes_active_tab_v1';
        const acceptanceMode = new URLSearchParams(doc.defaultView?.location?.search || window.location?.search || '').get('slateNotesAcceptance');
        const acceptanceBackupKey = 'slate_notes_acceptance_backup_v1';
        const acceptanceStateKeys = [storageKey, activeKey, 'slate_notes_workspace_v1'];
        if (acceptanceMode === 'notion-split') {
            try {
                if (!sessionStorage.getItem(acceptanceBackupKey)) {
                    const backup = {};
                    acceptanceStateKeys.forEach(key => { backup[key] = localStorage.getItem(key); });
                    sessionStorage.setItem(acceptanceBackupKey, JSON.stringify(backup));
                }
                localStorage.removeItem(storageKey);
                localStorage.removeItem(activeKey);
                localStorage.setItem('slate_notes_workspace_v1', JSON.stringify({ splitMode: false, activePane: 'left', rightTabId: null }));
            } catch (_) {}
        } else if (acceptanceMode === 'restore') {
            try {
                const backup = JSON.parse(sessionStorage.getItem(acceptanceBackupKey) || '{}');
                acceptanceStateKeys.forEach(key => {
                    if (backup[key] == null) localStorage.removeItem(key);
                    else localStorage.setItem(key, backup[key]);
                });
                sessionStorage.removeItem(acceptanceBackupKey);
            } catch (_) {}
        }
        let tabs = [];
        try { tabs = JSON.parse(localStorage.getItem(storageKey) || '[]').filter(t => t && t.identity); } catch (_) { tabs = []; }
        let activeTabId = localStorage.getItem(activeKey) || null;
        let workspaceState = {}; try { workspaceState = JSON.parse(localStorage.getItem('slate_notes_workspace_v1') || '{}'); } catch (_) {}
        let splitMode = workspaceState.splitMode === true;
        let activePane = workspaceState.activePane === 'right' ? 'right' : 'left';
        let rightTabId = workspaceState.rightTabId || null;
        const clampPanelWidth = (value, fallback) => Math.max(220, Math.min(480, Number.isFinite(Number(value)) ? Number(value) : fallback));
        const clampSplitRatio = (value) => Math.max(0.2, Math.min(0.8, Number.isFinite(Number(value)) ? Number(value) : 0.5));
        let navigatorWidth = clampPanelWidth(localStorage.getItem('slate_notes_nav_width_v1') || workspaceState.navigatorWidth, 280);
        let inspectorWidth = clampPanelWidth(localStorage.getItem('slate_notes_inspector_width_v1') || workspaceState.inspectorWidth, 320);
        let splitRatio = clampSplitRatio(workspaceState.splitRatio);
        let activePaneDocumentId = null;
        const navigationKey = 'slate_notes_navigation_v1';
        let navigationState = {}; try { navigationState = JSON.parse(localStorage.getItem(navigationKey) || '{}'); } catch (_) {}
        let navigationHistory = Array.isArray(navigationState.history) ? navigationState.history : [];
        let navigationIndex = Number.isInteger(navigationState.index) ? navigationState.index : navigationHistory.length - 1;
        let recentIdentities = Array.isArray(navigationState.recent) ? navigationState.recent : [];
        let pinnedIdentities = Array.isArray(navigationState.pinned) ? navigationState.pinned : [];
        let restoringNavigation = true;
        /* R3.5: recently closed tabs (identity + data) for reopen. */
        let closedTabs = [];
        // Editor sessions are pane-scoped. A document can be open in both panes,
        // so indexing only by document identity lets the B binding mutate A's
        // session metadata and content target.
        const sessions = new Map();
        const canvas = () => doc.getElementById('reading-article-canvas');
        const allNotes = () => navigatorCtrl.getLocalNotes ? navigatorCtrl.getLocalNotes() : [];
        const identityFor = (item) => `${item.source === 'local' ? 'local' : item.source}:${item.id}`;
        const sessionKeyFor = (paneId, identity) => `${paneId}:${identity}`;
        const paneLoadState = new Map([
            ['A', { generation: 0, status: 'IDLE', identity: null }],
            ['B', { generation: 0, status: 'IDLE', identity: null }],
        ]);
        if (!doc.getElementById('slate-notes-loading-style')) {
            const style = doc.createElement('style');
            style.id = 'slate-notes-loading-style';
            style.textContent = `.slate-notes-pane-loading,.slate-notes-pane-error{min-height:280px;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:32px;color:#A1A1A6;background:linear-gradient(145deg,rgba(26,27,30,.98),rgba(24,25,27,.98));font-family:inherit}.slate-notes-pane-loading-head{display:flex;align-items:center;gap:10px;color:#F2F2F3;font-size:13px}.slate-notes-loading-dot{width:8px;height:8px;border-radius:50%;background:#FF9038;box-shadow:0 0 0 0 rgba(255,144,56,.55);animation:slate-notes-loading-pulse 1.2s ease-out infinite}.slate-notes-loading-line{height:10px;border-radius:999px;background:linear-gradient(90deg,rgba(255,255,255,.06),rgba(255,255,255,.14),rgba(255,255,255,.06));background-size:240px 100%;animation:slate-notes-loading-shimmer 1.35s linear infinite}.slate-notes-loading-line:nth-child(2){width:82%}.slate-notes-loading-line:nth-child(3){width:96%}.slate-notes-loading-line:nth-child(4){width:70%}.slate-notes-loading-line:nth-child(5){width:88%}.slate-notes-pane-error strong{color:#F2F2F3;font-size:14px}.slate-notes-pane-error small{color:#A1A1A6}.slate-notes-pane-error button{align-self:flex-start;border:1px solid rgba(255,144,56,.5);border-radius:6px;padding:7px 12px;color:#FF9038;background:rgba(255,144,56,.12);cursor:pointer}.slate-organizer-chip{display:inline-flex;align-items:center;margin-left:5px;padding:1px 5px;border:1px solid rgba(255,144,56,.35);border-radius:999px;color:#FF9038;font-size: 11px;line-height:1.4;font-weight:700;white-space:nowrap}@keyframes slate-notes-loading-pulse{70%{box-shadow:0 0 0 7px rgba(255,144,56,0)}}@keyframes slate-notes-loading-shimmer{0%{background-position:240px 0}100%{background-position:-240px 0}}`;
            placeSlateNotesStyle(doc, style);
        }
        const paneElement = (paneId) => paneId === 'B' ? doc.getElementById('slate-phase9-right-pane') : canvas();
        const paneLoadingMarkup = (title) => `<div class="slate-notes-pane-loading" role="status" aria-live="polite"><div class="slate-notes-pane-loading-head"><span class="slate-notes-loading-dot" aria-hidden="true"></span><span>Loading page…</span></div><strong>${escapeHtml(title || 'Document')}</strong><span class="slate-notes-loading-line"></span><span class="slate-notes-loading-line"></span><span class="slate-notes-loading-line"></span><span class="slate-notes-loading-line"></span></div>`;
        const beginPaneLoading = (paneId, identity, title) => {
            const state = paneLoadState.get(paneId) || { generation: 0 };
            state.generation += 1;
            state.status = 'LOADING';
            state.identity = identity || null;
            paneLoadState.set(paneId, state);
            const target = paneElement(paneId);
            if (target) {
                target.dataset.slateLoading = 'true';
                target.dataset.slateLoadGeneration = String(state.generation);
                target.innerHTML = paneLoadingMarkup(title);
            }
            return state.generation;
        };
        const finishPaneLoad = (paneId, identity, html, generation) => {
            const state = paneLoadState.get(paneId);
            if (!state || state.generation !== generation || state.identity !== identity) return false;
            const target = paneElement(paneId);
            if (!target) return false;
            target.innerHTML = html || '<p></p>';
            delete target.dataset.slateLoading;
            state.status = 'READY';
            doc.__slateNotesInspector?.refresh?.();
            return true;
        };
        const failPaneLoad = (paneId, identity, message, generation) => {
            const state = paneLoadState.get(paneId);
            if (!state || state.generation !== generation || state.identity !== identity) return false;
            const target = paneElement(paneId);
            if (!target) return false;
            target.innerHTML = `<div class="slate-notes-pane-error" role="alert"><strong>Couldn’t load this page</strong><small>${escapeHtml(message || 'The document could not be loaded.')}</small><button type="button" data-slate-pane-retry>Retry</button></div>`;
            delete target.dataset.slateLoading;
            state.status = 'ERROR';
            state.message = message || null;
            doc.__slateNotesInspector?.refresh?.();
            target.querySelector('[data-slate-pane-retry]')?.addEventListener('click', () => {
                state.status = 'IDLE';
                const retryTab = tabs.find(tab => tab.identity === identity);
                if (retryTab) activateTab(identity, paneId === 'B' ? 'right' : 'left');
            });
            return true;
        };
        // Every pane must consume the same normalized document representation.
        // Remote Notion content is normalized by openExternalDocument(); the
        // value is then retained on the tab/session so split and reload
        // reconciliation cannot fall back to stale raw provider text.
        const normalizedContentFor = (tab, session) => session?.normalizedContent || tab?.normalizedContent || session?.content || tab?.content || (tab?.source === 'local' ? allNotes().find(n => String(n.id) === String(tab.id))?.content : '') || '';
        const getOrCreateSession = (paneId, identity, tab) => {
            if (!identity || !tab) return null;
            const key = sessionKeyFor(paneId, identity);
            let session = sessions.get(key);
            if (!session) {
                const canonical = allNotes().find(n => String(n.id) === String(tab.id));
                session = { identity, item: tab, content: tab.normalizedContent || canonical?.content || tab.content || '', normalizedContent: tab.normalizedContent || (tab.source === 'local' ? canonical?.content : ''), dirty: !!tab.dirty, paneId, sessionId: `editor-session-${identity}-${paneId}` };
                sessions.set(key, session);
            } else {
                session.item = tab;
                session.paneId = paneId;
            }
            return session;
        };
        const restorePaneContent = (paneId, identity) => {
            const target = paneId === 'B' ? doc.getElementById('slate-phase9-right-pane') : canvas();
            const tab = tabs.find(t => t.identity === identity);
            if (!target || !tab) return;
            const loadState = paneLoadState.get(paneId);
            if (loadState?.status === 'LOADING' && loadState.identity === identity) return;
            const session = getOrCreateSession(paneId, identity, tab);
            /* R1.4: skip DOM replacement when the surface already holds this
             * content — re-setting innerHTML destroys cursor/scroll state. */
            const next = normalizedContentFor(tab, session) || `<h1>${escapeHtml(tab.title)}</h1><p></p>`;
            let currentHtml = null;
            try { currentHtml = serializeSlateNotesSurface(target); } catch (_) { currentHtml = null; }
            if (currentHtml !== next) target.innerHTML = next;
        };
        const ensureEditorSurfaceForPane = (paneId = 'A', identity = activeTabId) => {
            if (!identity) return null;
            let target = paneId === 'B' ? doc.getElementById('slate-phase9-right-pane') : canvas();
            if (paneId === 'A' && !target && main) {
                const existingHero = doc.getElementById('dashboard-hero-header');
                const dashHost = existingHero?.closest('main > div');
                if (dashHost) dashHost.style.display = 'none';
                if (existingHero) existingHero.style.display = 'none';
                target = doc.createElement('article');
                target.id = 'reading-article-canvas';
                target.className = 'w-full max-w-[600px] print-container transition-all duration-300 bg-white text-[#121212] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.65)] rounded-sm overflow-hidden border border-black/5 dark:border-white/5';
                main.appendChild(target);
            }
            if (!target || !target.isConnected) return null;
            /* R7 final corrections: while a Story Vault canvas view
             * (Dashboard/Bible/Timeline/Cast/Places) owns the pane surface,
             * the reconciliation pass must not re-stamp the open tab's
             * identity over it. Re-activating the tab restores it normally. */
            if (target.dataset?.source === 'story-view' || String(target.dataset?.documentId || '').startsWith('story-view-')) return null;
            const tab = tabs.find(t => t.identity === identity);
            if (!tab) return null;
            const session = getOrCreateSession(paneId, identity, tab);
            if (session.editorTarget && session.editorTarget !== target && !session.editorTarget.isConnected) session.editorTarget = null;
            session.editorTarget = target;
            session.paneId = paneId;
            session.documentId = tab.id;
            target.dataset.slatePane = paneId;
            target.dataset.slateEditorSurface = 'true';
            target.dataset.slateSessionId = session.sessionId || `editor-session-${identity}-${paneId}`;
            target.dataset.slateDocumentId = String(tab.id);
            /* R1.7: canonical identity for resolveDocumentIdentity — without
             * `documentId` the resolver falls back to slugging the first H1,
             * which forks draft keys when a document is retitled. */
            target.dataset.documentId = String(tab.id);
            target.dataset.source = tab.source || 'local';
            target.contentEditable = 'true';
            doc.__slateNotesPhase9Sessions = sessions;
            return target;
        };
        const saveState = () => { localStorage.setItem(storageKey, JSON.stringify(tabs.map(t => ({ identity: t.identity, id: t.id, source: t.source, title: t.title, dirty: !!t.dirty, normalizedContent: t.source === 'notion' ? (t.normalizedContent || t.content || '') : undefined })))); if (activeTabId) localStorage.setItem(activeKey, activeTabId); localStorage.setItem('slate_notes_workspace_v1', JSON.stringify({ splitMode, activePane, rightTabId, splitRatio })); localStorage.setItem('slate_notes_navigation_v1', JSON.stringify({ history: navigationHistory.slice(-100), index: navigationIndex, recent: recentIdentities.slice(0, 30), pinned: pinnedIdentities })); };
        const currentIdentityForPane = () => activePane === 'right' ? rightTabId : activeTabId;
        // Canonical active identity: the single source the Inspector, breadcrumb
        // and navigator highlight derive from.
        const getActiveIdentity = () => {
            const pane = activePane === 'right' && splitMode && rightTabId ? 'right' : 'left';
            const identity = pane === 'right' ? rightTabId : activeTabId;
            const tab = identity ? tabs.find(t => t.identity === identity) : null;
            if (!tab) return null;
            const load = paneLoadState.get(pane === 'right' ? 'B' : 'A');
            const forThis = load && load.identity === identity;
            return {
                pane,
                identity,
                source: tab.source || 'local',
                documentId: String(tab.id),
                title: tab.title || String(tab.id),
                cachedContent: tab.normalizedContent || tab.content || '',
                loading: !!(forThis && load.status === 'LOADING'),
                error: forThis && load.status === 'ERROR' ? (load.message || 'Load failed') : null,
            };
        };
        bridgeApi.phase9GetActiveIdentity = getActiveIdentity;
        const recordNavigation = (identity) => { if (!identity || restoringNavigation || navigationHistory[navigationIndex] === identity) return; navigationHistory = navigationHistory.slice(0, navigationIndex + 1); navigationHistory.push(identity); navigationIndex = navigationHistory.length - 1; recentIdentities = [identity, ...recentIdentities.filter(x => x !== identity)].slice(0, 30); saveState(); };
        const togglePinned = (identity) => { if (!identity) return; pinnedIdentities = pinnedIdentities.includes(identity) ? pinnedIdentities.filter(x => x !== identity) : [identity, ...pinnedIdentities]; saveState(); renderTabs(); navigatorCtrl.renderTree?.(); };
        const navigateHistory = (delta) => { const next = navigationIndex + delta; const identity = navigationHistory[next]; if (!identity || !tabs.some(t => t.identity === identity)) return; navigationIndex = next; restoringNavigation = true; activateTab(identity, activePane === 'right' ? 'right' : 'left'); setTimeout(() => { restoringNavigation = false; saveState(); }, 0); };
        if (acceptanceMode === 'notion-split' && !tabs.length) {
            const local = allNotes()[0];
            if (local) {
                const identity = identityFor(local);
                tabs = [{ identity, id: local.id, source: 'local', title: local.title, dirty: false }];
                activeTabId = identity;
                splitMode = false;
                activePane = 'left';
                rightTabId = null;
                saveState();
            }
        }
        const ensureTab = (item) => {
            const identity = identityFor(item);
            let tab = tabs.find(t => t.identity === identity);
            if (!tab) { tab = { identity, id: item.id, source: item.source || 'local', title: item.title || item.id, dirty: false }; tabs.push(tab); }
            if (!sessions.has(sessionKeyFor('A', identity))) getOrCreateSession('A', identity, tab);
            activeTabId = identity;
            saveState();
            renderTabs();
            return tab;
        };
        const setupResizablePanels = () => {
            if (!doc.getElementById('slate-notes-resize-style')) {
                const style = doc.createElement('style');
                style.id = 'slate-notes-resize-style';
                style.textContent = `.slate-notes-resize-handle{position:relative;z-index:8;flex:0 0 5px;min-width:5px;max-width:5px;cursor:col-resize;touch-action:none;user-select:none}.slate-notes-resize-handle::after{content:"";position:absolute;inset:0 1px;background:rgba(148,163,184,.08);transition:background .15s ease}.slate-notes-resize-handle:hover::after,.slate-notes-resize-handle:focus-visible::after{background:rgba(148,163,184,.3)}.slate-notes-resize-handle.is-dragging::after{background:rgba(240,184,52,.85)}.slate-notes-resize-handle:focus-visible{outline:1px solid rgba(240,184,52,.7);outline-offset:-1px}.slate-notes-resize-handle[data-resize-target="split"]{position:absolute;top:34px;bottom:0;z-index:12;flex:none;grid-column:1;grid-row:2;align-self:stretch}`;
                placeSlateNotesStyle(doc, style);
            }
            const parent = main.parentElement;
            if (!parent) return;
            const makeHandle = (id, target, label) => {
                let handle = doc.getElementById(id);
                if (!handle) {
                    handle = doc.createElement('div');
                    handle.id = id;
                    handle.className = 'slate-notes-resize-handle';
                    handle.dataset.resizeTarget = target;
                    handle.setAttribute('role', 'separator');
                    handle.setAttribute('aria-orientation', 'vertical');
                    handle.setAttribute('aria-label', label);
                    handle.tabIndex = 0;
                }
                return handle;
            };
            const left = doc.getElementById('left-sidebar');
            const right = doc.getElementById('right-sidebar');
            const leftHandle = makeHandle('slate-notes-resize-navigator', 'navigator', 'Resize Navigator');
            const rightHandle = makeHandle('slate-notes-resize-inspector', 'inspector', 'Resize Inspector');
            const splitHandle = makeHandle('slate-notes-resize-split', 'split', 'Resize split panes');
            if (left && left.nextElementSibling !== leftHandle) parent.insertBefore(leftHandle, main);
            if (right && right.previousElementSibling !== rightHandle) parent.insertBefore(rightHandle, right);
            if (main && main.nextElementSibling !== splitHandle) {
                // The split divider is overlaid at the grid seam so it does not
                // change the existing pane sizing or session ownership.
                main.appendChild(splitHandle);
            }
            const apply = () => {
                doc.documentElement.style.setProperty('--slate-left-width', `${navigatorWidth}px`);
                doc.documentElement.style.setProperty('--slate-right-width', `${inspectorWidth}px`);
                doc.getElementById('left-sidebar')?.style.setProperty('--slate-left-width', `${navigatorWidth}px`);
                doc.getElementById('right-sidebar')?.style.setProperty('--slate-right-width', `${inspectorWidth}px`);
                main.style.setProperty('--slate-split-ratio', String(splitRatio));
                /* R1.3/R1.4: derive pane widths from the live CONTENT-box
                 * width of `main` (bounding rect includes main's own padding,
                 * which pushed the second pane past the visible area). */
                const mainCS = doc.defaultView.getComputedStyle(main);
                const mainPadX = (parseFloat(mainCS.paddingLeft) || 0) + (parseFloat(mainCS.paddingRight) || 0);
                const splitAvailable = Math.max(220, main.clientWidth - mainPadX - 8);
                const splitA = Math.max(110, Math.min(splitAvailable - 110, splitAvailable * splitRatio));
                main.style.setProperty('grid-template-columns', splitMode ? `${splitA}px ${splitAvailable - splitA}px` : '', 'important');
                splitHandle.style.display = splitMode ? 'block' : 'none';
                splitHandle.style.left = splitMode ? `calc(${splitRatio * 100}% - 3px)` : '';
                splitHandle.style.width = '5px';
                splitHandle.style.right = 'auto';
                splitHandle.style.justifySelf = 'start';
                leftHandle.setAttribute('aria-valuenow', String(Math.round(navigatorWidth)));
                rightHandle.setAttribute('aria-valuenow', String(Math.round(inspectorWidth)));
                splitHandle.setAttribute('aria-valuenow', String(Math.round(splitRatio * 100)));
            };
            if (!doc.__slateNotesPanelResizeBound) {
                doc.__slateNotesPanelResizeBound = true;
                doc.defaultView?.addEventListener('resize', apply);
                /* R1.4: window `resize` alone misses Inspector/Navigator
                 * toggles and Navigator collapse, which change `main`'s
                 * width without resizing the iframe. Observe `main` itself
                 * so split columns are always derived from live space. */
                if (typeof ResizeObserver === 'function') {
                    try {
                        const ro = new ResizeObserver(() => apply());
                        ro.observe(main);
                        doc.__slateNotesPanelResizeObserver = ro;
                    } catch (_) { /* older engines: window resize still applies */ }
                }
            }
            /* R1.4: sidebar toggles invalidate the width snapshot through
             * this hook (see toggleLeftSidebar/toggleRightSidebar). */
            doc.__slateNotesApplyPanelWidths = apply;
            const persist = () => { apply(); if (navigatorWidth) localStorage.setItem('slate_notes_nav_width_v1', String(Math.round(navigatorWidth))); if (inspectorWidth) localStorage.setItem('slate_notes_inspector_width_v1', String(Math.round(inspectorWidth))); saveState(); };
            const reset = (target) => { if (target === 'navigator') navigatorWidth = 256; else if (target === 'inspector') inspectorWidth = 320; else splitRatio = 0.5; persist(); };
            const beginDrag = (handle, target, event) => {
                event.preventDefault();
                const startX = event.clientX;
                const startNavigator = navigatorWidth;
                const startInspector = inspectorWidth;
                const startRatio = splitRatio;
                const available = Math.max(1, main.getBoundingClientRect().width);
                handle.classList.add('is-dragging');
                try { handle.setPointerCapture?.(event.pointerId); } catch (_) {}
                const move = (moveEvent) => {
                    const delta = moveEvent.clientX - startX;
                    if (target === 'navigator') navigatorWidth = clampPanelWidth(startNavigator + delta, startNavigator);
                    else if (target === 'inspector') inspectorWidth = clampPanelWidth(startInspector - delta, startInspector);
                    else splitRatio = Math.max(220 / available, Math.min(1 - 220 / available, startRatio + delta / available));
                    apply();
                };
                const end = () => { handle.classList.remove('is-dragging'); try { handle.releasePointerCapture?.(event.pointerId); } catch (_) {} handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', end); persist(); };
                handle.addEventListener('pointermove', move);
                handle.addEventListener('pointerup', end, { once: true });
                handle.addEventListener('pointercancel', end, { once: true });
            };
            [leftHandle, rightHandle, splitHandle].forEach(handle => {
                if (handle.dataset.resizeBound === 'true') return;
                handle.dataset.resizeBound = 'true';
                handle.addEventListener('pointerdown', event => beginDrag(handle, handle.dataset.resizeTarget, event));
                handle.addEventListener('dblclick', () => reset(handle.dataset.resizeTarget));
                handle.addEventListener('keydown', event => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault();
                    const step = event.shiftKey ? 40 : 12;
                    if (handle.dataset.resizeTarget === 'navigator') navigatorWidth = clampPanelWidth(navigatorWidth + (event.key === 'ArrowRight' ? step : -step), navigatorWidth);
                    else if (handle.dataset.resizeTarget === 'inspector') inspectorWidth = clampPanelWidth(inspectorWidth + (event.key === 'ArrowLeft' ? step : -step), inspectorWidth);
                    else splitRatio = Math.max(0.2, Math.min(0.8, splitRatio + (event.key === 'ArrowRight' ? step / 100 : -step / 100)));
                    persist();
                });
            });
            apply();
        };
        const pushStatusBar = () => {
            const targetEl = activePane === 'right' ? doc.getElementById('slate-phase9-right-pane') : canvas();
            const currentId = activePane === 'right' ? rightTabId : activeTabId;
            const currentTab = tabs.find(t => t.identity === currentId) || tabs.find(t => t.identity === activeTabId) || null;
            const pvPaneId = activePane === 'right' ? 'B' : 'A';
            const pvEntry = doc.__slatePageViewer?.stateFor?.(pvPaneId);
            const pageViewActive = pvEntry?.state?.mode === 'page';
            const pageViewZoom = pvEntry?.state?.zoom ? Math.round(pvEntry.state.zoom * 100) : 100;
            const rawText = String(targetEl?.innerText || '').trim();
            const words = rawText ? rawText.split(/\s+/).filter(Boolean).length : 0;
            const readTime = Math.max(1, Math.ceil(words / 225));
            const notionText = String(doc.querySelector('.slate-notion-nav-source-row .slate-nav-status-badge')?.textContent || '').trim();
            const notionStatus = notionText === 'CONNECTED' ? 'Connected' : notionText === 'DEGRADED' ? 'Cached' : notionText === 'RATE_LIMITED' ? 'Rate Limited' : 'Ready';
            const activeNote = (allNotes() || []).find(n => currentTab && String(n.id) === String(currentTab.id));
            const isStory = activeNote && (activeNote.workspace === 'Osiris Story Vault' || (activeNote.type && activeNote.type !== 'general-note'));
            emitStatusBarUpdate(doc, {
                splitActive: !!splitMode,
                activePane: activePane === 'right' ? 'Pane B' : 'Pane A',
                mode: pageViewActive ? 'Page View' : (currentTab?.source === 'notion' ? 'Read-Only' : 'Edit'),
                saveStatus: currentTab?.dirty ? 'Unsaved' : 'Saved',
                wordCount: words,
                readTime,
                workspace: isStory ? 'Osiris Story Vault' : 'Personal',
                notionStatus,
                pageViewActive,
                pageViewZoom
            });
        };
        doc.__slateNotesPushStatusBar = pushStatusBar;
        const focusPane = (pane) => {
            const el = pane === 'right' ? doc.getElementById('slate-phase9-right-pane') : canvas();
            activePane = pane === 'right' ? 'right' : 'left';
            const identity = activePane === 'right' ? rightTabId : activeTabId;
            activePaneDocumentId = tabs.find(t => t.identity === identity)?.id || el?.dataset?.documentId || null;
            bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId;
            doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(p => p.classList.toggle('is-active-pane', p === el));
            syncTabFocus(); doc.__slateNotesInspector?.refresh?.(); doc.__slatePageViewer?.apply?.(); pushStatusBar();
        };
        const openTabInWorkspace = (identity) => {
            const decision = resolveSlateNotesTabClick({ identity, splitMode, activePane, leftId: activeTabId, rightId: rightTabId });
            if (decision.action === 'focus') { focusPane(decision.pane); return; }
            recordNavigation(identity); activateTab(identity, decision.pane);
        };
        // Cheap re-highlight without rebuilding the strip (used on pane focus).
        const syncTabFocus = () => {
            const bar = doc.getElementById('slate-phase9-tabs'); if (!bar) return;
            bar.querySelectorAll('[data-phase9-tab]').forEach(btn => { const ps = slateNotesTabPaneState({ identity: btn.dataset.phase9Tab, splitMode, activePane, leftId: activeTabId, rightId: rightTabId }); btn.classList.toggle('is-active', ps.active); btn.setAttribute('aria-current', ps.active ? 'page' : 'false'); });
            const crumb = bar.querySelector('.slate-phase9-breadcrumbs strong'); const current = tabs.find(t => t.identity === currentIdentityForPane()); if (crumb && current) crumb.textContent = current.title;
        };
        const renderTabs = () => {
            const bar = doc.getElementById('slate-phase9-tabs'); if (!bar) return;
            doc.getElementById('slate-phase9-workspace-controls')?.remove();
            const activeIdentity = currentIdentityForPane(); const activeTab = tabs.find(t => t.identity === activeIdentity) || tabs.find(t => t.identity === activeTabId); const crumbTitle = activeTab?.title || 'No document';
            const overflowItems = tabs.map(t => `<button type="button" class="slate-phase9-overflow-item" data-phase9-overflow-tab="${escapeHtml(t.identity)}"><span>${pinnedIdentities.includes(t.identity) ? '★' : '◈'}</span>${escapeHtml(t.title)}</button>`).join('');
            const organizerChip = (tab) => { const recognizer = window.VAM?.SlateOrganizerRecognizer || doc.defaultView?.parent?.VAM?.SlateOrganizerRecognizer; const match = recognizer?.recognize?.(`${tab.title || ''} ${tab.content || ''}`, { surface: 'document' })?.[0]; return match ? `<span class="slate-organizer-chip" title="${escapeHtml([`Code ${match.code}`, `Division ${match.divisionNumber}`, match.division, match.group, match.class, `Parent ${match.parentCode}`, match.status].filter(Boolean).join(' · '))}">${escapeHtml(recognizer.format(match))}</span>` : ''; };
            const isLinkedSplit = !!(splitMode && activeTabId && activeTabId === rightTabId);
            const splitSwapMarkup = splitMode ? `<button type="button" class="slate-phase9-tab-add" id="btn-phase9-swap-panes" title="${isLinkedSplit ? 'Same document open in both panes — click to swap' : 'Swap left and right panes'}">${snNavIcon('swap')}<span>${isLinkedSplit ? 'Linked' : 'Swap'}</span></button>` : '';
            bar.innerHTML = `<div class="slate-phase9-tab-list"><div class="slate-phase9-history-controls"><button type="button" class="slate-phase9-history-btn" data-phase9-history="back" ${navigationIndex <= 0 ? 'disabled' : ''} aria-label="Back">←</button><button type="button" class="slate-phase9-history-btn" data-phase9-history="forward" ${navigationIndex >= navigationHistory.length - 1 ? 'disabled' : ''} aria-label="Forward">→</button></div>${tabs.map(t => { const ps = slateNotesTabPaneState({ identity: t.identity, splitMode, activePane, leftId: activeTabId, rightId: rightTabId }); return `<button type="button" draggable="true" class="slate-phase9-tab ${ps.active ? 'is-active' : ''} ${ps.inA ? 'is-in-pane-a' : ''} ${ps.inB ? 'is-in-pane-b' : ''}" data-phase9-tab="${escapeHtml(t.identity)}" aria-current="${ps.active ? 'page' : 'false'}" title="${escapeHtml(t.title)}${ps.badge ? ` · Pane ${ps.badge}` : ''}">${ps.badge ? `<span class="slate-phase9-tab-pane" aria-hidden="true">${ps.badge}</span>` : ''}<span class="slate-phase9-tab-pin" data-phase9-pin="${escapeHtml(t.identity)}" title="${pinnedIdentities.includes(t.identity) ? 'Unpin' : 'Pin'}">${pinnedIdentities.includes(t.identity) ? '★' : (t.source === 'local' ? '▤' : '◈')}</span>${escapeHtml(t.title)}${organizerChip(t)}${t.dirty ? ' •' : ''}<span class="slate-phase9-tab-close" data-phase9-close="${escapeHtml(t.identity)}">×</span></button>`; }).join('')}<button type="button" class="slate-phase9-overflow-trigger" data-phase9-overflow aria-label="More tabs">…</button><div class="slate-phase9-overflow-menu" data-phase9-overflow-menu hidden>${overflowItems}<div class="slate-phase9-overflow-sep" role="separator"></div><button type="button" class="slate-phase9-overflow-item" data-phase9-overflow-close-others ${tabs.length <= 1 ? 'disabled' : ''}>Close other tabs</button><button type="button" class="slate-phase9-overflow-item" data-phase9-overflow-reopen ${closedTabs.length ? '' : 'disabled'}>Reopen closed tab</button></div></div><div id="slate-phase9-workspace-controls" class="slate-phase9-workspace-controls">${splitSwapMarkup}<button type="button" class="slate-phase9-tab-add" id="slate-phase9-search-open" title="Search documents">Search</button><div class="slate-phase9-mode-control" role="group" aria-label="Workspace layout"><button type="button" class="slate-phase9-mode-btn ${!splitMode ? 'is-selected' : ''}" data-phase9-mode="single">▣ Single</button><button type="button" class="slate-phase9-mode-btn ${splitMode ? 'is-selected' : ''}" data-phase9-mode="split">◫ Split</button></div></div>`;
            bar.querySelectorAll('[data-phase9-history]').forEach(btn => btn.addEventListener('click', () => navigateHistory(btn.dataset.phase9History === 'back' ? -1 : 1)));
            bar.querySelectorAll('[data-phase9-pin]').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); togglePinned(btn.dataset.phase9Pin); }));
            bar.querySelectorAll('[data-phase9-breadcrumb="pages"]').forEach(btn => btn.addEventListener('click', () => doc.querySelector('.slate-notes-navigator .slate-notion-nav-source-row')?.click()));
            bar.querySelectorAll('[data-phase9-tab]').forEach(btn => btn.addEventListener('click', () => openTabInWorkspace(btn.dataset.phase9Tab)));
            bar.querySelectorAll('[data-phase9-close]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); closeTab(btn.dataset.phase9Close); }));
            let dragIdentity = null;
            bar.querySelectorAll('[data-phase9-tab]').forEach(btn => {
                btn.addEventListener('dragstart', event => { if (event.target.closest('[data-phase9-pin],[data-phase9-close]')) { event.preventDefault(); return; } dragIdentity = btn.dataset.phase9Tab; event.dataTransfer?.setData('text/plain', dragIdentity); });
                btn.addEventListener('dragover', event => event.preventDefault());
                btn.addEventListener('drop', event => { event.preventDefault(); const source = dragIdentity || event.dataTransfer?.getData('text/plain'); const target = btn.dataset.phase9Tab; if (!source || source === target) return; const from = tabs.findIndex(item => item.identity === source); const to = tabs.findIndex(item => item.identity === target); if (from < 0 || to < 0) return; const [moved] = tabs.splice(from, 1); tabs.splice(to, 0, moved); saveState(); renderTabs(); });
            });
            const overflowTrigger = bar.querySelector('[data-phase9-overflow]');
            const overflowMenu = bar.querySelector('[data-phase9-overflow-menu]');
            overflowTrigger?.addEventListener('click', event => { event.stopPropagation(); if (overflowMenu) overflowMenu.hidden = !overflowMenu.hidden; });
            overflowMenu?.querySelectorAll('[data-phase9-overflow-tab]').forEach(btn => btn.addEventListener('click', () => { openTabInWorkspace(btn.dataset.phase9OverflowTab); if (overflowMenu) overflowMenu.hidden = true; }));
            overflowMenu?.querySelector('[data-phase9-overflow-close-others]')?.addEventListener('click', () => { if (overflowMenu) overflowMenu.hidden = true; closeOtherTabs(); });
            overflowMenu?.querySelector('[data-phase9-overflow-reopen]')?.addEventListener('click', () => { if (overflowMenu) overflowMenu.hidden = true; reopenClosedTab(); });
            bar.querySelector('#slate-phase9-search-open')?.addEventListener('click', showSearch);
            bar.querySelector('#btn-phase9-swap-panes')?.addEventListener('click', () => {
                if (!splitMode) return;
                if (activeTabId) persistSessionFor('A', activeTabId);
                if (rightTabId) persistSessionFor('B', rightTabId);
                const prevLeft = activeTabId;
                const prevRight = rightTabId;
                activeTabId = prevRight || prevLeft;
                rightTabId = prevLeft || prevRight;
                activePane = activePane === 'right' ? 'left' : 'right';
                saveState();
                renderSplit();
                ensureEditorSurfaceForPane('A', activeTabId);
                ensureEditorSurfaceForPane('B', rightTabId);
                renderTabs();
                pushStatusBar();
            });
            bar.querySelectorAll('[data-phase9-mode]').forEach(btn => btn.addEventListener('click', () => { const nextSplit = btn.dataset.phase9Mode === 'split'; if (nextSplit && !rightTabId) rightTabId = activeTabId; splitMode = nextSplit; saveState(); renderSplit(); renderTabs(); pushStatusBar(); }));
            /* R3.1: the whole tab strip joins the 44px workspace header (one
             * bar instead of two). R3.7: the literal-text "Active Skin
             * Preview" rewrite is retired with the redundant breadcrumbs. */
            const headerRow = doc.querySelector('#app-viewport > header > div');
            const actionGroup = headerRow?.lastElementChild;
            if (headerRow && actionGroup && bar.parentElement !== headerRow) headerRow.insertBefore(bar, actionGroup);
            pushStatusBar();
        };
        const persistSession = () => {
            const el = canvas(); if (!el || !activeTabId) return;
            const session = sessions.get(sessionKeyFor('A', activeTabId)); if (!session) return;
            session.content = serializeSlateNotesSurface(el); session.dirty = !!session.dirty;
            const tab = tabs.find(t => t.identity === activeTabId); if (tab) tab.dirty = session.dirty;
            saveState();
        };
        /* R1.4: pane-aware DOM→session persistence. Captures a pane's live
         * DOM into its session and, for local notes, flushes pending edits
         * to the note store and draft key before the session is dropped
         * (split collapse, tab close, pane rebind). */
        const persistSessionFor = (paneId, identity) => {
            const el = paneId === 'B' ? doc.getElementById('slate-phase9-right-pane') : canvas();
            if (!el || !identity) return;
            const session = sessions.get(sessionKeyFor(paneId, identity)); if (!session) return;
            const tab = tabs.find(t => t.identity === identity);
            if (el.dataset.slateEditorSurface === 'true' || paneId === 'B') {
                session.content = serializeSlateNotesSurface(el);
            }
            if (session.dirty && tab?.source === 'local') {
                const content = session.content ?? session.normalizedContent ?? '';
                const notes = allNotes();
                const note = notes.find(n => String(n.id) === String(tab.id));
                if (note) { note.content = content; note.updatedAt = new Date().toISOString(); saveStoredLocalNotes(notes); }
                try { localStorage.setItem(`${DRAFT_KEY_PREFIX}:local:${tab.id}`, content); } catch (_) { /* storage full */ }
                requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: 'local', id: tab.id }, title: note?.title || tab.title, content, metadata: note?.storyMetadata, storyRelationships: note?.relationships, reason: 'AUTO', editorSessionId: session.sessionId }) }).catch(() => {});
            }
            clearTimeout(session.autosaveTimer);
            session.dirty = false;
            if (tab) { tab.dirty = false; saveState(); }
        };
        const renderSplit = () => {
            let right = doc.getElementById('slate-phase9-right-pane');
            if (!splitMode) {
                right?.remove();
                main.classList.remove('slate-phase9-split');
                doc.__slateNotesApplyPanelWidths?.();
                return;
            }
            main.classList.add('slate-phase9-split');
            if (!right) { right = doc.createElement('article'); right.id = 'slate-phase9-right-pane'; right.className = 'slate-phase9-pane slate-phase9-right-pane'; right.contentEditable = 'true'; right.dataset.slatePane = 'B'; right.dataset.slateEditorSurface = 'true'; main.appendChild(right); }
            const tab = tabs.find(t => t.identity === rightTabId); const session = tab && getOrCreateSession('B', tab.identity, tab);
            // Always render from Pane B's own session when split content is
            // reconciled. Dataset identity alone is insufficient: a replaced
            // surface can retain stale HTML while reporting the new document.
            const rightLoadState = paneLoadState.get('B');
            if (tab && !(rightLoadState?.status === 'LOADING' && rightLoadState.identity === tab.identity)) {
                /* R1.4: skip DOM replacement when pane B already holds this
                 * content — re-setting innerHTML destroys cursor/scroll. */
                const next = normalizedContentFor(tab, session) || `<h1>${escapeHtml(tab.title)}</h1>`;
                let currentHtml = null;
                try { currentHtml = serializeSlateNotesSurface(right); } catch (_) { currentHtml = null; }
                if (currentHtml !== next) right.innerHTML = next;
            }
            if (!tab) right.innerHTML = '<div class="slate-phase9-empty-pane"><span class="slate-phase9-empty-pane-icon" aria-hidden="true">◫</span><strong>Open a result in Split</strong><span class="slate-phase9-empty-pane-help">Use Open in Other Pane or Ctrl/Cmd+P to choose a document.</span></div>';
            right.dataset.documentId = tab?.id || ''; right.dataset.phase9Pane = 'right'; right.dataset.slateSessionId = session?.sessionId || (tab ? `editor-session-${tab.identity}-B` : '');
            right.onclick = () => { activePane = 'right'; activePaneDocumentId = tab?.id || null; doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(p => p.classList.toggle('is-active-pane', p === right)); bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId; doc.__slateNotesInspector?.refresh?.(); pushStatusBar(); };
            right.oninput = () => { if (!tab) return; const current = getOrCreateSession('B', tab.identity, tab); current.content = serializeSlateNotesSurface(right); current.dirty = true; tab.dirty = true; saveState(); clearTimeout(current.autosaveTimer); current.autosaveTimer = setTimeout(() => { if (tab.source === 'local') { const notes = allNotes(); const note = notes.find(n => String(n.id) === String(tab.id)); if (note) { note.content = current.content; note.updatedAt = new Date().toISOString(); saveStoredLocalNotes(notes); requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: 'local', id: tab.id }, title: note.title, content: current.content, metadata: note.storyMetadata, storyRelationships: note.relationships, reason: 'AUTO', editorSessionId: current.sessionId }) }).catch(() => {}); } localStorage.setItem(`${DRAFT_KEY_PREFIX}:local:${tab.id}`, current.content); } current.dirty = false; tab.dirty = false; saveState(); renderTabs(); }, AUTOSAVE_DELAY); renderTabs(); };
            doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(pane => pane.classList.toggle('is-active-pane', (activePane === 'right' && pane === right) || (activePane !== 'right' && pane.id === 'reading-article-canvas')));
            if (doc.getElementById('slate-notes-resize-navigator')) setupResizablePanels();
        };
        const activateTab = (identity, pane = 'left') => {
            const tab = tabs.find(t => t.identity === identity); if (!tab) return;
            recordNavigation(identity);
            const targetPane = pane === 'right' ? 'B' : 'A';
            if (targetPane === 'A') persistSession();
            activePane = pane; activePaneDocumentId = tab.id; bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId;
            if (targetPane === 'A') activeTabId = identity;
            else rightTabId = identity;
            const generation = beginPaneLoading(targetPane, identity, tab.title);
            const session = getOrCreateSession(targetPane, identity, tab);
            const el = targetPane === 'B' ? doc.getElementById('slate-phase9-right-pane') : canvas();
            if (el) { el.dataset.documentId = tab.id; el.dataset.source = tab.source; }
            renderSplit(); renderTabs(); ensureEditorSurfaceForPane(targetPane, identity); if (targetPane === 'A') ensureEditorSurfaceForPane('B', rightTabId); navigatorCtrl.renderTree?.(); doc.__slateNotesInspector?.refresh?.();
            const hasPayload = tab.source === 'local' || !!(tab.normalizedContent || tab.content);
            if (hasPayload) {
                const html = normalizedContentFor(tab, session) || `<h1>${escapeHtml(tab.title)}</h1><p></p>`;
                setTimeout(() => finishPaneLoad(targetPane, identity, html, generation), tab.source === 'local' ? 90 : 110);
            }
        };
        const closeTab = (identity, opts = {}) => {
            const tab = tabs.find(t => t.identity === identity); if (!tab) return;
            if (tab.dirty && !opts.confirmed) {
                /* R7.6: styled dialog. "Save and close" flushes the pane sessions
                 * below; "Keep open" leaves the tab untouched. */
                void slateNotesDialogs(doc).confirm({ title: `Save changes to "${tab.title}"?`, message: 'This tab has unsaved changes. They will be saved before the tab closes.', confirmLabel: 'Save and close', cancelLabel: 'Keep open' })
                    .then((ok) => { if (ok) closeTab(identity, { ...opts, confirmed: true }); });
                return;
            }
            /* R1.4: flush both pane sessions (and any pending autosave) so a
             * confirmed close never drops un-persisted pane content. */
            persistSessionFor('A', identity);
            persistSessionFor('B', identity);
            /* R3.5: remember the closed tab for "Reopen closed tab". */
            if (!opts.silent) { closedTabs = [tab, ...closedTabs.filter(t => t.identity !== identity)].slice(0, 10); }
            tabs = tabs.filter(t => t.identity !== identity); sessions.delete(sessionKeyFor('A', identity)); sessions.delete(sessionKeyFor('B', identity)); if (rightTabId === identity) rightTabId = null;
            if (activeTabId === identity) {
                activeTabId = tabs[0]?.identity || null;
                if (activeTabId) {
                    activateTab(activeTabId);
                } else {
                    const staleCanvas = canvas();
                    if (staleCanvas && staleCanvas.dataset.slateEditorSurface === 'true') staleCanvas.remove();
                    const hero = doc.getElementById('dashboard-hero-header');
                    const dashHost = hero?.closest('main > div');
                    if (dashHost) dashHost.style.display = '';
                    if (hero) hero.style.display = '';
                    doc.__slateNotesInspector?.refresh?.();
                }
            }
            saveState(); renderTabs(); renderSplit();
        };
        /* R3.5: close every tab except the active one and pinned tabs. */
        const closeOtherTabs = () => {
            const keep = currentIdentityForPane();
            const victims = tabs.filter(t => t.identity !== keep && !pinnedIdentities.includes(t.identity)).map(t => t.identity);
            victims.forEach(id => closeTab(id));
        };
        /* R3.5: restore the most recently closed tab (content re-loads from
         * the document store; identity is preserved). */
        const reopenClosedTab = () => {
            const tab = closedTabs.shift();
            if (!tab) return;
            if (!tabs.some(t => t.identity === tab.identity)) tabs.push(tab);
            openTabInWorkspace(tab.identity);
            saveState(); renderTabs();
        };
        const openIdentity = (identity, pane = activePane) => {
            if (!identity) return;
            let tab = tabs.find(item => item.identity === identity);
            if (!tab) {
                const [source, ...parts] = String(identity).split(':');
                const id = parts.join(':');
                const candidate = allNotes().find(note => String(note.id) === id && (!source || source === 'local'));
                if (candidate) tab = ensureTab(candidate);
            }
            if (!tab) return;
            if (pane === 'right' && !splitMode) { splitMode = true; if (!rightTabId) rightTabId = activeTabId; }
            activateTab(tab.identity, pane === 'right' ? 'right' : 'left');
        };
        const openInOtherPane = (identity) => {
            if (!identity) return;
            const previousPane = activePane;
            const targetPane = previousPane === 'right' ? 'left' : 'right';
            if (!splitMode) { splitMode = true; if (!rightTabId) rightTabId = activeTabId; }
            let tab = tabs.find(item => item.identity === identity);
            if (!tab) {
                const [source, ...parts] = String(identity).split(':');
                const id = parts.join(':');
                const candidate = allNotes().find(note => String(note.id) === id && (!source || source === 'local'));
                if (candidate) tab = ensureTab(candidate);
            }
            if (!tab) return;
            activateTab(tab.identity, targetPane);
            activePane = previousPane;
            activePaneDocumentId = (activePane === 'right' ? rightTabId : activeTabId) || null;
            saveState();
            renderSplit();
            renderTabs();
        };
        doc.__slateNotesPhase9Navigation = {
            getSnapshot: () => ({ recent: [...recentIdentities], pinned: [...pinnedIdentities], tabs: tabs.map(tab => ({ identity: tab.identity, id: tab.id, source: tab.source, title: tab.title })) }),
            openIdentity,
            openInOtherPane,
            togglePinned
        };
        navigatorCtrl.renderTree?.();
        const openInSplit = (item) => {
            const identity = identityFor(item);
            if (identity === activeTabId) {
                activePane = 'left';
                /* R1.4: flush pane B's live DOM into storage before the
                 * split collapses so no open session content is lost. */
                if (rightTabId) persistSessionFor('B', rightTabId);
                rightTabId = null;
                splitMode = false;
                saveState();
                renderSplit();
                renderTabs();
                activateTab(identity, 'left');
                return;
            }
            const previous = activeTabId;
            ensureTab(item);
            rightTabId = identity;
            activeTabId = previous || rightTabId;
            splitMode = true;
            saveState();
            renderSplit();
            ensureEditorSurfaceForPane('A', activeTabId);
            ensureEditorSurfaceForPane('B', rightTabId);
            renderTabs();
        };
        const showPageSwitcher = () => {
            let modal = doc.getElementById('slate-phase9-page-switcher');
            if (modal) { modal.querySelector('input')?.focus(); return; }
            modal = doc.createElement('div'); modal.id = 'slate-phase9-page-switcher'; modal.className = 'slate-phase9-search-modal';
            modal.innerHTML = `<div class="slate-phase9-search-card slate-page-switcher-card"><div class="slate-phase9-search-head"><strong>Quick Page Switcher</strong><button type="button" data-page-switcher-close>×</button></div><input type="search" placeholder="Search pages…" autocomplete="off" /><div class="slate-page-switcher-list"></div></div>`;
            doc.body.appendChild(modal);
            const input = modal.querySelector('input'); const list = modal.querySelector('.slate-page-switcher-list'); let selected = 0;
            const candidates = () => { const seen = new Set(); const notionPages = doc.__slateNotesNotionNavigatorState?.pages || []; return [...recentIdentities, ...tabs.map(t => t.identity), ...notionPages.map(p => `notion:${p.id}`)].map(identity => { if (seen.has(identity)) return null; seen.add(identity); const tab = tabs.find(t => t.identity === identity); const page = notionPages.find(p => `notion:${p.id}` === identity); return tab || page ? { identity, title: tab?.title || page?.title || identity, source: tab?.source || 'notion' } : null; }).filter(Boolean); };
            const render = () => { const q = input.value.trim().toLowerCase(); const rows = candidates().filter(item => !q || item.title.toLowerCase().includes(q)); selected = Math.min(selected, Math.max(0, rows.length - 1)); list.innerHTML = rows.map((item, i) => `<button type="button" class="slate-page-switcher-row ${i === selected ? 'is-selected' : ''}" data-page-switcher-id="${escapeHtml(item.identity)}"><span>${item.source === 'notion' ? '◈' : '▤'}</span><strong>${escapeHtml(item.title)}</strong><small>${i < recentIdentities.length ? 'Recent' : item.source}</small></button>`).join('') || '<div class="slate-phase9-no-results">No matching pages</div>'; list.querySelectorAll('[data-page-switcher-id]').forEach(btn => btn.addEventListener('click', () => { const identity = btn.dataset.pageSwitcherId; if (tabs.some(t => t.identity === identity)) activateTab(identity, activePane === 'right' ? 'right' : 'left'); modal.remove(); })); };
            input.addEventListener('input', () => { selected = 0; render(); }); input.addEventListener('keydown', e => { const rows = list.querySelectorAll('[data-page-switcher-id]'); if (e.key === 'ArrowDown') { e.preventDefault(); selected = Math.min(selected + 1, rows.length - 1); render(); } else if (e.key === 'ArrowUp') { e.preventDefault(); selected = Math.max(0, selected - 1); render(); } else if (e.key === 'Enter') { e.preventDefault(); rows[selected]?.click(); } else if (e.key === 'Escape') modal.remove(); }); modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); }); modal.querySelector('[data-page-switcher-close]').addEventListener('click', () => modal.remove()); render(); input.focus();
        };
        loadSlateNotesSearchCoordinator().catch(error => console.warn('[SlateNotes] search coordinator unavailable', error));
        const showSearch = () => {
            let modal = doc.getElementById('slate-phase9-search');
            if (modal) { modal.remove(); return; }
            modal = doc.createElement('div'); modal.id = 'slate-phase9-search'; modal.className = 'slate-phase9-search-modal';
            modal.innerHTML = `<div class="slate-phase9-search-card"><div class="slate-phase9-search-head"><strong>Universal Search</strong><button id="slate-phase9-search-close">×</button></div><input id="slate-phase9-search-input" placeholder="Search notes, sources, files..." autofocus /><div class="slate-phase9-search-filters"><select id="slate-phase9-source-filter"><option value="all">All sources</option><option value="slate-notes">Slate Notes</option><option value="obsidian">Obsidian</option><option value="google">Google Docs</option><option value="notion">Notion</option><option value="local-file">Local Files</option></select><select id="slate-phase9-type-filter"><option value="all">All types</option><option value="chapter">Chapter</option><option value="scene">Scene</option><option value="character">Character</option><option value="research">Research</option><option value="general-note">Note</option></select><select id="slate-phase9-status-filter" aria-label="Status"><option value="all">All statuses</option>${SLATE_NOTES_DOCUMENT_STATUSES.map(s => `<option value="${s}">${s}</option>`).join('')}</select></div><div id="slate-phase9-search-status" class="slate-phase9-search-status">Type to search canonical sources.</div><div id="slate-phase9-search-results"></div></div>`;
            doc.body.appendChild(modal);
            const input = modal.querySelector('#slate-phase9-search-input'); const results = modal.querySelector('#slate-phase9-search-results'); const status = modal.querySelector('#slate-phase9-search-status');
            const run = () => { const q = input.value.trim().toLowerCase(); const source = modal.querySelector('#slate-phase9-source-filter').value; const type = modal.querySelector('#slate-phase9-type-filter').value; const coordinator = VAM.SlateNotesSearchCoordinator; if (!coordinator) { status.textContent = 'Loading search…'; loadSlateNotesSearchCoordinator().then(() => { if (modal.isConnected) run(); }, () => { status.textContent = 'Search is unavailable: the search coordinator could not be loaded.'; }); return; } const statusFilter = modal.querySelector('#slate-phase9-status-filter')?.value || 'all'; const storage = doc.defaultView?.localStorage; const candidates = statusFilter === 'all' ? allNotes() : allNotes().filter(n => getSlateNotesDocumentStatus(storage, n) === statusFilter); const local = coordinator.searchLocalNotes(candidates, q, { source, type, limit: 100 }).map(r => ({ id: r.sourceId, title: r.title, workspace: r.workspace, snippet: r.snippet, tags: r.tags })); status.textContent = `${local.length} local result${local.length === 1 ? '' : 's'} · provider search remains source-scoped`; results.innerHTML = local.map(n => `<div class="slate-phase9-result" data-phase9-result="${escapeHtml(String(n.id))}"><strong>${escapeHtml(n.title)}</strong><span>Slate Notes · ${escapeHtml(n.workspace || '')}</span><p>${escapeHtml(String(n.snippet || '').slice(0, 220))}</p><small>${escapeHtml((n.tags || []).join(' '))}</small><div><button data-phase9-open="${escapeHtml(String(n.id))}">Open</button><button data-phase9-new="${escapeHtml(String(n.id))}">New tab</button><button data-phase9-split="${escapeHtml(String(n.id))}">Open in split</button></div></div>`).join('') || '<div class="slate-phase9-no-results">No canonical results.</div>'; results.querySelectorAll('[data-phase9-open]').forEach(b => b.onclick = () => { const n = allNotes().find(x => String(x.id) === b.dataset.phase9Open); if (n) { ensureTab(n); navigatorCtrl.openDocument(n); modal.remove(); } }); results.querySelectorAll('[data-phase9-new]').forEach(b => b.onclick = () => { const n = allNotes().find(x => String(x.id) === b.dataset.phase9New); if (n) { ensureTab(n); navigatorCtrl.openDocument(n); modal.remove(); } }); results.querySelectorAll('[data-phase9-split]').forEach(b => b.onclick = () => { const n = allNotes().find(x => String(x.id) === b.dataset.phase9Split); if (n) { const previous = activeTabId; const tab = ensureTab(n); rightTabId = tab.identity; activeTabId = previous || tab.identity; splitMode = true; saveState(); renderSplit(); renderTabs(); ensureEditorSurfaceForPane('A', activeTabId); ensureEditorSurfaceForPane('B', rightTabId); modal.remove(); } }); };
            const loadProviderResults = async () => {
                const q = input.value.trim(); if (!q) return;
                const source = modal.querySelector('#slate-phase9-source-filter').value;
                const coordinator = VAM.SlateNotesSearchCoordinator || await loadSlateNotesSearchCoordinator().catch(() => null);
                if (!coordinator) return;
                const providerResults = [];
                const statuses = [];
                /* W1.5: each source returns coordinator results; the coordinator
                 * runs them in parallel, reports per-source status and ranks. */
                const readJson = async (response) => { const payload = await response.json().catch(() => ({})); return { response, payload }; };
                const authError = (provider, message) => { provider.authRequired = true; return new Error(message); };
                const fileEntries = (payload) => payload?.results || payload?.files || payload?.entries || payload?.items || [];
                const fileResult = (sourceName, item) => ({
                    source: sourceName,
                    sourceId: item.id || item.path || item.fileId || '',
                    title: item.title || item.name || item.path || 'Untitled',
                    snippet: item.snippet || item.excerpt || item.text || '',
                    tags: item.tags || [],
                    subtitle: item.path || sourceName,
                    // Only File Browser LOCAL entries are passed to the host. The
                    // host independently authorizes this reference through
                    // files.preview before opening.
                    previewReference: sourceName === 'local-file' && item.path
                        ? { path: item.path, name: item.name || item.title, mimeType: item.mimeType || item.mime, size: item.size, source: 'LOCAL' }
                        : null,
                });
                const providers = [
                    { name: 'Notion', source: 'notion', async search() {
                        const { payload } = await readJson(await fetch(`/api/notion/search?q=${encodeURIComponent(q)}`));
                        if (payload?.status === 'NO_TOKEN' || payload?.status === 'EXPIRED' || payload?.status === 'NO_ACCESS') throw authError(this, payload.message || 'Notion is not connected.');
                        if (payload?.ok === false || payload?.status === 'OFFLINE') throw new Error(payload.message || 'Notion is offline.');
                        return (payload?.results || payload?.pages || []).slice(0, 25).map(item => ({ source: 'notion', sourceId: item.id || item.pageId || '', title: item.title || 'Untitled', snippet: item.snippet || item.excerpt || '', tags: item.tags || [], subtitle: item.workspace || item.path || 'Notion' }));
                    } },
                    { name: 'Local Files', source: 'local-file', async search() {
                        const { response, payload } = await readJson(await fetch('/api/file-organizer/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q, scope: 'ALL' }) }));
                        if (!response.ok || payload?.ok === false) throw new Error(payload?.error || `HTTP ${response.status}`);
                        return fileEntries(payload).slice(0, 25).map(item => fileResult('local-file', item));
                    } },
                    { name: 'Google Docs', source: 'google', async search() {
                        const term = q.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                        const { response, payload } = await readJson(await fetch('/api/google/prod/op', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
                            serviceId: 'drive', operationId: 'drive.files.list', source: 'slate-notes',
                            params: { q: `mimeType='application/vnd.google-apps.document' and trashed=false and (name contains '${term}' or fullText contains '${term}')`, pageSize: 25, fields: 'files(id,name,modifiedTime)' },
                        }) }));
                        if (payload?.code === 'APPLICATION_NOT_AUTHORIZED') throw Object.assign(new Error(payload.error), { providerStatus: 'NOT_AUTHORIZED' });
                        if (response.status === 401 || response.status === 403 || payload?.code === 'AUTH_REQUIRED' || payload?.code === 'SCOPE_NOT_GRANTED') throw authError(this, payload?.error || 'Google is not connected.');
                        if (!response.ok || payload?.ok === false) throw new Error(payload?.error || payload?.result?.error || `HTTP ${response.status}`);
                        return (payload?.result?.data?.files || []).map(file => ({ source: 'google', sourceId: file.id, title: file.name || 'Google Doc', subtitle: 'Google Docs', modifiedAt: file.modifiedTime || null }));
                    } },
                    { name: 'Obsidian', source: 'obsidian', async search() {
                        const { response, payload } = await readJson(await fetch('/api/file-organizer/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q, source: 'OBSIDIAN', scope: 'ALL' }) }));
                        if (!response.ok || payload?.ok === false) throw new Error(payload?.error || `HTTP ${response.status}`);
                        return fileEntries(payload).slice(0, 25).map(item => fileResult('obsidian', item));
                    } },
                ].filter(provider => source === 'all' || source === provider.source);
                const outcomes = await coordinator.searchProviders(q, providers);
                outcomes.forEach(outcome => {
                    statuses.push(`${outcome.provider} ${String(outcome.status || 'UNAVAILABLE').replace(/_/g, ' ')}`);
                    (outcome.results || []).forEach(raw => {
                        const ranked = coordinator.rankResult(raw, q);
                        providerResults.push({ title: ranked.title, source: ranked.source, id: ranked.sourceId, snippet: ranked.snippet, tags: ranked.tags, subtitle: ranked.subtitle || outcome.provider, searchScore: ranked.searchScore, previewReference: raw.previewReference || null });
                    });
                });
                providerResults.sort((a, b) => b.searchScore - a.searchScore);
                const statusEl = modal.querySelector('#slate-phase9-search-status'); if (statuses.length) statusEl.textContent += ` · ${statuses.join(' · ')}`;
                if (providerResults.length) results.insertAdjacentHTML('beforeend', providerResults.map((item, index) => `<div class="slate-phase9-result" data-phase9-external="${escapeHtml(item.source)}:${escapeHtml(String(item.id))}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.source)} · ${escapeHtml(item.subtitle)}</span><p>${escapeHtml(String(item.snippet).replace(/<[^>]+>/g, '').slice(0, 220))}</p><small>${escapeHtml((item.tags || []).join(' '))}</small><div><button data-phase9-external-open="${escapeHtml(item.source)}:${escapeHtml(String(item.id))}">Open</button><button data-phase9-external-split="${escapeHtml(item.source)}:${escapeHtml(String(item.id))}">Open in split</button>${item.previewReference ? `<button data-phase9-preview-index="${index}">Open in Universal Preview</button>` : ''}${item.source === 'notion' ? `<button data-phase9-external-context="${escapeHtml(String(item.id))}" data-phase9-external-title="${escapeHtml(item.title)}">＋ AI Context</button>` : ''}</div></div>`).join(''));
                results.querySelectorAll('[data-phase9-external-open]').forEach(btn => btn.onclick = () => { const [provider, id] = btn.dataset.phase9ExternalOpen.split(':'); const opener = doc.__slateNotesOpenExternal || doc.defaultView?.__slateNotesOpenExternal || window.__slateNotesOpenExternal; if (opener) Promise.resolve(opener(provider, id, { title: id })).catch(error => console.error('[SlateNotes] NOTION_OPEN_FAILED', error)); modal.remove(); });
                    results.querySelectorAll('[data-phase9-external-split]').forEach(btn => btn.onclick = () => { const [provider, id] = btn.dataset.phase9ExternalSplit.split(':'); if (provider === 'notion') { const previous = activeTabId; const item = providerResults.find(entry => entry.source === provider && String(entry.id) === id); if (item) { const tab = ensureTab({ id, source: 'notion', title: item.title }); rightTabId = tab.identity; activeTabId = previous || tab.identity; splitMode = true; activePane = 'right'; activePaneDocumentId = id; saveState(); renderSplit(); renderTabs(); (doc.__slateNotesOpenExternal || doc.defaultView?.__slateNotesOpenExternal || window.__slateNotesOpenExternal)?.('notion', id, { title: item.title }); } } });
                results.querySelectorAll('[data-phase9-preview-index]').forEach(btn => btn.onclick = async () => {
                    const item = providerResults[Number(btn.dataset.phase9PreviewIndex)];
                    if (!item?.previewReference) return;
                    btn.disabled = true;
                    btn.textContent = 'Opening…';
                    try {
                        await requestUniversalPreview(item.previewReference);
                        btn.textContent = 'Opened';
                    } catch (error) {
                        btn.disabled = false;
                        btn.textContent = 'Preview unavailable';
                        status.textContent = `Universal Preview: ${error.message}`;
                    }
                });
                results.querySelectorAll('[data-phase9-external-context]').forEach(btn => btn.onclick = async () => { const id = btn.dataset.phase9ExternalContext; const title = btn.dataset.phase9ExternalTitle || id; try { const data = await SlateNotesSourceAdapters.notion.read(id); manualContextNotes.push({ id: `notion:${id}`, title, content: `<h1>${escapeHtml(title)}</h1>${renderNotionBlocks(data.blocks || [])}`, source: 'notion' }); btn.textContent = '✓ Added'; btn.disabled = true; } catch (error) { btn.textContent = 'Unavailable'; } });
            };
            input.addEventListener('input', run); input.addEventListener('input', () => { clearTimeout(input._providerTimer); input._providerTimer = setTimeout(loadProviderResults, 250); }); modal.querySelector('#slate-phase9-source-filter').addEventListener('change', run); modal.querySelector('#slate-phase9-type-filter').addEventListener('change', run); modal.querySelector('#slate-phase9-status-filter').addEventListener('change', run); modal.querySelector('#slate-phase9-search-close').onclick = () => modal.remove(); input.focus();
        };
        const tabsHost = doc.createElement('div'); tabsHost.id = 'slate-phase9-tabs'; tabsHost.className = 'slate-phase9-tabs'; main.insertBefore(tabsHost, main.firstChild); renderTabs();
        let surfaceEnsureTimer = null;
        const scheduleSurfaceEnsure = () => {
            clearTimeout(surfaceEnsureTimer);
            surfaceEnsureTimer = setTimeout(() => {
                ensureEditorSurfaceForPane('A', activeTabId);
                ensureEditorSurfaceForPane('B', rightTabId);
            }, 0);
        };
        const ObserverCtor = doc.defaultView?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
        const surfaceObserverNode = main?.ownerDocument?.defaultView?.Node;
        if (!doc.__slateNotesPhase9SurfaceObserver && typeof ObserverCtor === 'function' && surfaceObserverNode && main instanceof surfaceObserverNode && main.nodeType === 1 && main.isConnected) {
            const observer = new ObserverCtor(scheduleSurfaceEnsure);
            observer.observe(main, { childList: true, subtree: true });
            doc.__slateNotesPhase9SurfaceObserver = observer;
        }
        const leftSurface = canvas(); if (leftSurface) { leftSurface.dataset.slatePane = 'A'; leftSurface.addEventListener('click', () => { activePane = 'left'; activePaneDocumentId = activeTabId ? tabs.find(t => t.identity === activeTabId)?.id : leftSurface.dataset.documentId; bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId; doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(p => p.classList.toggle('is-active-pane', p === leftSurface)); doc.__slateNotesInspector?.refresh?.(); pushStatusBar(); }); }
        /* W1: pane focus is delegated once per document at setup, so it also
         * works for tabs restored after a reload (no phase9OnOpen call) and for
         * a left article that React mounts after this setup runs. Re-running
         * setup replaces the listener so it never holds a stale closure. */
        if (doc.__slateNotesPaneFocusHandler) doc.removeEventListener('mousedown', doc.__slateNotesPaneFocusHandler, true);
        doc.__slateNotesPaneFocusHandler = (event) => {
            const pane = event.target?.closest?.('#reading-article-canvas, #slate-phase9-right-pane');
            if (!pane) return;
            const next = pane.id === 'slate-phase9-right-pane' ? 'right' : 'left';
            if (next === activePane && pane.classList.contains('is-active-pane')) return;
            focusPane(next);
        };
        doc.addEventListener('mousedown', doc.__slateNotesPaneFocusHandler, true);
        /* W1.4: remember where each pane was reading and restore it when that
         * pane shows the document again (after switching tabs or a reload).
         * Only user scrolling is saved, so a pane that resets its scroll while
         * loading another document never overwrites a stored position. */
        const readingStorage = doc.defaultView?.localStorage || null;
        const readingPaneElement = (paneId) => (paneId === 'B' ? doc.getElementById('slate-phase9-right-pane') : canvas());
        const paneDocKey = (paneId) => {
            const identity = paneId === 'B' ? rightTabId : activeTabId;
            const tab = identity ? tabs.find(t => t.identity === identity) : null;
            if (!tab) return null;
            const source = tab.source || 'local';
            return slateNotesDocumentKey({ id: tab.id, source, isLocal: source === 'local' });
        };
        doc.__slateNotesReadingTracker?.dispose?.();
        const reading = { userScrollAt: { A: 0, B: 0 }, restoredKey: { A: null, B: null }, timers: {}, observers: [] };
        const markUserScroll = (event) => {
            const pane = event.target?.closest?.('#reading-article-canvas, #slate-phase9-right-pane');
            if (pane) reading.userScrollAt[pane.id === 'slate-phase9-right-pane' ? 'B' : 'A'] = Date.now();
        };
        const onPaneScroll = (event) => {
            const pane = event.target;
            if (!pane?.id || (pane.id !== 'reading-article-canvas' && pane.id !== 'slate-phase9-right-pane')) return;
            const paneId = pane.id === 'slate-phase9-right-pane' ? 'B' : 'A';
            if (Date.now() - reading.userScrollAt[paneId] > 1500) return;
            clearTimeout(reading.timers[paneId]);
            reading.timers[paneId] = setTimeout(() => {
                const key = paneDocKey(paneId);
                if (key && reading.restoredKey[paneId] === key) SlateNotesReadingState.savePosition(readingStorage, key, paneId, pane);
            }, 300);
        };
        const restorePane = (paneId) => {
            const key = paneDocKey(paneId);
            if (!key || reading.restoredKey[paneId] === key) return;
            const pane = readingPaneElement(paneId);
            if (!pane) return;
            reading.restoredKey[paneId] = key;
            const saved = SlateNotesReadingState.getPosition(readingStorage, key, paneId);
            if (!saved) return;
            /* Content can still be arriving (Notion, Google); retry briefly
             * until the pane is tall enough, and stop if the user scrolls. */
            const startedAt = Date.now();
            const attempt = () => {
                if (paneDocKey(paneId) !== key || Date.now() - reading.userScrollAt[paneId] < 1500) return;
                const target = SlateNotesReadingState.targetScrollTop(pane, saved);
                if (target > 0 || saved.ratio === 0) pane.scrollTop = target;
                if (Math.abs(pane.scrollTop - target) > 4 || (target === 0 && saved.ratio > 0)) {
                    if (Date.now() - startedAt < 6000) setTimeout(attempt, 250);
                }
            };
            attempt();
        };
        const restoreAll = () => { restorePane('A'); if (splitMode) restorePane('B'); };
        ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(type => doc.addEventListener(type, markUserScroll, { capture: true, passive: true }));
        doc.addEventListener('scroll', onPaneScroll, true);
        const ObserverForReading = doc.defaultView?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
        if (ObserverForReading && main) {
            const observer = new ObserverForReading(() => { clearTimeout(reading.timers.restore); reading.timers.restore = setTimeout(restoreAll, 120); });
            observer.observe(main, { attributes: true, attributeFilter: ['data-document-id'], subtree: true });
            reading.observers.push(observer);
        }
        setTimeout(restoreAll, 400);
        doc.__slateNotesReadingTracker = {
            restoreAll,
            dispose() {
                ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(type => doc.removeEventListener(type, markUserScroll, { capture: true }));
                doc.removeEventListener('scroll', onPaneScroll, true);
                reading.observers.forEach(o => o.disconnect());
                Object.values(reading.timers).forEach(t => clearTimeout(t));
            },
        };
        bridgeApi.phase9OnOpen = (item) => {
            if (!item?.id) return;
            const previousActiveTabId = activeTabId;
            const previousRightTabId = rightTabId;
            const previousActiveTab = tabs.find(t => t.identity === previousActiveTabId) || null;
            const tab = ensureTab(item);
        const targetPane = activePane === 'right' && splitMode ? 'right' : 'left';
            if (item.content != null) {
                const identity = tab.identity;
                const paneId = targetPane === 'right' ? 'B' : 'A';
                const paneSession = getOrCreateSession(paneId, identity, tab);
                if (paneSession) {
                    paneSession.content = item.content;
                    paneSession.normalizedContent = item.content;
                    paneSession.contentType = item.source === 'notion' ? 'normalized-notion-html' : 'html';
                    paneSession.documentId = item.id;
                    paneSession.provider = item.source || 'local';
                    paneSession.external = item.source === 'notion';
                    paneSession.readOnly = item.source === 'notion';
                    paneSession.dirty = false;
                }
                tab.content = item.content;
                tab.normalizedContent = item.content;
                tab.contentType = item.source === 'notion' ? 'normalized-notion-html' : 'html';
            }
            if (targetPane === 'right') {
                rightTabId = tab.identity;
                activeTabId = previousActiveTabId || tab.identity;
                saveState();
                activateTab(tab.identity, 'right');
                if (item.error) failPaneLoad('B', tab.identity, item.error, paneLoadState.get('B')?.generation);
                // Rebind Pane A from the identity captured before ensureTab()
                // registered the incoming remote document. This keeps a split
                // open from allowing the new tab to cross-bind into Pane A.
                if (previousActiveTabId && previousActiveTab) {
                    restorePaneContent('A', previousActiveTabId);
                    ensureEditorSurfaceForPane('A', previousActiveTabId);
                    const left = canvas();
                    if (left) {
                        left.dataset.documentId = previousActiveTab.id;
                        left.dataset.source = previousActiveTab.source || 'local';
                    }
                }
            } else {
                // Opening a remote document in Pane A must leave Pane B's
                // selected tab/session untouched.
                rightTabId = previousRightTabId;
                activePane = 'left';
                activateTab(tab.identity, 'left');
                if (item.error) failPaneLoad('A', tab.identity, item.error, paneLoadState.get('A')?.generation);
                if (splitMode) {
                    renderSplit();
                    restorePaneContent('B', rightTabId);
                }
            }
            scheduleSurfaceEnsure();
            [50, 150, 400].forEach(delay => setTimeout(() => {
                ensureEditorSurfaceForPane(targetPane === 'right' ? 'B' : 'A', tab.identity);
                if (targetPane === 'right' && previousActiveTabId) restorePaneContent('A', previousActiveTabId);
                else if (splitMode) restorePaneContent('B', rightTabId);
                activePane = targetPane;
            }, delay));
        };
        doc.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'p') { event.preventDefault(); showPageSwitcher(); } if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'f') { event.preventDefault(); showSearch(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'w' && activeTabId) { event.preventDefault(); closeTab(activeTabId); } });
        setupResizablePanels();
        ensureEditorSurfaceForPane('A', activeTabId);
        if (activeTabId && tabs.some(t => t.identity === activeTabId)) setTimeout(() => {
            const restoredTab = tabs.find(t => t.identity === activeTabId);
            const restoredItem = restoredTab && allNotes().find(n => identityFor(n) === restoredTab.identity);
            const restoredPane = activePane;
            if (restoredItem) {
                // Let the canonical opener recreate the left reader surface, then
                // rebind the persisted right pane independently below.
                activePane = 'left';
                navigatorCtrl.openDocument(restoredItem, false);
            } else activateTab(activeTabId, 'left');
            ensureEditorSurfaceForPane('A', activeTabId);
            ensureEditorSurfaceForPane('B', rightTabId);
            [50, 150, 400].forEach(delay => setTimeout(() => {
                ensureEditorSurfaceForPane('A', activeTabId);
                restorePaneContent('A', activeTabId);
                ensureEditorSurfaceForPane('B', rightTabId);
                restorePaneContent('B', rightTabId);
                activePane = restoredPane;
                const restoredIdentity = restoredPane === 'right' ? rightTabId : activeTabId;
                activePaneDocumentId = tabs.find(t => t.identity === restoredIdentity)?.id || null;
                bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId;
            }, delay));
            }, 50);
        setTimeout(() => { restoringNavigation = false; saveState(); }, 750);
        return { showSearch, renderTabs, activateTab, openInSplit, ensureEditorSurfaceForPane, focusPane, openTabInWorkspace, getTabs: () => tabs.map((tab) => ({ identity: tab.identity, source: tab.source, id: tab.id, title: tab.title })), isSplit: () => !!splitMode, getActivePane: () => activePane, markDirty: () => { const tab = tabs.find(t => t.identity === activeTabId); if (tab) { tab.dirty = true; const session = getOrCreateSession('A', activeTabId, tab); session.content = serializeSlateNotesSurface(canvas()) || session.content; session.dirty = true; renderTabs(); saveState(); } }, markSaved: (docId) => { const tab = tabs.find(t => t.identity === activeTabId || (docId && String(t.id) === String(docId))); if (tab) { tab.dirty = false; const session = sessions.get(sessionKeyFor('A', tab.identity)); if (session) session.dirty = false; renderTabs(); saveState(); } } };
    }

    function slatePvSetText(el, value) { if (el && el.textContent !== String(value)) el.textContent = String(value); }
    function setupSlatePageViewer(doc, phase9Ctrl) {
        if (!doc || doc.__slatePageViewerReady || !phase9Ctrl) return doc?.__slatePageViewer;
        const storageKey = 'slate_notes_page_view_v1';
        let persisted = {};
        try { persisted = JSON.parse(doc.defaultView.localStorage.getItem(storageKey) || '{}'); } catch (_) { persisted = {}; }
        const states = new Map();
        const builtInDefaults = () => ({ mode: 'read', tool: 'select', zoom: 1, panX: 0, panY: 0, rulers: true, grid: false, guides: true, minimap: true, snap: true, units: 'in', guidesList: [], measure: null, preset: 'letter', orientation: 'portrait', paper: 'white', margins: { top: 96, right: 96, bottom: 96, left: 96 } });
        // Settings > Page View defaults apply to documents without saved Page View state.
        const defaults = () => ({ ...builtInDefaults(), ...SlateNotesSettingsPrefs.pageViewDefaults(doc.defaultView?.localStorage) });
        // These are the reference viewer's presentation bounds. They are only
        // used by the page-view wrapper; the canonical Slate document remains
        // owned by the existing renderer/session.
        const pageDimensions = state => SlateNotesPageGeometry.dimensions(state);
        const stateFor = (pane) => {
            const tabs = (() => { try { return JSON.parse(doc.defaultView.localStorage.getItem('slate_notes_open_tabs_v1') || '[]'); } catch (_) { return []; } })();
            const workspace = (() => { try { return JSON.parse(doc.defaultView.localStorage.getItem('slate_notes_workspace_v1') || '{}'); } catch (_) { return {}; } })();
            const identity = pane === 'B' ? workspace.rightTabId : doc.defaultView.localStorage.getItem('slate_notes_active_tab_v1');
            // Keep an empty-pane entry stable too. During the first hosted
            // render the tab identity can arrive a tick after the bridge;
            // returning fresh defaults here made mode/tool clicks disappear
            // on the immediate applyAll() pass.
            const key = `${pane}:${identity || 'empty'}`;
            if (!states.has(key)) states.set(key, { ...defaults(), ...(persisted[key] || {}) });
            return { key, identity: identity || null, state: states.get(key), tab: tabs.find(t => t.identity === identity) };
        };
        const save = (key, state) => { persisted[key] = { ...state }; try { doc.defaultView.localStorage.setItem(storageKey, JSON.stringify(persisted)); } catch (_) {} };
        const panes = () => [doc.getElementById('reading-article-canvas'), doc.getElementById('slate-phase9-right-pane')].filter(Boolean);
        const style = doc.createElement('style'); style.id = 'slate-page-view-style'; style.textContent = `
            html.slate-page-view-root,html.slate-page-view-root body,body.slate-page-view-focused,body.slate-page-view-focused #root{overflow:hidden}
            body.slate-page-view-focused main.slate-phase9-main>#reading-article-canvas,body.slate-page-view-focused main.slate-phase9-main>.slate-phase9-pane{height:100%!important;max-height:none!important;min-height:0!important;overflow:hidden!important}
            /* Page View composition gutters: keep panel widths/state authoritative while giving each surface breathing room. */

            .slate-page-view-context-rail{margin:8px 10px 12px;border:1px solid var(--sn-line);border-radius:6px;background:var(--sn-glass-bg);overflow:hidden}
            .slate-page-view-context-rail header{display:flex;align-items:center;gap:7px;padding:10px 11px;border-bottom:1px solid var(--sn-line);font-size:11px;font-weight:800;letter-spacing:.06em}
            .slate-page-view-context-rail header small{display:block;margin-top:2px;color:var(--sn-text-secondary);font-size: 11px;font-weight:500;letter-spacing:0}
            .slate-page-view-context-rail .context-outline{padding:5px}
            .slate-page-view-context-rail button{display:block;width:100%;padding:7px 8px;border:0;border-left:2px solid transparent;border-radius:4px;color:var(--sn-text-secondary);text-align:left;font:inherit;font-size: 11px;cursor:pointer}
            .slate-page-view-context-rail button:hover{background:var(--sn-line);color:var(--sn-text)}
            .slate-page-view-context-rail button[data-level="1"]{color:var(--sn-accent-text);font-weight:700}
            .slate-page-view-context-rail button[data-level="2"]{padding-left:17px}
            .slate-page-view-context-rail button[data-level="3"]{padding-left:26px}
            .slate-page-view-mode-control{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--sn-line);border-radius:6px;background:var(--sn-glass-bg)}
            .slate-page-view-mode-control button,.slate-page-view-tool{height:24px;border:1px solid transparent;border-radius:4px;color:var(--sn-text-secondary);padding:0 8px;font:inherit;font-size: 11px;cursor:pointer;white-space:nowrap}
            .slate-page-view-mode-control button:hover,.slate-page-view-tool:hover{background:var(--sn-line);color:var(--sn-text)}
            .slate-page-view-mode-control button.is-active,.slate-page-view-tool.is-active{background:var(--sn-surface-selected);border-color:var(--sn-accent-strong);color:var(--sn-accent-text)}
            .slate-page-view-zoom{width:86px;accent-color:var(--sn-accent)}.slate-page-view-zoom-value{min-width:38px;text-align:center;color:var(--sn-text-secondary);font:10px ui-monospace,monospace}
            /* R3.6: floating graphite-glass toolbar inside each Page View pane
             * viewport; every control affects only its owning pane. Secondary
             * options live in the toolbar overflow menu. */
            .slate-pv-pane-toolbar{display:none;position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:20;max-width:calc(100% - 24px)}
            .slate-pv-pane-toolbar.is-visible{display:block}
            .slate-pv-pane-toolbar-row{display:flex;align-items:center;gap:3px;padding:4px 6px;border:1px solid var(--sn-line);border-radius:8px;background:var(--sn-glass-bg);backdrop-filter:blur(20px);box-shadow:0 10px 28px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.06)}
            @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))){.slate-pv-pane-toolbar-row{background:var(--sn-surface)}}
            .slate-pv-tb-sep{width:1px;height:16px;background:var(--sn-line);margin:0 3px;flex:0 0 auto}
            .slate-pv-tb-more{min-width:24px;flex:0 0 auto}
            .slate-pv-tb-overflow{position:absolute;top:calc(100% + 6px);left:50%;flex-direction:column;gap:2px;min-width:150px;padding:5px;border:1px solid var(--sn-line);border-radius:8px;background:var(--sn-glass-bg);backdrop-filter:blur(20px);box-shadow:0 12px 32px rgba(0,0,0,.42);z-index:21}
            @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))){.slate-pv-tb-overflow{background:var(--sn-surface)}}
            .slate-pv-tb-overflow .slate-page-view-tool{width:100%;text-align:left}
            .slate-page-view-viewport{position:relative;max-width:none}
            .slate-page-view-world{position:absolute;top:0;left:0;background:#fff;color:#17212b;border:1px solid rgba(82,101,116,.42);border-radius:2px;box-shadow:0 24px 54px rgba(0,0,0,.48);transform-origin:0 0;will-change:transform}.slate-page-view-world h1,.slate-page-view-world h2,.slate-page-view-world h3,.slate-page-view-world strong{color:inherit!important}.slate-page-view-world p,.slate-page-view-world li,.slate-page-view-world td,.slate-page-view-world th{color:inherit!important;overflow-wrap:anywhere;word-break:break-word}.slate-page-view-world table{border-color:rgba(82,101,116,.28)!important;width:100%;table-layout:fixed}.slate-page-view-world th{background:rgba(82,101,116,.09)!important}
            .slate-page-view-world[data-paper="cream"]{background:#fbf7ee;color:#292620}.slate-page-view-world[data-paper="graphite"]{background:#222428;color:#F2F2F3}
            .slate-page-view-viewport.slate-page-view-panning .slate-page-view-world{transition:none}
            .slate-page-view-viewport.slate-page-view-loading:after{content:'Preparing page view…';position:absolute;inset:0;display:grid;place-items:center;background:var(--sn-glass-bg);color:var(--sn-text-secondary);font:11px ui-monospace,monospace;letter-spacing:.05em;z-index:30}
            .slate-page-view-ruler-top,.slate-page-view-ruler-left{position:absolute;z-index:8;background:var(--sn-rule-bg);color:var(--sn-text-secondary);font:9px ui-monospace,monospace}
            .slate-page-view-ruler-top{left:26px;right:0;top:0;height:26px;border-bottom:1px solid var(--sn-line);background-image:repeating-linear-gradient(90deg,transparent 0 15px,var(--sn-rule-tick) 15px 16px)}.slate-page-view-ruler-top span{position:absolute}
            .slate-page-view-ruler-left{left:0;top:26px;bottom:0;width:26px;border-right:1px solid var(--sn-line);background-image:repeating-linear-gradient(0deg,transparent 0 15px,var(--sn-rule-tick) 15px 16px)}.slate-page-view-ruler-left span{position:absolute;font:8px ui-monospace,monospace}
            .slate-page-view-corner{position:absolute;left:0;top:0;width:26px;height:26px;z-index:9;background:var(--sn-rule-bg);border-right:1px solid var(--sn-line);border-bottom:1px solid var(--sn-line)}
            .slate-page-view-guide{position:absolute;z-index:7;background:var(--sn-guide);box-shadow:0 0 0 1px rgba(88,201,223,.18);pointer-events:none}
            .slate-page-view-guide.h{left:26px;right:0;height:1px}.slate-page-view-guide.v{top:26px;bottom:0;width:1px}
            .slate-page-view-measure{position:absolute;z-index:10;height:1px;background:var(--sn-measure);transform-origin:0 50%;pointer-events:none}.slate-page-view-measure span{position:absolute;left:5px;top:-18px;padding:2px 5px;border:1px solid rgba(101,216,155,.4);border-radius:4px;background:#0e2a20;color:#9af4bf;font:9px ui-monospace,monospace;white-space:nowrap}
            .slate-page-view-minimap{position:absolute;right:12px;bottom:12px;width:116px;height:82px;z-index:12;border:1px solid var(--sn-line);border-radius:7px;background:var(--sn-glass-bg);box-shadow:0 8px 24px rgba(0,0,0,.32);cursor:crosshair}.slate-page-view-minimap-view{position:absolute;border:1px solid var(--sn-accent);background:var(--sn-surface-selected)}
            .slate-page-view-hud{position:absolute;left:10px;bottom:10px;z-index:12;display:flex;gap:5px;pointer-events:none}.slate-page-view-hud span{padding:3px 6px;border:1px solid var(--sn-line);border-radius:4px;background:var(--sn-glass-bg);color:var(--sn-text-secondary);font:9px ui-monospace,monospace}
            .slate-page-view-inspector{margin:8px 10px;border:1px solid var(--sn-line);border-radius:6px;background:var(--sn-glass-bg);overflow:hidden}.slate-page-view-inspector header{padding:10px 12px;border-bottom:1px solid var(--sn-line);color:var(--sn-text-secondary);font-size: 11px;font-weight:700;letter-spacing:.08em}.slate-page-view-inspector .row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;color:#8A8D94;font-size: 11px}.slate-page-view-inspector select{height:26px;max-width:118px;background:#0c1823;color:#E3E3E7;border:1px solid var(--sn-line);border-radius:4px}.slate-page-view-inspector button{height:25px;padding:0 7px;color:#A1A1A6;border:1px solid var(--sn-line);border-radius:4px}.slate-page-view-inspector button.is-active{color:var(--sn-accent-text);border-color:var(--sn-accent-strong);background:var(--sn-surface-selected)}
            .slate-page-view-break{position:absolute;left:0;right:0;border-top:1px dashed rgba(120,132,146,.6);pointer-events:none;user-select:none;z-index:2}
            .slate-page-view-break span{position:absolute;right:6px;top:3px;padding:1px 5px;border-radius:3px;background:rgba(120,132,146,.16);color:#8A8D94;font:9px ui-monospace,monospace;letter-spacing:.04em}
            .slate-page-view-world[data-paper="graphite"] .slate-page-view-break{border-top-color:rgba(200,210,220,.28)}
            .slate-page-view-minimap-sheet{position:absolute;border:1px solid var(--sn-line);background:var(--sn-paper-mini);pointer-events:none}
            .slate-page-view-minimap .slate-page-view-minimap-view{pointer-events:none}
            .slate-page-view-inspector .row button[data-page-print]{padding:3px 9px;border:1px solid rgba(255,144,56,.4);background:rgba(255,144,56,.12);color:#ffb47a;cursor:pointer}
            @media print{
                .slate-page-view-ruler-top,.slate-page-view-ruler-left,.slate-page-view-corner,.slate-page-view-guide,.slate-page-view-measure,.slate-page-view-minimap,.slate-page-view-hud,.slate-page-view-break,.slate-pv-pane-toolbar{display:none!important}
                .slate-page-view-viewport{overflow:visible!important;height:auto!important;background:none!important}
                .slate-page-view-world{position:static!important;transform:none!important;box-shadow:none!important;border:0!important;padding:0!important;width:auto!important;min-width:0!important;min-height:0!important;background:#fff!important;color:#000!important}
            }
        `; placeSlateNotesStyle(doc, style);
        const printStyle = doc.createElement('style'); printStyle.id = 'slate-page-view-print-style'; placeSlateNotesStyle(doc, printStyle);
        const effectiveState = state => ({ ...state, margins: (state.marginPreset && SlateNotesPageGeometry.MARGIN_PRESETS[state.marginPreset]) || state.margins });
        const activePane = () => phase9Ctrl.getActivePane?.() === 'right' ? 'B' : 'A';
        const paneTarget = pane => pane === 'B' ? doc.getElementById('slate-phase9-right-pane') : doc.getElementById('reading-article-canvas');
        const ensureChrome = (target, pane, entry) => {
            if (!target) return;
            target.classList.toggle('slate-page-view-viewport', entry.state.mode === 'page');
            target.classList.toggle('slate-page-view-no-grid', entry.state.mode === 'page' && !entry.state.grid);
            target.classList.toggle('slate-page-view-has-rulers', entry.state.mode === 'page' && entry.state.rulers);
            target.classList.toggle('slate-page-view-loading', entry.state.mode === 'page' && !target.querySelector('.slate-page-view-world'));
            target.dataset.pageViewPane = pane;

            const overlaySelector = '.slate-pv-pane-header,.slate-pv-pane-body,.slate-page-view-ruler-top,.slate-page-view-ruler-left,.slate-page-view-corner,.slate-page-view-guide,.slate-page-view-measure,.slate-page-view-minimap,.slate-page-view-hud,.slate-page-view-footer,.slate-pv-pane-toolbar';
            
            if (entry.state.mode !== 'page') { 
                const world = target.querySelector('.slate-page-view-world'); 
                if (world) { 
                    while (world.firstChild) target.insertBefore(world.firstChild, world); 
                    world.remove(); 
                } 
                target.style.transform = ''; 
                target.querySelectorAll(overlaySelector).forEach(e => e.remove()); 
                return; 
            }

            // Ensure Pane Header (Toolbar)
            let header = target.querySelector(':scope > .slate-pv-pane-header');
            if (!header) {
                header = doc.createElement('div');
                header.className = 'slate-pv-pane-header';
                target.insertBefore(header, target.firstChild);
            }
            let toolbar = header.querySelector('.slate-pv-pane-toolbar');
            if (!toolbar) {
                const host = doc.createElement('div');
                host.innerHTML = paneToolbarMarkup();
                toolbar = host.firstElementChild;
                header.appendChild(toolbar);
            }
            toolbar.classList.toggle('is-visible', entry.state.mode === 'page');

            // Ensure Pane Body
            let body = target.querySelector(':scope > .slate-pv-pane-body');
            if (!body) {
                body = doc.createElement('div');
                body.className = 'slate-pv-pane-body';
                target.appendChild(body);
            }

            // Ensure World inside Canvas Wrap inside Body
            let canvasWrap = body.querySelector('.slate-page-view-canvas-wrap');
            if (!canvasWrap) {
                canvasWrap = doc.createElement('div');
                canvasWrap.className = 'slate-page-view-canvas-wrap';
                body.appendChild(canvasWrap);
            }

            let world = canvasWrap.querySelector('.slate-page-view-world');
            if (!world) { 
                world = doc.createElement('div'); 
                world.className = 'slate-page-view-world'; 
                [...target.childNodes].forEach(node => { 
                    if (node === header || node === body || (node.nodeType === 1 && node.matches(overlaySelector))) return; 
                    world.appendChild(node); 
                }); 
                canvasWrap.appendChild(world); 
            }

            target.classList.add('slate-page-view-loading');
            (doc.defaultView?.requestAnimationFrame || ((fn) => setTimeout(fn, 0)))(() => target.classList.remove('slate-page-view-loading'));

            const dimensions = pageDimensions(entry.state); 
            world.style.width = `${dimensions.w}px`; 
            world.style.minWidth = `${dimensions.w}px`; 
            world.style.minHeight = `${dimensions.h}px`; 
            world.dataset.paper = entry.state.paper || 'white';
            
            const margins = SlateNotesPageGeometry.margins(effectiveState(entry.state)); 
            world.style.padding = `${margins.top}px ${margins.right}px ${margins.bottom}px ${margins.left}px`;
            world.style.transform = `translate(${entry.state.panX}px,${entry.state.panY}px) scale(${entry.state.zoom})`;
            
            const contentBottom = [...world.children].filter(c => !c.classList.contains('slate-page-view-break')).reduce((max, c) => Math.max(max, (c.offsetTop || 0) + (c.offsetHeight || 0)), 0) + margins.bottom;
            const layout = SlateNotesPageGeometry.pages(entry.state, contentBottom);
            world.style.minHeight = `${layout.totalHeight}px`;
            
            const breakSig = `${layout.count}:${layout.h}`;
            if (world.dataset.breakSig !== breakSig) {
                world.dataset.breakSig = breakSig;
                world.querySelectorAll(':scope > .slate-page-view-break').forEach(e => e.remove());
                layout.breaks.forEach((y, i) => { 
                    const br = doc.createElement('div'); 
                    br.className = 'slate-page-view-break'; 
                    br.contentEditable = 'false'; 
                    br.setAttribute('aria-hidden', 'true'); 
                    br.dataset.slateChrome = 'page-break'; 
                    br.style.top = `${y}px`; 
                    br.innerHTML = `<span>PAGE ${i + 2}</span>`; 
                    world.appendChild(br); 
                });
            }
            target.dataset.pageCount = String(layout.count);

            // Rulers inside body
            if (!body.querySelector('.slate-page-view-ruler-top')) { 
                const top = doc.createElement('div'); top.className = 'slate-page-view-ruler-top'; 
                const left = doc.createElement('div'); left.className = 'slate-page-view-ruler-left'; 
                const corner = doc.createElement('div'); corner.className = 'slate-page-view-corner'; 
                body.append(top, left, corner); 
            }
            const rulerTop = body.querySelector('.slate-page-view-ruler-top'); 
            const rulerLeft = body.querySelector('.slate-page-view-ruler-left');
            
            const drawRuler = (ruler, length, pan, viewportLength) => { 
                if (!ruler) return; 
                const sig = `${length}|${pan}|${entry.state.zoom}|${entry.state.units}|${viewportLength}`; 
                if (ruler.dataset.sig === sig) return; 
                ruler.dataset.sig = sig; 
                const model = SlateNotesPageGeometry.rulerTicks({ length, pan, zoom: entry.state.zoom, units: entry.state.units, viewportLength }); 
                const frag = doc.createDocumentFragment(); 
                model.ticks.forEach(t => { 
                    const mark = doc.createElement('span'); 
                    mark.textContent = t.label; 
                    mark.style.cssText = ruler === rulerTop ? `left:${t.pos + 2}px;top:3px` : `top:${t.pos + 2}px;left:3px`; 
                    frag.appendChild(mark); 
                }); 
                ruler.replaceChildren(frag); 
                ruler.style.backgroundSize = ruler === rulerTop ? `${model.minorPx}px 100%` : `100% ${model.minorPx}px`; 
                ruler.style.backgroundPosition = ruler === rulerTop ? `${pan - SlateNotesPageGeometry.RULER_SIZE}px 0` : `0 ${pan - SlateNotesPageGeometry.RULER_SIZE}px`; 
            };
            drawRuler(rulerTop, dimensions.w, entry.state.panX, canvasWrap.clientWidth); 
            drawRuler(rulerLeft, layout.totalHeight, entry.state.panY, canvasWrap.clientHeight);
            
            // Guides inside canvasWrap
            const guideSig = entry.state.guides ? `${entry.state.zoom}|${entry.state.panX}|${entry.state.panY}|${JSON.stringify(entry.state.guidesList)}` : 'off';
            if (canvasWrap.dataset.guideSig !== guideSig) { 
                canvasWrap.dataset.guideSig = guideSig; 
                canvasWrap.querySelectorAll('.slate-page-view-guide').forEach(e => e.remove()); 
                if (entry.state.guides) {
                    entry.state.guidesList.forEach(g => { 
                        const line = doc.createElement('div'); 
                        line.className = `slate-page-view-guide ${g.type}`; 
                        line.title = SlateNotesPageGeometry.formatLength(g.value, entry.state.units); 
                        line.style[g.type === 'h' ? 'top' : 'left'] = `${SlateNotesPageGeometry.toScreen(g.value, g.type === 'h' ? entry.state.panY : entry.state.panX, entry.state.zoom)}px`; 
                        canvasWrap.appendChild(line); 
                    }); 
                }
            }
            
            // Measure inside canvasWrap
            const m = entry.state.measure && entry.state.measure.space === 'doc' ? entry.state.measure : null;
            const measureSig = m ? `${entry.state.zoom}|${entry.state.panX}|${entry.state.panY}|${entry.state.units}|${m.x1},${m.y1},${m.x2},${m.y2}` : 'none';
            if (canvasWrap.dataset.measureSig !== measureSig) { 
                canvasWrap.dataset.measureSig = measureSig; 
                canvasWrap.querySelectorAll('.slate-page-view-measure').forEach(e => e.remove()); 
                if (m) { 
                    const G = SlateNotesPageGeometry; 
                    const sx1 = G.toScreen(m.x1, entry.state.panX, entry.state.zoom), sy1 = G.toScreen(m.y1, entry.state.panY, entry.state.zoom), sx2 = G.toScreen(m.x2, entry.state.panX, entry.state.zoom), sy2 = G.toScreen(m.y2, entry.state.panY, entry.state.zoom); 
                    const line = doc.createElement('div'); 
                    line.className = `slate-page-view-measure`; 
                    line.style.left = `${sx1}px`; 
                    line.style.top = `${sy1}px`; 
                    line.style.width = `${Math.hypot(sx2 - sx1, sy2 - sy1)}px`; 
                    line.style.transform = `rotate(${Math.atan2(sy2 - sy1, sx2 - sx1)}rad)`; 
                    const label = doc.createElement('span'); 
                    label.textContent = G.formatLength(G.measureLength(m), entry.state.units); 
                    line.appendChild(label); 
                    canvasWrap.appendChild(line); 
                } 
            }

            // Minimap inside body
            if (!entry.state.minimap) body.querySelector('.slate-page-view-minimap')?.remove();
            if (entry.state.minimap && !body.querySelector('.slate-page-view-minimap')) { 
                const mini = doc.createElement('div'); 
                mini.className = 'slate-page-view-minimap'; 
                mini.setAttribute('role', 'region'); 
                mini.setAttribute('aria-label', 'Page View minimap'); 
                mini.innerHTML = '<div class="slate-page-view-minimap-header"><span>Minimap</span><button type="button" class="slate-page-view-minimap-toggle-btn" title="Toggle Minimap">_</button></div><div class="slate-page-view-minimap-body"><div class="slate-page-view-minimap-view"></div></div>'; 
                body.appendChild(mini); 
                mini.querySelector('.slate-page-view-minimap-toggle-btn')?.addEventListener('click', (e) => {
                    e.stopPropagation();
                    mini.classList.toggle('is-collapsed');
                    const btn = e.currentTarget;
                    const isCol = mini.classList.contains('is-collapsed');
                    btn.textContent = isCol ? '+' : '_';
                    btn.title = isCol ? 'Expand Minimap' : 'Collapse Minimap';
                });
            }
            const mini = body.querySelector('.slate-page-view-minimap'); 
            if (mini) { 
                const model = SlateNotesPageGeometry.minimap({ pageW: dimensions.w, pageH: dimensions.h, count: layout.count, viewportW: canvasWrap.clientWidth, viewportH: canvasWrap.clientHeight, panX: entry.state.panX, panY: entry.state.panY, zoom: entry.state.zoom }); 
                mini.__model = { ...model, viewportW: canvasWrap.clientWidth, viewportH: canvasWrap.clientHeight, zoom: entry.state.zoom }; 
                const sheetSig = `${layout.count}|${dimensions.w}|${dimensions.h}`; 
                if (mini.dataset.sheetSig !== sheetSig) { 
                    mini.dataset.sheetSig = sheetSig; 
                    mini.querySelectorAll('.slate-page-view-minimap-sheet').forEach(e => e.remove()); 
                    model.pages.forEach(pg => { 
                        const sheet = doc.createElement('div'); 
                        sheet.className = 'slate-page-view-minimap-sheet'; 
                        sheet.style.cssText = `left:${pg.x}px;top:${pg.y}px;width:${pg.w}px;height:${pg.h}px`; 
                        const mBody = mini.querySelector('.slate-page-view-minimap-body'); 
                        if (mBody) mBody.insertBefore(sheet, mBody.firstChild); 
                    }); 
                    mini.title = `${layout.count} page${layout.count === 1 ? '' : 's'}`; 
                } 
                const view = mini.querySelector('.slate-page-view-minimap-view'); 
                if (view) view.style.cssText = `left:${model.view.x}px;top:${model.view.y}px;width:${model.view.w}px;height:${model.view.h}px`; 
            }

            // Footer inside body
            if (!body.querySelector('.slate-page-view-footer')) { 
                const footer = doc.createElement('div'); 
                footer.className = 'slate-page-view-footer'; 
                footer.innerHTML = `<div class="slate-pv-footer-group"><span>${Math.round(entry.state.zoom * 100)}%</span><span>${entry.state.units}</span><span>${entry.state.preset} · ${entry.state.orientation}</span></div><div class="slate-pv-footer-group"><span data-hud-pages></span><span>${entry.state.tool.toUpperCase()}</span></div>`; 
                body.appendChild(footer); 
            } else { 
                const footer = body.querySelector('.slate-page-view-footer'); 
                slatePvSetText(footer.firstElementChild.children[0], `${Math.round(entry.state.zoom * 100)}%`); 
                slatePvSetText(footer.firstElementChild.children[1], entry.state.units); 
                slatePvSetText(footer.firstElementChild.children[2], `${entry.state.preset} · ${entry.state.orientation}`); 
                slatePvSetText(footer.lastElementChild.children[1], entry.state.tool.toUpperCase()); 
            }
            const footerEl = body.querySelector('.slate-page-view-footer'); 
            if (footerEl) { 
                let pagesEl = footerEl.querySelector('[data-hud-pages]'); 
                if (!pagesEl) { pagesEl = doc.createElement('span'); pagesEl.dataset.hudPages = 'true'; footerEl.lastElementChild.prepend(pagesEl); } 
                const pagesText = `${layout.count} PAGE${layout.count === 1 ? '' : 'S'}`; 
                if (pagesEl.textContent !== pagesText) slatePvSetText(pagesEl, pagesText); 
            }
        };
        const persistAll = entry => save(entry.key, entry.state);
        const viewportBox = target => {
            if (!target) return { width: 1, height: 1 };
            const canvasWrap = target.querySelector('.slate-page-view-canvas-wrap') || target;
            return { width: Math.max(1, canvasWrap.clientWidth), height: Math.max(1, canvasWrap.clientHeight) };
        };
        const centerView = (entry, target) => {
            if (!target) return;
            const dimensions = pageDimensions(entry.state);
            const viewport = viewportBox(target);
            entry.state.panX = Math.round(Math.max(54, (viewport.width - dimensions.w * entry.state.zoom) / 2));
            entry.state.panY = Math.round(Math.max(54, (viewport.height - dimensions.h * entry.state.zoom) / 2));
        };
        const fitPage = (entry, target) => {
            if (!target) return;
            const dimensions = pageDimensions(entry.state);
            const viewport = viewportBox(target);
            const margin = 34;
            entry.state.zoom = Math.max(.25, Math.min(3, Math.min((viewport.width - margin) / dimensions.w, (viewport.height - margin) / dimensions.h)));
            centerView(entry, target);
        };
        const fitWidth = (entry, target) => {
            if (!target) return;
            const dimensions = pageDimensions(entry.state);
            const viewport = viewportBox(target);
            entry.state.zoom = Math.max(.25, Math.min(3, (viewport.width - 34) / dimensions.w));
            centerView(entry, target);
        };
        const updateContextRail = () => {
            const sidebar = doc.getElementById('left-sidebar');
            if (!sidebar) return;
            let rail = sidebar.querySelector('.slate-page-view-context-rail');
            if (!rail) { rail = doc.createElement('section'); rail.className = 'slate-page-view-context-rail'; sidebar.insertBefore(rail, sidebar.firstChild); }
            const pane = activePane();
            const target = paneTarget(pane);
            const entry = stateFor(pane);
            const title = entry.tab?.title || target?.querySelector('h1')?.textContent?.trim() || 'Current document';
            const headings = [...(target?.querySelectorAll('h1,h2,h3') || [])].map((heading, index) => ({ heading, index, level: Number(heading.tagName.slice(1)), text: heading.textContent.trim() })).filter(item => item.text);
            const signature = `${title}|${headings.map(h => `${h.level}:${h.text}`).join('|')}`;
            if (rail.dataset.signature === signature) return;
            rail.dataset.signature = signature;
            rail.replaceChildren();
            const header = doc.createElement('header');
            const icon = doc.createElement('span'); icon.textContent = '▧';
            const wrap = doc.createElement('span');
            const name = doc.createElement('span'); name.textContent = title;
            const hint = doc.createElement('small'); hint.textContent = pane === 'B' ? 'Pane B · Page View' : 'Pane A · Page View';
            wrap.append(name, hint); header.append(icon, wrap); rail.appendChild(header);
            const outline = doc.createElement('div'); outline.className = 'context-outline';
            headings.forEach(({ heading, level, text }) => { const button = doc.createElement('button'); button.type = 'button'; button.dataset.level = String(level); button.textContent = text; button.addEventListener('click', () => heading.scrollIntoView({ behavior: 'smooth', block: 'start' })); outline.appendChild(button); });
            if (!headings.length) { const empty = doc.createElement('div'); empty.style.cssText = 'padding:9px;color:#8A8D94;font-size: 11px'; empty.textContent = 'No headings in this document'; outline.appendChild(empty); }
            rail.appendChild(outline);
        };
        const ensureInspector = () => {
            const sidebar = doc.getElementById('right-sidebar'); if (!sidebar || sidebar.querySelector('.slate-page-view-inspector')) return;
            const card = doc.createElement('section'); card.className = 'slate-page-view-inspector'; card.innerHTML = '<header>PAGE VIEW</header><div class="row"><span>Preset</span><select data-page-inspector="preset"><option value="letter">US Letter</option><option value="a4">A4</option><option value="legal">Legal</option><option value="tabloid">Tabloid</option></select></div><div class="row"><span>Orientation</span><select data-page-inspector="orientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div><div class="row"><span>Margins</span><select data-page-inspector="marginPreset"><option value="normal">Normal · 1 in</option><option value="narrow">Narrow · 0.5 in</option><option value="moderate">Moderate · 0.75 in</option><option value="wide">Wide · 2 in sides</option></select></div><div class="row"><span>Paper</span><select data-page-inspector="paper"><option value="white">White</option><option value="cream">Cream</option><option value="graphite">Graphite</option></select></div><div class="row"><span>Units</span><select data-page-inspector="units"><option value="in">Inches</option><option value="cm">Centimeters</option><option value="mm">Millimeters</option><option value="px">Pixels</option></select></div><div class="row"><span>Rulers</span><button data-page-inspector="rulers">On</button></div><div class="row"><span>Grid</span><button data-page-inspector="grid">On</button></div><div class="row"><span>Guides</span><button data-page-inspector="guides">On</button></div><div class="row"><span>Minimap</span><button data-page-inspector="minimap">On</button></div><div class="row"><span data-page-print-summary>Print</span><button type="button" data-page-print="true">Print / PDF</button></div>'; sidebar.appendChild(card);
            card.addEventListener('click', event => { if (!event.target.closest('[data-page-print]')) return; event.stopImmediatePropagation(); updatePrintStyle(); doc.defaultView?.print?.(); });
            card.addEventListener('change', event => { const key = event.target.dataset.pageInspector; if (!key) return; const entry = stateFor(activePane()); entry.state[key] = event.target.value; persistAll(entry); applyAll(); });
            card.addEventListener('click', event => { const btn = event.target.closest('button[data-page-inspector]'); if (!btn) return; const key = btn.dataset.pageInspector; const entry = stateFor(activePane()); entry.state[key] = !entry.state[key]; persistAll(entry); applyAll(); });
            card.addEventListener('change', event => { const select = event.target.closest('select[data-page-inspector]'); if (!select) return; const key = select.dataset.pageInspector; const entry = stateFor(activePane()); entry.state[key] = select.value; centerView(entry, paneTarget(activePane())); persistAll(entry); applyAll(); });
        };
        const updatePrintStyle = () => { const css = SlateNotesPageGeometry.printCss(effectiveState(stateFor(activePane()).state)); if (printStyle.textContent !== css) printStyle.textContent = css; };
        const updateInspector = () => { const card = doc.querySelector('.slate-page-view-inspector'); if (!card) return; const entry = stateFor(activePane()); card.querySelectorAll('select[data-page-inspector]').forEach(el => { el.value = el.dataset.pageInspector === 'marginPreset' ? (entry.state.marginPreset || SlateNotesPageGeometry.marginPresetName(entry.state.margins)) : (entry.state[el.dataset.pageInspector] || el.value); }); const summary = card.querySelector('[data-page-print-summary]'); if (summary) { const d = SlateNotesPageGeometry.dimensions(entry.state); slatePvSetText(summary, `Print ${(d.w / 96).toFixed(2)} × ${(d.h / 96).toFixed(2)} in`); } card.querySelectorAll('button[data-page-inspector]').forEach(btn => { const on = !!entry.state[btn.dataset.pageInspector]; slatePvSetText(btn, on ? 'On' : 'Off'); btn.classList.toggle('is-active', on); }); };
        /* R3.6: Page View controls moved into the pane they actually control —
         * one floating graphite-glass toolbar per pane viewport; every tool
         * binds to its owning pane via [data-page-view-pane]. Secondary
         * options (rulers, grid, guides) live in the toolbar overflow menu;
         * document appearance stays in the Inspector. The former global
         * #slate-page-view-toolbar is retired. */
        const paneToolbarMarkup = () => '<div class="slate-pv-pane-toolbar" role="toolbar" aria-label="Page View tools"><div class="slate-pv-pane-toolbar-row"><button type="button" class="slate-page-view-tool" data-page-tool="select" title="Select tool">Select</button><button type="button" class="slate-page-view-tool" data-page-tool="pan" title="Pan tool">Pan</button><button type="button" class="slate-page-view-tool" data-page-tool="measure" title="Measure tool">Measure</button><span class="slate-pv-tb-sep"></span><button type="button" class="slate-page-view-tool" data-page-tool="zoom-out" title="Zoom out">&minus;</button><input class="slate-page-view-zoom" data-page-zoom type="range" min="25" max="250" step="1" aria-label="Page zoom"><span class="slate-page-view-zoom-value" data-page-zoom-value>100%</span><button type="button" class="slate-page-view-tool" data-page-tool="zoom-in" title="Zoom in">&plus;</button><span class="slate-pv-tb-sep"></span><button type="button" class="slate-page-view-tool" data-page-tool="fit" title="Fit page">Fit Page</button><button type="button" class="slate-page-view-tool" data-page-tool="fit-width" title="Fit width">Fit Width</button><button type="button" class="slate-page-view-tool slate-pv-tb-more" data-pv-more title="More tools" aria-haspopup="true">&hellip;</button></div><div class="slate-pv-tb-overflow" data-pv-overflow hidden><button type="button" class="slate-page-view-tool" data-page-tool="rulers">Rulers</button><button type="button" class="slate-page-view-tool" data-page-tool="grid">Grid</button><button type="button" class="slate-page-view-tool" data-page-tool="guides">Guides</button><button type="button" class="slate-page-view-tool" data-page-tool="clear-guides">Clear Guides</button><button type="button" class="slate-page-view-tool" data-page-tool="clear-measure">Clear Measure</button><button type="button" class="slate-page-view-tool" data-page-tool="center">Center</button><button type="button" class="slate-page-view-tool" data-page-tool="actual">100%</button><button type="button" class="slate-page-view-tool" data-page-tool="reset">Reset View</button></div></div>';
        const updateToolbar = () => {
            const controls = doc.getElementById('slate-phase9-workspace-controls'); if (!controls) return;
            let mode = controls.querySelector('.slate-page-view-mode-control');
            if (!mode) { mode = doc.createElement('div'); mode.className = 'slate-page-view-mode-control'; mode.innerHTML = '<button type="button" data-page-mode="read">READ</button><button type="button" data-page-mode="page">PAGE VIEW</button>'; controls.insertBefore(mode, controls.firstChild); }
            mode.querySelectorAll('[data-page-mode]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.pageMode === stateFor(activePane()).state.mode));
            /* R3.6: sync one floating toolbar per pane; it affects only its own pane. */
            ['A', 'B'].forEach(paneId => {
                const pane = paneTarget(paneId); if (!pane || pane.dataset.pageViewPane !== paneId) return;
                const bar = pane.querySelector('.slate-pv-pane-toolbar');
                if (!bar) return;
                const entry = stateFor(paneId);
                bar.classList.toggle('is-visible', entry.state.mode === 'page');
                bar.querySelectorAll('[data-page-tool]').forEach(btn => { const t = btn.dataset.pageTool; const on = (t === 'grid' && entry.state.grid) || (t === 'guides' && entry.state.guides) || (t === 'rulers' && entry.state.rulers) || ((t === 'select' || t === 'pan' || t === 'measure') && t === entry.state.tool); btn.classList.toggle('is-active', !!on); });
                const zoom = bar.querySelector('[data-page-zoom]'); const zoomValue = bar.querySelector('[data-page-zoom-value]');
                if (zoom) zoom.value = String(Math.round(entry.state.zoom * 100));
                if (zoomValue) slatePvSetText(zoomValue, `${Math.round(entry.state.zoom * 100)}%`);
            });
            ensureInspector(); updateInspector();
            if (!mode.__slatePageViewEventsBound) {
                mode.__slatePageViewEventsBound = true;
                mode.dataset.bound = 'true';
                doc.addEventListener('input', event => { if (!event.target.matches('[data-page-zoom]')) return; const paneId = event.target.closest?.('[data-page-view-pane]')?.dataset.pageViewPane || activePane(); const current = stateFor(paneId); current.state.zoom = Math.max(.25, Math.min(3, Number(event.target.value) / 100)); persistAll(current); applyAll(); }, true);
                doc.addEventListener('click', event => { doc.querySelectorAll('[data-pv-overflow]').forEach(menu => { if (!menu.hidden && !menu.contains(event.target) && !event.target.closest?.('[data-pv-more]')) menu.hidden = true; }); const moreBtn = event.target.closest?.('[data-pv-more]'); if (moreBtn) { const menu = moreBtn.closest('.slate-pv-pane-toolbar')?.querySelector('[data-pv-overflow]'); if (menu) menu.hidden = !menu.hidden; return; } const modeBtn = event.target.closest?.('[data-page-mode]'); const toolBtn = event.target.closest?.('[data-page-tool]'); if (!modeBtn && !toolBtn) return; const paneId = toolBtn?.closest?.('[data-page-view-pane]')?.dataset.pageViewPane || activePane(); const current = stateFor(paneId); if (modeBtn) { const wasPage = current.state.mode === 'page'; current.state.mode = modeBtn.dataset.pageMode; if (!wasPage && current.state.mode === 'page') fitWidth(current, paneTarget(paneId)); } if (toolBtn) { const t = toolBtn.dataset.pageTool; const target = paneTarget(paneId); if (t === 'select' || t === 'pan' || t === 'measure') current.state.tool = t; if (t === 'fit') fitPage(current, target); if (t === 'fit-width') fitWidth(current, target); if (t === 'center') centerView(current, target); if (t === 'reset') { current.state.zoom = 1; centerView(current, target); } if (t === 'actual') { current.state.zoom = 1; centerView(current, target); } if (t === 'zoom-in') current.state.zoom = Math.min(3, current.state.zoom * 1.1); if (t === 'zoom-out') current.state.zoom = Math.max(.25, current.state.zoom / 1.1); if (t === 'rulers') current.state.rulers = !current.state.rulers; if (t === 'grid') current.state.grid = !current.state.grid; if (t === 'guides') current.state.guides = !current.state.guides; if (t === 'clear-guides') current.state.guidesList = []; if (t === 'clear-measure') current.state.measure = null; } persistAll(current); applyAll(); }, true);
            }
        };
        const applyAll = () => { updatePrintStyle(); const pageMode = ['A','B'].some(pane => stateFor(pane).state.mode === 'page'); doc.documentElement.classList.toggle('slate-page-view-root', pageMode); doc.body.classList.toggle('slate-page-view-focused', pageMode); ['A','B'].forEach(pane => { const entry = stateFor(pane); ensureChrome(paneTarget(pane), pane, entry); }); updateToolbar(); updateInspector(); if (pageMode) updateContextRail(); doc.__slateNotesPushStatusBar?.(); };
        const observerCtor = doc.defaultView?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
        const observerTarget = doc.body || doc.documentElement;
        const observerOwner = observerTarget?.ownerDocument?.defaultView || doc.defaultView || window;
        const observerNode = observerOwner?.Node;
        const observer = typeof observerCtor === 'function' ? new observerCtor(() => { if (!doc.__slatePageViewerApplying) { doc.__slatePageViewerApplying = true; setTimeout(() => { doc.__slatePageViewerApplying = false; applyAll(); }, 0); } }) : null;
        if (observer && observerTarget && observerNode && observerTarget instanceof observerNode && observerTarget.nodeType === 1 && observerTarget.isConnected) {
            observer.observe(observerTarget, { childList: true, subtree: true });
            doc.__slatePageViewerObserver = observer;
        }
        doc.defaultView?.addEventListener('slate-notes:status-zoom', (event) => {
            const detail = event?.detail || {};
            const paneId = activePane();
            const entry = stateFor(paneId);
            if (!entry || entry.state.mode !== 'page') return;
            const target = paneTarget(paneId);
            if (detail.reset) {
                fitWidth(entry, target);
            } else if (typeof detail.delta === 'number') {
                entry.state.zoom = Math.max(.25, Math.min(3, entry.state.zoom + detail.delta / 100));
                centerView(entry, target);
            }
            persistAll(entry);
            applyAll();
        });
        doc.addEventListener('keydown', event => { const target = event.target.closest?.('[data-page-view-pane]'); if (!target || stateFor(target.dataset.pageViewPane).state.mode !== 'page') return; const entry = stateFor(target.dataset.pageViewPane); const key = event.key.toLowerCase(); if (key === 'h' || key === 'v') entry.state.tool = key === 'h' ? 'pan' : 'select'; else if (key === 'm') entry.state.tool = 'measure'; else if (key === '0') { entry.state.zoom = .75; centerView(entry, target); } else if (key === '1') { entry.state.zoom = 1; centerView(entry, target); } else if (key === '+' || key === '=') entry.state.zoom = Math.min(2.5, entry.state.zoom * 1.1); else if (key === '-') entry.state.zoom = Math.max(.25, entry.state.zoom / 1.1); else return; event.preventDefault(); persistAll(entry); applyAll(); }, true);
        doc.addEventListener('wheel', event => { const target = event.target.closest?.('[data-page-view-pane]'); if (!target || stateFor(target.dataset.pageViewPane).state.mode !== 'page' || event.target.closest?.('.slate-page-view-minimap') || event.target.closest?.('.slate-pv-pane-toolbar')) return; const entry = stateFor(target.dataset.pageViewPane); if (event.ctrlKey || event.metaKey) { const rect = target.getBoundingClientRect(); const cx = event.clientX - rect.left, cy = event.clientY - rect.top; const old = entry.state.zoom; const next = Math.max(.25, Math.min(3, old * Math.exp(-event.deltaY * .002))); entry.state.panX = cx - ((cx - entry.state.panX) / old) * next; entry.state.panY = cy - ((cy - entry.state.panY) / old) * next; entry.state.zoom = next; } else { entry.state.panY -= event.deltaY; entry.state.panX -= event.deltaX; } persistAll(entry); applyAll(); event.preventDefault(); }, { passive: false });
        panes().forEach(target => { target.addEventListener('pointerdown', event => { if (!target.classList.contains('slate-page-view-viewport')) return; if (event.target.closest?.('.slate-pv-pane-toolbar')) return; const entry = stateFor(target.dataset.pageViewPane); const rect = target.getBoundingClientRect(); if (entry.state.tool === 'measure' && event.button === 0) { const start = { x: event.clientX - rect.left, y: event.clientY - rect.top }; const move = e => { entry.state.measure = { ...SlateNotesPageGeometry.measureFromScreen(start, { x: e.clientX - rect.left, y: e.clientY - rect.top }, { x: entry.state.panX, y: entry.state.panY }, entry.state.zoom), space: 'doc' }; applyAll(); }; const end = () => { target.releasePointerCapture?.(event.pointerId); target.removeEventListener('pointermove', move); persistAll(entry); }; target.setPointerCapture?.(event.pointerId); target.addEventListener('pointermove', move); target.addEventListener('pointerup', end, { once: true }); event.preventDefault(); return; } if (entry.state.tool !== 'pan' && event.button !== 1) return; const sx = event.clientX, sy = event.clientY, ox = entry.state.panX, oy = entry.state.panY; target.classList.add('slate-page-view-panning'); const move = e => { entry.state.panX = ox + e.clientX - sx; entry.state.panY = oy + e.clientY - sy; applyAll(); }; const end = () => { target.classList.remove('slate-page-view-panning'); target.releasePointerCapture?.(event.pointerId); target.removeEventListener('pointermove', move); persistAll(entry); }; target.setPointerCapture?.(event.pointerId); target.addEventListener('pointermove', move); target.addEventListener('pointerup', end, { once: true }); event.preventDefault(); }); });
        doc.addEventListener('pointerdown', event => { const mini = event.target.closest?.('.slate-page-view-minimap'); if (!mini || !mini.__model) return; const target = mini.closest('[data-page-view-pane]'); if (!target) return; event.preventDefault(); event.stopPropagation(); const entry = stateFor(target.dataset.pageViewPane); const go = e => { const r = mini.getBoundingClientRect(); const m = mini.__model; const next = SlateNotesPageGeometry.panForMinimapPoint({ x: e.clientX - r.left, y: e.clientY - r.top, scale: m.scale, ox: m.ox, oy: m.oy, viewportW: m.viewportW, viewportH: m.viewportH, zoom: m.zoom }); entry.state.panX = next.panX; entry.state.panY = next.panY; applyAll(); }; go(event); const up = () => { doc.removeEventListener('pointermove', go, true); persistAll(entry); }; doc.addEventListener('pointermove', go, true); doc.addEventListener('pointerup', up, { once: true, capture: true }); }, true);
        let delegatedPan = null; let spacePressed = false;
        doc.addEventListener('keydown', event => { if (event.code === 'Space') spacePressed = true; }, true);
        doc.addEventListener('keyup', event => { if (event.code === 'Space') spacePressed = false; }, true);
        doc.addEventListener('pointerdown', event => { const target = event.target.closest?.('[data-page-view-pane]'); if (!target || !target.classList.contains('slate-page-view-viewport')) return; if (event.target.closest?.('.slate-pv-pane-toolbar')) return; const entry = stateFor(target.dataset.pageViewPane); if (entry.state.mode !== 'page' || (entry.state.tool !== 'pan' && event.button !== 1 && !spacePressed)) return; delegatedPan = { target, entry, sx: event.clientX, sy: event.clientY, ox: entry.state.panX, oy: entry.state.panY }; target.classList.add('slate-page-view-panning'); event.preventDefault(); }, true);
        doc.addEventListener('pointermove', event => { if (!delegatedPan) return; delegatedPan.entry.state.panX = delegatedPan.ox + event.clientX - delegatedPan.sx; delegatedPan.entry.state.panY = delegatedPan.oy + event.clientY - delegatedPan.sy; applyAll(); }, true);
        doc.addEventListener('pointerup', () => { if (!delegatedPan) return; delegatedPan.target.classList.remove('slate-page-view-panning'); persistAll(delegatedPan.entry); delegatedPan = null; }, true);
        doc.addEventListener('pointerdown', event => { const ruler = event.target.closest?.('.slate-page-view-ruler-top,.slate-page-view-ruler-left'); if (!ruler) return; const target = ruler.closest('[data-page-view-pane]'); if (!target) return; const entry = stateFor(target.dataset.pageViewPane); const rect = target.getBoundingClientRect(); const type = ruler.classList.contains('slate-page-view-ruler-top') ? 'v' : 'h'; const value = Math.round(SlateNotesPageGeometry.toDoc(type === 'v' ? event.clientX - rect.left : event.clientY - rect.top, type === 'v' ? entry.state.panX : entry.state.panY, entry.state.zoom)); if (entry.state.guides) { entry.state.guidesList = [...entry.state.guidesList, { type, value }]; persistAll(entry); applyAll(); } event.preventDefault(); });
        const api = { apply: applyAll, stateFor, update: (pane, patch) => { const entry = stateFor(pane); Object.assign(entry.state, SlateNotesSettingsPrefs.sanitizePageViewDefaults(patch)); centerView(entry, paneTarget(pane)); persistAll(entry); applyAll(); }, setMode: (pane, mode) => { const entry = stateFor(pane); entry.state.mode = mode; persistAll(entry); applyAll(); } }; doc.__slatePageViewer = api; doc.__slatePageViewerReady = true; applyAll(); return api;
    }

    /**
     * =========================================================================
     * PHASE 4 (UI modernization): CONSOLIDATED TOOLBAR, READ WIDTHS,
     * CONTEXTUAL FORMATTING, PANE-AWARE TAB STYLING
     * =========================================================================
     * Original header controls are only hidden (never removed) once the menu
     * action that replaces them has resolved its target, so every relocation
     * can be undone by deleting the data-p4-relocated attribute.
     */
    const SLATE_NOTES_READ_WIDTH_KEY = 'slate_notes_read_width_v1';
    const SLATE_NOTES_SAFE_LINK = /^(https?:\/\/|mailto:)/i;
    function setupPhase4Workspace(doc) {
        if (!doc || doc.__slatePhase4Ready) return doc?.__slatePhase4;
        doc.__slatePhase4Ready = true;
        const win = doc.defaultView;
        const store = win?.localStorage;
        const style = doc.createElement('style'); style.id = 'slate-phase4-style'; style.textContent = `
            html[data-slate-read-width] main.slate-phase9-main:not(.slate-phase9-split)>#reading-article-canvas:not(.slate-page-view-viewport){max-width:var(--slate-read-max)!important}
            html[data-slate-read-width] main.slate-phase9-main.slate-phase9-split>#reading-article-canvas:not(.slate-page-view-viewport),html[data-slate-read-width] main.slate-phase9-main.slate-phase9-split>.slate-phase9-pane:not(.slate-page-view-viewport){padding-inline:max(28px,calc((100% - var(--slate-read-px,100%)) / 2))!important}
            [data-p4-relocated],html body #app-viewport [data-p4-relocated][data-p4-relocated]{display:none}
            #slate-p4-toolbar{display:inline-flex;align-items:center;gap:4px;margin-left:8px;flex:0 0 auto}
            .slate-p4-menu{position:relative}
            .slate-p4-trigger{height:26px;padding:0 9px;border:0;border-radius:6px;color:var(--sn-text-secondary,#A1A1A6);cursor:pointer;white-space:nowrap}
            .slate-p4-trigger:hover,.slate-p4-trigger[aria-expanded="true"]{background:var(--sn-surface-hover,#303033);color:var(--sn-text,#F2F2F3)}
            .slate-p4-trigger svg{width:13px;height:13px;display:block;stroke:currentColor;fill:none;stroke-width:1.6}
            #slate-p4-toolbar [data-p4-menu="view"][data-p4-mode="page"] .p4-mode-word,#slate-p4-toolbar [data-p4-menu="view"][data-p4-mode="page"]{color:var(--sn-accent,#FF9038)}
            .slate-p4-trigger:focus-visible,.slate-p4-item:focus-visible,.slate-p4-format button:focus-visible{outline:2px solid var(--sn-accent,#FF9038);outline-offset:1px}
            .slate-p4-panel{position:absolute;top:calc(100% + 6px);right:0;z-index:80;min-width:220px;padding:6px;border:1px solid rgba(255,255,255,.1);border-radius:var(--sn-radius-lg,12px);background:var(--sn-surface-elevated,#262628);box-shadow:0 18px 40px rgba(0,0,0,.45)}
            .slate-p4-label{padding:7px 9px 4px;color:var(--sn-text-muted,#8A8D94);letter-spacing:.08em;text-transform:uppercase}
            .slate-p4-item{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:var(--sn-radius-sm,6px);text-align:left;cursor:pointer}
            .slate-p4-item:hover{background:var(--sn-surface-hover,#303033)}
            .slate-p4-item .check{width:14px;color:var(--sn-accent,#FF9038);text-align:center}
            .slate-p4-item .hint{margin-left:auto;color:var(--sn-text-muted,#8A8D94);font-size:11px}
            .slate-p4-sep{height:1px;margin:5px 4px;background:rgba(255,255,255,.07)}
            .slate-phase9-tab-pane{display:inline-grid;place-items:center;min-width:16px;height:16px;margin-right:6px;padding:0 3px;border-radius:4px;background:rgba(255,255,255,.08);font:700 9px/1 ui-monospace,monospace}
            .slate-phase9-tab.is-active .slate-phase9-tab-pane{background:rgba(255,144,56,.18);color:var(--sn-accent,#FF9038)}
            .slate-phase9-tab.is-in-pane-a:not(.is-active),.slate-phase9-tab.is-in-pane-b:not(.is-active){color:var(--sn-text,#F2F2F3)}
            .slate-p4-format{position:fixed;z-index:90;align-items:center;gap:2px;padding:4px;border:1px solid var(--sn-glass-border);border-radius:10px;background:rgba(32,33,36,.97);box-shadow:0 12px 30px rgba(0,0,0,.45)}
            .slate-p4-format button{min-width:28px;height:28px;padding:0 6px;border:0;border-radius:6px;cursor:pointer}
            .slate-p4-format button:hover,.slate-p4-format button.is-on{background:var(--sn-surface-selected,rgba(255,144,56,.14));color:#FFB47A}
            .slate-p4-format .sep{width:1px;height:18px;margin:0 3px;background:rgba(255,255,255,.1)}
            .slate-p4-format input{width:220px;height:26px;padding:0 8px;border:1px solid rgba(255,255,255,.14);border-radius:6px;background:var(--sn-surface-elevated);color:#F2F2F3;font:12px inherit}
        `; placeSlateNotesStyle(doc, style);

        // ---- Read widths -------------------------------------------------
        const readWidth = () => slateNotesReadWidthCss(store?.getItem(SLATE_NOTES_READ_WIDTH_KEY) || 'standard');
        const applyReadWidth = () => { const w = readWidth(); const root = doc.documentElement; root.dataset.slateReadWidth = w.key; root.style.setProperty('--slate-read-max', w.maxWidth); root.style.setProperty('--slate-read-px', w.px ? `${w.px}px` : '100%'); };
        const setReadWidth = (key) => { try { store?.setItem(SLATE_NOTES_READ_WIDTH_KEY, slateNotesReadWidthCss(key).key); } catch (_) {} applyReadWidth(); };
        applyReadWidth();

        // ---- Proxy targets (original controls) ----------------------------
        const header = () => doc.querySelector('header');
        /* R3.7: stable IDs from the React source (App.tsx) replace literal-text
         * control discovery. The ids exist in the workspace header markup. */
        const targets = {
            rsvp: () => doc.getElementById('header-btn-rsvp'),
            bionic: () => doc.getElementById('header-btn-bionic'),
            focus: () => doc.getElementById('header-btn-workspace-focus'),
            workspace: () => doc.getElementById('header-btn-workspace'),
            single: () => doc.querySelector('[data-phase9-mode="single"]'),
            split: () => doc.querySelector('[data-phase9-mode="split"]'),
            modeRead: () => doc.querySelector('.slate-page-view-mode-control [data-page-mode="read"]'),
            modePage: () => doc.querySelector('.slate-page-view-mode-control [data-page-mode="page"]'),
        };
        const isOn = (el) => !!el && (el.getAttribute('aria-pressed') === 'true' || el.classList.contains('is-active') || el.classList.contains('is-selected') || /bg-\[#FF9038\]/.test(el.className));
        const press = (key) => { const el = targets[key]?.(); if (!el) return false; el.click(); return true; };
        const pageViewer = () => doc.__slatePageViewer;
        const phase9 = () => doc.__slateNotesPhase9;
        const focusedPaneId = () => (phase9()?.getActivePane?.() === 'right' ? 'B' : 'A');
        const pageMode = () => pageViewer()?.stateFor?.(focusedPaneId())?.state?.mode || 'read';
        const setPageMode = (mode) => { if (pageViewer()?.setMode) { pageViewer().setMode(focusedPaneId(), mode); return true; } return press(mode === 'page' ? 'modePage' : 'modeRead'); };
        const openAi = () => {
            const layout = doc.__slateNotesLayout; if (layout?.isRightCollapsed?.()) layout.toggleRightSidebar();
            const side = doc.getElementById('right-sidebar');
            const input = side?.querySelector('input[placeholder^="Ask about"],textarea[placeholder^="Ask about"]');
            const heading = [...(side?.querySelectorAll('span,button,h2,h3,header') || [])].find(el => el.childElementCount <= 3 && /^\s*AI ASSISTANT/i.test(el.textContent || ''));
            if (!input && !heading) return false;
            (heading || input).scrollIntoView({ block: 'start', behavior: 'smooth' });
            input?.focus({ preventScroll: true });
            return true;
        };

        // ---- Menus ---------------------------------------------------------
        const menus = {
            /* R3.3: View owns reading modes only. R3.4: layout owns panes,
             * document width and panels. Keyboard shortcuts unchanged. */
            view: () => [
                { label: 'Reading mode' },
                { text: 'Read View', check: () => pageMode() === 'read', run: () => setPageMode('read') },
                { text: 'Page View', check: () => pageMode() === 'page', run: () => setPageMode('page') },
                { sep: true }, { label: 'Reading aids' },
                { text: 'Bionic Reader', target: 'bionic', check: () => isOn(targets.bionic()), run: () => press('bionic') },
                { text: 'RSVP', target: 'rsvp', run: () => press('rsvp') },
                { text: 'Focus Mode', target: 'focus', check: () => isOn(targets.focus()), run: () => press('focus') },
            ],
            layoutReadWidthItems: () => [['narrow', 'Narrow'], ['standard', 'Standard'], ['wide', 'Wide'], ['full', 'Full']].map(([key, text]) => ({ text, hint: SLATE_NOTES_READ_WIDTHS[key] ? `${SLATE_NOTES_READ_WIDTHS[key]}px` : 'fill', check: () => readWidth().key === key, run: () => setReadWidth(key) })),            layout: () => [
                { label: 'Panes' },
                { text: 'Single Pane', target: 'single', check: () => !phase9()?.isSplit?.(), run: () => press('single') },
                { text: 'Split Pane', target: 'split', check: () => !!phase9()?.isSplit?.(), run: () => press('split') },
                { sep: true }, { label: 'Document width' },
                ...menus.layoutReadWidthItems(),
                { sep: true }, { label: 'Panels' },
                { text: 'Show Navigator', check: () => !doc.__slateNotesLayout?.isLeftCollapsed?.(), run: () => doc.__slateNotesLayout?.toggleLeftSidebar?.() },
                { text: 'Show Inspector', check: () => !doc.__slateNotesLayout?.isRightCollapsed?.(), run: () => doc.__slateNotesLayout?.toggleRightSidebar?.() },
                { sep: true },
                { text: 'Workspace dashboard', target: 'workspace', check: () => isOn(targets.workspace()), run: () => press('workspace') },
            ],
        };
        let openMenu = null;
        const closeMenus = () => { doc.querySelectorAll('#slate-p4-toolbar .slate-p4-panel').forEach(p => { p.hidden = true; }); doc.querySelectorAll('#slate-p4-toolbar .slate-p4-trigger').forEach(t => t.setAttribute('aria-expanded', 'false')); openMenu = null; };
        const renderPanel = (name, panel) => {
            panel.replaceChildren();
            menus[name]().forEach(item => {
                if (item.sep) { const sep = doc.createElement('div'); sep.className = 'slate-p4-sep'; sep.setAttribute('role', 'separator'); panel.appendChild(sep); return; }
                if (item.label) { const label = doc.createElement('div'); label.className = 'slate-p4-label'; label.textContent = item.label; panel.appendChild(label); return; }
                if (item.target && !targets[item.target]()) return; // action unavailable: keep the original control
                const btn = doc.createElement('button'); btn.type = 'button'; btn.className = 'slate-p4-item'; btn.setAttribute('role', item.check ? 'menuitemcheckbox' : 'menuitem');
                const checked = item.check ? !!item.check() : false; if (item.check) btn.setAttribute('aria-checked', String(checked));
                btn.innerHTML = `<span class="check" aria-hidden="true">${checked ? '✓' : ''}</span><span>${escapeHtml(item.text)}</span>${item.hint ? `<span class="hint">${escapeHtml(item.hint)}</span>` : ''}`;
                btn.addEventListener('click', () => { item.run(); closeMenus(); });
                panel.appendChild(btn);
            });
        };
        /* R3.3: the View trigger always displays the selected reading mode. */
        const updateViewTrigger = () => {
            const trigger = doc.querySelector('#slate-p4-toolbar [data-p4-menu="view"]');
            if (trigger) trigger.dataset.p4Mode = pageMode();
        };
        const toggleMenu = (name, trigger, panel) => {
            const opening = openMenu !== name; closeMenus(); if (!opening) { updateViewTrigger(); return; }
            renderPanel(name, panel); panel.hidden = false; trigger.setAttribute('aria-expanded', 'true'); openMenu = name;
            updateViewTrigger();
            panel.querySelector('.slate-p4-item')?.focus();
        };
        doc.addEventListener('click', (e) => { if (e.target.closest?.('[data-page-mode],[data-p4-menu]')) setTimeout(updateViewTrigger, 0); });
        const buildToolbar = () => {
            const bar = doc.createElement('div'); bar.id = 'slate-p4-toolbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Notes workspace');
            [['view', 'View'], ['layout', 'Layout']].forEach(([name, text]) => {
                const wrap = doc.createElement('div'); wrap.className = 'slate-p4-menu';
                const trigger = doc.createElement('button'); trigger.type = 'button'; trigger.className = 'slate-p4-trigger'; trigger.dataset.p4Menu = name; trigger.textContent = `${text} ▾`; trigger.setAttribute('aria-haspopup', 'menu'); trigger.setAttribute('aria-expanded', 'false');
                const panel = doc.createElement('div'); panel.className = 'slate-p4-panel'; panel.setAttribute('role', 'menu'); panel.setAttribute('aria-label', text); panel.hidden = true;
                trigger.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(name, trigger, panel); });
                panel.addEventListener('keydown', (e) => {
                    const items = [...panel.querySelectorAll('.slate-p4-item')]; const i = items.indexOf(doc.activeElement);
                    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
                    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
                    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); }
                    else if (e.key === 'Escape' || e.key === 'Tab') { closeMenus(); if (e.key === 'Escape') trigger.focus(); }
                });
                wrap.append(trigger, panel); bar.appendChild(wrap);
            });
            const ai = doc.createElement('button'); ai.type = 'button'; ai.className = 'slate-p4-trigger'; ai.dataset.p4Action = 'ai'; ai.textContent = 'AI'; ai.title = 'Open the AI assistant in the Inspector';
            ai.addEventListener('click', () => { if (!openAi()) ai.title = 'AI assistant is not available in this Inspector view'; });
            bar.appendChild(ai);
            return bar;
        };
        // Relocate only controls whose replacement resolved its target.
        const relocate = () => {
            const mark = (el, key) => { if (el && el.dataset.p4Relocated !== key) el.dataset.p4Relocated = key; };
            if (pageViewer()?.setMode) { mark(targets.modeRead(), 'view'); mark(targets.modePage(), 'view'); }
            ['rsvp', 'bionic', 'focus', 'workspace'].forEach(key => mark(targets[key](), key === 'workspace' ? 'layout' : 'view'));
            const modeGroup = targets.single()?.closest('.slate-phase9-mode-control'); if (targets.single() && targets.split()) mark(modeGroup, 'layout');
        };
        const ensureToolbar = () => {
            const h = header(); if (!h) return;
            if (!doc.getElementById('slate-p4-toolbar')) {
                const island = doc.getElementById('header-btn-palette')?.parentElement;
                const host = island || h.querySelector('.slate-phase9-workspace-controls');
                if (!host) return;
                host.insertBefore(buildToolbar(), host.firstChild);
            }
            relocate();
        };
        doc.addEventListener('click', (e) => { if (openMenu && !e.target.closest?.('#slate-p4-toolbar')) closeMenus(); });
        doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openMenu) closeMenus(); });

        // ---- Contextual formatting bar ------------------------------------
        const fmt = doc.createElement('div'); fmt.className = 'slate-p4-format'; fmt.id = 'slate-p4-format-bar'; fmt.setAttribute('role', 'toolbar'); fmt.setAttribute('aria-label', 'Formatting'); fmt.hidden = true; fmt.dataset.slateChrome = 'format';
        const FORMAT = [['bold', 'B', 'Bold (Ctrl+B)'], ['italic', 'I', 'Italic (Ctrl+I)'], ['underline', 'U', 'Underline (Ctrl+U)'], ['strikeThrough', 'S', 'Strikethrough'], null, ['h1', 'H1', 'Heading 1'], ['h2', 'H2', 'Heading 2'], ['p', '¶', 'Paragraph'], ['blockquote', '❝', 'Quote'], null, ['insertUnorderedList', '•', 'Bulleted list'], ['insertOrderedList', '1.', 'Numbered list'], null, ['link', 'Link', 'Link'], ['removeFormat', '⌫', 'Clear formatting']];
        const renderFmtButtons = () => { fmt.replaceChildren(); FORMAT.forEach(f => { if (!f) { const sep = doc.createElement('span'); sep.className = 'sep'; fmt.appendChild(sep); return; } const b = doc.createElement('button'); b.type = 'button'; b.dataset.fmt = f[0]; b.textContent = f[1]; b.title = f[2]; b.setAttribute('aria-label', f[2]); fmt.appendChild(b); }); };
        renderFmtButtons(); doc.body.appendChild(fmt);
        let savedRange = null;
        const editableHost = (node) => { const el = node?.nodeType === 1 ? node : node?.parentElement; const host = el?.closest?.('[contenteditable="true"],[contenteditable=""]'); if (!host || !host.closest('#reading-article-canvas,#slate-phase9-right-pane')) return null; const pane = host.closest('#reading-article-canvas,#slate-phase9-right-pane'); if ((pane?.dataset?.source || '') === 'notion') return null; return host; };
        const hideFmt = () => { if (!fmt.hidden) { fmt.hidden = true; if (fmt.querySelector('input')) renderFmtButtons(); } };
        const placeFmt = () => {
            const sel = win?.getSelection?.(); if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !editableHost(sel.anchorNode) || !editableHost(sel.focusNode)) { if (!fmt.contains(doc.activeElement)) hideFmt(); return; }
            const rect = sel.getRangeAt(0).getBoundingClientRect(); if (!rect || (!rect.width && !rect.height)) return;
            savedRange = sel.getRangeAt(0).cloneRange();
            fmt.hidden = false;
            const w = fmt.offsetWidth || 420; const h = fmt.offsetHeight || 36; const vw = win.innerWidth;
            const top = rect.top - h - 8 < 4 ? rect.bottom + 8 : rect.top - h - 8;
            fmt.style.left = `${Math.max(6, Math.min(vw - w - 6, rect.left + rect.width / 2 - w / 2))}px`; fmt.style.top = `${Math.round(top)}px`;
            fmt.querySelectorAll('[data-fmt]').forEach(b => { let on = false; try { on = ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].includes(b.dataset.fmt) && doc.queryCommandState(b.dataset.fmt); } catch (_) {} b.classList.toggle('is-on', !!on); b.setAttribute('aria-pressed', String(!!on)); });
        };
        let fmtTimer = null;
        doc.addEventListener('selectionchange', () => { clearTimeout(fmtTimer); fmtTimer = setTimeout(placeFmt, 60); });
        doc.addEventListener('scroll', () => { if (!fmt.hidden) placeFmt(); }, true);
        doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !fmt.hidden) hideFmt(); });
        const restoreRange = () => { if (!savedRange) return false; const sel = win.getSelection(); sel.removeAllRanges(); sel.addRange(savedRange); return true; };
        fmt.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
        fmt.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-fmt]'); if (!btn) return; const cmd = btn.dataset.fmt;
            if (!restoreRange()) return;
            if (cmd === 'link') {
                fmt.replaceChildren(); const input = doc.createElement('input'); input.type = 'url'; input.placeholder = 'https://… then Enter'; input.setAttribute('aria-label', 'Link address'); fmt.appendChild(input); input.focus();
                input.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); renderFmtButtons(); restoreRange(); placeFmt(); } if (ev.key !== 'Enter') return; ev.preventDefault(); const url = input.value.trim(); renderFmtButtons(); restoreRange(); if (SLATE_NOTES_SAFE_LINK.test(url)) doc.execCommand('createLink', false, url); else if (url) fmt.title = 'Only http(s) and mailto links are allowed'; placeFmt(); });
                return;
            }
            if (['h1', 'h2', 'p', 'blockquote'].includes(cmd)) doc.execCommand('formatBlock', false, cmd === 'p' ? 'P' : cmd.toUpperCase());
            else doc.execCommand(cmd, false, null);
            placeFmt();
        });

        // ---- Keep in step with React/bridge re-renders --------------------
        let pending = false;
        const schedule = () => { if (pending) return; pending = true; (win?.requestAnimationFrame || ((fn) => setTimeout(fn, 16)))(() => { pending = false; ensureToolbar(); }); };
        const Observer = win?.MutationObserver;
        if (typeof Observer === 'function' && doc.body) { const obs = new Observer(schedule); obs.observe(doc.body, { childList: true, subtree: true }); doc.__slatePhase4Observer = obs; }
        ensureToolbar();
        const api = { ensureToolbar, setReadWidth, readWidth, openAi, setPageMode, relocated: () => [...doc.querySelectorAll('[data-p4-relocated]')].map(el => el.dataset.p4Relocated + ':' + (el.textContent || '').trim().slice(0, 16)), restoreOriginalControls: () => doc.querySelectorAll('[data-p4-relocated]').forEach(el => delete el.dataset.p4Relocated) };
        doc.__slatePhase4 = api;
        return api;
    }

    /**
     * =========================================================================
     * PHASE 5 (UI modernization): SETTINGS CATEGORIES (Page View, Navigator)
     * =========================================================================
     * Adds two categories to the existing React "Settings & Workspace Control
     * Hub" popup. The React content pane is hidden (never removed) while one
     * of these categories is shown and restored when a React category is
     * picked. No credential field is read or written here.
     */
    function setupPhase5Settings(doc) {
        if (!doc || doc.__slatePhase5Ready) return doc?.__slatePhase5;
        doc.__slatePhase5Ready = true;
        const win = doc.defaultView; const store = win?.localStorage; const P = SlateNotesSettingsPrefs;
        const style = doc.createElement('style'); style.id = 'slate-phase5-style'; style.textContent = `
            [data-p5-hidden]{display:none!important}
            [data-p5-custom-active] button:not([data-p5-cat]){background:transparent!important;color:var(--sn-text-secondary)!important;box-shadow:none!important;font-weight:500!important}
            [data-p5-cat].is-p5-active{background:var(--sn-accent)!important;color:#101012!important;font-weight:700!important;box-shadow:0 10px 24px rgba(255,144,56,.15)!important}
            .slate-p5-panel h3{margin:0 0 4px;color:var(--sn-text);font:700 20px/1.3 inherit}
            .slate-p5-panel .lead{margin:0 0 22px;color:var(--sn-text-secondary);font-size:13px;line-height:1.5}
            .slate-p5-group{margin:0 0 18px;padding:16px;border:1px solid var(--sn-border);border-radius:var(--sn-radius-lg);background:var(--sn-surface-elevated)}
            .slate-p5-group h4{margin:0 0 12px;color:var(--sn-text-muted);font:700 10px/1 inherit;letter-spacing:.1em;text-transform:uppercase}
            .slate-p5-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:7px 0;color:var(--sn-text);font-size:13px}
            .slate-p5-row small{display:block;margin-top:2px;color:var(--sn-text-muted);font-size:11px}
            .slate-p5-row select,.slate-p5-row input[type="number"]{min-width:170px;height:30px;padding:0 8px;border:1px solid var(--sn-border);border-radius:var(--sn-radius-sm);background:var(--sn-bg);color:var(--sn-text);font:13px inherit}
            .slate-p5-row input[type="number"]{min-width:80px;width:80px}
            .slate-p5-row input[type="checkbox"]{width:16px;height:16px;accent-color:var(--sn-accent)}
            .slate-p5-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
            .slate-p5-btn{height:30px;padding:0 12px;border:1px solid var(--sn-border);border-radius:var(--sn-radius-sm);background:var(--sn-surface-hover);color:var(--sn-text);font:600 12px inherit;cursor:pointer}
            .slate-p5-btn:hover{border-color:var(--sn-border-strong)}
            .slate-p5-btn.primary{background:var(--sn-surface-selected);border-color:var(--sn-border-strong);color:var(--sn-accent-text)}
            .slate-p5-status{min-height:16px;margin-top:8px;color:var(--sn-success);font-size:12px}
            .slate-p5-panel select:focus-visible,.slate-p5-panel input:focus-visible,.slate-p5-btn:focus-visible,[data-p5-cat]:focus-visible{outline:2px solid var(--sn-accent);outline-offset:1px}
        `; placeSlateNotesStyle(doc, style);

        const CATS = [['pageview', 'Page View', '▧'], ['navigator', 'Navigator', '☰']];
        /* R1.7: locate the React settings hub through stable hooks instead of
         * regexing visible text ("Settings & Workspace Control Hub") and
         * matching the nav by the literal button label 'Reading'.
         * React side (SettingsModal.tsx): #unified-settings-window,
         * #settings-cat-<id> buttons, #settings-content-area. The text
         * matcher is kept as a legacy fallback for older bundles. */
        const findHub = () => doc.getElementById('unified-settings-window')
            || [...doc.querySelectorAll('div.fixed.inset-0')].find(e => /Settings & Workspace Control Hub/.test(e.textContent || ''))
            || null;
        const navOf = (hub) => {
            if (!hub) return null;
            /* R6.2: grouped nav carries data-settings-nav; legacy flat navs
             * still resolve through the settings-cat parent. */
            const grouped = hub.querySelector('[data-settings-nav]');
            if (grouped) return grouped;
            const stable = hub.querySelector('[id^="settings-cat-"]')?.parentElement;
            if (stable) return stable;
            return [...(hub.querySelectorAll('button') || [])].find(b => b.textContent.trim() === 'Reading')?.parentElement || null;
        };
        const contentOf = (nav) => {
            if (!nav) return null;
            const stable = nav.closest('#unified-settings-window')?.querySelector('#settings-content-area');
            if (stable) return stable;
            return [...(nav?.parentElement?.children || [])].find(c => c !== nav && !c.classList.contains('slate-p5-panel')) || null;
        };
        let active = null;
        const esc = escapeHtml;
        const opt = (value, label, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;

        const pageViewMarkup = () => {
            const d = { preset: 'letter', orientation: 'portrait', marginPreset: 'normal', paper: 'white', units: 'in', rulers: true, grid: false, guides: true, minimap: true, ...P.pageViewDefaults(store) };
            const width = doc.__slatePhase4?.readWidth?.().key || 'standard';
            const sel = (key, label, hint, options) => `<label class="slate-p5-row"><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><select data-p5-pv="${key}">${options.map(([v, l]) => opt(v, l, d[key])).join('')}</select></label>`;
            const chk = (key, label) => `<label class="slate-p5-row"><span>${esc(label)}</span><input type="checkbox" data-p5-pv-toggle="${key}" ${d[key] ? 'checked' : ''}></label>`;
            const dims = SlateNotesPageGeometry.dimensions(d);
            return `<h3>Page View</h3><p class="lead">Defaults for documents opened in Page View from now on. A document keeps its own paper settings once you change them in its Inspector card.</p>
                <div class="slate-p5-group"><h4>Paper</h4>
                ${sel('preset', 'Paper size', `Prints at ${(dims.w / 96).toFixed(2)} × ${(dims.h / 96).toFixed(2)} in`, [['letter', 'US Letter'], ['a4', 'A4'], ['legal', 'Legal'], ['tabloid', 'Tabloid']])}
                ${sel('orientation', 'Orientation', '', [['portrait', 'Portrait'], ['landscape', 'Landscape']])}
                ${sel('marginPreset', 'Margins', 'Applied on screen and in print', [['normal', 'Normal · 1 in'], ['narrow', 'Narrow · 0.5 in'], ['moderate', 'Moderate · 0.75 in'], ['wide', 'Wide · 2 in sides']])}
                ${sel('paper', 'Paper colour', 'Screen only; print is always white', [['white', 'White'], ['cream', 'Cream'], ['graphite', 'Graphite']])}</div>
                <div class="slate-p5-group"><h4>Measurement</h4>
                ${sel('units', 'Ruler units', '', [['in', 'Inches'], ['cm', 'Centimeters'], ['mm', 'Millimeters'], ['px', 'Pixels']])}
                ${chk('rulers', 'Show rulers')}${chk('grid', 'Show grid')}${chk('guides', 'Show guides')}${chk('minimap', 'Show minimap')}</div>
                <div class="slate-p5-group"><h4>Read View</h4>
                <label class="slate-p5-row"><span>Reading width<small>Also in View ▾ on the toolbar</small></span><select data-p5-readwidth>${[['narrow', 'Narrow · 680px'], ['standard', 'Standard · 920px'], ['wide', 'Wide · 1200px'], ['full', 'Full']].map(([v, l]) => opt(v, l, width)).join('')}</select></label></div>
                <div class="slate-p5-actions"><button type="button" class="slate-p5-btn primary" data-p5-action="pv-apply">Apply to current document</button><button type="button" class="slate-p5-btn" data-p5-action="pv-reset">Reset to built-in defaults</button></div>
                <div class="slate-p5-status" role="status" aria-live="polite"></div>`;
        };
        const navigatorMarkup = () => {
            const prefs = P.navigatorPrefs(store);
            return `<h3>Navigator</h3><p class="lead">Choose what the Navigator shows and manage the Notion tree and your custom groups. Groups stay local to this Slate installation.</p>
                <div class="slate-p5-group"><h4>Sections</h4>${P.NAV_SECTIONS.map(([id, label]) => `<label class="slate-p5-row"><span>${esc(label)}</span><input type="checkbox" data-p5-nav-section="${id}" ${prefs.hiddenSections.includes(id) ? '' : 'checked'}></label>`).join('')}</div>
                <div class="slate-p5-group"><h4>Notion tree</h4>
                <label class="slate-p5-row"><span>Branches to reload at startup<small>Expanded branches beyond this collapse on restart (0–12)</small></span><input type="number" min="0" max="12" step="1" data-p5-nav-restore value="${prefs.notionRestoreLimit}"></label>
                <div class="slate-p5-actions"><button type="button" class="slate-p5-btn" data-p5-action="nav-refresh">Refresh Notion tree</button><button type="button" class="slate-p5-btn" data-p5-action="nav-collapse">Collapse all branches</button></div></div>
                <div class="slate-p5-group"><h4>Custom groups</h4><div class="slate-p5-actions"><button type="button" class="slate-p5-btn" data-p5-action="groups-export">Export groups…</button><button type="button" class="slate-p5-btn" data-p5-action="groups-import">Import groups…</button></div></div>
                <div class="slate-p5-group"><h4>Panels</h4><div class="slate-p5-actions"><button type="button" class="slate-p5-btn" data-p5-action="reset-widths">Reset panel widths</button><button type="button" class="slate-p5-btn" data-p5-action="nav-reset-prefs">Restore Navigator defaults</button></div></div>
                <div class="slate-p5-status" role="status" aria-live="polite"></div>`;
        };
        const nav = () => doc.__slateNotesNavigator;
        const status = (panel, text) => { const el = panel.querySelector('.slate-p5-status'); if (el) el.textContent = text; };
        const bindPanel = (panel) => {
            if (panel.dataset.p5Bound) return; panel.dataset.p5Bound = 'true';
            panel.addEventListener('change', (e) => {
                const t = e.target;
                if (t.dataset.p5Pv) { P.savePageViewDefaults(store, { [t.dataset.p5Pv]: t.value }); if (t.dataset.p5Pv === 'preset' || t.dataset.p5Pv === 'orientation') render('pageview'); status(currentPanel(), 'Saved as the default for new Page View documents.'); }
                else if (t.dataset.p5PvToggle) { P.savePageViewDefaults(store, { [t.dataset.p5PvToggle]: t.checked }); status(panel, 'Saved.'); }
                else if ('p5Readwidth' in t.dataset) { doc.__slatePhase4?.setReadWidth?.(t.value); status(panel, 'Reading width updated.'); }
                else if (t.dataset.p5NavSection) { const prefs = P.navigatorPrefs(store); const hidden = new Set(prefs.hiddenSections); if (t.checked) hidden.delete(t.dataset.p5NavSection); else hidden.add(t.dataset.p5NavSection); P.saveNavigatorPrefs(store, { hiddenSections: [...hidden] }); nav()?.applyPrefs?.(); status(panel, 'Navigator updated.'); }
                else if ('p5NavRestore' in t.dataset) { const next = P.saveNavigatorPrefs(store, { notionRestoreLimit: t.value }); t.value = next.notionRestoreLimit; status(panel, `Up to ${next.notionRestoreLimit} branches reload at startup.`); }
            });
            panel.addEventListener('click', (e) => {
                const action = e.target.closest('[data-p5-action]')?.dataset.p5Action; if (!action) return;
                if (action === 'pv-apply') { const viewer = doc.__slatePageViewer; const pane = doc.__slateNotesPhase9?.getActivePane?.() === 'right' ? 'B' : 'A'; if (viewer?.update) { viewer.update(pane, P.pageViewDefaults(store)); status(panel, `Applied to the document in pane ${pane}.`); } else status(panel, 'Page View is not ready in this view.'); }
                else if (action === 'pv-reset') { try { store?.removeItem(P.PAGE_VIEW_KEY); } catch (_) {} render('pageview'); status(currentPanel(), 'Built-in defaults restored. Existing documents keep their settings.'); }
                else if (action === 'nav-refresh') { if (nav()?.refreshNotionTree) { nav().refreshNotionTree(); status(panel, 'Refreshing the Notion tree…'); } else status(panel, 'Notion tree is not available.'); }
                else if (action === 'nav-collapse') { nav()?.collapseNotionTree?.(); status(panel, 'All Notion branches collapsed.'); }
                else if (action === 'groups-export') { nav()?.exportGroups?.(); status(panel, 'Export started.'); }
                else if (action === 'groups-import') { nav()?.importGroups?.(); status(panel, 'Choose a groups export file…'); }
                else if (action === 'nav-reset-prefs') { VAM.SlateNotesPrefs?.resetCategory?.(store, 'navigator'); nav()?.applyPrefs?.(); render('navigator'); status(currentPanel(), 'Navigator preferences restored to defaults.'); }
                else if (action === 'reset-widths') { try { store?.setItem('slate_notes_nav_width_v1', '256'); store?.setItem('slate_notes_inspector_width_v1', '320'); } catch (_) {} [[doc.documentElement, '--slate-left-width', 256], [doc.documentElement, '--slate-right-width', 320], [doc.getElementById('left-sidebar'), '--slate-left-width', 256], [doc.getElementById('right-sidebar'), '--slate-right-width', 320]].forEach(([el, v, px]) => el?.style.setProperty(v, `${px}px`)); status(panel, 'Navigator 256px, Inspector 320px.'); }
            });
        };
        const currentPanel = () => navOf(findHub())?.parentElement?.querySelector(':scope > .slate-p5-panel') || doc.createElement('div');
        function render(id) {
            const hub = findHub(); const navEl = navOf(hub); const content = contentOf(navEl); if (!navEl || !content) return false;
            content.dataset.p5Hidden = 'true'; navEl.dataset.p5CustomActive = 'true';
            let panel = navEl.parentElement.querySelector(':scope > .slate-p5-panel');
            if (!panel) { panel = doc.createElement('div'); panel.className = `slate-p5-panel ${content.className}`; panel.setAttribute('role', 'region'); navEl.parentElement.appendChild(panel); }
            panel.dataset.p5Cat = id; panel.setAttribute('aria-label', id === 'pageview' ? 'Page View settings' : 'Navigator settings');
            panel.innerHTML = id === 'pageview' ? pageViewMarkup() : navigatorMarkup(); bindPanel(panel);
            navEl.querySelectorAll('[data-p5-cat]').forEach(b => { const on = b.dataset.p5Cat === id; b.classList.toggle('is-p5-active', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
            active = id; return true;
        }
        const restoreReact = () => {
            const navEl = navOf(findHub()); if (!navEl) { active = null; return; }
            navEl.parentElement.querySelector(':scope > .slate-p5-panel')?.remove();
            const content = contentOf(navEl); if (content) delete content.dataset.p5Hidden;
            delete navEl.dataset.p5CustomActive; navEl.querySelectorAll('[data-p5-cat]').forEach(b => { b.classList.remove('is-p5-active'); b.setAttribute('aria-current', 'false'); });
            active = null;
        };
        const inject = () => {
            const hub = findHub(); const navEl = navOf(hub); if (!navEl) return;
            // React renders the Page View and Navigator entries itself. Bind the
            // delegated click handler even when those entries already exist.
            if (!navEl.dataset.p5ClickBound) {
                navEl.dataset.p5ClickBound = 'true';
                navEl.addEventListener('click', (e) => { const own = e.target.closest('[data-p5-cat]'); if (own) { render(own.dataset.p5Cat); return; } if (e.target.closest('button')) restoreReact(); });
            }
            if (navEl.querySelector('[data-p5-cat]')) return;
            const reading = [...navEl.querySelectorAll('button')].find(b => b.textContent.trim() === 'Reading');
            /* R6.2: grouped nav — the React source renders the Page View and
             * Navigator entries with data-p5-cat, so they survive React
             * re-renders; nothing to inject. This imperative path only
             * serves legacy flat navs. */
            if (navEl.hasAttribute('data-settings-nav') && navEl.querySelector('[data-settings-subs="pageview-group"]')) return;
            const inactive = [...navEl.querySelectorAll('button')].find(b => !/bg-\[#FF9038\]/.test(b.className)) || reading;
            let anchor = reading;
            CATS.forEach(([id, label, icon]) => {
                const b = doc.createElement('button'); b.type = 'button'; b.dataset.p5Cat = id; b.className = inactive.className; b.innerHTML = `<span aria-hidden="true">${icon}</span><span>${esc(label)}</span>`;
                const slot = navEl.querySelector('[data-settings-subs="' + id + '-group"]');
                if (slot) { slot.appendChild(b); return; }
                if (!anchor) anchor = navEl.querySelector('button');
                anchor.after(b); anchor = b;
            });
        };
        let pendingCategory = null; let scheduled = false;
        const tick = () => { scheduled = false; inject(); if (pendingCategory && navOf(findHub())) { const id = pendingCategory; pendingCategory = null; render(id); } };
        const Observer = win?.MutationObserver;
        if (typeof Observer === 'function' && doc.body) { const obs = new Observer(() => { if (scheduled) return; scheduled = true; (win.requestAnimationFrame || ((fn) => setTimeout(fn, 16)))(tick); }); obs.observe(doc.body, { childList: true, subtree: true }); doc.__slatePhase5Observer = obs; }
        const openCategory = (id) => { if (!CATS.some(c => c[0] === id)) return false; if (navOf(findHub())) { inject(); return render(id); } pendingCategory = id; doc.getElementById('header-btn-settings')?.click(); return true; };
        const api = { openCategory, activeCategory: () => active, restoreReact };
        doc.__slatePhase5 = api; inject();
        return api;
    }

    function createEditorBridge(frame) {
        if (!frame) return false;
        const doc = frame.contentDocument || frame.contentWindow?.document;
        if (!doc || !doc.body) return false;
        if (doc.__slateNotesEditorBridgeMounted) return true;

        // The bundled reader schedules an optional live Notion sync for any
        // non-empty `url`, including malformed placeholders. Gate only that
        // invalid optional request; valid imports still reach the server's
        // strict URL validation unchanged.
        const view = doc.defaultView;
        if (view && !view.__slateNotesOptionalSyncGuard) {
            const nativeFetch = view.fetch ? view.fetch.bind(view) : (window.fetch ? window.fetch.bind(window) : () => Promise.reject(new Error('fetch not available')));
            const patchedFetch = (input, init = {}) => {
                const requestUrl = typeof input === 'string' ? input : input?.url || '';
                if (String(requestUrl).includes('/api/slate-notes/local/sync-notion')) {
                    let payload = {};
                    try { payload = JSON.parse(init?.body || '{}'); } catch (_) {}
                    const importUrl = String(payload.url || '').trim();
                    if (!/^https?:\/\/(?:www\.)?notion\.so\/(?:[^\s/]+-)?[0-9a-f]{32}(?:[/?#]|$)/i.test(importUrl)) {
                        return Promise.resolve(new view.Response(JSON.stringify({ status: 'NO_IMPORT_URL', article: null }), { status: 200, headers: { 'content-type': 'application/json' } }));
                    }
                }
                return nativeFetch(input, init);
            };
            try {
                Object.defineProperty(view, 'fetch', {
                    value: patchedFetch,
                    writable: true,
                    configurable: true
                });
            } catch (e) {
                try { view.fetch = patchedFetch; } catch (_) {}
            }
            view.__slateNotesOptionalSyncGuard = true;
        }

        const rootEl = doc.getElementById('root');
        if (!rootEl || !doc.getElementById('left-sidebar') || !doc.querySelector('main') || !doc.getElementById('right-sidebar')) return false;
        // Reader is rendered: record diagnostics and check history health once per mount.
        const integrity = validateLocalNotesIntegrity(getStoredLocalNotes());
        window.__slateNotesDiagnostics = {
            ...(window.__slateNotesDiagnostics || {}),
            windowGeneration: window.__slateNotesDiagnostics?.windowGeneration || 1,
            iframeGeneration: (window.__slateNotesDiagnostics?.iframeGeneration || 0) + 1,
            historyHealth: 'UNKNOWN',
            graphHealth: 'UNKNOWN',
            localIntegrity: integrity,
            observerCount: 0,
            pendingAutosaves: 0,
        };
        requestSlateNotesHistory('/api/slate-notes/health').then(result => { window.__slateNotesDiagnostics.historyHealth = result.checks?.historyStorage || result.status; window.__slateNotesDiagnostics.graphHealth = result.checks?.graph || 'UNKNOWN'; }).catch(() => { window.__slateNotesDiagnostics.historyHealth = 'UNAVAILABLE'; });

        setupLayoutControls(doc);

        const bridgeApi = {
            mode: 'read',
            getMode: () => bridgeApi.mode,
            setMode: (m) => {
                bridgeApi.mode = m;
                const surface = resolveSlateNotesEditorTarget(doc);
                if (surface) {
                    surface.contentEditable = m === 'edit' ? 'true' : 'false';
                    surface.dataset.slateEditorSurface = 'true';
                }
                const statusEl = doc.querySelector('.slate-notes-editor-status');
                if (statusEl) {
                    statusEl.textContent = m === 'edit' ? 'EDIT MODE' : 'READ MODE';
                }
                const modeBtn = doc.querySelector('button[data-mode]');
                if (modeBtn) {
                    modeBtn.textContent = m === 'edit' ? 'Done' : 'Edit';
                }
            }
        };

        let navigatorCtrl = setupNavigator(doc, bridgeApi);
        doc.__slateNotesNavigator = navigatorCtrl;

        const phase9Ctrl = setupPhase9Workspace(doc, bridgeApi, navigatorCtrl);
        doc.__slateNotesPhase9 = phase9Ctrl;
        setupSlatePageViewer(doc, phase9Ctrl);
        setupPhase4Workspace(doc);
        setupPhase5Settings(doc);

        /* R1.7: consume SLATE_CONNECTED_GOOGLE_DOC. The shell relays this
         * message from the Workspace app ("Open in Notes"), but nothing in
         * the iframe consumed it, so the payload evaporated. Route it
         * through the existing Google source adapter and open the document
         * as a bridge workspace tab. */
        if (!doc.__slateNotesGoogleDocListenerBound) {
            doc.__slateNotesGoogleDocListenerBound = true;
            doc.defaultView?.addEventListener('message', async (event) => {
                const payload = event?.data;
                if (payload?.type !== 'SLATE_CONNECTED_GOOGLE_DOC' || !payload.document) return;
                const googleDoc = payload.document;
                const googleId = googleDoc.driveFileId || googleDoc.documentId;
                if (!googleId) return;
                try {
                    const read = await SlateNotesSourceAdapters.google.read(googleId);
                    bridgeApi?.phase9OnOpen?.({ id: read.id, source: 'google', title: read.title, content: read.content, metadata: read.metadata });
                } catch (error) {
                    bridgeApi?.phase9OnOpen?.({ id: String(googleId), source: 'google', title: googleDoc.title || 'Google Doc', error: error?.message || 'Google Doc unavailable.' });
                }
            });
        }

        if (!doc.__slateNotesBotProposalListenerBound) {
            doc.__slateNotesBotProposalListenerBound = true;
            doc.defaultView?.addEventListener('slate-notes:bot-apply-proposal', async (event) => {
                const d = event?.detail;
                if (!d || !d.documentId || !d.afterContent) return;
                const notes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
                const local = Array.isArray(notes) ? notes.find((n) => String(n.id) === String(d.documentId)) : null;
                if (!local) return;
                const currentHtml = local.content || '';
                try {
                    await requestSlateNotesHistory('/api/slate-notes/history/snapshots', {
                        method: 'POST',
                        body: JSON.stringify({
                            documentIdentity: { source: 'local', id: local.id },
                            title: local.title,
                            content: currentHtml,
                            reason: 'BEFORE_AI_APPLY',
                            label: `Before ${d.botName || 'Bot'} proposal`
                        })
                    });
                } catch (_) { /* history persistence is best-effort */ }
                const paragraphs = String(d.afterContent)
                    .split(/\n{2,}/)
                    .map((chunk) => chunk.trim())
                    .filter(Boolean)
                    .map((chunk) => `<p>${escapeHtml(chunk).replace(/\n/g, '<br>')}</p>`)
                    .join('');
                const updatedHtml = `<h1>${escapeHtml(local.title || d.documentTitle || 'Untitled')}</h1>${paragraphs}`;
                local.content = updatedHtml;
                local.updatedAt = new Date().toISOString();
                saveStoredLocalNotes(notes);
                const canvas = doc.getElementById('reading-article-canvas');
                if (canvas && String(canvas.dataset.documentId || '') === String(local.id)) {
                    const surface = resolveSlateNotesEditorTarget(doc);
                    if (surface) surface.innerHTML = updatedHtml;
                    navigatorCtrl?.setDirty?.(local.id, false);
                }
                navigatorCtrl?.renderTree?.();
                doc.__slateNotesInspector?.refresh?.();
            });
        }

        let inspectorCtrl = setupInspector(doc, bridgeApi, navigatorCtrl);
        doc.__slateNotesInspector = inspectorCtrl;

        // The bundled React reader can replace its main subtree immediately
        // after the bridge first mounts. Reattach the Phase 9 workspace and
        // sidebars once after that initial render if React removed the host mounts.
        if (!doc.__slateNotesPhase9RemountBound) {
            doc.__slateNotesPhase9RemountBound = true;
            let remountTimer = null;
            let navigatorRemountTimer = null;
            let inspectorRemountTimer = null;
            const remountIfReplaced = () => {
                remountTimer = null;
                if (doc.__slateNotesEditorBridgeMounted && doc.querySelector('main') && !doc.getElementById('slate-phase9-tabs')) {
                    navigatorCtrl = navigatorCtrl || setupNavigator(doc, bridgeApi);
                    doc.__slateNotesPhase9 = setupPhase9Workspace(doc, bridgeApi, navigatorCtrl) || doc.__slateNotesPhase9;
                    setupSlatePageViewer(doc, doc.__slateNotesPhase9);
                    doc.__slatePhase4?.ensureToolbar?.();
                }
            };
            const remountNavigatorIfReplaced = () => {
                navigatorRemountTimer = null;
                const leftSidebar = doc.getElementById('left-sidebar');
                if (doc.__slateNotesEditorBridgeMounted && leftSidebar && !leftSidebar.querySelector('.slate-notes-navigator')) {
                    navigatorCtrl = setupNavigator(doc, bridgeApi) || navigatorCtrl;
                    doc.__slateNotesNavigator = navigatorCtrl;
                }
            };
            const remountInspectorIfReplaced = () => {
                inspectorRemountTimer = null;
                const rightSidebar = doc.getElementById('right-sidebar');
                if (doc.__slateNotesEditorBridgeMounted && rightSidebar && !rightSidebar.querySelector('.slate-notes-inspector')) {
                    inspectorCtrl = setupInspector(doc, bridgeApi, navigatorCtrl) || inspectorCtrl;
                    doc.__slateNotesInspector = inspectorCtrl;
                }
            };
            const ObserverCtor = doc.defaultView?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
            const remountObserver = typeof ObserverCtor === 'function' ? new ObserverCtor(() => {
                if (!doc.getElementById('slate-phase9-tabs') && !remountTimer) remountTimer = setTimeout(remountIfReplaced, 0);
                const leftSidebar = doc.getElementById('left-sidebar');
                if (leftSidebar && !leftSidebar.querySelector('.slate-notes-navigator') && !navigatorRemountTimer) {
                    navigatorRemountTimer = setTimeout(remountNavigatorIfReplaced, 0);
                }
                const rightSidebar = doc.getElementById('right-sidebar');
                if (rightSidebar && !rightSidebar.querySelector('.slate-notes-inspector') && !inspectorRemountTimer) {
                    inspectorRemountTimer = setTimeout(remountInspectorIfReplaced, 0);
                }
            }) : null;
            const remountObserverNode = rootEl?.ownerDocument?.defaultView?.Node;
            if (remountObserver && remountObserverNode && rootEl instanceof remountObserverNode && rootEl.nodeType === 1 && rootEl.isConnected) {
                remountObserver.observe(rootEl, { childList: true, subtree: true });
                doc.__slateNotesPhase9RemountObserver = remountObserver;
            }
            setTimeout(remountIfReplaced, 250);
            setTimeout(remountIfReplaced, 1000);
            setTimeout(remountIfReplaced, 2500);
        }

        doc.addEventListener('selectionchange', () => {
            doc.__slateNotesInspector?.refresh?.();
        });

        let autosaveTimer = null;
        const handleDocInput = () => {
            const surface = resolveSlateNotesEditorTarget(doc);
            if (!surface) return;
            const idInfo = resolveDocumentIdentity(doc, surface);
            if (idInfo && idInfo.id) {
                navigatorCtrl?.setDirty?.(idInfo.id, true);
                phase9Ctrl?.markDirty?.();
                if (externalSessions.has(idInfo.id)) {
                    const session = externalSessions.get(idInfo.id);
                    session.workingContent = serializeSlateNotesSurface(surface);
                    session.dirty = true;
                    session.syncState = 'DIRTY';
                }
                clearTimeout(autosaveTimer);
                // Keep an independent durable recovery draft while the editor is dirty.
                requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: idInfo.source, id: idInfo.id }, content: serializeSlateNotesSurface(surface), editorSessionId: surface.dataset.slateSessionId || null, reason: 'DIRTY' }) }).catch(() => {});
                autosaveTimer = setTimeout(() => {
                    localStorage.setItem(idInfo.key, serializeSlateNotesSurface(surface));
                    if (idInfo.source === 'local' && navigatorCtrl?.getLocalNotes) {
                        const notes = navigatorCtrl.getLocalNotes();
                        const targetNote = notes.find(n => n.id === idInfo.id);
                        if (targetNote) {
                            targetNote.content = serializeSlateNotesSurface(surface);
                            targetNote.updatedAt = new Date().toISOString();
                            saveStoredLocalNotes(notes);
                            requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: 'local', id: idInfo.id }, title: targetNote.title, content: serializeSlateNotesSurface(surface), metadata: targetNote.storyMetadata, storyRelationships: targetNote.relationships, reason: 'AUTO', editorSessionId: surface.dataset.slateSessionId || null }) }).catch(() => {});
                        }
                    }
                    if (idInfo.source === 'local') {
                        navigatorCtrl?.setDirty?.(idInfo.id, false);
                        phase9Ctrl?.markSaved?.(idInfo.id);
                    }
                    requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'DELETE', body: JSON.stringify({ source: idInfo.source, documentId: idInfo.id }) }).catch(() => {});
                    inspectorCtrl?.refresh?.();
                    doc.__slateNotesPushStatusBar?.();
                }, AUTOSAVE_DELAY);
            }
            inspectorCtrl?.refresh?.();
        };

        doc.addEventListener('input', (e) => {
            if (e.target.closest('#slate-phase9-right-pane')) return;
            if (e.target.closest('#reading-article-canvas, article, [data-slate-editor-surface]')) {
                handleDocInput();
            }
        });

        // On reload, surface a recovery choice without silently replacing the
        // canonical note. Recovery is explicitly user initiated.
        requestSlateNotesHistory('/api/slate-notes/recovery').then(payload => {
            const active = inspectorCtrl?.getActiveNoteData?.();
            const draft = (payload.drafts || []).find(item => active && item.documentIdentity?.source === (active.source || 'local') && String(item.documentIdentity?.id) === String(active.id));
            if (!draft || !active) return;
            const banner = doc.createElement('div'); banner.id = 'slate-notes-recovery-banner'; banner.className = 'slate-context-modal-overlay';
            banner.innerHTML = `<div class="slate-context-modal"><div class="slate-context-modal-header"><span>RECOVERY DRAFT FOUND</span><button type="button" data-recovery-dismiss>✕</button></div><div class="slate-context-modal-body"><p>An unsaved recovery draft is available for ${escapeHtml(active.title || active.id)}.</p><button type="button" data-recovery-recover>RECOVER</button><button type="button" data-recovery-compare>COMPARE</button><button type="button" data-recovery-discard>DISCARD</button></div></div>`;
            banner.addEventListener('click', async e => {
                if (e.target.closest('[data-recovery-dismiss]')) { banner.remove(); return; }
                if (e.target.closest('[data-recovery-recover]')) { const surface = resolveSlateNotesEditorTarget(doc); if (surface) surface.innerHTML = draft.content; if (active.isLocal) { const notes = navigatorCtrl.getLocalNotes(); const note = notes.find(n => String(n.id) === String(active.id)); if (note) { note.content = draft.content; saveStoredLocalNotes(notes); } } await requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'DELETE', body: JSON.stringify({ source: active.source || 'local', documentId: active.id }) }).catch(() => {}); banner.remove(); inspectorCtrl.refresh?.(); }
                if (e.target.closest('[data-recovery-compare]')) { void slateNotesDialogs(doc).alert({ title: 'Recovery draft', message: 'An unsaved draft of this note was recovered. A line-by-line comparison is not available for recovery drafts yet.\n\nRecover replaces the editor content with the draft. Discard deletes the draft.' }); }
                if (e.target.closest('[data-recovery-discard]')) { await requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'DELETE', body: JSON.stringify({ source: active.source || 'local', documentId: active.id }) }).catch(() => {}); banner.remove(); }
            });
            doc.body.appendChild(banner);
        }).catch(() => {});

        doc.__slateNotesEditorBridgeMounted = true;
        doc.__slateNotesEditorLifecycle = 'READY';

        return true;
    }

    /**
     * Mount retry policy. The React reader can render long after the iframe
     * loads when the host is busy (its deferred scripts wait on the browser's
     * per-host connection pool). Poll quickly at first, back off, and after the
     * poll budget keep watching the reader's DOM instead of giving up.
     * Returns the next delay in ms, or null to switch to DOM watching.
     */
    function slateNotesMountDelay(elapsedMs) {
        if (elapsedMs < 3000) return 150;
        if (elapsedMs < 15000) return 500;
        if (elapsedMs < 60000) return 1500;
        return null;
    }
    VAM.slateNotesMountDelay = slateNotesMountDelay;

    VAM.mountSlateNotesEditor = function mountSlateNotesEditor(frame) {
        if (!frame) return;
        // A newer mount call supersedes any loop or watcher still running.
        const generation = (frame.__slateNotesMountGeneration || 0) + 1;
        frame.__slateNotesMountGeneration = generation;
        frame.__slateNotesMountObserver?.disconnect?.();
        frame.__slateNotesMountObserver = null;
        clearTimeout(frame.__slateNotesMountTimer);
        const current = () => frame.__slateNotesMountGeneration === generation;
        const startedAt = Date.now();
        if (frame.__slateNotesEditorLifecycle !== 'READY') frame.__slateNotesEditorLifecycle = 'IFRAME_LOADING';
        const succeed = () => {
            frame.__slateNotesEditorLifecycle = 'READY';
            frame.__slateNotesMountObserver?.disconnect?.(); frame.__slateNotesMountObserver = null;
            clearTimeout(frame.__slateNotesMountTimer);
        };
        const tryMount = () => {
            if (!current()) return true;
            if (!frame.isConnected) { frame.__slateNotesEditorLifecycle = 'DETACHED'; return true; }
            let mounted = false;
            try { mounted = createEditorBridge(frame); } catch (error) { console.error('[SlateNotesEditorBridge] mount failed', error); frame.__slateNotesEditorLifecycle = 'ERROR'; frame.__slateNotesMountError = String(error?.message || error); return true; }
            if (mounted) { succeed(); return true; }
            return false;
        };
        const watch = () => {
            // Poll budget spent: mount as soon as the reader's DOM changes.
            if (!current()) return;
            frame.__slateNotesEditorLifecycle = 'WAITING_FOR_READER';
            const doc = frame.contentDocument; const Observer = doc?.defaultView?.MutationObserver;
            if (!doc?.documentElement || typeof Observer !== 'function') { frame.__slateNotesMountTimer = setTimeout(() => { if (!tryMount()) watch(); }, 5000); return; }
            let pending = null;
            const obs = new Observer(() => { if (pending) return; pending = setTimeout(() => { pending = null; tryMount(); }, 120); });
            obs.observe(doc.documentElement, { childList: true, subtree: true });
            frame.__slateNotesMountObserver = obs;
            // Slow safety net in case the reader renders without further mutations.
            const sweep = () => { if (!current() || frame.__slateNotesEditorLifecycle === 'READY') return; if (!tryMount()) frame.__slateNotesMountTimer = setTimeout(sweep, 10000); };
            frame.__slateNotesMountTimer = setTimeout(sweep, 10000);
        };
        const attempt = () => {
            if (tryMount()) return;
            const delay = slateNotesMountDelay(Date.now() - startedAt);
            if (delay === null) { watch(); return; }
            frame.__slateNotesMountTimer = setTimeout(attempt, delay);
        };
        if (!frame.dataset.slateEditorLoadBound) {
            frame.dataset.slateEditorLoadBound = 'true';
            // Each reader (re)load starts a fresh mount cycle against the new document.
            frame.addEventListener('load', () => { VAM.mountSlateNotesEditor(frame); if (frame.__slateNotesEditorLifecycle !== 'READY') frame.__slateNotesEditorLifecycle = 'READER_READY'; });
        }
        attempt();
    };
})();
