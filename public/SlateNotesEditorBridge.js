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
            return { id: slug || 'welcome-note', source: 'local', key: `${DRAFT_KEY_PREFIX}:local:${slug || 'welcome-note'}` };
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

            .max-w-7xl,
            .xl\\:max-w-\\[1440px\\],
            [class*="max-w-7xl"],
            [class*="max-w-[1440px]"] {
                max-width: 100% !important;
                width: 100% !important;
                margin-left: 0 !important;
                margin-right: 0 !important;
            }

            #root,
            #root > div,
            #root > div > div {
                max-width: 100% !important;
                width: 100% !important;
                box-sizing: border-box !important;
            }

            .lg\\:flex-row,
            [class*="flex-col"][class*="lg:flex-row"] {
                display: flex !important;
                flex-direction: row !important;
                width: 100% !important;
                max-width: 100% !important;
                min-height: calc(100vh - 56px) !important;
                overflow: hidden !important;
            }

            #left-sidebar {
                width: var(--slate-left-width, 256px) !important;
                min-width: 180px !important;
                max-width: 420px !important;
                flex-shrink: 0 !important;
                position: relative !important;
                transition: width 0.18s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.18s ease !important;
                overflow-x: hidden !important;
                box-sizing: border-box !important;
            }

            #left-sidebar.slate-sidebar-collapsed {
                width: 0px !important;
                min-width: 0px !important;
                max-width: 0px !important;
                padding-left: 0px !important;
                padding-right: 0px !important;
                border-right: none !important;
                opacity: 0 !important;
                pointer-events: none !important;
                overflow: hidden !important;
                display: none !important;
            }

            #right-sidebar {
                width: var(--slate-right-width, 320px) !important;
                min-width: 180px !important;
                max-width: 420px !important;
                flex-shrink: 0 !important;
                position: relative !important;
                transition: width 0.18s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.18s ease !important;
                overflow-x: hidden !important;
                box-sizing: border-box !important;
            }

            #right-sidebar.slate-sidebar-collapsed {
                width: 0px !important;
                min-width: 0px !important;
                max-width: 0px !important;
                padding-left: 0px !important;
                padding-right: 0px !important;
                border-left: none !important;
                opacity: 0 !important;
                pointer-events: none !important;
                overflow: hidden !important;
                display: none !important;
            }

            main {
                flex: 1 1 0% !important;
                min-width: 0 !important;
                max-width: 100% !important;
                width: auto !important;
                padding: 24px clamp(16px, 3vw, 48px) 36px !important;
                overflow-x: hidden !important;
                box-sizing: border-box !important;
                transition: padding 0.2s ease !important;
            }

            main > div,
            #reading-article-canvas,
            article {
                max-width: 100% !important;
                width: 100% !important;
                box-sizing: border-box !important;
            }

            @media (max-width: 960px) {
                #left-sidebar { width: 220px !important; min-width: 180px !important; }
                #right-sidebar { width: 260px !important; min-width: 200px !important; }
            }

            @media (max-width: 760px) {
                #right-sidebar { width: 0px !important; min-width: 0px !important; display: none !important; }
            }

            body.slate-focus-mode #left-sidebar {
                width: 0px !important;
                min-width: 0px !important;
                max-width: 0px !important;
                display: none !important;
            }

            body.slate-focus-mode #right-sidebar {
                width: 0px !important;
                min-width: 0px !important;
                max-width: 0px !important;
                display: none !important;
            }

            body.slate-focus-mode main {
                padding-left: clamp(24px, 8vw, 120px) !important;
                padding-right: clamp(24px, 8vw, 120px) !important;
            }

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
                color: #94a3b8;
                cursor: pointer;
                font-size: 10px;
                line-height: 1;
                transition: all 0.15s ease;
                user-select: none;
            }
            .slate-sidebar-toggle-btn:hover {
                background: rgba(245, 158, 11, 0.2);
                border-color: rgba(245, 158, 11, 0.5);
                color: #fef3c7;
            }

            .slate-floating-toggle-left,
            .slate-floating-toggle-right {
                position: fixed;
                top: 66px;
                z-index: 99999;
                display: none;
                align-items: center;
                justify-content: center;
                width: 26px;
                height: 28px;
                background: rgba(15, 23, 42, 0.88);
                border: 1px solid rgba(147, 179, 220, 0.35);
                backdrop-filter: blur(8px);
                color: #cbd5e1;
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
                height: 100%;
                width: 100%;
                background: #0d0e12;
                color: #e2e8f0;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 12px;
                user-select: none;
                box-sizing: border-box;
                overflow: hidden;
            }

            .slate-nav-header {
                padding: 10px 12px 8px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.07);
                display: flex;
                flex-direction: column;
                gap: 8px;
                background: rgba(255, 255, 255, 0.015);
                flex-shrink: 0;
            }

            .slate-nav-title-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
            }

            .slate-nav-title {
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0.8px;
                text-transform: uppercase;
                color: #94a3b8;
                font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .slate-nav-title svg, .slate-nav-title span.nav-icon {
                color: #f59e0b;
            }

            .slate-nav-new-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                width: 100%;
                padding: 6px 12px;
                border-radius: 6px;
                background: linear-gradient(180deg, rgba(245, 158, 11, 0.22) 0%, rgba(217, 119, 6, 0.16) 100%);
                border: 1px solid rgba(245, 158, 11, 0.4);
                color: #fbbf24;
                font-weight: 600;
                font-size: 11px;
                letter-spacing: 0.3px;
                cursor: pointer;
                transition: all 0.15s ease;
                box-shadow: 0 2px 6px rgba(0,0,0,0.25);
            }

            .slate-nav-new-btn:hover {
                background: linear-gradient(180deg, rgba(245, 158, 11, 0.35) 0%, rgba(217, 119, 6, 0.28) 100%);
                border-color: rgba(245, 158, 11, 0.7);
                color: #fff;
                transform: translateY(-1px);
            }

            .slate-nav-search-bar {
                position: relative;
                width: 100%;
            }

            .slate-nav-search-input {
                width: 100%;
                padding: 5px 24px 5px 24px;
                background: rgba(0, 0, 0, 0.35);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 5px;
                color: #f1f5f9;
                font-size: 11px;
                box-sizing: border-box;
                outline: none;
                transition: all 0.15s ease;
            }

            .slate-nav-search-input:focus {
                border-color: rgba(245, 158, 11, 0.5);
                background: rgba(0, 0, 0, 0.5);
                box-shadow: 0 0 0 1px rgba(245, 158, 11, 0.25);
            }

            .slate-nav-search-icon {
                position: absolute;
                left: 7px;
                top: 50%;
                transform: translateY(-50%);
                color: #64748b;
                font-size: 10px;
                pointer-events: none;
            }

            .slate-nav-search-clear {
                position: absolute;
                right: 6px;
                top: 50%;
                transform: translateY(-50%);
                color: #64748b;
                background: transparent;
                border: none;
                cursor: pointer;
                font-size: 11px;
                padding: 0 2px;
                line-height: 1;
            }
            .slate-nav-search-clear:hover { color: #f87171; }

            .slate-nav-tree {
                flex: 1;
                overflow-y: auto;
                overflow-x: hidden;
                padding: 6px 4px 16px;
                box-sizing: border-box;
            }

            /* Custom thin dark scrollbar */
            .slate-nav-tree::-webkit-scrollbar { width: 5px; }
            .slate-nav-tree::-webkit-scrollbar-track { background: transparent; }
            .slate-nav-tree::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 3px; }
            .slate-nav-tree::-webkit-scrollbar-thumb:hover { background: rgba(245, 158, 11, 0.3); }

            .slate-nav-section {
                margin-bottom: 8px;
            }

            .slate-nav-section-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 4px 8px;
                font-size: 9.5px;
                font-weight: 700;
                letter-spacing: 0.6px;
                text-transform: uppercase;
                color: #64748b;
                cursor: pointer;
                border-radius: 4px;
                transition: color 0.12s ease;
            }
            .slate-nav-section-header:hover {
                color: #cbd5e1;
                background: rgba(255, 255, 255, 0.02);
            }

            .slate-nav-section-title {
                display: flex;
                align-items: center;
                gap: 5px;
            }

            .slate-nav-chevron {
                font-size: 8px;
                transition: transform 0.15s ease;
                display: inline-block;
                color: #64748b;
            }

            .slate-nav-section.is-collapsed .slate-nav-chevron {
                transform: rotate(-90deg);
            }
            .slate-nav-section.is-collapsed .slate-nav-section-body {
                display: none;
            }

            .slate-nav-count-badge {
                font-size: 9px;
                padding: 1px 5px;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.06);
                color: #94a3b8;
                font-family: ui-monospace, monospace;
            }

            .slate-nav-item {
                display: flex;
                align-items: center;
                gap: 7px;
                padding: 4px 8px;
                margin: 1px 0;
                border-radius: 5px;
                color: #94a3b8;
                cursor: pointer;
                transition: all 0.12s ease;
                position: relative;
                min-height: 25px;
                box-sizing: border-box;
            }

            .slate-nav-item:hover {
                background: rgba(255, 255, 255, 0.04);
                color: #f1f5f9;
            }

            .slate-nav-item.is-active {
                background: rgba(245, 158, 11, 0.12);
                color: #fef3c7;
                font-weight: 600;
                border-left: 2px solid #f59e0b;
                padding-left: 6px;
            }

            .slate-nav-item-icon {
                font-size: 12px;
                width: 14px;
                text-align: center;
                flex-shrink: 0;
                opacity: 0.8;
            }

            .slate-nav-item-title {
                flex: 1;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                font-size: 11.5px;
            }

            .slate-nav-source-tag {
                font-size: 8.5px;
                font-family: ui-monospace, monospace;
                padding: 1px 4px;
                border-radius: 3px;
                background: rgba(255, 255, 255, 0.05);
                color: #64748b;
                text-transform: uppercase;
                letter-spacing: 0.3px;
                margin-left: auto;
                flex-shrink: 0;
            }

            .slate-nav-source-tag.tag-local { color: #86efac; background: rgba(34, 197, 94, 0.1); }
            .slate-nav-source-tag.tag-obsidian { color: #a78bfa; background: rgba(167, 139, 250, 0.1); }
            .slate-nav-source-tag.tag-google { color: #60a5fa; background: rgba(96, 165, 250, 0.1); }
            .slate-nav-source-tag.tag-notion { color: #f472b6; background: rgba(244, 114, 182, 0.1); }

            .slate-nav-status-badge {
                font-size: 8.5px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                padding: 1px 5px;
                border-radius: 3px;
                text-transform: uppercase;
                letter-spacing: 0.4px;
                margin-left: auto;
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
                color: #64748b;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
            }
            .status-error {
                color: #f87171;
                background: rgba(248, 113, 113, 0.12);
                border: 1px solid rgba(248, 113, 113, 0.25);
            }

            .slate-notion-nav-panel { margin: 3px 4px 5px; border: 1px solid rgba(255,255,255,0.07); border-radius: 5px; overflow: hidden; }
            .slate-notion-nav-source-row { display:flex; align-items:center; gap:5px; min-height:26px; padding:4px 6px; cursor:pointer; color:#cbd5e1; }
            .slate-notion-nav-source-row:hover, .slate-notion-nav-group-title:hover { background:rgba(255,255,255,0.04); }
            .slate-notion-nav-source-row .slate-nav-status-badge { margin-left:auto; }
            .slate-notion-refresh-btn { border:0; background:transparent; color:#94a3b8; cursor:pointer; padding:1px 3px; }
            .slate-notion-refresh-btn:hover { color:#fbbf24; }
            .slate-notion-nav-body { padding:3px 5px 6px; background:rgba(0,0,0,0.12); }
            .slate-notion-search-row { display:flex; gap:4px; margin-bottom:4px; }
            .slate-notion-search-row input { flex:1; min-width:0; padding:4px 6px; color:#e2e8f0; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.1); border-radius:4px; font-size:10px; outline:none; }
            .slate-notion-search-row button { border:0; background:transparent; color:#94a3b8; cursor:pointer; }
            .slate-notion-nav-group { margin-top:3px; }
            .slate-notion-nav-group-title { width:100%; display:flex; align-items:center; gap:5px; border:0; background:transparent; color:#94a3b8; cursor:pointer; padding:3px 2px; font-size:9px; letter-spacing:.5px; font-weight:700; text-align:left; }
            .slate-notion-nav-group-title .slate-nav-count-badge { margin-left:auto; }
            .slate-notion-nav-list { max-height:180px; overflow:auto; padding-left:8px; }
            .slate-notion-nav-item { width:100%; display:flex; align-items:center; gap:4px; border:0; border-left:2px solid transparent; background:transparent; color:#cbd5e1; cursor:pointer; padding:4px 4px; text-align:left; font-size:10px; }
            .slate-notion-nav-item:hover { background:rgba(255,255,255,0.05); color:#fff; }
            .slate-notion-nav-item.is-active-doc { border-left-color:#f59e0b; background:rgba(245,158,11,0.12); color:#fef3c7; }
            .slate-notion-nav-empty, .slate-notion-nav-error { padding:5px; color:#64748b; font-size:9px; }
            .slate-notion-nav-error { color:#fbbf24; }
            .slate-notion-load-more { width:100%; margin-top:3px; border:1px solid rgba(245,158,11,.3); background:rgba(245,158,11,.08); color:#fbbf24; border-radius:3px; font-size:9px; padding:3px; cursor:pointer; }
            #reading-article-canvas .slate-notion-callout { margin:1em 0; padding:12px 14px; border-left:3px solid #f59e0b; background:rgba(245,158,11,.08); border-radius:4px; }
            #reading-article-canvas details { margin:12px 0; padding:8px 12px; border:1px solid rgba(148,163,184,.24); border-radius:5px; background:rgba(148,163,184,.05); }
            #reading-article-canvas details > summary { cursor:pointer; font-weight:700; color:inherit; }
            #reading-article-canvas table { width:100%; border-collapse:collapse; margin:14px 0; font-size:inherit; }
            #reading-article-canvas th, #reading-article-canvas td { padding:8px 10px; border:1px solid rgba(148,163,184,.3); text-align:left; vertical-align:top; }
            #reading-article-canvas th { background:rgba(148,163,184,.1); font-weight:700; }
            #reading-article-canvas p { margin:0 0 1em; line-height:1.7; }
            #reading-article-canvas h1, #reading-article-canvas h2, #reading-article-canvas h3 { line-height:1.25; margin:1.15em 0 .55em; }
            #reading-article-canvas ul, #reading-article-canvas ol { padding-left:1.6em; margin:.5em 0 1em; }

            .slate-nav-dirty-dot {
                display: inline-block;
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
                font-size: 8.5px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                padding: 1px 6px;
                border-radius: 3px;
                text-transform: uppercase;
                letter-spacing: 0.4px;
            }
            .sync-synced { color: #4ade80; background: rgba(74, 222, 128, 0.12); border: 1px solid rgba(74, 222, 128, 0.3); }
            .sync-dirty { color: #fbbf24; background: rgba(251, 191, 36, 0.12); border: 1px solid rgba(251, 191, 36, 0.3); }
            .sync-saving { color: #38bdf8; background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.3); }
            .sync-remote-changed, .sync-conflict { color: #f87171; background: rgba(248, 113, 113, 0.15); border: 1px solid rgba(248, 113, 113, 0.4); animation: pulse 2s infinite; }
            .sync-read-only { color: #94a3b8; background: rgba(148, 163, 184, 0.1); border: 1px solid rgba(148, 163, 184, 0.2); }
            .sync-offline, .sync-auth-required { color: #f97316; background: rgba(249, 115, 22, 0.12); border: 1px solid rgba(249, 115, 22, 0.3); }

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
                background: #0d1117;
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
                color: #cbd5e1;
            }
            .slate-diff-container {
                background: #030712;
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 6px;
                font-family: ui-monospace, monospace;
                font-size: 10.5px;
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
            .slate-diff-unchanged { color: #64748b; }

            .slate-format-warning {
                padding: 6px 10px;
                border-radius: 4px;
                background: rgba(245, 158, 11, 0.1);
                border: 1px solid rgba(245, 158, 11, 0.25);
                color: #fbbf24;
                font-size: 10px;
                margin: 6px 0;
            }

            /* Folder nodes */
            .slate-nav-folder-header {
                display: flex;
                align-items: center;
                gap: 6px;
                padding: 3px 6px;
                border-radius: 4px;
                color: #cbd5e1;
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
                font-size: 8px;
                color: #64748b;
                transition: transform 0.15s ease;
            }
            .slate-nav-folder.is-collapsed .folder-chevron {
                transform: rotate(-90deg);
            }
            .slate-nav-folder.is-collapsed .slate-nav-folder-children {
                display: none;
            }
            .slate-nav-folder-children {
                padding-left: 12px;
                border-left: 1px dashed rgba(255, 255, 255, 0.08);
                margin-left: 8px;
                margin-top: 1px;
                margin-bottom: 2px;
            }

            /* Tags */
            .slate-nav-tags-cloud {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                padding: 4px 6px;
            }
            .slate-nav-tag-pill {
                padding: 2px 7px;
                border-radius: 4px;
                font-size: 10.5px;
                font-family: ui-monospace, monospace;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                color: #94a3b8;
                cursor: pointer;
                transition: all 0.12s ease;
            }
            .slate-nav-tag-pill:hover {
                background: rgba(245, 158, 11, 0.15);
                border-color: rgba(245, 158, 11, 0.4);
                color: #fbbf24;
            }
            .slate-nav-tag-pill.is-active {
                background: rgba(245, 158, 11, 0.25);
                border-color: rgba(245, 158, 11, 0.7);
                color: #fff;
                font-weight: 600;
            }

            /* Context Menu */
            .slate-nav-context-menu {
                position: fixed;
                z-index: 2147483010;
                min-width: 170px;
                background: rgba(15, 23, 42, 0.97);
                border: 1px solid rgba(147, 179, 220, 0.35);
                border-radius: 7px;
                padding: 4px;
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
                backdrop-filter: blur(12px);
                font-family: inherit;
                font-size: 11px;
                color: #e2e8f0;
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
                background: rgba(245, 158, 11, 0.22);
                color: #fff;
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
            .slate-nav-dialog-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0, 0, 0, 0.75);
                backdrop-filter: blur(4px);
                z-index: 2147483020;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .slate-nav-dialog {
                background: #13141a;
                border: 1px solid rgba(245, 158, 11, 0.35);
                border-radius: 8px;
                padding: 16px;
                width: 320px;
                box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7);
                display: flex;
                flex-direction: column;
                gap: 12px;
                color: #f1f5f9;
            }
            .slate-nav-dialog h4 { margin: 0; font-size: 13px; color: #f59e0b; }
            .slate-nav-dialog input {
                width: 100%;
                padding: 6px 10px;
                background: rgba(0, 0, 0, 0.4);
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 5px;
                color: #fff;
                font-size: 12px;
                box-sizing: border-box;
                outline: none;
            }
            .slate-nav-dialog input:focus { border-color: #f59e0b; }
            .slate-nav-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
            .slate-nav-dialog-btn {
                padding: 5px 12px;
                border-radius: 5px;
                font-size: 11px;
                cursor: pointer;
                border: 1px solid rgba(255, 255, 255, 0.15);
                background: rgba(255, 255, 255, 0.05);
                color: #cbd5e1;
            }
            .slate-nav-dialog-btn.primary {
                background: #f59e0b;
                color: #000;
                font-weight: 600;
                border-color: #d97706;
            }
            .slate-nav-dialog-btn.danger {
                background: #ef4444;
                color: #fff;
                font-weight: 600;
                border-color: #dc2626;
            }

            /* ============================================================ */
            /* PHASE 2: EDITOR SURFACE, TOOLBAR, SLASH MENU & FORMATTING   */
            /* ============================================================ */

            .slate-notes-editor-shell {
                position: fixed;
                z-index: 2147483000;
                left: 12px;
                right: 12px;
                top: 10px;
                color: #dce7ff;
                font: 11px ui-monospace, SFMono-Regular, Consolas, monospace;
                pointer-events: auto;
            }
            .slate-notes-editor-toolbar {
                display: flex;
                align-items: center;
                gap: 4px;
                min-height: 34px;
                padding: 4px 8px;
                border: 1px solid rgba(147, 179, 220, 0.28);
                border-radius: 9px;
                background: rgba(10, 17, 27, 0.88);
                backdrop-filter: blur(14px);
                box-shadow: 0 10px 30px rgba(0,0,0,0.35);
            }
            .slate-notes-editor-group {
                display: flex;
                align-items: center;
                gap: 3px;
                padding-right: 5px;
                border-right: 1px solid rgba(147, 179, 220, 0.16);
            }
            .slate-notes-editor-toolbar button,
            .slate-notes-editor-toolbar select,
            .slate-notes-editor-find button {
                height: 24px;
                padding: 0 7px;
                border: 1px solid rgba(147, 179, 220, 0.24);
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
                background: rgba(119, 169, 255, 0.18);
                border-color: rgba(119, 169, 255, 0.55);
            }
            .slate-notes-editor-toolbar button.is-active {
                background: rgba(245, 158, 11, 0.25);
                border-color: rgba(245, 158, 11, 0.7);
                color: #fef3c7;
                font-weight: bold;
            }
            .slate-notes-editor-toolbar input[type=color] {
                width: 24px;
                height: 24px;
                padding: 2px;
                border: 1px solid rgba(147, 179, 220, 0.24);
                border-radius: 5px;
                background: transparent;
                cursor: pointer;
            }
            .slate-notes-editor-toolbar select { max-width: 100px; }
            .slate-notes-editor-spacer { flex: 1; }
            .slate-notes-editor-status {
                font-size: 10px;
                letter-spacing: 0.2px;
                white-space: nowrap;
                padding: 2px 6px;
                border-radius: 4px;
                background: rgba(255,255,255,0.04);
                border: 1px solid rgba(255,255,255,0.08);
            }
            .slate-status-saved { color: #86efac; border-color: rgba(134, 239, 172, 0.3); }
            .slate-status-dirty { color: #fde047; border-color: rgba(253, 224, 71, 0.3); }
            .slate-status-editing { color: #93c5fd; border-color: rgba(147, 197, 253, 0.3); }
            .slate-status-reading { color: #cbd5e1; }
            .slate-status-notready { color: #f87171; border-color: rgba(248, 113, 113, 0.3); }

            /* Find / Replace Panel */
            .slate-notes-editor-find {
                display: flex;
                align-items: center;
                gap: 5px;
                justify-content: flex-end;
                padding: 6px 8px;
                background: rgba(10, 17, 27, 0.94);
                border: 1px solid rgba(147, 179, 220, 0.28);
                border-top: none;
                border-radius: 0 0 8px 8px;
                box-shadow: 0 8px 24px rgba(0,0,0,0.3);
            }
            .slate-notes-editor-find input {
                width: 130px;
                height: 24px;
                padding: 0 7px;
                border: 1px solid rgba(147, 179, 220, 0.24);
                border-radius: 5px;
                background: rgba(15, 23, 42, 0.88);
                color: inherit;
                font: inherit;
            }
            .slate-find-count {
                font-size: 10px;
                color: #94a3b8;
                padding: 0 4px;
            }

            /* Floating Selection Bubble */
            .slate-notes-selection-tools {
                position: fixed;
                display: flex;
                gap: 3px;
                padding: 4px 6px;
                border: 1px solid rgba(147, 179, 220, 0.28);
                border-radius: 7px;
                background: rgba(10, 17, 27, 0.94);
                box-shadow: 0 8px 22px rgba(0,0,0,0.35);
                z-index: 2147483001;
            }
            .slate-notes-selection-tools button {
                border: 0;
                background: transparent;
                color: inherit;
                padding: 3px 6px;
                cursor: pointer;
                font: inherit;
                border-radius: 4px;
            }
            .slate-notes-selection-tools button:hover {
                background: rgba(119, 169, 255, 0.2);
            }

            /* Slash Command Menu */
            .slate-slash-menu {
                position: fixed;
                z-index: 2147483005;
                width: 220px;
                max-height: 280px;
                overflow-y: auto;
                background: rgba(15, 23, 42, 0.96);
                border: 1px solid rgba(147, 179, 220, 0.35);
                border-radius: 8px;
                box-shadow: 0 12px 36px rgba(0,0,0,0.5);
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
                color: #cbd5e1;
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
            .slate-slash-item .slash-icon {
                font-family: monospace;
                font-weight: bold;
                color: #f59e0b;
                width: 16px;
                text-align: center;
            }

            /* In-document custom element styles */
            [data-slate-editor-surface="true"][contenteditable="true"] {
                outline: 2px solid rgba(245, 158, 11, 0.35) !important;
                outline-offset: 8px !important;
                cursor: text !important;
                min-height: 200px;
            }
            .slate-notes-callout {
                margin: 14px 0;
                padding: 12px 16px;
                border-left: 3px solid #f59e0b;
                background: rgba(245, 158, 11, 0.08);
                border-radius: 0 6px 6px 0;
                color: inherit;
            }
            .slate-checklist {
                list-style: none;
                padding-left: 0;
                margin: 8px 0;
            }
            .slate-checklist-item {
                display: flex;
                align-items: center;
                gap: 8px;
                margin: 4px 0;
            }
            .slate-checklist-item input[type="checkbox"] {
                cursor: pointer;
                accent-color: #f59e0b;
            }
            .slate-notes-table {
                width: 100%;
                border-collapse: collapse;
                margin: 14px 0;
            }
            .slate-notes-table td, .slate-notes-table th {
                border: 1px solid rgba(255, 255, 255, 0.15);
                padding: 8px 12px;
                min-width: 80px;
            }

            /* ============================================================ */
            /* ============================================================ */
            /* PHASE 5: REAL AI WRITING ASSISTANT & CONTEXT STYLES         */
            /* ============================================================ */
            .slate-ai-status-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 4px 8px;
                background: rgba(15, 23, 42, 0.9);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 5px;
                margin-bottom: 8px;
                font-size: 10px;
            }
            .slate-ai-status-badge {
                display: flex;
                align-items: center;
                gap: 5px;
                font-weight: 700;
                letter-spacing: 0.04em;
                text-transform: uppercase;
            }
            .slate-ai-status-badge.status-ready { color: #4ade80; }
            .slate-ai-status-badge.status-generating { color: #38bdf8; }
            .slate-ai-status-badge.status-offline { color: #f87171; }
            .slate-ai-status-badge.status-error { color: #f87171; }

            .slate-ai-chat-box {
                max-height: 220px;
                min-height: 80px;
                overflow-y: auto;
                background: rgba(8, 12, 18, 0.85);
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
                color: #64748b;
                font-size: 10px;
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
                background: rgba(245, 158, 11, 0.15);
                border: 1px solid rgba(245, 158, 11, 0.3);
                color: #fef3c7;
            }
            .slate-ai-msg.msg-assistant {
                align-self: flex-start;
                background: rgba(30, 41, 59, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #e2e8f0;
            }
            .slate-ai-msg.msg-error {
                align-self: flex-start;
                background: rgba(239, 68, 68, 0.15);
                border: 1px solid rgba(239, 68, 68, 0.35);
                color: #fca5a5;
            }
            .slate-ai-msg-meta {
                display: flex;
                align-items: center;
                justify-content: space-between;
                font-size: 9px;
                color: #94a3b8;
                margin-bottom: 3px;
                gap: 6px;
            }
            .slate-ai-view-ctx-btn {
                background: transparent;
                border: none;
                color: #38bdf8;
                cursor: pointer;
                padding: 0;
                font-size: 8.5px;
                text-decoration: underline;
            }

            /* AI Proposal Card */
            .slate-ai-proposal-card {
                background: rgba(15, 23, 42, 0.95);
                border: 1px solid #f59e0b;
                box-shadow: 0 0 12px rgba(245, 158, 11, 0.2);
                border-radius: 6px;
                padding: 8px 10px;
                margin-bottom: 8px;
            }
            .slate-proposal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 6px;
                padding-bottom: 4px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            .slate-proposal-badge {
                font-size: 8.5px;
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
                font-size: 10.5px;
                line-height: 1.4;
                color: #f1f5f9;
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
                font-size: 9.5px;
                font-weight: 600;
                cursor: pointer;
                border: 1px solid rgba(255, 255, 255, 0.15);
                background: rgba(255, 255, 255, 0.06);
                color: #e2e8f0;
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

            /* Quick actions grid */
            .slate-ai-quick-grid {
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 4px;
                margin-bottom: 8px;
            }
            .slate-ai-action-btn {
                padding: 4px 6px;
                border-radius: 4px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                background: rgba(255, 255, 255, 0.035);
                color: #cbd5e1;
                font-size: 10px;
                font-weight: 500;
                cursor: pointer;
                text-align: left;
                display: flex;
                align-items: center;
                gap: 5px;
                transition: all 0.12s ease;
            }
            .slate-ai-action-btn:hover {
                background: rgba(245, 158, 11, 0.15);
                border-color: rgba(245, 158, 11, 0.4);
                color: #fff;
            }
            .slate-ai-action-btn:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            /* Context Section */
            .slate-context-token-bar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                font-size: 9.5px;
                color: #94a3b8;
                padding: 4px 6px;
                background: rgba(15, 23, 42, 0.7);
                border: 1px solid rgba(255, 255, 255, 0.06);
                border-radius: 4px;
                margin-bottom: 6px;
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
                background: rgba(255, 255, 255, 0.025);
                border: 1px solid rgba(255, 255, 255, 0.05);
                border-radius: 4px;
                font-size: 10.5px;
            }
            .slate-context-row.is-active-context {
                border-color: rgba(56, 189, 248, 0.3);
                background: rgba(56, 189, 248, 0.05);
            }
            .slate-context-row input[type="checkbox"] {
                accent-color: #38bdf8;
                cursor: pointer;
            }
            .slate-context-type-tag {
                font-size: 8px;
                font-family: monospace;
                padding: 0 4px;
                border-radius: 2px;
                background: rgba(255, 255, 255, 0.08);
                color: #94a3b8;
                text-transform: uppercase;
            }

            /* Context Modal */
            .slate-context-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0, 0, 0, 0.75);
                backdrop-filter: blur(4px);
                z-index: 2147483020;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
            }
            .slate-context-modal {
                background: #0f172a;
                border: 1px solid rgba(56, 189, 248, 0.35);
                border-radius: 8px;
                width: 480px;
                max-width: 90vw;
                max-height: 85vh;
                display: flex;
                flex-direction: column;
                box-shadow: 0 20px 50px rgba(0,0,0,0.6);
            }
            .slate-context-modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 12px 16px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                font-weight: 700;
                color: #f1f5f9;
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
            .slate-story-view-bar {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                padding: 6px 8px;
                background: rgba(15, 23, 42, 0.7);
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                margin-bottom: 6px;
            }
            .slate-story-view-btn {
                padding: 3px 6px;
                border-radius: 4px;
                font-size: 9.5px;
                font-weight: 600;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #cbd5e1;
                cursor: pointer;
                transition: all 0.12s ease;
                display: inline-flex;
                align-items: center;
                gap: 3px;
            }
            .slate-story-view-btn:hover, .slate-story-view-btn.is-active {
                background: rgba(245, 158, 11, 0.2);
                border-color: rgba(245, 158, 11, 0.5);
                color: #fbbf24;
            }

            .slate-nav-story-badge {
                font-size: 8px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                padding: 1px 4px;
                border-radius: 3px;
                text-transform: uppercase;
                letter-spacing: 0.3px;
                margin-right: 4px;
                flex-shrink: 0;
            }
            .story-type-story { color: #e879f9; background: rgba(232, 121, 249, 0.15); border: 1px solid rgba(232, 121, 249, 0.3); }
            .story-type-chapter { color: #38bdf8; background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.3); }
            .story-type-scene { color: #4ade80; background: rgba(74, 222, 128, 0.15); border: 1px solid rgba(74, 222, 128, 0.3); }
            .story-type-character { color: #f472b6; background: rgba(244, 114, 182, 0.15); border: 1px solid rgba(244, 114, 182, 0.3); }
            .story-type-location { color: #fbbf24; background: rgba(251, 191, 36, 0.15); border: 1px solid rgba(251, 191, 36, 0.3); }
            .story-type-worldbuilding { color: #a78bfa; background: rgba(167, 139, 250, 0.15); border: 1px solid rgba(167, 139, 250, 0.3); }
            .story-type-timeline-event { color: #fb923c; background: rgba(251, 146, 60, 0.15); border: 1px solid rgba(251, 146, 60, 0.3); }
            .story-type-theme { color: #2dd4bf; background: rgba(45, 212, 191, 0.15); border: 1px solid rgba(45, 212, 191, 0.3); }
            .story-type-research { color: #94a3b8; background: rgba(148, 163, 184, 0.15); border: 1px solid rgba(148, 163, 184, 0.3); }

            /* Story Status Badges */
            .story-status-pill {
                font-size: 8px;
                font-family: monospace;
                padding: 1px 4px;
                border-radius: 3px;
                font-weight: 700;
                text-transform: uppercase;
                margin-left: auto;
            }
            .status-idea { color: #94a3b8; background: rgba(148, 163, 184, 0.15); }
            .status-outline { color: #38bdf8; background: rgba(56, 189, 248, 0.15); }
            .status-draft { color: #f59e0b; background: rgba(245, 158, 11, 0.15); }
            .status-revising { color: #a855f7; background: rgba(168, 85, 247, 0.15); }
            .status-complete { color: #22c55e; background: rgba(34, 197, 94, 0.15); }

            /* Story Views Container */
            .slate-story-canvas-view {
                padding: 24px 32px;
                color: #e2e8f0;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                max-width: 900px;
                margin: 0 auto;
            }
            .slate-story-canvas-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 20px;
                padding-bottom: 12px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            }
            .slate-story-canvas-title {
                font-size: 20px;
                font-weight: 800;
                color: #fbbf24;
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
                background: rgba(15, 23, 42, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 12px 14px;
                display: flex;
                flex-direction: column;
            }
            .slate-story-stat-val {
                font-size: 22px;
                font-weight: 800;
                color: #f1f5f9;
                line-height: 1.1;
                margin-bottom: 4px;
            }
            .slate-story-stat-label {
                font-size: 10px;
                font-weight: 600;
                color: #94a3b8;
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
                background: rgba(15, 23, 42, 0.9);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 14px;
                cursor: pointer;
                transition: all 0.15s ease;
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .slate-story-card:hover {
                border-color: rgba(245, 158, 11, 0.5);
                background: rgba(20, 30, 50, 0.95);
                transform: translateY(-1px);
            }
            .slate-story-card-title {
                font-size: 13px;
                font-weight: 700;
                color: #f8fafc;
            }
            .slate-story-card-meta {
                font-size: 11px;
                color: #94a3b8;
                line-height: 1.4;
            }

            /* Vertical Timeline */
            .slate-story-timeline-track {
                position: relative;
                padding-left: 24px;
                border-left: 2px solid rgba(245, 158, 11, 0.3);
                display: flex;
                flex-direction: column;
                gap: 16px;
                margin-top: 16px;
            }
            .slate-story-timeline-item {
                position: relative;
                background: rgba(15, 23, 42, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 12px 14px;
                cursor: pointer;
                transition: border-color 0.15s ease;
            }
            .slate-story-timeline-item:hover {
                border-color: rgba(245, 158, 11, 0.6);
            }
            .slate-story-timeline-item::before {
                content: '';
                position: absolute;
                left: -31px;
                top: 14px;
                width: 12px;
                height: 12px;
                border-radius: 50%;
                background: #f59e0b;
                border: 2px solid #0f172a;
            }
            .slate-story-timeline-date {
                font-size: 10px;
                font-family: monospace;
                font-weight: 700;
                color: #fbbf24;
                margin-bottom: 4px;
            }

            /* Continuity & Findings List */
            .slate-findings-list {
                display: flex;
                flex-direction: column;
                gap: 6px;
                margin-top: 8px;
            }
            .slate-finding-card {
                padding: 8px 10px;
                border-radius: 6px;
                font-size: 11px;
                line-height: 1.4;
                border: 1px solid rgba(255, 255, 255, 0.08);
            }
            .slate-finding-card.finding-info {
                background: rgba(56, 189, 248, 0.1);
                border-color: rgba(56, 189, 248, 0.3);
                color: #bae6fd;
            }
            .slate-finding-card.finding-warning {
                background: rgba(245, 158, 11, 0.12);
                border-color: rgba(245, 158, 11, 0.4);
                color: #fde68a;
            }
            .slate-finding-card.finding-contradiction {
                background: rgba(239, 68, 68, 0.15);
                border-color: rgba(239, 68, 68, 0.4);
                color: #fca5a5;
            }

            /* Entity Extraction Proposal Card */
            .slate-entity-prop-card {
                background: rgba(15, 23, 42, 0.95);
                border: 1px solid rgba(245, 158, 11, 0.4);
                border-radius: 6px;
                padding: 8px 10px;
                margin-bottom: 8px;
                font-size: 11px;
            }

            /* PHASE 4: SLATE NOTES INSPECTOR STYLES                        */
            /* ============================================================ */
            .slate-notes-inspector {
                display: flex;
                flex-direction: column;
                height: 100%;
                width: 100%;
                background: rgba(10, 14, 20, 0.98);
                color: #cbd5e1;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace, sans-serif;
                font-size: 11px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: rgba(255,255,255,0.15) transparent;
                user-select: none;
                box-sizing: border-box;
                padding-bottom: 30px;
            }

            .slate-inspector-header {
                padding: 12px 14px 10px 14px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                display: flex;
                align-items: center;
                justify-content: space-between;
                background: rgba(15, 23, 42, 0.6);
                flex-shrink: 0;
            }

            .slate-inspector-title {
                display: flex;
                align-items: center;
                gap: 6px;
                font-weight: 700;
                font-size: 11px;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                color: #94a3b8;
            }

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
                color: #e2e8f0;
                margin-bottom: 6px;
            }

            .slate-inspector-empty-desc {
                font-size: 10px;
                color: #64748b;
                line-height: 1.5;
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
                padding: 8px 14px;
                background: transparent;
                border: none;
                color: #94a3b8;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0.06em;
                text-transform: uppercase;
                cursor: pointer;
                transition: background 0.1s ease, color 0.1s ease;
                text-align: left;
            }

            .slate-inspector-section-header:hover {
                background: rgba(255, 255, 255, 0.03);
                color: #e2e8f0;
            }

            .slate-inspector-section-header .header-left {
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .slate-inspector-section-header .section-caret {
                font-size: 8px;
                color: #64748b;
                transition: transform 0.15s ease;
            }

            .slate-inspector-section.is-expanded .section-caret {
                transform: rotate(90deg);
            }

            .slate-inspector-section-content {
                padding: 8px 14px 12px 14px;
                display: none;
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
                font-size: 9px;
                text-transform: uppercase;
                letter-spacing: 0.05em;
                color: #64748b;
                margin-bottom: 3px;
                font-weight: 600;
            }

            .slate-inspector-input,
            .slate-inspector-textarea {
                width: 100%;
                background: rgba(15, 23, 42, 0.85);
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 4px;
                color: #e2e8f0;
                padding: 5px 8px;
                font-size: 11px;
                box-sizing: border-box;
                outline: none;
                font-family: inherit;
                transition: border-color 0.15s ease;
            }

            .slate-inspector-input:focus,
            .slate-inspector-textarea:focus {
                border-color: #f59e0b;
            }

            .slate-inspector-readonly {
                font-family: monospace;
                font-size: 10px;
                color: #94a3b8;
                background: rgba(0, 0, 0, 0.25);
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
                color: #94a3b8;
                cursor: pointer;
                font-size: 10px;
                text-decoration: none;
                border: none;
                background: transparent;
                width: 100%;
                text-align: left;
                transition: all 0.1s ease;
            }

            .slate-outline-item:hover {
                background: rgba(245, 158, 11, 0.12);
                color: #f59e0b;
            }

            .slate-outline-item.level-h1 {
                font-weight: 600;
                color: #cbd5e1;
                padding-left: 4px;
            }

            .slate-outline-item.level-h2 {
                padding-left: 14px;
            }

            .slate-outline-item.level-h3 {
                padding-left: 24px;
                font-size: 9.5px;
            }

            /* Backlinks & Related */
            .slate-ref-list {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }

            .slate-ref-item {
                display: flex;
                flex-direction: column;
                gap: 2px;
                padding: 6px 8px;
                background: rgba(15, 23, 42, 0.5);
                border: 1px solid rgba(255, 255, 255, 0.06);
                border-radius: 5px;
                cursor: pointer;
                text-align: left;
                transition: all 0.15s ease;
            }

            .slate-ref-item:hover {
                border-color: rgba(245, 158, 11, 0.4);
                background: rgba(245, 158, 11, 0.08);
            }

            .slate-ref-title {
                font-weight: 600;
                font-size: 10.5px;
                color: #e2e8f0;
            }

            .slate-ref-meta {
                font-size: 9px;
                color: #64748b;
                display: flex;
                align-items: center;
                gap: 4px;
            }

            .slate-ref-badge {
                display: inline-block;
                padding: 1px 4px;
                background: rgba(245, 158, 11, 0.15);
                color: #f59e0b;
                border-radius: 3px;
                font-size: 8.5px;
                font-weight: 600;
            }

            /* Status Badges */
            .slate-inspector-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 6px;
                border-radius: 4px;
                font-size: 9px;
                font-family: monospace;
                font-weight: 600;
                text-transform: uppercase;
            }

            .badge-local { background: rgba(16, 185, 129, 0.15); color: #34d399; }
            .badge-saved { background: rgba(16, 185, 129, 0.15); color: #34d399; }
            .badge-dirty { background: rgba(245, 158, 11, 0.15); color: #f59e0b; }
            .badge-expired { background: rgba(245, 158, 11, 0.15); color: #fbbf24; }
            .badge-connected { background: rgba(16, 185, 129, 0.15); color: #34d399; }
            .badge-not-connected { background: rgba(148, 163, 184, 0.15); color: #94a3b8; }
            .badge-unavailable { background: rgba(239, 68, 68, 0.15); color: #f87171; }

            /* Export Buttons Grid */
            .slate-export-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 6px;
            }

            .slate-export-btn {
                padding: 6px 8px;
                background: rgba(15, 23, 42, 0.8);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 5px;
                color: #e2e8f0;
                font-size: 10px;
                font-weight: 600;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 4px;
                transition: all 0.15s ease;
            }

            .slate-export-btn:hover {
                background: rgba(245, 158, 11, 0.15);
                border-color: rgba(245, 158, 11, 0.4);
                color: #fff;
            }

            /* AI Assistant Box */
            .slate-ai-input-row {
                display: flex;
                gap: 4px;
                margin-bottom: 6px;
            }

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
                color: #94a3b8;
                font-size: 9.5px;
                cursor: pointer;
                text-align: center;
                transition: all 0.1s ease;
            }

            .slate-ai-chip:hover {
                background: rgba(245, 158, 11, 0.15);
                color: #f59e0b;
                border-color: rgba(245, 158, 11, 0.3);
            }

            .slate-ai-notice {
                font-size: 9px;
                color: #64748b;
                margin-top: 6px;
                font-style: italic;
            }

            /* ============================================================ */
            /* PHASE 8: KNOWLEDGE GRAPH & UNIFIED RELATIONSHIPS STYLES      */
            /* ============================================================ */
            .slate-rel-header-actions {
                display: flex;
                align-items: center;
                gap: 4px;
            }
            .slate-rel-category {
                margin-bottom: 6px;
                border: 1px solid rgba(255, 255, 255, 0.05);
                border-radius: 6px;
                background: rgba(15, 23, 42, 0.45);
                overflow: hidden;
            }
            .slate-rel-category-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 5px 8px;
                background: rgba(255, 255, 255, 0.02);
                font-size: 9.5px;
                font-weight: 700;
                color: #94a3b8;
                cursor: pointer;
                text-transform: uppercase;
                letter-spacing: 0.4px;
                user-select: none;
            }
            .slate-rel-category-header:hover {
                background: rgba(255, 255, 255, 0.05);
                color: #f1f5f9;
            }
            .slate-rel-category-body {
                padding: 4px 6px;
                display: flex;
                flex-direction: column;
                gap: 4px;
            }
            .slate-rel-item {
                display: flex;
                align-items: center;
                gap: 6px;
                padding: 4px 6px;
                border-radius: 4px;
                background: rgba(255, 255, 255, 0.025);
                border: 1px solid rgba(255, 255, 255, 0.05);
                font-size: 10.5px;
                transition: all 0.12s ease;
            }
            .slate-rel-item:hover {
                background: rgba(255, 255, 255, 0.06);
                border-color: rgba(255, 255, 255, 0.12);
            }
            .slate-rel-badge {
                font-size: 7.5px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                padding: 1px 4px;
                border-radius: 3px;
                text-transform: uppercase;
                letter-spacing: 0.3px;
                flex-shrink: 0;
            }
            .slate-rel-badge-explicit { color: #38bdf8; background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.3); }
            .slate-rel-badge-derived { color: #94a3b8; background: rgba(148, 163, 184, 0.15); border: 1px solid rgba(148, 163, 184, 0.3); }
            .slate-rel-badge-suggested { color: #a855f7; background: rgba(168, 85, 247, 0.15); border: 1px solid rgba(168, 85, 247, 0.3); }
            .slate-rel-badge-broken { color: #ef4444; background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.35); }
            .slate-rel-item-actions {
                display: flex;
                align-items: center;
                gap: 3px;
                margin-left: auto;
            }
            .slate-rel-btn {
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #cbd5e1;
                font-size: 9px;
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
            .slate-rel-provenance {
                font-size: 8.5px;
                color: #fbbf24;
                background: rgba(245, 158, 11, 0.12);
                border: 1px solid rgba(245, 158, 11, 0.25);
                border-radius: 3px;
                padding: 2px 5px;
                margin-top: 4px;
            }

            /* 2D Canvas Graph View */
            .slate-graph-view-container {
                display: flex;
                flex-direction: column;
                height: 100%;
                width: 100%;
                background: #090d16;
                color: #e2e8f0;
                border-radius: 8px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                overflow: hidden;
            }
            .slate-graph-toolbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 8px 12px;
                background: rgba(15, 23, 42, 0.85);
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                gap: 8px;
                flex-wrap: wrap;
            }
            .slate-graph-toolbar-controls {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            .slate-graph-canvas-wrap {
                flex: 1;
                position: relative;
                min-height: 520px;
                background: radial-gradient(circle at center, rgba(30, 41, 59, 0.4) 0%, rgba(10, 14, 22, 0.95) 100%);
                display: flex;
                align-items: center;
                justify-content: center;
            }
            #slate-knowledge-canvas {
                width: 100%;
                height: 100%;
                display: block;
                cursor: grab;
            }
            #slate-knowledge-canvas:active {
                cursor: grabbing;
            }
            .slate-graph-tooltip {
                position: absolute;
                pointer-events: none;
                background: rgba(15, 23, 42, 0.95);
                border: 1px solid rgba(56, 189, 248, 0.4);
                border-radius: 5px;
                padding: 6px 10px;
                font-size: 10px;
                color: #e2e8f0;
                box-shadow: 0 8px 24px rgba(0,0,0,0.6);
                z-index: 200;
                transform: translate(-50%, -120%);
                transition: opacity 0.1s ease;
                white-space: nowrap;
            }

            /* Link Menu / Dialog Modal */
            .slate-link-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0,0,0,0.7);
                backdrop-filter: blur(4px);
                z-index: 2147483010;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .slate-link-modal {
                background: #0f172a;
                border: 1px solid rgba(56, 189, 248, 0.35);
                border-radius: 8px;
                width: 460px;
                max-width: 92vw;
                box-shadow: 0 20px 50px rgba(0,0,0,0.6);
                overflow: hidden;
            }
            .slate-link-modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 10px 14px;
                background: rgba(255, 255, 255, 0.03);
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                font-weight: 700;
                color: #f1f5f9;
                font-size: 12px;
            }
            .slate-link-modal-body {
                padding: 12px 14px;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .slate-context-tab-bar {
                display: flex;
                gap: 3px;
                padding: 4px 0;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                margin-bottom: 6px;
                overflow-x: auto;
            }
            .slate-context-tab-btn {
                padding: 2px 7px;
                font-size: 9px;
                font-weight: 600;
                border-radius: 3px;
                background: transparent;
                border: 1px solid transparent;
                color: #94a3b8;
                cursor: pointer;
            }
            .slate-context-tab-btn:hover, .slate-context-tab-btn.is-active {
                background: rgba(56, 189, 248, 0.15);
                border-color: rgba(56, 189, 248, 0.35);
                color: #38bdf8;
            }

            @media(max-width:900px){
                .slate-notes-editor-toolbar { flex-wrap: wrap; }
                .slate-notes-editor-status { display: none; }
                .slate-notes-editor-spacer { display: none; }
            }
        `;
        doc.head.appendChild(style);
    }

    function injectPhase11Styles(doc) {
        if (doc.getElementById('slate-notes-phase11-styles')) return;
        const style = doc.createElement('style');
        style.id = 'slate-notes-phase11-styles';
        style.textContent = `
            :root {
                --sn-bg: #0b1118;
                --sn-surface: #111a24;
                --sn-surface-elevated: #172332;
                --sn-surface-hover: #1b2a3b;
                --sn-surface-selected: #20354a;
                --sn-border: rgba(148,163,184,.16);
                --sn-border-strong: rgba(125,211,252,.38);
                --sn-text: #e7eef7;
                --sn-text-secondary: #a8b7c8;
                --sn-text-muted: #718298;
                --sn-accent: #67d5ff;
                --sn-warning: #f4c66a;
                --sn-error: #f48b8b;
                --sn-success: #83d6a6;
                --sn-space-1: 4px; --sn-space-2: 8px; --sn-space-3: 12px;
                --sn-space-4: 16px; --sn-space-5: 20px; --sn-space-6: 24px;
                --sn-radius-sm: 5px; --sn-radius-md: 8px; --sn-radius-lg: 12px;
            }
            .slate-notes-navigator, .slate-notes-inspector { background: var(--sn-bg); color: var(--sn-text); }
            .slate-nav-header, .slate-inspector-header { background: var(--sn-surface); border-color: var(--sn-border); padding: var(--sn-space-4); }
            .slate-nav-title, .slate-inspector-title { color: var(--sn-text-secondary); letter-spacing: .1em; }
            .slate-nav-title svg, .slate-nav-title span.nav-icon { color: var(--sn-accent); }
            .slate-nav-new-btn { background: var(--sn-surface-selected); border: 1px solid var(--sn-border-strong); color: var(--sn-accent); box-shadow: none; border-radius: var(--sn-radius-sm); }
            .slate-nav-new-btn:hover { background: var(--sn-surface-hover); transform: none; }
            .slate-nav-search-input, .slate-inspector-input, .slate-inspector-textarea { background: var(--sn-surface); border-color: var(--sn-border); color: var(--sn-text); border-radius: var(--sn-radius-sm); }
            .slate-nav-search-input:focus, .slate-inspector-input:focus, .slate-inspector-textarea:focus { border-color: var(--sn-accent); box-shadow: 0 0 0 2px rgba(103,213,255,.12); }
            .slate-nav-section { border-color: var(--sn-border); }
            .slate-nav-section-header { padding: 8px 12px; color: var(--sn-text-muted); border-color: var(--sn-border); }
            .slate-nav-item { min-height: 32px; margin: 2px 8px; padding: 6px 8px; border-radius: var(--sn-radius-sm); border: 1px solid transparent; color: var(--sn-text-secondary); }
            .slate-nav-item:hover { background: var(--sn-surface-hover); color: var(--sn-text); border-color: var(--sn-border); }
            .slate-nav-item.active, .slate-nav-item.is-active, .slate-nav-item.selected { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); color: var(--sn-text); }
            .slate-nav-item .story-status-pill, .slate-nav-item .slate-nav-story-badge { border-radius: 999px; font-size: 9px; padding: 2px 6px; background: rgba(148,163,184,.12); color: var(--sn-text-muted); }
            .slate-inspector-section { border-color: var(--sn-border); }
            .slate-inspector-section-header { padding: 10px 14px; color: var(--sn-text-secondary); }
            .slate-inspector-section-header:hover { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-inspector-section-content { padding: 10px 14px 14px; background: rgba(17,26,36,.55); }
            .slate-inspector-label { color: var(--sn-text-muted); }
            .slate-inspector-readonly, .slate-inspector-badge { color: var(--sn-text-secondary); background: rgba(148,163,184,.08); border-color: var(--sn-border); }
            .slate-notes-editor-toolbar { background: rgba(17,26,36,.96); border-color: var(--sn-border); box-shadow: 0 10px 28px rgba(0,0,0,.28); }
            .slate-notes-editor-toolbar button, .slate-notes-editor-toolbar select, .slate-notes-editor-find button { border-color: var(--sn-border); background: rgba(148,163,184,.07); min-width: 28px; }
            .slate-notes-editor-toolbar button:hover, .slate-notes-editor-toolbar select:hover, .slate-notes-editor-find button:hover { background: var(--sn-surface-hover); border-color: var(--sn-border-strong); }
            .slate-notes-editor-toolbar button:focus-visible, .slate-notes-editor-toolbar select:focus-visible, .slate-nav-item:focus-visible, .slate-inspector-section-header:focus-visible, .slate-phase9-tab:focus-visible, .slate-phase9-search-card button:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 2px; }
            .slate-notes-editor-status { background: rgba(131,214,166,.1); border-color: rgba(131,214,166,.3); color: var(--sn-success); border-radius: 999px; padding: 3px 8px; }
            .slate-phase9-tabs { gap: 3px; padding: 6px 10px; background: var(--sn-surface); border-color: var(--sn-border); scrollbar-width: thin; }
            .slate-phase9-tab, .slate-phase9-tab-add, .slate-phase9-split-btn { min-height: 28px; padding: 5px 9px; border-color: var(--sn-border); background: transparent; color: var(--sn-text-secondary); border-radius: var(--sn-radius-sm); }
            .slate-phase9-tab:hover, .slate-phase9-tab-add:hover, .slate-phase9-split-btn:hover { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-phase9-tab.is-active { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); color: var(--sn-text); }
            .slate-phase9-tab-close { min-width: 18px; min-height: 18px; display: inline-flex; align-items: center; justify-content: center; border-radius: 4px; }
            .slate-phase9-tab-close:hover { background: rgba(244,139,139,.18); color: var(--sn-error); }
            .slate-phase9-split { gap: 1px; background: var(--sn-border); }
            .slate-phase9-split .slate-phase9-pane { border-radius: 0; box-shadow: none; }
            .slate-phase9-pane.is-active-pane { outline: 2px solid rgba(103,213,255,.55); outline-offset: -2px; }
            .slate-phase9-search-modal, .slate-context-modal-overlay { background: rgba(3,8,15,.78); backdrop-filter: blur(6px); }
            .slate-phase9-search-card, .slate-context-modal { background: var(--sn-surface); border-color: var(--sn-border-strong); border-radius: var(--sn-radius-lg); box-shadow: 0 24px 80px rgba(0,0,0,.55); }
            .slate-phase9-result { padding: 10px 6px; border-color: var(--sn-border); }
            .slate-phase9-result:hover { background: var(--sn-surface-hover); }
            .slate-phase9-result strong { color: var(--sn-text); }
            .slate-phase9-result p { color: var(--sn-text-secondary); }
            .slate-phase9-result button, .slate-history-actions button { background: transparent; border-color: var(--sn-border); color: var(--sn-accent); border-radius: var(--sn-radius-sm); padding: 5px 8px; }
            .slate-phase9-result button:hover, .slate-history-actions button:hover { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); }
            .slate-history-row { padding: 10px; border: 1px solid var(--sn-border); border-radius: var(--sn-radius-sm); background: rgba(17,26,36,.6); color: var(--sn-text-secondary); }
            .slate-history-row:hover { background: var(--sn-surface-hover); border-color: var(--sn-border-strong); }
            .slate-history-row strong { color: var(--sn-text); }
            .slate-history-row span { display: block; margin-top: 3px; color: var(--sn-text-muted); font-size: 10px; }
            .slate-history-actions { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
            .slate-context-modal-header { border-color: var(--sn-border); color: var(--sn-text); }
            .slate-context-modal-body { color: var(--sn-text-secondary); }

            /* Editorial workspace polish: presentation-only overrides. */
            #reading-article-canvas, .slate-phase9-pane {
                padding: 26px 28px !important;
                background: #101923 !important;
                color: var(--sn-text) !important;
                border: 1px solid rgba(148,163,184,.12) !important;
                border-radius: var(--sn-radius-md) !important;
                box-shadow: 0 18px 42px rgba(0,0,0,.22) !important;
                line-height: 1.78 !important;
            }
            #reading-article-canvas h1, .slate-phase9-pane h1 { margin: 0 0 22px !important; font-size: clamp(25px, 2.1vw, 34px) !important; line-height: 1.12 !important; letter-spacing: -.025em; color: #f5f9ff; }
            #reading-article-canvas h2, .slate-phase9-pane h2 { margin: 30px 0 11px !important; font-size: 20px !important; line-height: 1.25 !important; color: #dcecff; }
            #reading-article-canvas h3, .slate-phase9-pane h3 { margin: 22px 0 8px !important; font-size: 15px !important; line-height: 1.3 !important; color: #b9d7ef; }
            #reading-article-canvas p, .slate-phase9-pane p { margin: 0 0 16px !important; line-height: 1.78 !important; color: #d1dce8; }
            #reading-article-canvas hr, .slate-phase9-pane hr { margin: 22px 0 !important; border: 0 !important; border-top: 1px solid rgba(148,163,184,.16) !important; }
            #reading-article-canvas table, .slate-phase9-pane table { margin: 18px 0 22px !important; border: 1px solid rgba(148,163,184,.18) !important; border-radius: 6px; overflow: hidden; border-collapse: separate !important; border-spacing: 0 !important; font-size: 13px !important; }
            #reading-article-canvas th, #reading-article-canvas td, .slate-phase9-pane th, .slate-phase9-pane td { padding: 11px 13px !important; border: 0 !important; border-bottom: 1px solid rgba(148,163,184,.11) !important; text-align: left; }
            #reading-article-canvas th, .slate-phase9-pane th { background: rgba(103,213,255,.07) !important; color: #e6f4ff; font-weight: 700; }
            #reading-article-canvas tr:last-child td, .slate-phase9-pane tr:last-child td { border-bottom: 0 !important; }
            #reading-article-canvas tbody tr:hover td, .slate-phase9-pane tbody tr:hover td { background: rgba(103,213,255,.045); }
            #reading-article-canvas details, .slate-phase9-pane details { margin: 16px 0 !important; padding: 0 !important; border: 1px solid rgba(148,163,184,.14) !important; border-radius: 7px !important; background: rgba(17,26,36,.52) !important; overflow: hidden; }
            #reading-article-canvas details > summary, .slate-phase9-pane details > summary { padding: 11px 14px !important; color: #dcecff !important; background: rgba(148,163,184,.045); }
            #reading-article-canvas details > :not(summary), .slate-phase9-pane details > :not(summary) { margin-left: 14px; margin-right: 14px; }
            .slate-phase9-split { gap: 8px !important; background: transparent !important; }
            .slate-phase9-split .slate-phase9-pane { border-left: 1px solid rgba(148,163,184,.14) !important; }
            .slate-phase9-pane.is-active-pane { outline: 2px solid rgba(103,213,255,.42) !important; outline-offset: -2px !important; box-shadow: inset 0 0 0 1px rgba(103,213,255,.12), 0 18px 42px rgba(0,0,0,.26) !important; }
            .slate-phase9-tabs { min-height: 38px; height: 38px; padding: 5px 10px 5px 8px !important; background: #0d151f !important; position: sticky !important; top: 0 !important; z-index: 20 !important; box-sizing: border-box !important; }
            .slate-phase9-tabs { display: flex !important; align-items: center; justify-content: space-between; gap: 10px !important; }
            .slate-phase9-tab-list { display: flex; align-items: center; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: thin; }
            .slate-phase9-overflow-trigger { flex: 0 0 auto; width: 28px; height: 28px; border: 1px solid var(--sn-border); border-radius: 4px; background: rgba(3,8,15,.55); color: var(--sn-text-secondary); cursor: pointer; }
            .slate-phase9-overflow-trigger:hover { color: var(--sn-text); background: var(--sn-surface-hover); }
            .slate-phase9-overflow-menu { position: absolute; top: 34px; right: 8px; z-index: 40; min-width: 190px; max-width: 280px; max-height: 260px; overflow: auto; padding: 5px; border: 1px solid var(--sn-border-strong); border-radius: 6px; background: #0b131d; box-shadow: 0 18px 38px rgba(0,0,0,.38); }
            .slate-phase9-tab-list { position: relative; }
            .slate-phase9-overflow-item { display: flex; align-items: center; gap: 7px; width: 100%; padding: 7px 8px; border: 0; border-radius: 4px; background: transparent; color: var(--sn-text-secondary); text-align: left; font: inherit; font-size: 11px; cursor: pointer; }
            .slate-phase9-overflow-item:hover { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-nav-empty { padding: 8px 12px; color: var(--sn-text-muted); font-size: 10px; }
            .slate-nav-navigation-item .slate-nav-item-action-btn { opacity: .5; }
            .slate-nav-navigation-item:hover .slate-nav-item-action-btn { opacity: 1; }
            .slate-phase9-history-controls { display: inline-flex; gap: 2px; flex: 0 0 auto; margin-right: 2px; }
            .slate-phase9-history-btn { width: 24px; height: 28px; padding: 0; border: 1px solid var(--sn-border); border-radius: 4px; background: rgba(3,8,15,.55); color: var(--sn-text-secondary); cursor: pointer; }
            .slate-phase9-history-btn:hover:not(:disabled) { background: var(--sn-surface-hover); color: var(--sn-text); }
            .slate-phase9-history-btn:disabled { opacity: .35; cursor: default; }
            .slate-phase9-workspace-controls { display: flex; align-items: center; gap: 7px; flex: 0 0 auto; margin-left: auto; margin-right: 0; }
            .slate-phase9-breadcrumbs { display: inline-flex; align-items: center; gap: 4px; max-width: 280px; overflow: hidden; color: var(--sn-text-muted); font-size: 10px; white-space: nowrap; }
            .slate-phase9-breadcrumbs button { padding: 0; border: 0; background: transparent; color: var(--sn-text-muted); font: inherit; cursor: pointer; }
            .slate-phase9-breadcrumbs button:hover { color: var(--sn-accent); }
            .slate-phase9-breadcrumbs strong { overflow: hidden; text-overflow: ellipsis; color: var(--sn-text-secondary); font-weight: 600; }
            .slate-page-switcher-card { width: min(520px, 86vw); }
            .slate-page-switcher-list { display: flex; flex-direction: column; gap: 3px; margin-top: 9px; max-height: 52vh; overflow: auto; }
            .slate-page-switcher-row { display: grid; grid-template-columns: 18px 1fr auto; align-items: center; gap: 7px; width: 100%; padding: 9px 10px; border: 1px solid transparent; border-radius: 5px; background: transparent; color: var(--sn-text-secondary); text-align: left; cursor: pointer; }
            .slate-page-switcher-row:hover, .slate-page-switcher-row.is-selected { background: var(--sn-surface-selected); border-color: var(--sn-border-strong); color: var(--sn-text); }
            .slate-page-switcher-row small { color: var(--sn-text-muted); font-size: 9px; }
            .slate-notion-nav-view-toggle { display: inline-flex; gap: 3px; margin-bottom: 5px; }
            .slate-notion-nav-view-toggle button { border: 1px solid var(--sn-border); border-radius: 4px; background: transparent; color: var(--sn-text-muted); padding: 4px 7px; font: inherit; font-size: 9px; cursor: pointer; }
            .slate-notion-nav-view-toggle button.is-active { color: #f7d58a; border-color: rgba(245,158,11,.42); background: rgba(245,158,11,.1); }
            .slate-phase9-mode-control { display: inline-flex; align-items: center; width: 116px; height: 28px; padding: 2px; gap: 2px; border: 1px solid var(--sn-border); border-radius: var(--sn-radius-sm); background: rgba(3,8,15,.72); box-sizing: border-box; }
            .slate-phase9-mode-btn { flex: 1 1 0; min-width: 0; height: 24px; padding: 3px 9px; border: 1px solid transparent; border-radius: 4px; background: transparent; color: var(--sn-text-muted); font: inherit; font-size: 10px; line-height: 16px; cursor: pointer; white-space: nowrap; }
            .slate-phase9-mode-btn:hover { color: var(--sn-text); background: var(--sn-surface-hover); }
            .slate-phase9-mode-btn.is-selected { color: #f7d58a; background: rgba(245,158,11,.13); border-color: rgba(245,158,11,.42); }
            .slate-phase9-tab, .slate-phase9-tab-add, .slate-phase9-split-btn { min-height: 28px !important; height: 28px; padding: 4px 9px !important; font-size: 11px; line-height: 18px; box-sizing: border-box; }
            .slate-nav-section-header { padding: 10px 12px !important; letter-spacing: .06em; }
            .slate-nav-item { min-height: 36px !important; padding: 8px 9px !important; color: #aebdcd !important; }
            .slate-nav-item.active, .slate-nav-item.is-active, .slate-nav-item.selected { border-left: 3px solid var(--sn-accent) !important; border-top-color: transparent !important; border-bottom-color: transparent !important; border-right-color: transparent !important; }
            .slate-nav-item .story-status-pill, .slate-nav-item .slate-nav-story-badge { opacity: .72; }
            .slate-inspector-section { border-radius: var(--sn-radius-sm); margin: 6px 8px; overflow: hidden; background: rgba(17,26,36,.42); }
            .slate-inspector-section-header { min-height: 38px; padding: 10px 12px !important; }
            .slate-inspector-section-content { padding: 12px !important; }
            .slate-inspector-section button, .slate-inspector-section input, .slate-inspector-section select, .slate-inspector-section textarea { min-height: 30px; box-sizing: border-box; }
            /* Final UI finishing pass: preserve behavior while tightening visual hierarchy. */
            .slate-phase9-tabs { min-height: 36px !important; height: 36px !important; padding: 4px 10px !important; gap: 12px !important; }
            .slate-phase9-tab-list { gap: 6px !important; align-items: center !important; }
            .slate-phase9-history-controls { gap: 4px !important; margin-right: 3px !important; }
            .slate-phase9-history-btn, .slate-phase9-tab, .slate-phase9-tab-add, .slate-phase9-overflow-trigger { height: 28px !important; min-height: 28px !important; }
            .slate-phase9-workspace-controls { gap: 9px !important; padding-right: 2px; }
            .slate-phase9-breadcrumbs { margin-right: 3px; }
            .slate-nav-section { margin-bottom: 9px !important; }
            .slate-nav-section-header { min-height: 31px !important; padding: 8px 12px !important; color: #8fa1b5 !important; }
            .slate-nav-section-title { font-size: 10px !important; }
            .slate-nav-count-badge, .slate-nav-story-badge, .story-status-pill { opacity: .55 !important; font-size: 9px !important; }
            .slate-nav-item { min-height: 35px !important; padding: 8px 10px !important; border-left: 3px solid transparent !important; }
            .slate-nav-item:hover { background: rgba(148,163,184,.08) !important; color: #e8f0f8 !important; }
            .slate-nav-item.is-active-doc, .slate-nav-item.is-selected { border-left-color: rgba(245,158,11,.92) !important; background: rgba(245,158,11,.10) !important; color: #f7d58a !important; }
            .slate-nav-item-action-btn { opacity: 0 !important; transition: opacity .15s ease; }
            .slate-nav-item:hover .slate-nav-item-action-btn, .slate-nav-item:focus-within .slate-nav-item-action-btn { opacity: .9 !important; }
            .slate-phase9-split { gap: 12px !important; }
            .slate-phase9-split #reading-article-canvas, .slate-phase9-split .slate-phase9-pane { border: 1px solid rgba(148,163,184,.18) !important; }
            .slate-phase9-pane.is-active-pane, #reading-article-canvas.is-active-pane { outline: 1px solid rgba(245,158,11,.72) !important; outline-offset: -1px !important; box-shadow: inset 0 0 0 1px rgba(245,158,11,.16), 0 18px 42px rgba(0,0,0,.26) !important; }
            #reading-article-canvas:focus { outline: 1px solid rgba(245,158,11,.72) !important; outline-offset: -1px !important; box-shadow: inset 0 0 0 1px rgba(245,158,11,.16), 0 18px 42px rgba(0,0,0,.26) !important; }
            #reading-article-canvas:focus ~ .slate-phase9-pane.is-active-pane { outline: 1px solid rgba(148,163,184,.18) !important; box-shadow: none !important; }
            .slate-phase9-pane:focus { outline: 1px solid rgba(245,158,11,.72) !important; outline-offset: -1px !important; box-shadow: inset 0 0 0 1px rgba(245,158,11,.16), 0 18px 42px rgba(0,0,0,.26) !important; }
            .slate-phase9-pane:not(.is-active-pane), #reading-article-canvas:not(.is-active-pane) { border-color: rgba(148,163,184,.14) !important; }
            #right-sidebar { background: #0b131d !important; border-left: 1px solid rgba(148,163,184,.16) !important; box-shadow: -14px 0 32px rgba(0,0,0,.16) !important; }
            #right-sidebar #reader-controls-board { min-height: 100% !important; margin: 0 !important; border-radius: 0 !important; background: transparent !important; box-shadow: none !important; }
            #right-sidebar .slate-inspector-section { margin: 5px 10px !important; border-color: rgba(148,163,184,.12) !important; background: rgba(17,26,36,.32) !important; }
            #right-sidebar .slate-inspector-section-header { min-height: 36px !important; }
            #right-sidebar .slate-inspector-section-content { border-top: 1px solid rgba(148,163,184,.08); }
            .slate-inspector-section button:hover, .slate-phase9-tab-add:hover, .slate-phase9-history-btn:hover:not(:disabled) { border-color: rgba(245,158,11,.38) !important; }
            .slate-inspector-section button:disabled, .slate-phase9-tab:disabled, .slate-phase9-tab-add:disabled { opacity: .42 !important; cursor: default !important; }
            .slate-phase9-tab:focus-visible, .slate-phase9-history-btn:focus-visible, .slate-phase9-mode-btn:focus-visible, .slate-nav-item:focus-visible { outline: 2px solid rgba(245,158,11,.7) !important; outline-offset: 1px !important; }
            .slate-nav-empty, .slate-page-switcher-row small, .slate-inspector-label { color: #728296 !important; }
            /* Reference-driven Navigator finish: visual-only treatment for the existing DOM. */
            #left-sidebar {
                background: #09131d !important;
                border-right: 1px solid #1b2c3c !important;
            }
            .slate-notes-navigator {
                background: #09131d !important;
                color: #edf3f8 !important;
                gap: 0 !important;
            }
            .slate-nav-header {
                background: transparent !important;
                border: 0 !important;
                padding: 15px 12px 12px !important;
            }
            .slate-nav-title-row {
                min-height: 38px !important;
                margin-bottom: 12px !important;
                gap: 10px !important;
                align-items: center !important;
            }
            .slate-nav-title {
                color: #edf3f8 !important;
                font-size: 13px !important;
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
                border: 1px solid #2d4357 !important;
                border-radius: 8px !important;
                background: #101d2a !important;
                font-size: 14px !important;
            }
            #btn-toggle-story-workspace {
                border: 1px solid #263b4c !important;
                border-radius: 8px !important;
                background: #111d28 !important;
                color: #f0b834 !important;
                padding: 7px 9px !important;
                white-space: nowrap !important;
            }
            #btn-toggle-story-workspace:hover { background: #162636 !important; border-color: #6d4f14 !important; }
            #btn-slate-nav-new-note {
                min-height: 42px !important;
                border: 1px solid #9d7920 !important;
                border-radius: 9px !important;
                background: linear-gradient(180deg, #f0b834 0%, #b77c17 100%) !important;
                color: #111923 !important;
                font-size: 12px !important;
                font-weight: 800 !important;
                letter-spacing: .04em !important;
                box-shadow: 0 6px 18px rgba(240,184,52,.12) !important;
            }
            #btn-slate-nav-new-note:hover { filter: brightness(1.06); transform: none !important; }
            .slate-nav-search-bar {
                height: 38px !important;
                margin-top: 11px !important;
                border: 1px solid #23384a !important;
                border-radius: 9px !important;
                background: #0b1722 !important;
                box-sizing: border-box !important;
            }
            /* The source app's reading-progress fill inherits the header
               height in the embedded shell. Keep it as a slim progress rule
               instead of a full white strip across the Navigator. */
            #reading-progress-fill {
                height: 2px !important;
                min-height: 2px !important;
                max-height: 2px !important;
                background: #d9a441 !important;
            }

            /* Only the canonical Navigator surface belongs in the sidebar.
               Legacy cards are hidden at mount time; keep a CSS guard here so
               a stale host child cannot reappear as a blank white strip. */
            #left-sidebar > :not(.slate-notes-navigator):not(.slate-sidebar-toggle-btn):not(.cursor-col-resize) {
                display: none !important;
            }
            #right-sidebar {
                display: flex !important;
                flex-direction: column !important;
                padding: 0 !important;
                height: 100% !important;
                overflow: hidden !important;
            }
            #right-sidebar > :not(.slate-notes-inspector):not(.slate-sidebar-toggle-btn):not(.cursor-col-resize) {
                display: none !important;
            }
            #right-sidebar > .slate-notes-inspector {
                flex: 1 1 auto !important;
                min-height: 0 !important;
                height: 100% !important;
            }
            .slate-nav-search-input {
                color: #edf3f8 !important;
                font-size: 12px !important;
            }
            .slate-nav-search-input::placeholder { color: #627487 !important; }
            .slate-nav-tree {
                padding: 0 8px 12px !important;
                scrollbar-color: #2d4357 transparent !important;
                scrollbar-width: thin !important;
            }
            .slate-nav-section {
                margin: 0 0 10px !important;
                border: 1px solid #1c2e3e !important;
                border-radius: 10px !important;
                background: #0b1621 !important;
                overflow: hidden !important;
            }
            .slate-nav-section-header {
                min-height: 36px !important;
                padding: 0 10px !important;
                border-bottom: 1px solid #142332 !important;
                color: #8fa3b7 !important;
                letter-spacing: .08em !important;
                text-transform: uppercase !important;
            }
            .slate-nav-section-title { font-size: 10px !important; font-weight: 700 !important; }
            .slate-nav-count-badge {
                border: 1px solid #31485c !important;
                border-radius: 999px !important;
                background: transparent !important;
                color: #8fa3b7 !important;
                padding: 2px 6px !important;
                opacity: .8 !important;
            }
            .slate-nav-section-body { padding: 4px 5px 6px !important; }
            .slate-nav-section-body > * + * { border-top: 1px solid #142332 !important; }
            .slate-nav-item, .slate-nav-source-item, .slate-nav-navigation-item {
                min-height: 35px !important;
                margin: 0 !important;
                padding: 8px 7px !important;
                border: 0 !important;
                border-left: 3px solid transparent !important;
                border-radius: 6px !important;
                color: #b9c8d6 !important;
                font-size: 12px !important;
            }
            .slate-nav-item:hover, .slate-nav-source-item:hover, .slate-nav-navigation-item:hover {
                background: rgba(87,197,255,.07) !important;
                color: #edf3f8 !important;
            }
            .slate-nav-item.is-active-doc, .slate-nav-item.is-selected {
                border-left-color: #f0b834 !important;
                background: linear-gradient(90deg, rgba(240,184,52,.16), rgba(240,184,52,.04)) !important;
                color: #f7d58a !important;
            }
            .slate-nav-icon { width: 17px !important; text-align: center !important; opacity: .9; }
            .slate-nav-status-badge, .slate-nav-story-badge, .story-status-pill {
                border: 1px solid #31485c !important;
                border-radius: 999px !important;
                background: rgba(148,163,184,.08) !important;
                color: #8fa3b7 !important;
                font-size: 9px !important;
                letter-spacing: .04em !important;
                padding: 2px 6px !important;
                opacity: .9 !important;
            }
            .slate-nav-status-badge.status-connected, .slate-nav-status-badge.status-local { color: #37df90 !important; border-color: rgba(55,223,144,.35) !important; }
            .slate-nav-status-badge.status-degraded, .slate-nav-status-badge.status-expired { color: #ffbf3c !important; border-color: rgba(255,191,60,.35) !important; }
            .slate-nav-item-action-btn { opacity: 0 !important; transition: opacity .15s ease !important; }
            .slate-nav-item:hover .slate-nav-item-action-btn, .slate-nav-item:focus-within .slate-nav-item-action-btn, .slate-nav-navigation-item:hover .slate-nav-item-action-btn { opacity: .9 !important; }
            .slate-notion-nav-view-toggle { display: flex !important; gap: 6px !important; padding: 7px 5px 4px !important; margin: 0 !important; }
            .slate-notion-nav-view-toggle button {
                flex: 1 1 0 !important;
                min-height: 28px !important;
                border: 1px solid #23384a !important;
                border-radius: 7px !important;
                background: #0e1924 !important;
                color: #8fa3b7 !important;
                font-size: 10px !important;
                font-weight: 700 !important;
            }
            .slate-notion-nav-view-toggle button.is-active { border-color: #9d7920 !important; background: rgba(240,184,52,.13) !important; color: #f0b834 !important; }
            .slate-notion-nav-group-title { min-height: 34px !important; padding: 7px 7px !important; color: #8fa3b7 !important; }
            .slate-notion-nav-list { padding: 0 5px 5px !important; }
            .slate-notion-nav-item { min-height: 33px !important; border-radius: 6px !important; }
            .slate-notion-nav-search, .slate-notion-nav-search input, .slate-notion-search-input { border-radius: 8px !important; }
            .slate-nav-tag-pill { border-color: #263b4c !important; background: #101d2a !important; color: #8fa3b7 !important; }
            /* Keep the Notion list in the Navigator's single scroll flow. */
            .slate-notion-nav-body,
            .slate-notion-nav-group,
            .slate-notion-nav-list,
            .slate-notion-outline-list {
                max-height: none !important;
                height: auto !important;
                overflow: visible !important;
            }
            .slate-notion-nav-list { padding-left: 5px !important; }
            /* Final composition polish: presentation-only hierarchy and states. */
            .slate-notes-navigator { background: #08121c !important; }
            #right-sidebar { background: #080f17 !important; }
            main.slate-phase9-main { background: #0c151f !important; }
            main.slate-phase9-main > #reading-article-canvas,
            main.slate-phase9-main > .slate-phase9-pane {
                background: #111c27 !important;
                border-color: rgba(148,163,184,.12) !important;
            }
            .slate-phase9-tabs { gap: 14px !important; }
            /* Top chrome cleanup: the embedded Notes header is the compact
               workspace tier; the Phase 9 tab row remains tab-only. */
            #app-viewport > header { min-height: 34px !important; height: 34px !important; background: #0b121a !important; border-bottom-color: rgba(148,163,184,.14) !important; }
            #app-viewport > header > div { height: 34px !important; min-height: 34px !important; padding-left: 10px !important; padding-right: 10px !important; gap: 10px !important; }
            #app-viewport > header .text-xs.font-mono.font-bold { font-size: 10px !important; letter-spacing: .04em !important; opacity: .75 !important; text-transform: none !important; }
            #app-viewport > header #header-btn-slate, #app-viewport > header #header-btn-palette, #app-viewport > header #header-btn-import, #app-viewport > header #header-btn-toggle-right { height: 28px !important; min-height: 28px !important; padding-top: 0 !important; padding-bottom: 0 !important; border-radius: 5px !important; box-shadow: none !important; transform: none !important; }
            #app-viewport > header #header-btn-slate:hover, #app-viewport > header #header-btn-import:hover, #app-viewport > header #header-btn-toggle-right:hover { transform: none !important; }
            #app-viewport > header .slate-phase9-workspace-controls { display: flex !important; align-items: center !important; gap: 7px !important; flex: 0 0 auto !important; margin-left: auto !important; }
            #app-viewport > header .slate-phase9-breadcrumbs { display: none !important; }
            #app-viewport > header .slate-phase9-tab-add, #app-viewport > header .slate-phase9-mode-btn { height: 28px !important; min-height: 28px !important; padding: 0 9px !important; border-radius: 5px !important; font-size: 10px !important; }
            #app-viewport > header .slate-phase9-mode-control { display: inline-flex !important; align-items: center !important; gap: 2px !important; padding: 2px !important; border: 1px solid rgba(148,163,184,.14) !important; border-radius: 6px !important; background: rgba(15,23,42,.72) !important; }
            #app-viewport > header .slate-phase9-mode-btn { border: 0 !important; background: transparent !important; color: #8799ac !important; }
            #app-viewport > header .slate-phase9-mode-btn.is-selected { background: rgba(240,184,52,.14) !important; color: #f7d58a !important; box-shadow: inset 0 0 0 1px rgba(240,184,52,.38) !important; }
            .slate-phase9-tabs { justify-content: flex-start !important; min-height: 32px !important; height: 32px !important; padding: 3px 8px !important; gap: 6px !important; }
            .slate-phase9-tabs .slate-phase9-tab-list { display: flex !important; align-items: center !important; gap: 6px !important; min-width: 0 !important; flex: 1 1 auto !important; overflow-x: auto !important; }
            .slate-phase9-tabs .slate-phase9-tab { height: 26px !important; min-height: 26px !important; padding: 0 9px !important; }
            .slate-phase9-tabs .slate-phase9-workspace-controls { display: none !important; }
            @media (max-width: 900px) { #app-viewport > header .text-xs.font-mono.font-bold { display: none !important; } #app-viewport > header .slate-phase9-workspace-controls { gap: 4px !important; } #app-viewport > header .slate-phase9-tab-add { width: 28px !important; overflow: hidden !important; padding: 0 !important; font-size: 0 !important; } #app-viewport > header .slate-phase9-tab-add::before { content: '⌕'; font-size: 13px; } #app-viewport > header #header-btn-slate, #app-viewport > header #header-btn-import, #app-viewport > header #header-btn-palette { display: inline-flex !important; width: 28px !important; min-width: 28px !important; padding: 0 !important; justify-content: center !important; font-size: 0 !important; } #app-viewport > header #header-btn-slate span, #app-viewport > header #header-btn-palette span, #app-viewport > header #header-btn-palette kbd, #app-viewport > header #header-btn-import span { display: none !important; } }
            .slate-phase9-tab { padding-left: 12px !important; padding-right: 12px !important; background: rgba(17,29,42,.72) !important; border-color: rgba(148,163,184,.11) !important; color: #8799ac !important; }
            .slate-phase9-tab.is-active { background: rgba(240,184,52,.12) !important; border-color: rgba(240,184,52,.5) !important; color: #f7d58a !important; box-shadow: inset 0 -2px 0 rgba(240,184,52,.8) !important; }
            .slate-phase9-workspace-controls { gap: 12px !important; }
            .slate-phase9-breadcrumbs { color: #6f8295 !important; }
            .slate-phase9-tab-add { color: #9aabbc !important; background: rgba(17,29,42,.7) !important; border-color: rgba(148,163,184,.12) !important; }
            .slate-phase9-pane.is-active-pane, #reading-article-canvas.is-active-pane { box-shadow: inset 0 0 0 1px rgba(240,184,52,.12), 0 14px 34px rgba(0,0,0,.2) !important; }
            .slate-phase9-pane:not(.is-active-pane), #reading-article-canvas:not(.is-active-pane) { box-shadow: none !important; }
            .slate-phase9-empty-pane { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 8px !important; height: 100% !important; min-height: 180px !important; padding: 24px !important; box-sizing: border-box !important; color: #a0afbe !important; text-align: center !important; }
            .slate-phase9-empty-pane-icon { display: inline-flex !important; align-items: center !important; justify-content: center !important; width: 30px !important; height: 30px !important; border: 1px solid rgba(148,163,184,.18) !important; border-radius: 8px !important; color: #718397 !important; font-size: 14px !important; }
            .slate-phase9-empty-pane strong { color: #c5d1dc !important; font-size: 13px !important; font-weight: 600 !important; }
            .slate-phase9-empty-pane-help { max-width: 220px !important; color: #718397 !important; font-size: 10px !important; line-height: 1.5 !important; }
            #right-sidebar .slate-inspector-section { margin: 8px 10px !important; background: rgba(15,25,36,.4) !important; border-color: rgba(148,163,184,.1) !important; }
            #right-sidebar .slate-inspector-section + .slate-inspector-section { margin-top: 10px !important; }
            #right-sidebar .slate-inspector-section-header { min-height: 38px !important; letter-spacing: .06em !important; }
            #right-sidebar button, #right-sidebar input, #right-sidebar select, #right-sidebar textarea { min-height: 30px !important; }
            .slate-nav-tree, main.slate-phase9-main > #reading-article-canvas, main.slate-phase9-main > .slate-phase9-pane, #right-sidebar { scrollbar-width: thin !important; scrollbar-color: rgba(148,163,184,.28) transparent !important; }
            .slate-nav-tree::-webkit-scrollbar, main.slate-phase9-main > #reading-article-canvas::-webkit-scrollbar, main.slate-phase9-main > .slate-phase9-pane::-webkit-scrollbar, #right-sidebar::-webkit-scrollbar { width: 6px !important; height: 6px !important; }
            .slate-nav-tree::-webkit-scrollbar-thumb, main.slate-phase9-main > #reading-article-canvas::-webkit-scrollbar-thumb, main.slate-phase9-main > .slate-phase9-pane::-webkit-scrollbar-thumb, #right-sidebar::-webkit-scrollbar-thumb { background: rgba(148,163,184,.24) !important; border-radius: 999px !important; }
            .slate-nav-tree::-webkit-scrollbar-thumb:hover, main.slate-phase9-main > #reading-article-canvas::-webkit-scrollbar-thumb:hover, main.slate-phase9-main > .slate-phase9-pane::-webkit-scrollbar-thumb:hover, #right-sidebar::-webkit-scrollbar-thumb:hover { background: rgba(240,184,52,.42) !important; }
            @media (max-width: 1100px) { .slate-notes-editor-shell { left: 8px; right: 8px; } .slate-phase9-tab { max-width: 180px; overflow: hidden; text-overflow: ellipsis; } }
            @media (max-width: 760px) { .slate-phase9-split { grid-template-columns: minmax(0,1fr) !important; } .slate-phase9-pane { grid-column: 1 !important; } .slate-notes-editor-toolbar { overflow-x: auto; flex-wrap: nowrap; } }
            @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important; } }
        `;
        doc.head.appendChild(style);
    }

    function setupLayoutControls(doc) {
        if (doc.__slateNotesLayoutInitialized) return doc.__slateNotesLayout;
        injectLayoutStyles(doc);

        let leftWidth = parseInt(localStorage.getItem('slate_notes_nav_width_v1') || '256', 10) || 256;
        let rightWidth = parseInt(localStorage.getItem('slate_notes_inspector_width_v1') || '320', 10) || 320;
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
            floatLeft.innerHTML = '▶';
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
            floatRight.innerHTML = '◀';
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
                if (!leftCollapsed) {
                    leftEl.style.setProperty('--slate-left-width', `${Math.max(180, Math.min(420, leftWidth))}px`);
                }
            }
            updateFloatingButtons();
        }

        function toggleRightSidebar(forceState) {
            rightCollapsed = typeof forceState === 'boolean' ? forceState : !rightCollapsed;
            localStorage.setItem('slate_notes_inspector_collapsed_v1', String(rightCollapsed));
            const rightEl = getRightSidebar();
            if (rightEl) {
                rightEl.classList.toggle('slate-sidebar-collapsed', rightCollapsed);
                if (!rightCollapsed) {
                    rightEl.style.setProperty('--slate-right-width', `${Math.max(180, Math.min(420, rightWidth))}px`);
                }
            }
            updateFloatingButtons();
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

            if (leftSidebar && !leftSidebar.querySelector('.slate-left-collapse-btn')) {
                const btn = doc.createElement('button');
                btn.className = 'slate-sidebar-toggle-btn slate-left-collapse-btn';
                btn.title = 'Collapse Navigator';
                btn.innerHTML = '◀';
                btn.style.cssText = 'position:absolute;top:14px;right:14px;z-index:10;';
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleLeftSidebar();
                });
                leftSidebar.appendChild(btn);
            }

            if (rightSidebar && !rightSidebar.querySelector('.slate-right-collapse-btn')) {
                const btn = doc.createElement('button');
                btn.className = 'slate-sidebar-toggle-btn slate-right-collapse-btn';
                btn.title = 'Collapse Inspector';
                btn.innerHTML = '▶';
                btn.style.cssText = 'position:absolute;top:14px;left:14px;z-index:10;';
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleRightSidebar();
                });
                rightSidebar.appendChild(btn);
            }

            function setupResizeHandle(handle, sidebar, isLeft) {
                if (!handle || handle.dataset.slateResizeBound) return;
                handle.dataset.slateResizeBound = 'true';

                let startX = 0;
                let startW = 0;

                const onMouseMove = (e) => {
                    const delta = e.clientX - startX;
                    const newWidth = isLeft ? startW + delta : startW - delta;
                    const min = 180;
                    const max = 420;
                    const clamped = Math.max(min, Math.min(max, newWidth));
                    sidebar.style.setProperty(isLeft ? '--slate-left-width' : '--slate-right-width', `${clamped}px`);
                    if (isLeft) {
                        leftWidth = clamped;
                        localStorage.setItem('slate_notes_nav_width_v1', String(clamped));
                    } else {
                        rightWidth = clamped;
                        localStorage.setItem('slate_notes_inspector_width_v1', String(clamped));
                    }
                };

                const onMouseUp = () => {
                    doc.removeEventListener('mousemove', onMouseMove);
                    doc.removeEventListener('mouseup', onMouseUp);
                    doc.body.style.cursor = '';
                    doc.body.style.userSelect = '';
                };

                handle.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    startX = e.clientX;
                    startW = sidebar.getBoundingClientRect().width;
                    doc.body.style.cursor = 'col-resize';
                    doc.body.style.userSelect = 'none';
                    doc.addEventListener('mousemove', onMouseMove);
                    doc.addEventListener('mouseup', onMouseUp);
                });
            }

            if (leftSidebar) {
                const leftGrip = leftSidebar.querySelector('.cursor-col-resize');
                if (leftGrip) setupResizeHandle(leftGrip, leftSidebar, true);
            }
            if (rightSidebar) {
                const rightGrip = rightSidebar.querySelector('.cursor-col-resize');
                if (rightGrip) setupResizeHandle(rightGrip, rightSidebar, false);
            }

            // Apply initial widths and collapse states
            if (leftSidebar) {
                leftSidebar.classList.toggle('slate-sidebar-collapsed', leftCollapsed);
                leftSidebar.style.setProperty('--slate-left-width', `${Math.max(180, Math.min(420, leftWidth))}px`);
            }
            if (rightSidebar) {
                rightSidebar.classList.toggle('slate-sidebar-collapsed', rightCollapsed);
                rightSidebar.style.setProperty('--slate-right-width', `${Math.max(180, Math.min(420, rightWidth))}px`);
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
                if (!res.ok) throw new Error('Failed to read Google Doc.');
                const data = await res.json();
                return {
                    id: documentId,
                    title: data.document?.title || 'Google Doc',
                    content: `<h1>${escapeHtml(data.document?.title || 'Google Doc')}</h1><p>${escapeHtml(data.document?.bodyText || '')}</p>`,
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
            'section-workspaces': true,
            'section-tags': true,
            'ws-personal': true,
            'ws-notes': true,
            'ws-gaming': true,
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
    const STORY_WORKSPACE_NAME = 'Aurora Story Vault';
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

    function getInitialStorySeedNotes() {
        const now = new Date().toISOString();
        const storyId = 'local-note-story-aurora';
        const chap1Id = 'local-note-chap-1';
        const chap2Id = 'local-note-chap-2';
        const scene1Id = 'local-note-scene-1-1';
        const scene2Id = 'local-note-scene-1-2';
        const char1Id = 'local-note-char-vance';
        const char2Id = 'local-note-char-reyes';
        const loc1Id = 'local-note-loc-aurora-station';
        const loc2Id = 'local-note-loc-sensor-bay';
        const world1Id = 'local-note-world-fold-gate';
        const time1Id = 'local-note-time-first-signal';
        const theme1Id = 'local-note-theme-curiosity';

        return [
            {
                id: storyId,
                title: 'Aurora: Signal from Sector 4',
                source: 'local',
                workspace: STORY_WORKSPACE_NAME,
                folder: '',
                tags: ['#story', '#scifi', '#aurora'],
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
                content: '<h1>Aurora: Signal from Sector 4</h1><p><strong>Logline:</strong> When deep-space station Aurora intercepts an impossible quantum frequency from Sector 4, two researchers must decide whether the signal is an invitation to discovery or a cosmic tripwire.</p><p><strong>Core Conflict:</strong> Scientific breakthrough vs. existential security protocol.</p>'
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
                    summary: 'Lead Quantum Astrophysicist aboard Deep Station Aurora.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id, scene2Id]
                },
                content: '<h1>Dr. Elena Vance</h1><p><strong>Role:</strong> Lead Quantum Astrophysicist.</p><p><strong>Background:</strong> Pioneer of subspace harmonic theory. Recruited to Station Aurora to oversee deep-field gravitational mapping.</p><p><strong>Core Goal:</strong> Understand the origin and intelligence behind the Sector 4 quantum resonance.</p>'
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
                    summary: 'Tactical Commander responsible for Station Aurora perimeter defenses.'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id, scene2Id]
                },
                content: '<h1>Commander Marcus Reyes</h1><p><strong>Role:</strong> Tactical Commander.</p><p><strong>Background:</strong> Decorated fleet veteran of the Outer Rim pacification campaigns.</p><p><strong>Core Goal:</strong> Prevent station breach and ensure crew survival at all costs.</p>'
            },
            {
                id: loc1Id,
                title: 'Deep Station Aurora',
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
                content: '<h1>Deep Station Aurora</h1><p>A multi-tiered modular orbital platform maintaining deep-space sensor arrays along the boundary of the Veil Nebula.</p>'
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
                    parentLocation: 'Deep Station Aurora'
                },
                relationships: {
                    storyId: storyId,
                    sceneIds: [scene1Id]
                },
                content: '<h1>Subspace Sensor Bay 4</h1><p>Cryogenically cooled quantum interferometer laboratory located on the ventral spire of Station Aurora.</p>'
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
        if (!localNotes || localNotes.length === 0 || !localNotes.some(n => n.workspace === STORY_WORKSPACE_NAME)) {
            const seed = getInitialStorySeedNotes();
            localNotes = [...(localNotes || []), ...seed];
            saveStoredLocalNotes(localNotes);
        }

        let expandedNodes = getNavExpandedState();
        let activeDocId = null;
        let activeDocSource = 'local';
        let lastLocalDocId = null;
        let searchQuery = '';
        let selectedFilter = 'all'; // 'all', 'workspace:Aurora Story Vault', etc.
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
            error: ''
        });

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

        function renderNotionNavigatorMarkup() {
            const active = notionActiveIdentity();
            const pageMatches = notionNavState.pages.filter((page) => !notionNavState.query || page.title.toLowerCase().includes(notionNavState.query.toLowerCase()));
            const focusedPane = doc.__slateNotesPhase9?.getActivePane?.() === 'right' ? doc.getElementById('slate-phase9-right-pane') : doc.getElementById('reading-article-canvas');
            const outlineRows = [...(focusedPane?.querySelectorAll('h1,h2,h3') || [])].map((heading, index) => `<button type="button" class="slate-notion-nav-item slate-notion-outline-item" data-notion-outline-index="${index}"><span class="slate-nav-icon">${heading.tagName === 'H1' ? '◆' : heading.tagName === 'H2' ? '◇' : '·'}</span><span class="truncate">${escapeHtml(heading.textContent.trim())}</span></button>`).join('');
            const pageRows = pageMatches.map((page) => `
                <button type="button" class="slate-notion-nav-item ${active.source === 'notion' && active.id === page.id ? 'is-active-doc' : ''}" data-notion-nav-page="${escapeHtml(page.id)}" title="${escapeHtml(page.title)}">
                    <span class="slate-nav-icon">📄</span><span class="truncate">${escapeHtml(page.title)}</span>
                </button>`).join('');
            const databaseRows = notionNavState.databases.map((database) => `
                <button type="button" class="slate-notion-nav-item" data-notion-nav-database="${escapeHtml(database.id)}" title="${escapeHtml(database.title)}">
                    <span class="slate-nav-icon">🗃️</span><span class="truncate">${escapeHtml(database.title)}</span>
                </button>`).join('');
            return `
                <div class="slate-notion-nav-panel ${notionNavState.expanded ? 'is-expanded' : ''}">
                    <div class="slate-notion-nav-source-row" data-notion-nav-toggle>
                        <span class="slate-nav-chevron">${notionNavState.expanded ? '▼' : '▶'}</span><span class="slate-nav-icon">📓</span><span class="truncate">Notion Workspace</span>
                        <span class="slate-nav-status-badge ${sourceStatuses.notion.class}">${sourceStatuses.notion.status}</span>
                        <button type="button" class="slate-notion-refresh-btn" data-notion-nav-refresh title="Refresh Notion">↻</button>
                    </div>
                    ${notionNavState.expanded ? `<div class="slate-notion-nav-body">
                        <div class="slate-notion-nav-view-toggle"><button type="button" data-notion-nav-view="pages" class="${notionNavState.viewMode === 'pages' ? 'is-active' : ''}">PAGES</button><button type="button" data-notion-nav-view="outline" class="${notionNavState.viewMode === 'outline' ? 'is-active' : ''}">OUTLINE</button></div>
                        <div class="slate-notion-search-row"><input type="search" data-notion-nav-search placeholder="Search Notion..." value="${escapeHtml(notionNavState.query)}" /><button type="button" data-notion-nav-refresh title="Refresh">↻</button></div>
                        <div class="slate-notion-outline-list" style="${notionNavState.viewMode === 'outline' ? '' : 'display:none'}">${outlineRows || '<div class="slate-notion-nav-empty">No headings in this document</div>'}</div>
                        ${notionNavState.viewMode === 'pages' ? `<div class="slate-notion-nav-group ${notionNavState.pagesExpanded ? 'is-expanded' : ''}"><button type="button" class="slate-notion-nav-group-title" data-notion-pages-toggle><span>${notionNavState.pagesExpanded ? '▼' : '▶'}</span><span>PAGES</span><span class="slate-nav-count-badge">${pageMatches.length}</span></button>${notionNavState.pagesExpanded ? `<div class="slate-notion-nav-list">${notionNavState.loading ? '<div class="slate-notion-nav-empty">Loading pages…</div>' : pageRows || '<div class="slate-notion-nav-empty">No pages found</div>'}${notionNavState.pagesHasMore ? '<button type="button" class="slate-notion-load-more" data-notion-nav-more>LOAD MORE</button>' : ''}</div>` : ''}</div>` : ''}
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
                    <div class="slate-nav-title" id="slate-nav-main-title">
                        <span class="nav-icon">📖</span>
                        <span id="nav-workspace-heading">Slate Navigator</span>
                    </div>
                    <button type="button" class="slate-export-btn" id="btn-toggle-story-workspace" style="font-size:9px;padding:2px 6px;">
                        <span>🚀 Story Vault</span>
                    </button>
                </div>
                
                <!-- Story Views Bar -->
                <div class="slate-story-view-bar" id="slate-story-view-bar" style="display:none;">
                    <button type="button" class="slate-story-view-btn" data-story-view="dashboard">📊 Dashboard</button>
                    <button type="button" class="slate-story-view-btn" data-story-view="bible">📚 Bible</button>
                    <button type="button" class="slate-story-view-btn" data-story-view="timeline">⏱️ Timeline</button>
                    <button type="button" class="slate-story-view-btn" data-story-view="characters">👥 Cast</button>
                    <button type="button" class="slate-story-view-btn" data-story-view="locations">🗺️ Places</button>
                </div>

                <div style="display: flex; gap: 4px;">
                    <button type="button" class="slate-nav-new-btn" id="btn-slate-nav-new-note" style="flex:1;" title="Create a new note">
                        <span>+</span>
                        <span id="lbl-new-note-btn">NEW NOTE</span>
                    </button>
                    <button type="button" class="slate-nav-new-btn" id="btn-story-item-dropdown" style="display:none;width:auto;padding:6px 8px;" title="Story Item Types">
                        <span>▾</span>
                    </button>
                </div>

                <div class="slate-nav-search-bar">
                    <span class="slate-nav-search-icon">🔍</span>
                    <input type="text" class="slate-nav-search-input" id="slate-nav-search-input" placeholder="Search notes, tags, workspaces..." value="${escapeHtml(searchQuery)}" />
                    <button type="button" class="slate-nav-search-clear" id="btn-slate-nav-search-clear" style="display: ${searchQuery ? 'block' : 'none'};">✕</button>
                </div>
            </div>
            <div class="slate-nav-tree" id="slate-nav-tree-body"></div>
        `;

        const searchInput = navContainer.querySelector('#slate-nav-search-input');
        const searchClear = navContainer.querySelector('#btn-slate-nav-search-clear');
        const newNoteBtn = navContainer.querySelector('#btn-slate-nav-new-note');
        const storyDropdownBtn = navContainer.querySelector('#btn-story-item-dropdown');
        const storyViewBar = navContainer.querySelector('#slate-story-view-bar');
        const toggleStoryWsBtn = navContainer.querySelector('#btn-toggle-story-workspace');
        const treeBody = navContainer.querySelector('#slate-nav-tree-body');

        toggleStoryWsBtn.addEventListener('click', () => {
            if (selectedFilter === 'workspace:Aurora Story Vault') {
                selectedFilter = 'all';
                activeStoryView = null;
            } else {
                selectedFilter = 'workspace:Aurora Story Vault';
            }
            renderTree();
        });

        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim().toLowerCase();
            searchClear.style.display = searchQuery ? 'block' : 'none';
            renderTree();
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

        storyDropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            showStoryCreateMenu(storyDropdownBtn);
        });

        storyViewBar.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-story-view]');
            if (btn) {
                const view = btn.dataset.storyView;
                openStoryCanvasView(view);
            }
        });

        function isStoryVaultActive() {
            if (selectedFilter === 'workspace:Aurora Story Vault') return true;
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
                <div style="font-weight:700;color:#fbbf24;font-size:10px;padding:4px 8px;border-bottom:1px solid rgba(255,255,255,0.08);">+ CREATE STORY ITEM</div>
                <div class="slate-nav-menu-item" data-create-type="story"><span>📖</span> New Story</div>
                <div class="slate-nav-menu-item" data-create-type="chapter"><span>📑</span> New Chapter</div>
                <div class="slate-nav-menu-item" data-create-type="scene"><span>🎬</span> New Scene</div>
                <div class="slate-nav-menu-item" data-create-type="character"><span>👤</span> New Character</div>
                <div class="slate-nav-menu-item" data-create-type="location"><span>📍</span> New Location</div>
                <div class="slate-nav-menu-item" data-create-type="worldbuilding"><span>🌐</span> New Worldbuilding</div>
                <div class="slate-nav-menu-item" data-create-type="timeline-event"><span>⏳</span> New Timeline Event</div>
                <div class="slate-nav-menu-item" data-create-type="theme"><span>💡</span> New Theme</div>
                <div class="slate-nav-menu-item" data-create-type="research"><span>🔬</span> New Research Note</div>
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
                    formatSafetyWarning = 'Plain text sync · Rich formatting preservation not guaranteed';
                } catch (e) {
                    console.error('Failed to read Google Doc:', e);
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
            const content = surface?.innerHTML || currentData.content || '';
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
                            <span style="font-size:16px;">⚠️</span>
                            <span style="font-weight:800;color:#f87171;font-size:13px;letter-spacing:0.4px;">CONFLICT DETECTED — REMOTE DOCUMENT CHANGED</span>
                        </div>
                        <button type="button" class="slate-sidebar-toggle-btn" id="btn-conflict-cancel" style="background:transparent;border:none;color:#94a3b8;cursor:pointer;font-size:14px;">✕</button>
                    </div>
                    <div class="slate-conflict-body">
                        <p style="margin-bottom:8px;color:#e2e8f0;">
                            The external document <strong>${escapeHtml(conflictInfo.externalId)}</strong> was modified outside of Slate Notes since it was opened.
                        </p>
                        
                        <div style="display:flex;gap:8px;margin-bottom:12px;">
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-compare" style="background:rgba(56,189,248,0.2);border-color:rgba(56,189,248,0.4);color:#38bdf8;">
                                🔍 Compare Diff
                            </button>
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-keep-local" style="background:rgba(245,158,11,0.2);border-color:rgba(245,158,11,0.4);color:#fbbf24;">
                                💾 Keep Local
                            </button>
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-keep-remote" style="background:rgba(148,163,184,0.2);border-color:rgba(148,163,184,0.4);color:#cbd5e1;">
                                🔄 Reload Remote
                            </button>
                            <button type="button" class="slate-proposal-btn" id="btn-conflict-save-copy" style="background:rgba(34,197,94,0.2);border-color:rgba(34,197,94,0.4);color:#4ade80;">
                                📋 Save as Copy
                            </button>
                        </div>

                        <div id="slate-conflict-diff-panel" style="display:none;">
                            <div style="font-weight:700;font-size:10px;color:#94a3b8;margin-bottom:4px;text-transform:uppercase;">Diff Preview (- Remote / + Local)</div>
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

            storyViewBar.querySelectorAll('.slate-story-view-btn').forEach(btn => {
                btn.classList.toggle('is-active', btn.dataset.storyView === viewType);
            });

            let canvas = doc.getElementById('reading-article-canvas');
            if (!canvas) {
                const main = doc.querySelector('main');
                if (main) {
                    canvas = doc.createElement('article');
                    canvas.id = 'reading-article-canvas';
                    canvas.className = 'w-full max-w-[760px] print-container transition-all duration-300 bg-[#0d1117] text-[#e2e8f0] shadow-2xl rounded-lg overflow-hidden border border-white/10';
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
                            <div class="slate-story-canvas-title"><span>📊</span> Aurora Story Vault Dashboard</div>
                            <button type="button" class="slate-proposal-btn" id="btn-dash-create-scene">+ New Scene</button>
                        </div>

                        <div class="slate-story-stat-grid">
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:#38bdf8;">${chapters.length}</div>
                                <div class="slate-story-stat-label">Chapters</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:#4ade80;">${scenes.length}</div>
                                <div class="slate-story-stat-label">Scenes</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:#f472b6;">${characters.length}</div>
                                <div class="slate-story-stat-label">Characters</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:#fbbf24;">${locations.length}</div>
                                <div class="slate-story-stat-label">Locations</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:#fb923c;">${timelineEvents.length}</div>
                                <div class="slate-story-stat-label">Timeline Events</div>
                            </div>
                            <div class="slate-story-stat-card">
                                <div class="slate-story-stat-val" style="color:#a78bfa;">${worldbuilding.length + themes.length}</div>
                                <div class="slate-story-stat-label">Lore &amp; Themes</div>
                            </div>
                        </div>

                        ${unlinkedScenes.length > 0 ? `
                            <div style="background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.3);border-radius:6px;padding:12px;margin-bottom:20px;">
                                <div style="font-weight:700;color:#fbbf24;font-size:12px;margin-bottom:6px;">⚠️ Unlinked Scenes (${unlinkedScenes.length})</div>
                                <div style="font-size:11px;color:#fde68a;">The following scenes have no parent chapter assigned:</div>
                                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                                    ${unlinkedScenes.map(s => `
                                        <button type="button" class="slate-story-view-btn" data-open-doc="${s.id}">🎬 ${escapeHtml(s.title)}</button>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        <div style="font-weight:700;color:#cbd5e1;font-size:13px;margin-bottom:10px;">Recently Edited Story Notes</div>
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
                            <div class="slate-story-canvas-title"><span>📚</span> Story Bible: Aurora Vault</div>
                        </div>

                        <!-- Story Overview -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:800;color:#fbbf24;font-size:14px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;">1. Core Premise &amp; Overview</div>
                            ${storyNotes.filter(n => n.type === 'story').map(s => `
                                <div class="slate-story-card" data-open-doc="${s.id}" style="margin-bottom:8px;">
                                    <div class="slate-story-card-title">${escapeHtml(s.title)}</div>
                                    <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${s.content.replace(/<[^>]*>?/gm, '').slice(0, 200)}...</div>
                                </div>
                            `).join('')}
                        </div>

                        <!-- Cast of Characters -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:800;color:#f472b6;font-size:14px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;">2. Cast of Characters (${characters.length})</div>
                            <div class="slate-story-index-grid">
                                ${characters.map(c => `
                                    <div class="slate-story-card" data-open-doc="${c.id}">
                                        <div style="display:flex;align-items:center;justify-content:space-between;">
                                            <span style="font-size:10px;font-weight:700;color:#f472b6;">${escapeHtml(c.storyMetadata?.role || 'Character')}</span>
                                            <span style="font-size:9px;color:#94a3b8;">${(c.relationships?.sceneIds || []).length} scenes</span>
                                        </div>
                                        <div class="slate-story-card-title">${escapeHtml(c.title)}</div>
                                        <div class="slate-story-card-meta">${escapeHtml(c.storyMetadata?.summary || 'No summary')}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- Locations -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:800;color:#fbbf24;font-size:14px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;">3. Key Locations (${locations.length})</div>
                            <div class="slate-story-index-grid">
                                ${locations.map(l => `
                                    <div class="slate-story-card" data-open-doc="${l.id}">
                                        <div style="font-size:10px;font-weight:700;color:#fbbf24;">${escapeHtml(l.storyMetadata?.locationType || 'Location')}</div>
                                        <div class="slate-story-card-title">${escapeHtml(l.title)}</div>
                                        <div class="slate-story-card-meta">Parent: ${escapeHtml(l.storyMetadata?.parentLocation || 'Root')}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- World Rules -->
                        <div style="margin-bottom:24px;">
                            <div style="font-weight:800;color:#a78bfa;font-size:14px;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;">4. World Rules &amp; Lore (${worldbuilding.length})</div>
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
                            <div class="slate-story-canvas-title"><span>⏱️</span> Chronological Story Timeline</div>
                            <button type="button" class="slate-proposal-btn" id="btn-create-timeline-event">+ Add Event</button>
                        </div>
                        <div class="slate-story-timeline-track">
                            ${timelineEvents.map((t, idx) => `
                                <div class="slate-story-timeline-item" data-open-doc="${t.id}">
                                    <div class="slate-story-timeline-date">${escapeHtml(t.storyMetadata?.timelineDate || `Order #${idx+1}`)}</div>
                                    <div style="font-weight:700;font-size:13px;color:#f1f5f9;margin-bottom:4px;">${escapeHtml(t.title)}</div>
                                    <div style="font-size:11px;color:#94a3b8;">${escapeHtml(t.storyMetadata?.summary || t.content.replace(/<[^>]*>?/gm, '').slice(0, 140))}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else if (viewType === 'characters') {
                canvas.innerHTML = `
                    <div class="slate-story-canvas-view">
                        <div class="slate-story-canvas-header">
                            <div class="slate-story-canvas-title"><span>👥</span> Character Index</div>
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
                                    <div style="font-size:11px;color:#f472b6;font-weight:600;">${escapeHtml(c.storyMetadata?.role || 'Role')}</div>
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
                            <div class="slate-story-canvas-title"><span>🗺️</span> Location Index</div>
                            <button type="button" class="slate-proposal-btn" id="btn-create-loc-item">+ Add Location</button>
                        </div>
                        <div class="slate-story-index-grid">
                            ${locations.map(l => `
                                <div class="slate-story-card" data-open-doc="${l.id}">
                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                        <span class="slate-nav-story-badge story-type-location">LOCATION</span>
                                        <span style="font-size:9px;color:#94a3b8;">${escapeHtml(l.storyMetadata?.locationType || 'Station')}</span>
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

        function renderConnectedSourcesMarkup() {
            return `
                <div class="slate-nav-section ${expandedNodes['section-sources'] === false ? 'is-collapsed' : ''}" data-section-id="section-sources">
                    <div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Connected Sources</span></div></div>
                    <div class="slate-nav-section-body">
                        <div class="slate-nav-source-item" data-source="slate"><span class="slate-nav-icon">💾</span><span>Slate Local DB</span><span class="slate-nav-status-badge ${sourceStatuses.slate.class}">${sourceStatuses.slate.status}</span></div>
                        <div class="slate-nav-source-item" data-source="obsidian"><span class="slate-nav-icon">🔮</span><span>Obsidian Vault</span><span class="slate-nav-status-badge ${sourceStatuses.obsidian.class}">${sourceStatuses.obsidian.status}</span></div>
                        <div class="slate-nav-source-item" data-source="google"><span class="slate-nav-icon">📁</span><span>Google Drive</span><span class="slate-nav-status-badge ${sourceStatuses.google.class}">${sourceStatuses.google.status}</span></div>
                        ${renderNotionNavigatorMarkup()}
                    </div>
                </div>`;
        }

        function renderStoryNoteItem(note) {
            const isStoryItem = note.workspace === STORY_WORKSPACE_NAME || (note.type && note.type !== 'general-note');
            const typeIcon = {
                story: '📖',
                chapter: '📑',
                scene: '🎬',
                character: '👤',
                location: '📍',
                worldbuilding: '🌐',
                'timeline-event': '⏳',
                theme: '💡',
                research: '🔬',
                'general-note': '📝'
            }[note.type || 'general-note'] || '📝';

            const status = note.storyMetadata?.status;
            const statusPill = status ? `<span class="story-status-pill status-${status.toLowerCase()}">${escapeHtml(status)}</span>` : '';
            const typeBadge = note.type && note.type !== 'general-note' ? `<span class="slate-nav-story-badge type-${note.type}">${note.type}</span>` : '';

            return `
                <div class="slate-nav-item ${note.id === activeDocId ? 'is-active-doc' : ''}" data-id="${note.id}" data-is-local="true" title="${escapeHtml(note.title)}">
                    <span class="slate-nav-icon">${typeIcon}</span>
                    <span class="truncate" style="flex:1;">${escapeHtml(note.title)}</span>
                    ${typeBadge}
                    ${statusPill}
                    <button type="button" class="slate-nav-item-action-btn" data-action="delete-note" data-id="${note.id}" title="Delete Note">✕</button>
                </div>
            `;
        }

        function renderTree() {
            const storyMode = isStoryVaultActive();
            storyViewBar.style.display = storyMode ? 'flex' : 'none';
            storyDropdownBtn.style.display = storyMode ? 'flex' : 'none';
            toggleStoryWsBtn.style.background = storyMode ? 'rgba(245,158,11,0.25)' : 'rgba(255,255,255,0.06)';
            toggleStoryWsBtn.style.borderColor = storyMode ? 'rgba(245,158,11,0.6)' : 'rgba(255,255,255,0.15)';
            navContainer.querySelector('#nav-workspace-heading').textContent = storyMode ? 'Story Navigator' : 'Slate Navigator';
            navContainer.querySelector('#lbl-new-note-btn').textContent = storyMode ? 'NEW STORY ITEM' : 'NEW NOTE';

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
                    ${renderConnectedSourcesMarkup()}
                    <div class="slate-nav-section story-vault-section-label"><div class="slate-nav-section-header"><div class="slate-nav-section-title"><span>🚀 Story Vault</span></div></div></div>
                    <div style="padding: 4px 8px 8px 8px; border-bottom: 1px solid rgba(255,255,255,0.06); margin-bottom: 6px;">
                        <button type="button" class="slate-story-view-btn" id="btn-exit-story-vault" style="width:100%;justify-content:center;">
                            <span>⬅ Back to All Workspaces</span>
                        </button>
                    </div>

                    <!-- 1. Story Overview -->
                    <div class="slate-nav-section ${expandedNodes['sec-story'] === false ? 'is-collapsed' : ''}" data-section-id="sec-story">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>📖 Story Overview</span>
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
                                <span>📑 Chapters</span>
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
                                <span>🎬 Scenes</span>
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
                                <span>👤 Characters</span>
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
                                <span>📍 Locations</span>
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
                                <span>🌐 Worldbuilding</span>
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
                                <span>⏳ Timeline Events</span>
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
                                <span>💡 Themes &amp; Research</span>
                            </div>
                            <span class="slate-nav-count-badge">${themes.length + research.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${themes.map(renderStoryNoteItem).join('')}
                            ${research.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>
                `;

                const exitBtn = treeBody.querySelector('#btn-exit-story-vault');
                if (exitBtn) {
                    exitBtn.addEventListener('click', () => {
                        selectedFilter = 'all';
                        renderTree();
                    });
                }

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
                        return `<div class="slate-nav-item slate-nav-navigation-item" data-navigation-identity="${escapeHtml(identity)}" title="${escapeHtml(title)}"><span class="slate-nav-icon">${(navSnapshot.pinned || []).includes(identity) ? '★' : '↗'}</span><span class="truncate" style="flex:1;">${escapeHtml(title)}</span><button type="button" class="slate-nav-item-action-btn" data-navigation-other="${escapeHtml(identity)}" title="Open in Other Pane">⇄</button></div>`;
                    }).filter(Boolean).slice(0, 8).join('');
                    return rows || `<div class="slate-nav-empty">${escapeHtml(emptyLabel)}</div>`;
                };
                const navigationSections = `<div class="slate-nav-section slate-nav-navigation-section" data-section-id="section-recent"><div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Recent</span></div><span class="slate-nav-count-badge">${Math.min((navSnapshot.recent || []).length, 8)}</span></div><div class="slate-nav-section-body">${renderNavigationRows(navSnapshot.recent, 'No recently opened pages')}</div></div><div class="slate-nav-section slate-nav-navigation-section" data-section-id="section-pinned"><div class="slate-nav-section-header"><div class="slate-nav-section-title"><span class="slate-nav-chevron">▼</span><span>Pinned</span></div><span class="slate-nav-count-badge">${(navSnapshot.pinned || []).length}</span></div><div class="slate-nav-section-body">${renderNavigationRows(navSnapshot.pinned, 'No pinned pages')}</div></div>`;

                treeBody.innerHTML = `
                    ${renderConnectedSourcesMarkup()}
                    ${navigationSections}

                    <!-- Workspaces -->
                    <div class="slate-nav-section ${expandedNodes['section-workspaces'] === false ? 'is-collapsed' : ''}" data-section-id="section-workspaces">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Workspaces</span>
                            </div>
                            <span class="slate-nav-count-badge">${workspaces.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${workspaces.map(ws => {
                                const wsNotes = activeNotes.filter(n => (n.workspace || 'Personal') === ws);
                                const isStory = ws === STORY_WORKSPACE_NAME;
                                return `
                                    <div class="slate-nav-item ${selectedFilter === `workspace:${ws}` ? 'is-active-doc' : ''}" data-filter="workspace:${ws}">
                                        <span class="slate-nav-icon">${isStory ? '🚀' : '📁'}</span>
                                        <span class="truncate" style="flex:1;">${escapeHtml(ws)}</span>
                                        <span class="slate-nav-count-badge">${wsNotes.length}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <!-- Notes List -->
                    <div class="slate-nav-section ${expandedNodes['section-nav'] === false ? 'is-collapsed' : ''}" data-section-id="section-nav">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>All Notes</span>
                            </div>
                            <span class="slate-nav-count-badge">${activeNotes.length}</span>
                        </div>
                        <div class="slate-nav-section-body">
                            ${activeNotes.map(renderStoryNoteItem).join('')}
                        </div>
                    </div>

                    <!-- Tags -->
                    <div class="slate-nav-section ${expandedNodes['section-tags'] === false ? 'is-collapsed' : ''}" data-section-id="section-tags">
                        <div class="slate-nav-section-header">
                            <div class="slate-nav-section-title">
                                <span class="slate-nav-chevron">▼</span>
                                <span>Tags</span>
                            </div>
                            <span class="slate-nav-count-badge">${tags.length}</span>
                        </div>
                        <div class="slate-nav-section-body" style="display:flex;flex-wrap:wrap;gap:4px;padding:4px 8px;">
                            ${tags.map(t => `
                                <span class="slate-nav-tag-pill" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>
                            `).join('')}
                        </div>
                    </div>
                `;
            }

            treeBody.querySelectorAll('.slate-nav-section-header').forEach(header => {
                header.addEventListener('click', () => {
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
                    if (event.target.closest('[data-notion-nav-refresh]')) return;
                    notionNavState.expanded = !notionNavState.expanded;
                    renderSourceRows();
                    if (notionNavState.expanded && !notionNavState.pages.length && !notionNavState.loading) {
                        loadNotionNavigator();
                        loadNotionDatabases();
                    }
                });
                notionPanel.querySelectorAll('[data-notion-nav-refresh]').forEach((button) => button.addEventListener('click', (event) => {
                    event.stopPropagation();
                    notionNavState.expanded = true;
                    Promise.all([checkSourceHealth(), loadNotionNavigator({ refresh: true }), loadNotionDatabases()]);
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
                notionPanel.querySelectorAll('[data-notion-nav-view]').forEach((button) => button.addEventListener('click', () => { notionNavState.viewMode = button.dataset.notionNavView === 'outline' ? 'outline' : 'pages'; renderSourceRows(); }));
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
                notionPanel.querySelectorAll('[data-notion-nav-database]').forEach((button) => button.addEventListener('click', async () => {
                    const database = notionNavState.databases.find((item) => item.id === button.dataset.notionNavDatabase);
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
                }));
            }

            updateActiveItemHighlight();
        }

        function renderStoryNoteItem(n) {
            const isLocal = n.source === 'local' || !n.source;
            const isStory = n.workspace === STORY_WORKSPACE_NAME || (n.type && n.type !== 'general-note');
            const typeBadge = isStory && n.type ? `<span class="slate-nav-story-badge story-type-${n.type}">${n.type}</span>` : '';
            const statusBadge = isStory && n.status ? `<span class="story-status-pill status-${n.status.toLowerCase()}">${n.status}</span>` : '';

            return `
                <div class="slate-nav-item note-item ${n.id === activeDocId ? 'is-active-doc is-selected' : ''}" data-id="${n.id}" data-is-local="${isLocal}">
                    <span class="slate-nav-icon">${n.pinned ? '📌' : (n.favorite ? '⭐' : '📄')}</span>
                    ${typeBadge}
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
                <div class="slate-nav-menu-item" data-menu="open"><span>📖</span> Open Note</div>
                <div class="slate-nav-menu-item" data-menu="edit"><span>✏️</span> Edit Note</div>
                <div class="slate-nav-menu-divider"></div>
                <div class="slate-nav-menu-item" data-menu="favorite"><span>⭐</span> Toggle Favorite</div>
                <div class="slate-nav-menu-item" data-menu="pin"><span>📌</span> Toggle Pin</div>
                <div class="slate-nav-menu-item" data-menu="duplicate"><span>📋</span> Duplicate Note</div>
                <div class="slate-nav-menu-divider"></div>
                <div class="slate-nav-menu-item" data-menu="rename"><span>🏷️</span> Rename Note</div>
                <div class="slate-nav-menu-item danger" data-menu="trash"><span>🗑️</span> Move to Trash</div>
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

        function promptRenameNote(id) {
            const note = localNotes.find(n => n.id === id);
            if (!note) return;
            const newTitle = doc.defaultView.prompt('Enter new title:', note.title);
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

        return {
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

        function getOrCreateAiSession(docId) {
            if (!docId) return null;
            if (!aiSessionRegistry.has(docId)) {
                aiSessionRegistry.set(docId, {
                    sessionId: `notes-ai:${docId}:${Date.now()}`,
                    messages: [],
                    isGenerating: false,
                    abortController: null,
                    activeProposal: null,
                    lastTrace: null
                });
            }
            return aiSessionRegistry.get(docId);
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
            const activeId = bridgeApi?.phase9GetActiveDocId?.() || (navigatorCtrl?.getActiveDocId ? navigatorCtrl.getActiveDocId() : null);
            if (!activeId) return null;

            const localNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();
            const found = localNotes.find(n => n.id === activeId);
            if (found) {
                const surface = resolveSlateNotesEditorTarget(doc);
                const draftKey = `${DRAFT_KEY_PREFIX}:local:${found.id}`;
                const content = surface?.innerHTML || localStorage.getItem(draftKey) || found.content || '';
                return { ...found, content, isLocal: true };
            }

            if (externalSessions.has(activeId)) {
                const session = externalSessions.get(activeId);
                const surface = resolveSlateNotesEditorTarget(doc);
                const content = surface?.innerHTML || session.workingContent || session.originalContent || '';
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

        async function renderHistory(noteData) {
            const list = inspectorContainer.querySelector('#slate-history-list');
            if (!list || !noteData) return;
            try {
                const query = new URLSearchParams({ source: noteData.source || 'local', documentId: noteData.id });
                const payload = await historyRequest(`/api/slate-notes/history?${query}`);
                const snapshots = payload.snapshots || [];
                const filter = inspectorContainer.querySelector('#slate-history-filter')?.value || 'ALL';
                const visible = filter === 'ALL' ? snapshots : snapshots.filter(snapshot => snapshot.reason === filter);
                list.innerHTML = visible.length ? visible.map(snapshot => `<div class="slate-history-row" data-snapshot-id="${escapeHtml(snapshot.snapshotId)}"><div><strong>${escapeHtml(snapshot.label || snapshot.reason)}</strong><span>${new Date(snapshot.createdAt).toLocaleString()} · ${snapshot.size} bytes</span></div><div class="slate-history-actions"><button type="button" data-history-preview="${escapeHtml(snapshot.snapshotId)}">PREVIEW</button><button type="button" data-history-compare="${escapeHtml(snapshot.snapshotId)}">COMPARE</button><button type="button" data-history-restore="${escapeHtml(snapshot.snapshotId)}">RESTORE</button><button type="button" data-history-copy="${escapeHtml(snapshot.snapshotId)}">RESTORE AS COPY</button></div></div>`).join('') : '<div class="slate-inspector-empty-desc">No snapshots yet.</div>';
                inspectorContainer.querySelector('#slate-history-filter')?.addEventListener('change', () => renderHistory(noteData));
                list.querySelectorAll('[data-history-preview]').forEach(button => button.addEventListener('click', async () => {
                    const snapshot = (await historyRequest(`/api/slate-notes/history/snapshots/${button.dataset.historyPreview}?source=${encodeURIComponent(noteData.source || 'local')}&documentId=${encodeURIComponent(noteData.id)}`)).snapshot;
                    const modal = doc.createElement('div'); modal.className = 'slate-context-modal-overlay'; modal.innerHTML = `<div class="slate-context-modal"><div class="slate-context-modal-header"><span>VERSION PREVIEW</span><button type="button" data-close-history>✕</button></div><div class="slate-context-modal-body"><strong>${escapeHtml(snapshot.label || snapshot.reason)}</strong><p>${escapeHtml(new Date(snapshot.createdAt).toLocaleString())} · ${snapshot.size} bytes</p><pre style="white-space:pre-wrap;max-height:320px;overflow:auto">${escapeHtml(snapshot.content)}</pre><button type="button" data-history-modal-compare>COMPARE TO CURRENT</button></div></div>`; modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close-history]')) modal.remove(); }); doc.body.appendChild(modal);
                }));
                list.querySelectorAll('[data-history-compare]').forEach(button => button.addEventListener('click', async () => {
                    const result = await historyRequest('/api/slate-notes/history/compare', { method: 'POST', body: JSON.stringify({ source: noteData.source || 'local', documentId: noteData.id, snapshotId: button.dataset.historyCompare, currentContent: resolveSlateNotesEditorTarget(doc)?.innerHTML || noteData.content || '' }) });
                    doc.defaultView.alert(`COMPARE: ${result.comparison.changedLines} changed lines`);
                }));
                list.querySelectorAll('[data-history-restore]').forEach(button => button.addEventListener('click', async () => {
                    if (noteData.source && noteData.source !== 'local') { doc.defaultView.alert('External restore requires revision validation; use RESTORE AS COPY.'); return; }
                    const snapshot = (await historyRequest(`/api/slate-notes/history/snapshots/${button.dataset.historyRestore}?source=${encodeURIComponent(noteData.source || 'local')}&documentId=${encodeURIComponent(noteData.id)}`)).snapshot;
                    const current = resolveSlateNotesEditorTarget(doc)?.innerHTML || noteData.content || '';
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
            } catch (error) { list.textContent = `History unavailable: ${error.message}`; }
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
                        <span style="color: #64748b; font-size: 8.5px;">~${item.tokens} tok</span>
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

            const session = getOrCreateAiSession(noteData.id);
            if (!session) return;

            if (session.isGenerating) {
                if (session.abortController) session.abortController.abort();
                session.isGenerating = false;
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

                if (actionType !== 'none' && assistantMsg.content.trim()) {
                    const sourceSession = doc.__slateNotesPhase9Sessions?.get?.(`local:${noteData.id}`)
                        || [...(doc.__slateNotesPhase9Sessions?.values?.() || [])].find(s => String(s.documentId) === String(noteData.id));
                    session.activeProposal = {
                        proposalId: `prop-${Date.now()}`,
                        action: actionType,
                        sourceDocId: noteData.id,
                        sourceDocTitle: noteData.title,
                        sourcePaneId: sourceSession?.paneId || 'A',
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
                    renderAiChat(session, noteData.id);
                } else {
                    assistantMsg.role = 'error';
                    assistantMsg.content = `⚠️ AI Provider Error: ${err.message || 'Service unavailable'}. Please verify Slate AI Gateway is online.`;
                    assistantMsg.isStreaming = false;
                    session.isGenerating = false;
                    renderAiChat(session, noteData.id);
                }
            }
        }

        function renderStreamingProgress(session, text, docId) {
            const streamBox = inspectorContainer.querySelector('#slate-ai-streaming-preview');
            if (streamBox) {
                streamBox.textContent = text;
                streamBox.scrollTop = streamBox.scrollHeight;
            }
        }

        function renderAiChat(session, currentDocId) {
            const chatBox = inspectorContainer.querySelector('#slate-ai-chat-messages');
            if (!chatBox) return;

            if (!session || session.messages.length === 0) {
                chatBox.innerHTML = `
                    <div class="slate-ai-empty-chat">
                        <span>💬</span>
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
                        <div style="font-size: 8px; color: rgba(255,255,255,0.4); margin-top: 3px; display: flex; justify-content: space-between;">
                            <span>${new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            ${m.contextSnapshot ? `<button type="button" class="slate-ai-view-ctx-btn" data-view-ctx="${idx}">[ 🌐 Context ]</button>` : ''}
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
                            <div class="slate-entity-prop-card">
                                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                                    <span style="font-weight:700;color:#fbbf24;text-transform:uppercase;">✨ Extracted ${entityType}</span>
                                    <span class="slate-proposal-badge">PROPOSAL</span>
                                </div>
                                <div class="slate-proposal-preview">${escapeHtml(prop.generatedContent)}</div>
                                <div class="slate-proposal-actions" style="margin-top:6px;">
                                    <button type="button" class="slate-proposal-btn btn-apply" data-create-entity="${entityType}">+ CREATE ${entityType.toUpperCase()} NOTE</button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="discard">Dismiss</button>
                                </div>
                            </div>
                        `;
                    } else {
                        propContainer.innerHTML = `
                            <div class="slate-ai-proposal">
                                <div class="slate-proposal-header">
                                    <span style="font-weight:700;color:#fbbf24;">⚡ AI Proposal</span>
                                    <span class="slate-proposal-badge">${escapeHtml(prop.action)}</span>
                                </div>
                                <div class="slate-proposal-preview">${escapeHtml(prop.generatedContent)}</div>
                                <div class="slate-proposal-actions">
                                    <button type="button" class="slate-proposal-btn btn-apply" data-proposal-action="apply">
                                        ${prop.action === 'replace' ? '✓ Replace Selection' : (prop.action === 'new-note' ? '✓ Create New Note' : '✓ Insert at Cursor')}
                                    </button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="regenerate">Regenerate</button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="copy">Copy</button>
                                    <button type="button" class="slate-proposal-btn" data-proposal-action="discard">Discard</button>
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
                alert('No active note open to apply proposal.');
                return;
            }

            const activeSession = doc.__slateNotesPhase9Sessions?.get?.(`local:${noteData.id}`)
                || [...(doc.__slateNotesPhase9Sessions?.values?.() || [])].find(s => String(s.documentId) === String(noteData.id));
            if (noteData.id !== proposal.sourceDocId
                || (proposal.sourceSessionId && activeSession?.sessionId !== proposal.sourceSessionId)
                || (proposal.sourcePaneId && activeSession?.paneId !== proposal.sourcePaneId)) {
                alert(`Proposal blocked: source ${proposal.sourcePaneId || 'A'} / ${proposal.sourceDocId} does not match the active editor session.`);
                return;
            }

            if (proposal.action === 'new-note') {
                if (navigatorCtrl?.createNewStoryNote) {
                    navigatorCtrl.createNewStoryNote('general-note', `AI Note - ${noteData.title}`, noteData.workspace, {}, {});
                } else {
                    navigatorCtrl?.createNewLocalNote(`AI Note - ${noteData.title}`, noteData.workspace);
                }
                proposal.status = 'APPLIED';
                const session = getOrCreateAiSession(noteData.id);
                if (session) {
                    session.activeProposal = null;
                    renderAiChat(session, noteData.id);
                }
                return;
            }

            const surface = resolveSlateNotesEditorTarget(doc);
            if (!surface) return;

            if (String(proposal.generatedContent || '').length >= 500) {
                requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: noteData.source || 'local', id: noteData.id }, title: noteData.title, content: surface.innerHTML, metadata: noteData.storyMetadata, storyRelationships: noteData.relationships, reason: 'BEFORE_AI_APPLY', editorSessionId: activeSession?.sessionId || null }) }).catch(() => {});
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
            const session = getOrCreateAiSession(noteData.id);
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
                        <span>🌐 Context Manager</span>
                        <button type="button" class="slate-export-btn" id="btn-close-ctx-modal" style="padding: 2px 6px;">✕</button>
                    </div>
                    <div class="slate-context-modal-body">
                        <div>
                            <div style="font-weight: 700; color: #38bdf8; font-size: 11px; margin-bottom: 6px;">INCLUDED CONTEXT</div>
                            <div class="slate-context-list" id="modal-included-list">
                                ${items.map(item => `
                                    <div class="slate-context-row ${item.enabled ? 'is-active-context' : ''}">
                                        <input type="checkbox" ${item.enabled ? 'checked' : ''} data-modal-ctx="${item.id}" />
                                        <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                                        <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                                        <span style="color: #64748b; font-size: 8.5px;">~${item.tokens} tok</span>
                                    </div>
                                `)}
                            </div>
                        </div>

                        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
                            <div style="font-weight: 700; color: #94a3b8; font-size: 11px; margin-bottom: 6px;">ADD LOCAL NOTE TO CONTEXT</div>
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
                        <span>🔍 AI Context Trace</span>
                        <button type="button" class="slate-export-btn" id="btn-close-trace-modal" style="padding: 2px 6px;">✕</button>
                    </div>
                    <div class="slate-context-modal-body" style="font-size: 11px;">
                        <div><strong>Model:</strong> <span style="color: #38bdf8;">${escapeHtml(snapshot.model)}</span> (${escapeHtml(snapshot.provider)})</div>
                        <div><strong>Document:</strong> ${escapeHtml(snapshot.docTitle)} (<code>${escapeHtml(snapshot.docId)}</code>)</div>
                        <div><strong>Action:</strong> <span style="color: #fbbf24;">${escapeHtml(snapshot.action)}</span></div>
                        
                        <div style="font-weight: 700; color: #e2e8f0; font-size: 10.5px; margin-top: 4px;">Context Items Used:</div>
                        <div class="slate-context-list">
                            ${(snapshot.items || []).map(item => `
                                <div class="slate-context-row is-active-context">
                                    <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                                    <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                                    <span style="color: #64748b; font-size: 8.5px;">~${item.tokens} tok</span>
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

        function render() {
            const noteData = getActiveNoteData();

            if (!noteData) {
                inspectorContainer.innerHTML = `
                    <div class="slate-inspector-header">
                        <div class="slate-inspector-title">
                            <span>🔍</span>
                            <span>Notes Inspector</span>
                        </div>
                    </div>
                    <div class="slate-inspector-empty">
                        <div class="slate-inspector-empty-icon">📖</div>
                        <div class="slate-inspector-empty-title">No Document Selected</div>
                        <div class="slate-inspector-empty-desc">
                            Select a note in Navigator or create a new note to view metadata, AI writing tools, outline, and context.
                        </div>
                    </div>
                `;
                return;
            }

            const surface = resolveSlateNotesEditorTarget(doc);
            const outline = extractOutline(surface);
            const backlinks = extractBacklinks(noteData);
            const related = extractRelatedNotes(noteData);
            const graphNeighbors = getPhase8Neighbors(noteData, 1);
            const session = getOrCreateAiSession(noteData.id);
            const allLocalNotes = navigatorCtrl?.getLocalNotes ? navigatorCtrl.getLocalNotes() : getStoredLocalNotes();

            const contextItems = compileContextItems(noteData);
            const enabledContextItems = contextItems.filter(i => i.enabled);
            const totalChars = enabledContextItems.reduce((acc, i) => acc + (i.content?.length || 0), 0);
            const totalTokens = estimateTokens(enabledContextItems.map(i => i.content).join('\n'));

            const isStoryNote = noteData.workspace === STORY_WORKSPACE_NAME || (noteData.type && noteData.type !== 'general-note');

            inspectorContainer.innerHTML = `
                <!-- Header -->
                <div class="slate-inspector-header">
                    <div class="slate-inspector-title">
                        <span>🔍</span>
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
                        <div id="slate-ai-stream-status" style="display:none;padding:6px;background:rgba(56,189,248,0.1);border:1px solid rgba(56,189,248,0.3);border-radius:4px;margin-bottom:6px;font-size:10px;color:#38bdf8;">
                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                <span>⚡ Generating response...</span>
                                <button type="button" class="slate-proposal-btn" id="btn-ai-stop-gen" style="background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.4);color:#fca5a5;">Stop</button>
                            </div>
                            <div id="slate-ai-streaming-preview" style="max-height:60px;overflow-y:auto;margin-top:4px;font-family:monospace;font-size:9.5px;color:#bae6fd;"></div>
                        </div>

                        <!-- Proposal Card Injection Box -->
                        <div id="slate-ai-proposal-container"></div>

                        <!-- Prompt Input -->
                        <div class="slate-ai-input-row">
                            <input type="text" class="slate-inspector-input" id="slate-ai-chat-input" placeholder="${isStoryNote ? 'Ask about this scene or story...' : 'Ask about this note...'}" />
                            <button type="button" class="slate-proposal-btn" id="btn-ai-chat-send" style="padding: 4px 10px;">Send</button>
                        </div>

                        <!-- Quick Actions Grid -->
                        <div style="font-weight: 700; color: #64748b; font-size: 9px; margin-top: 8px; margin-bottom: 4px; text-transform: uppercase;">
                            ${isStoryNote ? 'Story Development Actions' : 'Quick Actions'}
                        </div>
                        
                        ${isStoryNote ? `
                            <div class="slate-ai-actions-grid">
                                <button type="button" class="slate-ai-action-btn" data-quick-action="continue-scene"><span>🎬</span> Continue Scene</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="improve-dialogue"><span>💬</span> Improve Dialogue</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="describe-setting"><span>📍</span> Describe Setting</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="character-check"><span>👤</span> Character Check</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="continuity-check"><span>🔍</span> Continuity Check</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="plot-alternatives"><span>🔀</span> Plot Alternatives</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="scene-summary"><span>📝</span> Scene Summary</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="chapter-outline"><span>📑</span> Chapter Outline</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="extract-characters"><span>✨</span> Extract Characters</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="extract-locations"><span>✨</span> Extract Locations</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="extract-timeline"><span>✨</span> Extract Timeline</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="find-contradictions"><span>⚠️</span> Contradictions</button>
                            </div>
                        ` : `
                            <div class="slate-ai-actions-grid">
                                <button type="button" class="slate-ai-action-btn" data-quick-action="continue"><span>➡️</span> Continue</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="rewrite"><span>✏️</span> Rewrite</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="expand"><span>🔍</span> Expand</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="shorten"><span>✂️</span> Shorten</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="outline"><span>📑</span> Outline</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="summarize"><span>📝</span> Summarize</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="critique"><span>🧐</span> Critique</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="brainstorm"><span>💡</span> Brainstorm</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="extract-tasks"><span>✅</span> Extract Tasks</button>
                                <button type="button" class="slate-ai-action-btn" data-quick-action="ask-about-note"><span>❓</span> Ask Note</button>
                            </div>
                        `}
                    </div>
                </div>

                <!-- 2. CONTEXT BUILDER -->
                <div class="slate-inspector-section ${sectionStates['section-context'] !== false ? 'is-expanded' : ''}" id="section-context">
                    <div class="slate-inspector-section-header" data-toggle="section-context">
                        <div class="slate-inspector-section-title">
                            <span class="slate-inspector-chevron">▼</span>
                            <span>Context <span id="slate-context-header-count">(${enabledContextItems.length})</span></span>
                        </div>
                        <button type="button" class="slate-proposal-btn" id="btn-manage-context" style="padding: 1px 6px; font-size: 8.5px;">Manage</button>
                    </div>
                    <div class="slate-inspector-section-content">
                        <div class="slate-context-summary-bar">
                            <span>${enabledContextItems.length} items active</span>
                            <span id="slate-context-token-count">~${totalTokens.toLocaleString()} tokens</span>
                        </div>

                        <!-- Context Checkbox List -->
                        <div class="slate-context-list" id="slate-context-items-list">
                            ${contextItems.map(item => `
                                <div class="slate-context-row ${item.enabled ? 'is-active-context' : ''}">
                                    <input type="checkbox" ${item.enabled ? 'checked' : ''} data-ctx-id="${item.id}" />
                                    <span class="slate-context-type-tag">${escapeHtml(item.type)}</span>
                                    <span class="truncate" style="flex: 1;">${escapeHtml(item.title)}</span>
                                    <span style="color: #64748b; font-size: 8.5px;">~${item.tokens} tok</span>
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
                            <div style="color: #64748b; font-size: 10px; font-style: italic;">No headings found in this document.</div>
                        ` : `
                            <div class="slate-outline-list">
                                ${outline.map(item => `
                                    <div class="slate-outline-item" data-heading-index="${item.id}" style="padding-left: ${(item.level - 1) * 10 + 6}px;">
                                        <span style="font-size: 8px; color: #64748b; font-family: monospace;">H${item.level}</span>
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
                            <div style="color: #64748b; font-size: 10px; font-style: italic;">No incoming links or story references found.</div>
                        ` : `
                            <div style="display:flex;flex-direction:column;gap:4px;">
                                ${backlinks.map(b => `
                                    <div class="slate-context-row" data-open-note="${b.id}" style="cursor:pointer;">
                                        <span class="slate-context-type-tag">${escapeHtml(b.type || 'LINK')}</span>
                                        <span class="truncate" style="flex:1;font-weight:600;">${escapeHtml(b.title)}</span>
                                        <span style="font-size:8.5px;color:#94a3b8;">${escapeHtml(b.excerpt)}</span>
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
                        <div style="font-size:9px;color:#64748b;margin-bottom:6px;">Depth 1 · derived from canonical note fields · view only</div>
                        ${graphNeighbors.length === 0 ? '<div style="color:#64748b;font-size:10px;font-style:italic;">No graph neighbors found.</div>' : `
                            <div style="display:flex;flex-direction:column;gap:4px;">
                                ${graphNeighbors.map(edge => {
                                    const target = allLocalNotes.find(n => String(n.id) === String(edge.to.id));
                                    return `<div class="slate-context-row" ${target ? `data-open-note="${escapeHtml(String(edge.to.id))}"` : ''} style="cursor:${target ? 'pointer' : 'default'};">
                                        <span class="slate-context-type-tag">${escapeHtml(edge.category)}</span>
                                        <span class="truncate" style="flex:1;font-weight:600;">${escapeHtml(target?.title || edge.to.id)}</span>
                                        <span style="font-size:8.5px;color:${edge.status === 'ACTIVE' ? '#94a3b8' : '#fca5a5'};">${escapeHtml(edge.label)} · ${escapeHtml(edge.status)}</span>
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
                            <div class="slate-inspector-readonly" style="font-size:9.5px;word-break:break-all;">${escapeHtml(noteData.externalSession?.externalId || (noteData.isLocal ? noteData.id : 'N/A'))}</div>
                        </div>
                        ${noteData.externalSession?.externalRevision ? `
                            <div class="slate-inspector-row">
                                <label class="slate-inspector-label">Revision</label>
                                <div class="slate-inspector-readonly">${escapeHtml(String(noteData.externalSession.externalRevision))}</div>
                            </div>
                        ` : ''}
                        ${noteData.externalSession?.formatSafetyWarning ? `
                            <div class="slate-format-warning">
                                ⚠️ ${escapeHtml(noteData.externalSession.formatSafetyWarning)}
                            </div>
                        ` : ''}
                        ${noteData.origin ? `
                            <div class="slate-inspector-row">
                                <label class="slate-inspector-label">Origin</label>
                                <div class="slate-inspector-readonly" style="font-size:9px;">
                                    ${escapeHtml(noteData.origin.source)} · ${escapeHtml(noteData.origin.externalId)}
                                </div>
                            </div>
                        ` : ''}
                        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
                            <button type="button" class="slate-proposal-btn" id="btn-inspector-save-copy" style="background:rgba(34,197,94,0.15);border-color:rgba(34,197,94,0.35);color:#86efac;justify-content:center;">
                                ${noteData.source === 'notion' ? '⬇️ IMPORT TO SLATE NOTES' : '📋 Save Copy to Slate Notes'}
                            </button>
                            ${noteData.source === 'notion' ? `
                                <div style="display:flex;gap:4px;">
                                    <button type="button" class="slate-proposal-btn" id="btn-notion-ai-context" style="flex:1;justify-content:center;">＋ AI CONTEXT</button>
                                    <button type="button" class="slate-proposal-btn" id="btn-notion-link" style="flex:1;justify-content:center;">🔗 LINK</button>
                                </div>
                                ${noteData.externalSession?.metadata?.url ? `<a class="slate-proposal-btn" href="${escapeHtml(noteData.externalSession.metadata.url)}" target="_blank" rel="noreferrer" style="justify-content:center;text-decoration:none;">↗ OPEN IN NOTION</a>` : ''}
                            ` : ''}
                            ${!noteData.isLocal ? `
                                <div style="display:flex;gap:4px;">
                                    ${noteData.source === 'notion' ? '' : '<button type="button" class="slate-proposal-btn" id="btn-inspector-save-source" style="flex:1;justify-content:center;">💾 Save to Source</button>'}
                                    <button type="button" class="slate-proposal-btn" id="btn-inspector-reload-source" style="flex:1;justify-content:center;">
                                        🔄 Reload
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                </div>

                <!-- 8. EXPORT -->
                <div class="slate-inspector-section is-expanded" id="section-history">
                    <div class="slate-inspector-section-header" data-toggle="section-history">
                        <div class="slate-inspector-section-title"><span>🕘</span><span>VERSION HISTORY</span></div>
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
                            <button type="button" class="slate-export-btn" id="btn-export-markdown"><span>📝</span> Markdown</button>
                            <button type="button" class="slate-export-btn" id="btn-export-html"><span>🌐</span> HTML</button>
                            <button type="button" class="slate-export-btn" id="btn-export-txt"><span>📄</span> Plain Text</button>
                            <button type="button" class="slate-export-btn" id="btn-export-print"><span>🖨️</span> Print / PDF</button>
                        </div>
                    </div>
                </div>
            `;

            renderAiChat(session, noteData.id);
            bindInspectorEvents(noteData, session);
            const snapshotButton = inspectorContainer.querySelector('#btn-create-snapshot');
            if (snapshotButton) snapshotButton.addEventListener('click', async () => {
                const label = doc.defaultView.prompt('Snapshot name (optional):', '') || null;
                const surfaceNow = resolveSlateNotesEditorTarget(doc);
                await historyRequest('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: noteData.source || 'local', id: noteData.id }, title: noteData.title, content: surfaceNow?.innerHTML || noteData.content || '', metadata: noteData.storyMetadata, storyRelationships: noteData.relationships, reason: 'MANUAL', label, editorSessionId: doc.__slateNotesPhase9?.getActivePane?.() || null }) });
                renderHistory(noteData);
            });
            renderHistory(noteData);
        }

        function bindInspectorEvents(noteData, session) {
            inspectorContainer.querySelectorAll('[data-toggle]').forEach(header => {
                header.addEventListener('click', () => {
                    const secId = header.dataset.toggle;
                    toggleSection(secId);
                });
            });

            inspectorContainer.querySelectorAll('.slate-outline-item').forEach((item, idx) => {
                item.addEventListener('click', () => {
                    const surface = resolveSlateNotesEditorTarget(doc);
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

            inspectorContainer.querySelectorAll('[data-quick-action]').forEach(btn => {
                btn.addEventListener('click', () => {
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

            const exportMarkdown = inspectorContainer.querySelector('#btn-export-markdown');
            if (exportMarkdown) {
                exportMarkdown.addEventListener('click', () => {
                    const text = `# ${noteData.title}\n\n${(noteData.content || '').replace(/<[^>]*>?/gm, '')}`;
                    const blob = new Blob([text], { type: 'text/markdown' });
                    const url = URL.createObjectURL(blob);
                    const a = doc.createElement('a');
                    a.href = url;
                    a.download = `${noteData.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
                    a.click();
                });
            }

            const exportPrint = inspectorContainer.querySelector('#btn-export-print');
            if (exportPrint) {
                exportPrint.addEventListener('click', () => doc.defaultView?.print());
            }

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
                    const content = surface?.innerHTML || session.workingContent;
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

        return {
            refresh: () => render(),
            getActiveNoteData: () => getActiveNoteData(),
            runAiAction: (action, prompt) => runAiAction(action, prompt),
            showContextModal: () => showContextModal(),
            getAiSession: (docId) => getOrCreateAiSession(docId)
        };
    }

    function setupPhase9Workspace(doc, bridgeApi, navigatorCtrl) {
        const main = doc.querySelector('main');
        if (!main || !navigatorCtrl) return null;
        if (!doc.getElementById('slate-phase9-style')) {
            const style = doc.createElement('style'); style.id = 'slate-phase9-style'; style.textContent = `.slate-phase9-tabs{display:flex;align-items:center;gap:4px;padding:4px 8px;background:rgba(15,23,42,.92);border-bottom:1px solid rgba(148,163,184,.2);overflow-x:auto}.slate-phase9-tab,.slate-phase9-tab-add,.slate-phase9-split-btn{border:1px solid rgba(148,163,184,.25);background:rgba(30,41,59,.7);color:#cbd5e1;border-radius:4px;padding:4px 7px;font-size:10px;white-space:nowrap;cursor:pointer}.slate-phase9-tab.is-active{background:rgba(56,189,248,.2);border-color:#38bdf8;color:#e0f2fe}.slate-phase9-tab-close{margin-left:6px;color:#94a3b8}.slate-phase9-split{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.slate-phase9-split #reading-article-canvas{grid-column:1;min-width:0}.slate-phase9-pane{grid-column:2;min-width:0;background:#fff;color:#121212;border-radius:4px;padding:20px;overflow:auto;max-height:calc(100vh - 180px);box-shadow:0 25px 50px -12px rgba(0,0,0,.45)}.slate-phase9-pane.is-active-pane{outline:2px solid rgba(56,189,248,.7)}.slate-phase9-empty-pane{color:#64748b;font-size:12px;padding:30px}.slate-phase9-search-modal{position:fixed;inset:0;background:rgba(2,6,23,.7);z-index:1200;display:flex;justify-content:center;align-items:flex-start;padding-top:8vh}.slate-phase9-search-card{width:min(720px,90vw);max-height:80vh;overflow:auto;background:#0f172a;color:#e2e8f0;border:1px solid rgba(148,163,184,.35);border-radius:8px;padding:12px;box-shadow:0 25px 80px rgba(0,0,0,.6)}.slate-phase9-search-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.slate-phase9-search-head button{background:none;border:0;color:#94a3b8;font-size:18px;cursor:pointer}.slate-phase9-search-card input,.slate-phase9-search-card select{background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:4px;padding:7px;font-size:12px}.slate-phase9-search-card input{width:100%;box-sizing:border-box}.slate-phase9-search-filters{display:flex;gap:6px;margin:8px 0}.slate-phase9-search-status{font-size:10px;color:#94a3b8;margin:8px 0}.slate-phase9-result{border-top:1px solid rgba(148,163,184,.18);padding:9px 2px}.slate-phase9-result strong{display:block;color:#bae6fd}.slate-phase9-result span,.slate-phase9-result small{font-size:10px;color:#94a3b8}.slate-phase9-result p{font-size:11px;margin:5px 0;color:#cbd5e1}.slate-phase9-result button{font-size:10px;margin-right:5px;background:#1e3a5f;color:#bae6fd;border:1px solid #2563eb;border-radius:3px;padding:3px 6px;cursor:pointer}.slate-phase9-no-results{padding:18px;color:#94a3b8;font-size:11px}`; doc.head.appendChild(style); injectPhase11Styles(doc);
            const layoutStyle = doc.createElement('style'); layoutStyle.id = 'slate-phase9-layout-style'; layoutStyle.textContent = `main.slate-phase9-main{display:flex!important;flex:1 1 0%!important;align-self:stretch!important;flex-direction:column!important;height:100%!important;min-height:0!important;overflow:hidden!important}main.slate-phase9-main>.slate-phase9-tabs{flex:0 0 auto;width:100%;box-sizing:border-box}main.slate-phase9-main>#reading-article-canvas{flex:1 1 auto;min-width:0;min-height:0;width:100%!important;max-width:none!important;height:auto!important;margin:0!important;padding:26px 28px!important;box-sizing:border-box!important;overflow:auto!important;border-radius:8px!important;background:var(--sn-surface,#0f172a)!important;color:var(--sn-text,#e2e8f0)!important;box-shadow:none!important}main.slate-phase9-main:not(.slate-phase9-split)>#reading-article-canvas{height:100%!important;max-width:min(100%,920px)!important;align-self:center!important}main.slate-phase9-main.slate-phase9-split{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;grid-template-rows:auto minmax(0,1fr)!important;gap:8px!important}main.slate-phase9-main.slate-phase9-split>.slate-phase9-tabs{grid-column:1/-1;grid-row:1}main.slate-phase9-main.slate-phase9-split>#reading-article-canvas{grid-column:1;grid-row:2;height:100%!important}main.slate-phase9-main.slate-phase9-split>.slate-phase9-pane{grid-column:2;grid-row:2;height:100%!important;max-height:none!important;min-height:0!important;margin:0!important;padding:26px 28px!important;box-sizing:border-box!important;overflow:auto!important;border-radius:8px!important;background:var(--sn-surface,#0f172a)!important;color:var(--sn-text,#e2e8f0)!important;box-shadow:none!important}`; doc.head.appendChild(layoutStyle);
        }
        if (!doc.getElementById('slate-phase9-shell-style')) {
            const shellStyle = doc.createElement('style'); shellStyle.id = 'slate-phase9-shell-style'; shellStyle.textContent = '#app-viewport{height:100vh!important;max-height:100vh!important;overflow:hidden!important}#app-viewport .slate-phase9-shell{height:100%!important;min-height:0!important;flex:1 1 0%!important;overflow:hidden!important}main.slate-phase9-main{height:auto!important}main.slate-phase9-main>div:not(.slate-phase9-tabs):not(.slate-notes-resize-handle):not(.slate-phase9-pane){flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important}'; doc.head.appendChild(shellStyle);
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
        const clampPanelWidth = (value, fallback) => Math.max(180, Math.min(420, Number.isFinite(Number(value)) ? Number(value) : fallback));
        const clampSplitRatio = (value) => Math.max(0.2, Math.min(0.8, Number.isFinite(Number(value)) ? Number(value) : 0.5));
        let navigatorWidth = clampPanelWidth(localStorage.getItem('slate_notes_nav_width_v1') || workspaceState.navigatorWidth, 256);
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
            style.textContent = `.slate-notes-pane-loading,.slate-notes-pane-error{min-height:280px;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:32px;color:#94a3b8;background:linear-gradient(145deg,rgba(15,23,42,.98),rgba(17,24,39,.98));font-family:inherit}.slate-notes-pane-loading-head{display:flex;align-items:center;gap:10px;color:#cbd5e1;font-size:13px}.slate-notes-loading-dot{width:8px;height:8px;border-radius:50%;background:#d9a441;box-shadow:0 0 0 0 rgba(217,164,65,.55);animation:slate-notes-loading-pulse 1.2s ease-out infinite}.slate-notes-loading-line{height:10px;border-radius:999px;background:linear-gradient(90deg,rgba(100,116,139,.18),rgba(148,163,184,.34),rgba(100,116,139,.18));background-size:240px 100%;animation:slate-notes-loading-shimmer 1.35s linear infinite}.slate-notes-loading-line:nth-child(2){width:82%}.slate-notes-loading-line:nth-child(3){width:96%}.slate-notes-loading-line:nth-child(4){width:70%}.slate-notes-loading-line:nth-child(5){width:88%}.slate-notes-pane-error strong{color:#e2e8f0;font-size:14px}.slate-notes-pane-error small{color:#94a3b8}.slate-notes-pane-error button{align-self:flex-start;border:1px solid rgba(217,164,65,.5);border-radius:6px;padding:7px 12px;color:#f5c76a;background:rgba(217,164,65,.1);cursor:pointer}.slate-organizer-chip{display:inline-flex;align-items:center;margin-left:5px;padding:1px 5px;border:1px solid rgba(217,164,65,.35);border-radius:999px;color:#f1c56b;font-size:9px;line-height:1.4;font-weight:700;white-space:nowrap}@keyframes slate-notes-loading-pulse{70%{box-shadow:0 0 0 7px rgba(217,164,65,0)}}@keyframes slate-notes-loading-shimmer{0%{background-position:240px 0}100%{background-position:-240px 0}}`;
            doc.head.appendChild(style);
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
            target.innerHTML = normalizedContentFor(tab, session) || `<h1>${escapeHtml(tab.title)}</h1><p></p>`;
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
            target.dataset.source = tab.source || 'local';
            target.contentEditable = 'true';
            doc.__slateNotesPhase9Sessions = sessions;
            return target;
        };
        const saveState = () => { localStorage.setItem(storageKey, JSON.stringify(tabs.map(t => ({ identity: t.identity, id: t.id, source: t.source, title: t.title, dirty: !!t.dirty, normalizedContent: t.source === 'notion' ? (t.normalizedContent || t.content || '') : undefined })))); if (activeTabId) localStorage.setItem(activeKey, activeTabId); localStorage.setItem('slate_notes_workspace_v1', JSON.stringify({ splitMode, activePane, rightTabId, splitRatio })); localStorage.setItem('slate_notes_navigation_v1', JSON.stringify({ history: navigationHistory.slice(-100), index: navigationIndex, recent: recentIdentities.slice(0, 30), pinned: pinnedIdentities })); };
        const currentIdentityForPane = () => activePane === 'right' ? rightTabId : activeTabId;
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
                style.textContent = `.slate-notes-resize-handle{position:relative;z-index:8;flex:0 0 5px;width:5px;min-width:5px;max-width:5px;cursor:col-resize;background:transparent;touch-action:none;user-select:none}.slate-notes-resize-handle::after{content:"";position:absolute;inset:0 1px;background:rgba(148,163,184,.08);transition:background .15s ease}.slate-notes-resize-handle:hover::after,.slate-notes-resize-handle:focus-visible::after{background:rgba(148,163,184,.3)}.slate-notes-resize-handle.is-dragging::after{background:rgba(240,184,52,.85)}.slate-notes-resize-handle:focus-visible{outline:1px solid rgba(240,184,52,.7);outline-offset:-1px}.slate-notes-resize-handle[data-resize-target="split"]{display:none;position:absolute;top:34px;bottom:0;z-index:12;flex:none!important;width:5px!important;min-width:5px!important;max-width:5px!important;inset-inline-end:auto!important;grid-column:1!important;grid-row:2!important;justify-self:start!important;align-self:stretch!important}`;
                doc.head.appendChild(style);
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
                const splitAvailable = Math.max(440, main.getBoundingClientRect().width - 8);
                const splitA = Math.max(220, Math.min(splitAvailable - 220, splitAvailable * splitRatio));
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
            }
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
        const renderTabs = () => {
            const bar = doc.getElementById('slate-phase9-tabs'); if (!bar) return;
            doc.getElementById('slate-phase9-workspace-controls')?.remove();
            const activeIdentity = currentIdentityForPane(); const activeTab = tabs.find(t => t.identity === activeIdentity) || tabs.find(t => t.identity === activeTabId); const crumbTitle = activeTab?.title || 'No document';
            const overflowItems = tabs.map(t => `<button type="button" class="slate-phase9-overflow-item" data-phase9-overflow-tab="${escapeHtml(t.identity)}"><span>${pinnedIdentities.includes(t.identity) ? '★' : '◈'}</span>${escapeHtml(t.title)}</button>`).join('');
            const organizerChip = (tab) => { const recognizer = window.VAM?.SlateOrganizerRecognizer || doc.defaultView?.parent?.VAM?.SlateOrganizerRecognizer; const match = recognizer?.recognize?.(`${tab.title || ''} ${tab.content || ''}`, { surface: 'document' })?.[0]; return match ? `<span class="slate-organizer-chip" title="${escapeHtml([`Code ${match.code}`, `Division ${match.divisionNumber}`, match.division, match.group, match.class, `Parent ${match.parentCode}`, match.status].filter(Boolean).join(' · '))}">${escapeHtml(recognizer.format(match))}</span>` : ''; };
            bar.innerHTML = `<div class="slate-phase9-tab-list"><div class="slate-phase9-history-controls"><button type="button" class="slate-phase9-history-btn" data-phase9-history="back" ${navigationIndex <= 0 ? 'disabled' : ''} aria-label="Back">←</button><button type="button" class="slate-phase9-history-btn" data-phase9-history="forward" ${navigationIndex >= navigationHistory.length - 1 ? 'disabled' : ''} aria-label="Forward">→</button></div>${tabs.map(t => `<button type="button" draggable="true" class="slate-phase9-tab ${t.identity === activeTabId ? 'is-active' : ''}" data-phase9-tab="${escapeHtml(t.identity)}"><span class="slate-phase9-tab-pin" data-phase9-pin="${escapeHtml(t.identity)}" title="${pinnedIdentities.includes(t.identity) ? 'Unpin' : 'Pin'}">${pinnedIdentities.includes(t.identity) ? '★' : (t.source === 'local' ? '▤' : '◈')}</span>${escapeHtml(t.title)}${organizerChip(t)}${t.dirty ? ' •' : ''}<span class="slate-phase9-tab-close" data-phase9-close="${escapeHtml(t.identity)}">×</span></button>`).join('')}<button type="button" class="slate-phase9-overflow-trigger" data-phase9-overflow aria-label="More tabs">…</button><div class="slate-phase9-overflow-menu" data-phase9-overflow-menu hidden>${overflowItems}</div></div><div id="slate-phase9-workspace-controls" class="slate-phase9-workspace-controls"><div class="slate-phase9-breadcrumbs"><button type="button" data-phase9-breadcrumb="pages">Pages</button><span>/</span><button type="button" data-phase9-breadcrumb="windows">Slate Windows</button><span>/</span><strong>${escapeHtml(crumbTitle)}</strong></div><button type="button" class="slate-phase9-tab-add" id="slate-phase9-search-open">Search</button><div class="slate-phase9-mode-control" role="group" aria-label="Workspace layout"><button type="button" class="slate-phase9-mode-btn ${!splitMode ? 'is-selected' : ''}" data-phase9-mode="single">▣ Single</button><button type="button" class="slate-phase9-mode-btn ${splitMode ? 'is-selected' : ''}" data-phase9-mode="split">◫ Split</button></div></div>`;
            bar.querySelectorAll('[data-phase9-history]').forEach(btn => btn.addEventListener('click', () => navigateHistory(btn.dataset.phase9History === 'back' ? -1 : 1)));
            bar.querySelectorAll('[data-phase9-pin]').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); togglePinned(btn.dataset.phase9Pin); }));
            bar.querySelectorAll('[data-phase9-breadcrumb="pages"]').forEach(btn => btn.addEventListener('click', () => doc.querySelector('.slate-notes-navigator .slate-notion-nav-source-row')?.click()));
            bar.querySelectorAll('[data-phase9-tab]').forEach(btn => btn.addEventListener('click', () => { recordNavigation(btn.dataset.phase9Tab); activateTab(btn.dataset.phase9Tab, 'left'); }));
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
            overflowMenu?.querySelectorAll('[data-phase9-overflow-tab]').forEach(btn => btn.addEventListener('click', () => { activateTab(btn.dataset.phase9OverflowTab, 'left'); if (overflowMenu) overflowMenu.hidden = true; }));
            bar.querySelector('#slate-phase9-search-open')?.addEventListener('click', showSearch);
            bar.querySelectorAll('[data-phase9-mode]').forEach(btn => btn.addEventListener('click', () => { const nextSplit = btn.dataset.phase9Mode === 'split'; if (nextSplit && !rightTabId) rightTabId = activeTabId; splitMode = nextSplit; saveState(); renderSplit(); renderTabs(); }));
            const workspaceControls = bar.querySelector('#slate-phase9-workspace-controls');
            const headerRow = doc.querySelector('#app-viewport > header > div');
            const actionGroup = headerRow?.lastElementChild;
            if (workspaceControls && headerRow && actionGroup) headerRow.insertBefore(workspaceControls, actionGroup);
            const skinLabel = [...(doc.querySelectorAll('#app-viewport > header span') || [])].find(node => /Active Skin Preview/i.test(node.textContent || ''));
            if (skinLabel) skinLabel.textContent = 'Active Skin · Notion Re-Skinner';
        };
        const persistSession = () => {
            const el = canvas(); if (!el || !activeTabId) return;
            const session = sessions.get(sessionKeyFor('A', activeTabId)); if (!session) return;
            session.content = el.innerHTML; session.dirty = !!session.dirty;
            const tab = tabs.find(t => t.identity === activeTabId); if (tab) tab.dirty = session.dirty;
            saveState();
        };
        const renderSplit = () => {
            let right = doc.getElementById('slate-phase9-right-pane');
            if (!splitMode) { right?.remove(); main.classList.remove('slate-phase9-split'); return; }
            main.classList.add('slate-phase9-split');
            if (!right) { right = doc.createElement('article'); right.id = 'slate-phase9-right-pane'; right.className = 'slate-phase9-pane slate-phase9-right-pane'; right.contentEditable = 'true'; right.dataset.slatePane = 'B'; right.dataset.slateEditorSurface = 'true'; main.appendChild(right); }
            const tab = tabs.find(t => t.identity === rightTabId); const session = tab && getOrCreateSession('B', tab.identity, tab);
            // Always render from Pane B's own session when split content is
            // reconciled. Dataset identity alone is insufficient: a replaced
            // surface can retain stale HTML while reporting the new document.
            const rightLoadState = paneLoadState.get('B');
            if (tab && !(rightLoadState?.status === 'LOADING' && rightLoadState.identity === tab.identity)) right.innerHTML = normalizedContentFor(tab, session) || `<h1>${escapeHtml(tab.title)}</h1>`;
            if (!tab) right.innerHTML = '<div class="slate-phase9-empty-pane"><span class="slate-phase9-empty-pane-icon" aria-hidden="true">◫</span><strong>Open a result in Split</strong><span class="slate-phase9-empty-pane-help">Use Open in Other Pane or Ctrl/Cmd+P to choose a document.</span></div>';
            right.dataset.documentId = tab?.id || ''; right.dataset.phase9Pane = 'right'; right.dataset.slateSessionId = session?.sessionId || (tab ? `editor-session-${tab.identity}-B` : '');
            right.onclick = () => { activePane = 'right'; activePaneDocumentId = tab?.id || null; doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(p => p.classList.toggle('is-active-pane', p === right)); bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId; doc.__slateNotesInspector?.refresh?.(); };
            right.oninput = () => { if (!tab) return; const current = getOrCreateSession('B', tab.identity, tab); current.content = right.innerHTML; current.dirty = true; tab.dirty = true; saveState(); clearTimeout(current.autosaveTimer); current.autosaveTimer = setTimeout(() => { if (tab.source === 'local') { const notes = allNotes(); const note = notes.find(n => String(n.id) === String(tab.id)); if (note) { note.content = current.content; note.updatedAt = new Date().toISOString(); saveStoredLocalNotes(notes); requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: 'local', id: tab.id }, title: note.title, content: current.content, metadata: note.storyMetadata, storyRelationships: note.relationships, reason: 'AUTO', editorSessionId: current.sessionId }) }).catch(() => {}); } localStorage.setItem(`${DRAFT_KEY_PREFIX}:local:${tab.id}`, current.content); } current.dirty = false; tab.dirty = false; saveState(); renderTabs(); }, AUTOSAVE_DELAY); renderTabs(); };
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
        const closeTab = (identity) => {
            const tab = tabs.find(t => t.identity === identity); if (!tab) return;
            if (tab.dirty && !doc.defaultView.confirm(`Save changes to ${tab.title} before closing?`)) return;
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
        const showSearch = () => {
            let modal = doc.getElementById('slate-phase9-search');
            if (modal) { modal.remove(); return; }
            modal = doc.createElement('div'); modal.id = 'slate-phase9-search'; modal.className = 'slate-phase9-search-modal';
            modal.innerHTML = `<div class="slate-phase9-search-card"><div class="slate-phase9-search-head"><strong>Universal Search</strong><button id="slate-phase9-search-close">×</button></div><input id="slate-phase9-search-input" placeholder="Search notes, sources, files..." autofocus /><div class="slate-phase9-search-filters"><select id="slate-phase9-source-filter"><option value="all">All sources</option><option value="slate-notes">Slate Notes</option><option value="obsidian">Obsidian</option><option value="google">Google Docs</option><option value="notion">Notion</option><option value="local-file">Local Files</option></select><select id="slate-phase9-type-filter"><option value="all">All types</option><option value="chapter">Chapter</option><option value="scene">Scene</option><option value="character">Character</option><option value="research">Research</option><option value="general-note">Note</option></select></div><div id="slate-phase9-search-status" class="slate-phase9-search-status">Type to search canonical sources.</div><div id="slate-phase9-search-results"></div></div>`;
            doc.body.appendChild(modal);
            const input = modal.querySelector('#slate-phase9-search-input'); const results = modal.querySelector('#slate-phase9-search-results'); const status = modal.querySelector('#slate-phase9-search-status');
            const run = () => { const q = input.value.trim().toLowerCase(); const source = modal.querySelector('#slate-phase9-source-filter').value; const type = modal.querySelector('#slate-phase9-type-filter').value; const local = allNotes().filter(n => !n.trashed && (!q || [n.title, n.content, n.workspace, n.folder, ...(n.tags || [])].join(' ').toLowerCase().includes(q)) && (source === 'all' || source === 'slate-notes') && (type === 'all' || n.type === type)).slice(0, 100); status.textContent = `${local.length} local result${local.length === 1 ? '' : 's'} · provider search remains source-scoped`; results.innerHTML = local.map(n => `<div class="slate-phase9-result" data-phase9-result="${escapeHtml(String(n.id))}"><strong>${escapeHtml(n.title)}</strong><span>Slate Notes · ${escapeHtml(n.workspace || '')}</span><p>${escapeHtml(String(n.content || '').replace(/<[^>]+>/g, '').slice(0, 220))}</p><small>${escapeHtml((n.tags || []).join(' '))}</small><div><button data-phase9-open="${escapeHtml(String(n.id))}">Open</button><button data-phase9-new="${escapeHtml(String(n.id))}">New tab</button><button data-phase9-split="${escapeHtml(String(n.id))}">Open in split</button></div></div>`).join('') || '<div class="slate-phase9-no-results">No canonical results.</div>'; results.querySelectorAll('[data-phase9-open]').forEach(b => b.onclick = () => { const n = allNotes().find(x => String(x.id) === b.dataset.phase9Open); if (n) { ensureTab(n); navigatorCtrl.openDocument(n); modal.remove(); } }); results.querySelectorAll('[data-phase9-new]').forEach(b => b.onclick = () => { const n = allNotes().find(x => String(x.id) === b.dataset.phase9New); if (n) { ensureTab(n); navigatorCtrl.openDocument(n); modal.remove(); } }); results.querySelectorAll('[data-phase9-split]').forEach(b => b.onclick = () => { const n = allNotes().find(x => String(x.id) === b.dataset.phase9Split); if (n) { const previous = activeTabId; const tab = ensureTab(n); rightTabId = tab.identity; activeTabId = previous || tab.identity; splitMode = true; saveState(); renderSplit(); renderTabs(); ensureEditorSurfaceForPane('A', activeTabId); ensureEditorSurfaceForPane('B', rightTabId); modal.remove(); } }); };
            const loadProviderResults = async () => {
                const q = input.value.trim(); if (!q) return;
                const source = modal.querySelector('#slate-phase9-source-filter').value;
                const providerResults = [];
                const statuses = [];
                const providers = [
                    { name: 'Notion', source: 'notion', run: () => fetch(`/api/notion/search?q=${encodeURIComponent(q)}`).then(r => r.json()) },
                    { name: 'Local Files', source: 'local-file', run: () => fetch('/api/file-organizer/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q, scope: 'ALL' }) }).then(r => r.json()) },
                    { name: 'Google Docs', source: 'google', run: () => fetch('/api/google/status').then(r => r.json()) },
                    { name: 'Obsidian', source: 'obsidian', run: () => fetch('/api/file-organizer/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q, source: 'OBSIDIAN', scope: 'ALL' }) }).then(r => r.json()) },
                ];
                await Promise.all(providers.map(async provider => {
                    if (source !== 'all' && source !== provider.source) return;
                    try {
                        const payload = await provider.run();
                        const ok = payload?.ok !== false && payload?.status !== 'OFFLINE'; statuses.push(`${provider.name} ${payload?.status === 'EXPIRED' ? 'AUTH REQUIRED' : payload?.status === 'NO_TOKEN' ? 'NOT CONNECTED' : 'READY'}`);
                        const raw = payload?.results || payload?.pages || payload?.files || payload?.entries || payload?.items || [];
                        raw.slice(0, 25).forEach(item => providerResults.push({
                            title: item.title || item.name || item.path || 'Untitled',
                            source: provider.source,
                            id: item.id || item.pageId || item.path || item.fileId || item.url || '',
                            snippet: item.snippet || item.excerpt || item.text || item.content || '',
                            tags: item.tags || [],
                            subtitle: item.path || item.workspace || provider.name,
                            ok,
                            // Only File Browser LOCAL entries are passed to the
                            // host. The host independently authorizes this
                            // reference through files.preview before opening.
                            previewReference: provider.source === 'local-file' && item.path
                                ? { path: item.path, name: item.name || item.title, mimeType: item.mimeType || item.mime, size: item.size, source: 'LOCAL' }
                                : null,
                        }));
                    } catch (_) { statuses.push(`${provider.name} UNAVAILABLE`); }
                }));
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
            input.addEventListener('input', run); input.addEventListener('input', () => { clearTimeout(input._providerTimer); input._providerTimer = setTimeout(loadProviderResults, 250); }); modal.querySelector('#slate-phase9-source-filter').addEventListener('change', run); modal.querySelector('#slate-phase9-search-close').onclick = () => modal.remove(); input.focus();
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
        const leftSurface = canvas(); if (leftSurface) { leftSurface.dataset.slatePane = 'A'; leftSurface.addEventListener('click', () => { activePane = 'left'; activePaneDocumentId = activeTabId ? tabs.find(t => t.identity === activeTabId)?.id : leftSurface.dataset.documentId; bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId; doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(p => p.classList.toggle('is-active-pane', p === leftSurface)); doc.__slateNotesInspector?.refresh?.(); }); }
        bridgeApi.phase9OnOpen = (item) => {
            if (!item?.id) return;
            const previousActiveTabId = activeTabId;
            const previousRightTabId = rightTabId;
            const previousActiveTab = tabs.find(t => t.identity === previousActiveTabId) || null;
            const tab = ensureTab(item);
        if (main && !main.dataset.phase9FocusDelegated) {
            main.dataset.phase9FocusDelegated = 'true';
            main.addEventListener('click', event => {
                const pane = event.target.closest?.('#reading-article-canvas, #slate-phase9-right-pane');
                if (!pane) return;
                activePane = pane.id === 'slate-phase9-right-pane' ? 'right' : 'left';
                activePaneDocumentId = pane.dataset.documentId || null;
                doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(item => item.classList.toggle('is-active-pane', item === pane));
                bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId;
                doc.__slateNotesInspector?.refresh?.();
            });
        }
        if (!doc.__slateNotesPaneFocusDelegated) {
            doc.__slateNotesPaneFocusDelegated = true;
            doc.addEventListener('mousedown', event => {
                const pane = event.target?.closest?.('#reading-article-canvas, #slate-phase9-right-pane');
                if (!pane) return;
                activePane = pane.id === 'slate-phase9-right-pane' ? 'right' : 'left';
                activePaneDocumentId = pane.dataset.documentId || null;
                doc.querySelectorAll('.slate-phase9-pane, #reading-article-canvas').forEach(item => item.classList.toggle('is-active-pane', item === pane));
                bridgeApi.phase9GetActiveDocId = () => activePaneDocumentId;
            }, true);
        }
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
        return { showSearch, renderTabs, activateTab, openInSplit, ensureEditorSurfaceForPane, getActivePane: () => activePane, markDirty: () => { const tab = tabs.find(t => t.identity === activeTabId); if (tab) { tab.dirty = true; const session = getOrCreateSession('A', activeTabId, tab); session.content = canvas()?.innerHTML || session.content; session.dirty = true; renderTabs(); saveState(); } } };
    }

    function setupSlatePageViewer(doc, phase9Ctrl) {
        if (!doc || doc.__slatePageViewerReady || !phase9Ctrl) return doc?.__slatePageViewer;
        const storageKey = 'slate_notes_page_view_v1';
        let persisted = {};
        try { persisted = JSON.parse(doc.defaultView.localStorage.getItem(storageKey) || '{}'); } catch (_) { persisted = {}; }
        const states = new Map();
        const defaults = () => ({ mode: 'read', tool: 'pan', zoom: 1.08, panX: 0, panY: 0, rulers: true, grid: true, guides: true, minimap: true, snap: true, units: 'px', guidesList: [], measure: null, preset: 'letter', orientation: 'portrait' });
        // These are the reference viewer's presentation bounds. They are only
        // used by the page-view wrapper; the canonical Slate document remains
        // owned by the existing renderer/session.
        const pageDimensions = state => { const sizes = { letter: [816, 1056], a4: [794, 1123], tabloid: [1056, 1632] }; let [w, h] = sizes[state.preset] || sizes.letter; if (state.orientation === 'landscape') [w, h] = [h, w]; return { w, h }; };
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
            html.slate-page-view-root,html.slate-page-view-root body,body.slate-page-view-focused,body.slate-page-view-focused #root,body.slate-page-view-focused #app-viewport{height:100%!important;min-height:0!important;overflow:hidden!important}
            body.slate-page-view-focused .slate-phase9-shell,body.slate-page-view-focused main.slate-phase9-main{height:100%!important;min-height:0!important;overflow:hidden!important}
            body.slate-page-view-focused main.slate-phase9-main>#reading-article-canvas,body.slate-page-view-focused main.slate-phase9-main>.slate-phase9-pane{height:100%!important;max-height:none!important;min-height:0!important;overflow:auto!important}
            body.slate-page-view-focused #left-sidebar{background:#0b1621!important;border-right-color:rgba(148,163,184,.18)!important}
            body.slate-page-view-focused #right-sidebar{background:#0b1621!important;border-left-color:rgba(148,163,184,.18)!important}
            body.slate-page-view-focused main.slate-phase9-main{background:#050a0f!important}
            /* Page View composition gutters: keep panel widths/state authoritative while giving each surface breathing room. */
            body.slate-page-view-focused main.slate-phase9-main{padding:0 10px 10px!important;box-sizing:border-box!important}
            body.slate-page-view-focused main.slate-phase9-main.slate-phase9-split{column-gap:16px!important;row-gap:8px!important}
            body.slate-page-view-focused main.slate-phase9-main:not(.slate-phase9-split){padding-inline:10px!important}
            body.slate-page-view-focused #left-sidebar,body.slate-page-view-focused #right-sidebar{box-shadow:0 0 0 1px rgba(148,163,184,.05)}

            .slate-page-view-context-rail{display:none;margin:8px 10px 12px;border:1px solid rgba(148,163,184,.2);border-radius:6px;background:rgba(8,17,26,.88);overflow:hidden}
            body.slate-page-view-focused .slate-page-view-context-rail{display:block}
            .slate-page-view-context-rail header{display:flex;align-items:center;gap:7px;padding:10px 11px;border-bottom:1px solid rgba(148,163,184,.15);color:#edf3f8;font-size:11px;font-weight:800;letter-spacing:.06em}
            .slate-page-view-context-rail header small{display:block;margin-top:2px;color:#8195a8;font-size:9px;font-weight:500;letter-spacing:0}
            .slate-page-view-context-rail .context-outline{padding:5px}
            .slate-page-view-context-rail button{display:block;width:100%;padding:7px 8px;border:0;border-left:2px solid transparent;border-radius:4px;background:transparent;color:#9cafbf;text-align:left;font:inherit;font-size:10px;cursor:pointer}
            .slate-page-view-context-rail button:hover{background:rgba(148,163,184,.1);color:#edf3f8}
            .slate-page-view-context-rail button[data-level="1"]{padding-left:8px;color:#f7d58a;font-weight:700}
            .slate-page-view-context-rail button[data-level="2"]{padding-left:17px}
            .slate-page-view-context-rail button[data-level="3"]{padding-left:26px}
            .slate-page-view-mode-control{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid rgba(148,163,184,.16);border-radius:6px;background:rgba(3,8,15,.72)}
            .slate-page-view-mode-control button,.slate-page-view-tool{height:24px;border:1px solid transparent;border-radius:4px;background:transparent;color:#8799ac;padding:0 8px;font:inherit;font-size:10px;cursor:pointer;white-space:nowrap}
            .slate-page-view-mode-control button:hover,.slate-page-view-tool:hover{background:rgba(148,163,184,.1);color:#e7eef5}
            .slate-page-view-mode-control button.is-active,.slate-page-view-tool.is-active{background:rgba(245,158,11,.13);border-color:rgba(245,158,11,.42);color:#f7d58a}
            .slate-page-view-tools{display:none;align-items:center;gap:3px;margin-left:4px;max-width:min(64vw,980px);overflow-x:auto;scrollbar-width:thin}.slate-page-view-group{display:inline-flex;align-items:center;gap:3px;padding-left:6px;margin-left:3px;border-left:1px solid rgba(148,163,184,.14)}
            .slate-page-view-zoom{width:86px;accent-color:#e6a91f}.slate-page-view-zoom-value{min-width:38px;text-align:center;color:#b8c6d1;font:10px ui-monospace,monospace}
            .slate-page-view-tools.is-visible{display:inline-flex}
            .slate-page-view-viewport{position:relative!important;overflow:hidden!important;background-color:#0a1119!important;background-image:linear-gradient(rgba(148,163,184,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.06) 1px,transparent 1px)!important;background-size:32px 32px!important;cursor:default!important}
            .slate-page-view-viewport.slate-page-view-no-grid{background-image:none!important}
            .slate-page-view-viewport.slate-page-view-has-rulers{padding-top:26px!important;padding-left:26px!important}
            .slate-page-view-world{display:block;width:760px;min-width:760px;min-height:980px;padding:54px 62px;box-sizing:border-box;background:#f5f7f8;color:#17212b;border:1px solid rgba(82,101,116,.42);border-radius:4px;box-shadow:0 24px 54px rgba(0,0,0,.48);transform-origin:0 0;will-change:transform;transition:transform .08s ease-out}.slate-page-view-world h1,.slate-page-view-world h2,.slate-page-view-world h3,.slate-page-view-world strong{color:#17212b!important}.slate-page-view-world p,.slate-page-view-world li,.slate-page-view-world td,.slate-page-view-world th{color:#273746!important}.slate-page-view-world table{border-color:rgba(82,101,116,.28)!important}.slate-page-view-world th{background:rgba(82,101,116,.09)!important}
            .slate-page-view-viewport.slate-page-view-panning .slate-page-view-world{transition:none}
            .slate-page-view-viewport.slate-page-view-loading:after{content:'Preparing page view…';position:absolute;inset:0;display:grid;place-items:center;background:rgba(5,10,15,.72);color:#9cafbf;font:11px ui-monospace,monospace;letter-spacing:.05em;z-index:30}
            .slate-page-view-ruler-top,.slate-page-view-ruler-left{position:absolute;z-index:8;background:rgba(12,23,33,.92);color:#8195a8;font:9px ui-monospace,monospace;pointer-events:auto}
            .slate-page-view-ruler-top{left:26px;right:0;top:0;height:26px;border-bottom:1px solid rgba(148,163,184,.18);background-image:repeating-linear-gradient(90deg,transparent 0 15px,rgba(148,163,184,.28) 15px 16px)}.slate-page-view-ruler-top span{position:absolute;top:3px;font:9px ui-monospace,monospace;color:#8195a8}.slate-page-view-ruler-top span:nth-child(1){left:4px}.slate-page-view-ruler-top span:nth-child(2){left:104px}.slate-page-view-ruler-top span:nth-child(3){left:204px}.slate-page-view-ruler-top span:nth-child(4){left:304px}.slate-page-view-ruler-top span:nth-child(5){left:404px}.slate-page-view-ruler-top span:nth-child(6){left:504px}.slate-page-view-ruler-top span:nth-child(7){left:604px}
            .slate-page-view-ruler-left{left:0;top:26px;bottom:0;width:26px;border-right:1px solid rgba(148,163,184,.18);background-image:repeating-linear-gradient(0deg,transparent 0 15px,rgba(148,163,184,.28) 15px 16px)}.slate-page-view-ruler-left span{position:absolute;left:3px;font:8px ui-monospace,monospace;color:#8195a8}.slate-page-view-ruler-left span:nth-child(1){top:3px}.slate-page-view-ruler-left span:nth-child(2){top:103px}.slate-page-view-ruler-left span:nth-child(3){top:203px}.slate-page-view-ruler-left span:nth-child(4){top:303px}.slate-page-view-ruler-left span:nth-child(5){top:403px}.slate-page-view-ruler-left span:nth-child(6){top:503px}.slate-page-view-ruler-left span:nth-child(7){top:603px}.slate-page-view-ruler-left span:nth-child(8){top:703px}.slate-page-view-ruler-left span:nth-child(9){top:803px}.slate-page-view-ruler-left span:nth-child(10){top:903px}
            .slate-page-view-corner{position:absolute;left:0;top:0;width:26px;height:26px;z-index:9;background:#0c1721;border-right:1px solid rgba(148,163,184,.18);border-bottom:1px solid rgba(148,163,184,.18)}
            .slate-page-view-guide{position:absolute;z-index:7;background:#58c9df;box-shadow:0 0 0 1px rgba(88,201,223,.18);pointer-events:none}
            .slate-page-view-guide.h{left:26px;right:0;height:1px}.slate-page-view-guide.v{top:26px;bottom:0;width:1px}
            .slate-page-view-measure{position:absolute;z-index:10;height:1px;background:#65d89b;transform-origin:0 50%;pointer-events:none}.slate-page-view-measure span{position:absolute;left:5px;top:-18px;padding:2px 5px;border:1px solid rgba(101,216,155,.4);border-radius:4px;background:#0e2a20;color:#9af4bf;font:9px ui-monospace,monospace;white-space:nowrap}
            .slate-page-view-minimap{position:absolute;right:12px;bottom:12px;width:116px;height:82px;z-index:12;border:1px solid rgba(148,163,184,.22);border-radius:7px;background:rgba(9,19,29,.86);box-shadow:0 8px 24px rgba(0,0,0,.32);pointer-events:none}.slate-page-view-minimap-page{position:absolute;left:35px;top:9px;width:44px;height:62px;border:1px solid rgba(230,238,245,.45);background:#dbe4ea}.slate-page-view-minimap-view{position:absolute;border:1px solid #e6a91f;background:rgba(230,169,31,.12)}
            .slate-page-view-hud{position:absolute;left:10px;bottom:10px;z-index:12;display:flex;gap:5px;pointer-events:none}.slate-page-view-hud span{padding:3px 6px;border:1px solid rgba(148,163,184,.18);border-radius:4px;background:rgba(9,19,29,.8);color:#9cafbf;font:9px ui-monospace,monospace}
            .slate-page-view-inspector{margin:8px 10px;border:1px solid rgba(148,163,184,.12);border-radius:6px;background:rgba(15,25,36,.42);overflow:hidden}.slate-page-view-inspector header{padding:10px 12px;border-bottom:1px solid rgba(148,163,184,.1);color:#b9c9d7;font-size:10px;font-weight:700;letter-spacing:.08em}.slate-page-view-inspector .row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;color:#8fa2b5;font-size:10px}.slate-page-view-inspector select{height:26px;max-width:118px;background:#0c1823;color:#dce5ec;border:1px solid rgba(148,163,184,.18);border-radius:4px;font-size:10px}.slate-page-view-inspector button{height:25px;padding:0 7px;background:transparent;color:#9dafbf;border:1px solid rgba(148,163,184,.16);border-radius:4px;font-size:10px}.slate-page-view-inspector button.is-active{color:#f7d58a;border-color:rgba(245,158,11,.42);background:rgba(245,158,11,.12)}
        `; doc.head.appendChild(style);
        const activePane = () => phase9Ctrl.getActivePane?.() === 'right' ? 'B' : 'A';
        const paneTarget = pane => pane === 'B' ? doc.getElementById('slate-phase9-right-pane') : doc.getElementById('reading-article-canvas');
        const ensureChrome = (target, pane, entry) => {
            if (!target) return;
            target.classList.toggle('slate-page-view-viewport', entry.state.mode === 'page');
            target.classList.toggle('slate-page-view-no-grid', entry.state.mode === 'page' && !entry.state.grid);
            target.classList.toggle('slate-page-view-has-rulers', entry.state.mode === 'page' && entry.state.rulers);
            target.classList.toggle('slate-page-view-loading', entry.state.mode === 'page' && !target.querySelector('.slate-page-view-world'));
            target.dataset.pageViewPane = pane;
            const overlaySelector = '.slate-page-view-ruler-top,.slate-page-view-ruler-left,.slate-page-view-corner,.slate-page-view-guide,.slate-page-view-measure,.slate-page-view-minimap,.slate-page-view-hud';
            if (entry.state.mode !== 'page') { const world = target.querySelector('.slate-page-view-world'); if (world) { while (world.firstChild) target.insertBefore(world.firstChild, world); world.remove(); } target.style.transform = ''; target.querySelectorAll(overlaySelector).forEach(e => e.remove()); return; }
            let world = target.querySelector('.slate-page-view-world');
            if (!world) { world = doc.createElement('div'); world.className = 'slate-page-view-world'; [...target.childNodes].forEach(node => { if (node.nodeType === 1 && node.matches(overlaySelector)) return; world.appendChild(node); }); target.insertBefore(world, target.firstChild); }
            target.classList.add('slate-page-view-loading');
            (doc.defaultView?.requestAnimationFrame || ((fn) => setTimeout(fn, 0)))(() => target.classList.remove('slate-page-view-loading'));
            const dimensions = pageDimensions(entry.state); world.style.width = `${dimensions.w}px`; world.style.minWidth = `${dimensions.w}px`; world.style.minHeight = `${dimensions.h}px`;
            world.style.transform = `translate(${entry.state.panX}px,${entry.state.panY}px) scale(${entry.state.zoom})`;
            if (!target.querySelector('.slate-page-view-ruler-top')) { const top = doc.createElement('div'); top.className = 'slate-page-view-ruler-top'; const left = doc.createElement('div'); left.className = 'slate-page-view-ruler-left'; const corner = doc.createElement('div'); corner.className = 'slate-page-view-corner'; target.append(top,left,corner); }
            const rulerTop = target.querySelector('.slate-page-view-ruler-top'); const rulerLeft = target.querySelector('.slate-page-view-ruler-left'); if (rulerTop && !rulerTop.querySelector('span')) rulerTop.innerHTML = '<span>0</span><span>100</span><span>200</span><span>300</span><span>400</span><span>500</span><span>600</span>'; if (rulerLeft && !rulerLeft.querySelector('span')) rulerLeft.innerHTML = '<span>0</span><span>100</span><span>200</span><span>300</span><span>400</span><span>500</span><span>600</span><span>700</span><span>800</span><span>900</span>';
            target.querySelectorAll('.slate-page-view-guide').forEach(e => e.remove());
            if (entry.state.guides) entry.state.guidesList.forEach(g => { const line = doc.createElement('div'); line.className = `slate-page-view-guide ${g.type}`; line.style[g.type === 'h' ? 'top' : 'left'] = `${(g.value * entry.state.zoom) + (g.type === 'h' ? entry.state.panY : entry.state.panX)}px`; target.appendChild(line); });
            target.querySelectorAll('.slate-page-view-measure').forEach(e => e.remove());
            if (entry.state.measure) { const m = entry.state.measure; const line = doc.createElement('div'); line.className = 'slate-page-view-measure'; const dx = m.x2 - m.x1, dy = m.y2 - m.y1; const px = Math.hypot(dx,dy); const label = entry.state.units === 'in' ? `${(px / 96).toFixed(2)} in` : entry.state.units === 'mm' ? `${(px / 96 * 25.4).toFixed(1)} mm` : `${Math.round(px)} px`; line.style.left = `${m.x1}px`; line.style.top = `${m.y1}px`; line.style.width = `${px}px`; line.style.transform = `rotate(${Math.atan2(dy,dx)}rad)`; line.innerHTML = `<span>${label}</span>`; target.appendChild(line); }
            if (entry.state.minimap && !target.querySelector('.slate-page-view-minimap')) { const mini = doc.createElement('div'); mini.className = 'slate-page-view-minimap'; mini.innerHTML = '<div class="slate-page-view-minimap-page"><div class="slate-page-view-minimap-view"></div></div>'; target.appendChild(mini); }
            const miniPage = target.querySelector('.slate-page-view-minimap-page'); const miniView = target.querySelector('.slate-page-view-minimap-view'); if (miniPage && miniView) { const scale = Math.min(44 / dimensions.w, 62 / dimensions.h); miniView.style.width = `${Math.min(44, Math.max(4, target.clientWidth / entry.state.zoom * scale))}px`; miniView.style.height = `${Math.min(62, Math.max(4, target.clientHeight / entry.state.zoom * scale))}px`; miniView.style.left = `${Math.max(0, 35 - entry.state.panX * scale)}px`; miniView.style.top = `${Math.max(0, 9 - entry.state.panY * scale)}px`; }
            if (!target.querySelector('.slate-page-view-hud')) { const hud = doc.createElement('div'); hud.className = 'slate-page-view-hud'; hud.innerHTML = `<span>${Math.round(entry.state.zoom * 100)}%</span><span>${entry.state.units}</span><span>${entry.state.preset} · ${entry.state.orientation}</span><span>${entry.state.tool.toUpperCase()}</span>`; target.appendChild(hud); } else { const hud = target.querySelector('.slate-page-view-hud'); hud.firstElementChild.textContent = `${Math.round(entry.state.zoom * 100)}%`; hud.children[1].textContent = entry.state.units; hud.children[2].textContent = `${entry.state.preset} · ${entry.state.orientation}`; hud.children[3].textContent = entry.state.tool.toUpperCase(); }
        };
        const persistAll = entry => save(entry.key, entry.state);
        const viewportBox = target => {
            if (!target) return { width: 1, height: 1 };
            const css = doc.defaultView?.getComputedStyle(target);
            const paddingX = (parseFloat(css?.paddingLeft) || 0) + (parseFloat(css?.paddingRight) || 0);
            const paddingY = (parseFloat(css?.paddingTop) || 0) + (parseFloat(css?.paddingBottom) || 0);
            const borderX = (parseFloat(css?.borderLeftWidth) || 0) + (parseFloat(css?.borderRightWidth) || 0);
            const borderY = (parseFloat(css?.borderTopWidth) || 0) + (parseFloat(css?.borderBottomWidth) || 0);
            return { width: Math.max(1, target.clientWidth - paddingX - borderX), height: Math.max(1, target.clientHeight - paddingY - borderY) };
        };
        const centerView = (entry, target) => {
            if (!target) return;
            const dimensions = pageDimensions(entry.state);
            const viewport = viewportBox(target);
            target.scrollLeft = 0;
            target.scrollTop = 0;
            entry.state.panX = Math.round((viewport.width - dimensions.w * entry.state.zoom) / 2);
            entry.state.panY = Math.round((viewport.height - dimensions.h * entry.state.zoom) / 2);
        };
        const fitPage = (entry, target) => {
            if (!target) return;
            const dimensions = pageDimensions(entry.state);
            const viewport = viewportBox(target);
            const margin = 34;
            entry.state.zoom = Math.max(.25, Math.min(2.5, Math.min((viewport.width - margin) / dimensions.w, (viewport.height - margin) / dimensions.h)));
            centerView(entry, target);
        };
        const fitWidth = (entry, target) => {
            if (!target) return;
            const dimensions = pageDimensions(entry.state);
            const viewport = viewportBox(target);
            entry.state.zoom = Math.max(.25, Math.min(2.5, (viewport.width - 34) / dimensions.w));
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
            if (!headings.length) { const empty = doc.createElement('div'); empty.style.cssText = 'padding:9px;color:#718698;font-size:10px'; empty.textContent = 'No headings in this document'; outline.appendChild(empty); }
            rail.appendChild(outline);
        };
        const ensureInspector = () => {
            const sidebar = doc.getElementById('right-sidebar'); if (!sidebar || sidebar.querySelector('.slate-page-view-inspector')) return;
            const card = doc.createElement('section'); card.className = 'slate-page-view-inspector'; card.innerHTML = '<header>PAGE VIEW</header><div class="row"><span>Preset</span><select data-page-inspector="preset"><option value="letter">US Letter</option><option value="a4">A4</option><option value="tabloid">Tabloid</option></select></div><div class="row"><span>Orientation</span><select data-page-inspector="orientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div><div class="row"><span>Units</span><select data-page-inspector="units"><option value="px">Pixels</option><option value="in">Inches</option><option value="mm">Millimeters</option></select></div><div class="row"><span>Rulers</span><button data-page-inspector="rulers">On</button></div><div class="row"><span>Grid</span><button data-page-inspector="grid">On</button></div><div class="row"><span>Guides</span><button data-page-inspector="guides">On</button></div><div class="row"><span>Minimap</span><button data-page-inspector="minimap">On</button></div>'; sidebar.appendChild(card);
            card.addEventListener('change', event => { const key = event.target.dataset.pageInspector; if (!key) return; const entry = stateFor(activePane()); entry.state[key] = event.target.value; persistAll(entry); applyAll(); });
            card.addEventListener('click', event => { const btn = event.target.closest('button[data-page-inspector]'); if (!btn) return; const key = btn.dataset.pageInspector; const entry = stateFor(activePane()); entry.state[key] = !entry.state[key]; persistAll(entry); applyAll(); });
            card.addEventListener('change', event => { const select = event.target.closest('select[data-page-inspector]'); if (!select) return; const key = select.dataset.pageInspector; const entry = stateFor(activePane()); entry.state[key] = select.value; centerView(entry, paneTarget(activePane())); persistAll(entry); applyAll(); });
        };
        const updateInspector = () => { const card = doc.querySelector('.slate-page-view-inspector'); if (!card) return; const entry = stateFor(activePane()); card.querySelectorAll('select[data-page-inspector]').forEach(el => { el.value = entry.state[el.dataset.pageInspector] || el.value; }); card.querySelectorAll('button[data-page-inspector]').forEach(btn => { const on = !!entry.state[btn.dataset.pageInspector]; btn.textContent = on ? 'On' : 'Off'; btn.classList.toggle('is-active', on); }); };
        const updateToolbar = () => {
            const controls = doc.getElementById('slate-phase9-workspace-controls'); if (!controls) return;
            let mode = controls.querySelector('.slate-page-view-mode-control');
            if (!mode) { mode = doc.createElement('div'); mode.className = 'slate-page-view-mode-control'; mode.innerHTML = '<button type="button" data-page-mode="read">READ</button><button type="button" data-page-mode="page">PAGE VIEW</button><span class="slate-page-view-tools"><span class="slate-page-view-group"><button class="slate-page-view-tool" data-page-tool="select">Select</button><button class="slate-page-view-tool" data-page-tool="pan">Pan</button><button class="slate-page-view-tool" data-page-tool="measure">Measure</button></span><span class="slate-page-view-group"><button class="slate-page-view-tool" data-page-tool="fit">Fit Page</button><button class="slate-page-view-tool" data-page-tool="fit-width">Fit Width</button><button class="slate-page-view-tool" data-page-tool="center">Center</button><button class="slate-page-view-tool" data-page-tool="actual">100%</button><button class="slate-page-view-tool" data-page-tool="reset">Reset View</button><button class="slate-page-view-tool" data-page-tool="zoom-out">−</button><input class="slate-page-view-zoom" data-page-zoom type="range" min="25" max="250" step="1" aria-label="Page zoom"><span class="slate-page-view-zoom-value" data-page-zoom-value>108%</span><button class="slate-page-view-tool" data-page-tool="zoom-in">＋</button></span><span class="slate-page-view-group"><button class="slate-page-view-tool" data-page-tool="rulers">Rulers</button><button class="slate-page-view-tool" data-page-tool="grid">Grid</button><button class="slate-page-view-tool" data-page-tool="guides">Guides</button><button class="slate-page-view-tool" data-page-tool="clear-guides">Clear Guides</button></span><span class="slate-page-view-group"><button class="slate-page-view-tool" data-page-tool="clear-measure">Clear Measure</button></span></span>'; controls.insertBefore(mode, controls.firstChild); }
            const entry = stateFor(activePane()); mode.querySelectorAll('[data-page-mode]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.pageMode === entry.state.mode)); mode.querySelector('.slate-page-view-tools')?.classList.toggle('is-visible', entry.state.mode === 'page'); mode.querySelectorAll('[data-page-tool]').forEach(btn => btn.classList.toggle('is-active', (btn.dataset.pageTool === 'grid' && entry.state.grid) || (btn.dataset.pageTool === 'guides' && entry.state.guides) || (btn.dataset.pageTool === 'rulers' && entry.state.rulers) || btn.dataset.pageTool === entry.state.tool)); const zoom = mode.querySelector('[data-page-zoom]'); const zoomValue = mode.querySelector('[data-page-zoom-value]'); if (zoom) zoom.value = String(Math.round(entry.state.zoom * 100)); if (zoomValue) zoomValue.textContent = `${Math.round(entry.state.zoom * 100)}%`; ensureInspector(); updateInspector();
            if (!mode.__slatePageViewEventsBound) {
                mode.__slatePageViewEventsBound = true;
                mode.dataset.bound = 'true';
                mode.addEventListener('input', event => { if (!event.target.matches('[data-page-zoom]')) return; const current = stateFor(activePane()); current.state.zoom = Math.max(.25, Math.min(2.5, Number(event.target.value) / 100)); centerView(current, paneTarget(activePane())); persistAll(current); applyAll(); }, true);
                mode.addEventListener('click', event => { const modeBtn = event.target.closest?.('[data-page-mode]'); const toolBtn = event.target.closest?.('[data-page-tool]'); const current = stateFor(activePane()); if (!modeBtn && !toolBtn) return; if (modeBtn) current.state.mode = modeBtn.dataset.pageMode; if (toolBtn) { const t = toolBtn.dataset.pageTool; const target = paneTarget(activePane()); if (t === 'select' || t === 'pan' || t === 'measure') current.state.tool = t; if (t === 'fit') fitPage(current, target); if (t === 'fit-width') fitWidth(current, target); if (t === 'center') centerView(current, target); if (t === 'reset') { current.state.zoom = .76; centerView(current, target); } if (t === 'actual') { current.state.zoom = 1; centerView(current, target); } if (t === 'zoom-in') current.state.zoom = Math.min(2.5, current.state.zoom * 1.1); if (t === 'zoom-out') current.state.zoom = Math.max(.25, current.state.zoom / 1.1); if (t === 'rulers') current.state.rulers = !current.state.rulers; if (t === 'grid') current.state.grid = !current.state.grid; if (t === 'guides') current.state.guides = !current.state.guides; if (t === 'clear-guides') current.state.guidesList = []; if (t === 'clear-measure') current.state.measure = null; } persistAll(current); applyAll(); }, true);
            }
        };
        const applyAll = () => { const pageMode = ['A','B'].some(pane => stateFor(pane).state.mode === 'page'); doc.documentElement.classList.toggle('slate-page-view-root', pageMode); doc.body.classList.toggle('slate-page-view-focused', pageMode); ['A','B'].forEach(pane => { const entry = stateFor(pane); ensureChrome(paneTarget(pane), pane, entry); }); updateToolbar(); updateInspector(); if (pageMode) updateContextRail(); };
        const observerCtor = doc.defaultView?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
        const observerTarget = doc.body || doc.documentElement;
        const observerOwner = observerTarget?.ownerDocument?.defaultView || doc.defaultView || window;
        const observerNode = observerOwner?.Node;
        const observer = typeof observerCtor === 'function' ? new observerCtor(() => { if (!doc.__slatePageViewerApplying) { doc.__slatePageViewerApplying = true; setTimeout(() => { doc.__slatePageViewerApplying = false; applyAll(); }, 0); } }) : null;
        if (observer && observerTarget && observerNode && observerTarget instanceof observerNode && observerTarget.nodeType === 1 && observerTarget.isConnected) {
            observer.observe(observerTarget, { childList: true, subtree: true });
            doc.__slatePageViewerObserver = observer;
        }
        doc.addEventListener('keydown', event => { const target = event.target.closest?.('[data-page-view-pane]'); if (!target || stateFor(target.dataset.pageViewPane).state.mode !== 'page') return; const entry = stateFor(target.dataset.pageViewPane); const key = event.key.toLowerCase(); if (key === 'h' || key === 'v') entry.state.tool = key === 'h' ? 'pan' : 'select'; else if (key === 'm') entry.state.tool = 'measure'; else if (key === '0') { entry.state.zoom = .75; centerView(entry, target); } else if (key === '1') { entry.state.zoom = 1; centerView(entry, target); } else if (key === '+' || key === '=') entry.state.zoom = Math.min(2.5, entry.state.zoom * 1.1); else if (key === '-') entry.state.zoom = Math.max(.25, entry.state.zoom / 1.1); else return; event.preventDefault(); persistAll(entry); applyAll(); }, true);
        doc.addEventListener('wheel', event => { const target = event.target.closest?.('[data-page-view-pane]'); if (!target || stateFor(target.dataset.pageViewPane).state.mode !== 'page') return; const entry = stateFor(target.dataset.pageViewPane); const rect = target.getBoundingClientRect(); const cx = event.clientX - rect.left, cy = event.clientY - rect.top; const old = entry.state.zoom; const next = Math.max(.25, Math.min(2.5, old * (event.deltaY < 0 ? 1.08 : .92))); entry.state.panX = cx - ((cx - entry.state.panX) / old) * next; entry.state.panY = cy - ((cy - entry.state.panY) / old) * next; entry.state.zoom = next; persistAll(entry); applyAll(); event.preventDefault(); }, { passive: false });
        panes().forEach(target => { target.addEventListener('pointerdown', event => { if (!target.classList.contains('slate-page-view-viewport')) return; const entry = stateFor(target.dataset.pageViewPane); const rect = target.getBoundingClientRect(); if (entry.state.tool === 'measure' && event.button === 0) { const start = { x: event.clientX - rect.left, y: event.clientY - rect.top }; const move = e => { entry.state.measure = { x1: start.x, y1: start.y, x2: e.clientX - rect.left, y2: e.clientY - rect.top }; applyAll(); }; const end = () => { target.releasePointerCapture?.(event.pointerId); target.removeEventListener('pointermove', move); persistAll(entry); }; target.setPointerCapture?.(event.pointerId); target.addEventListener('pointermove', move); target.addEventListener('pointerup', end, { once: true }); event.preventDefault(); return; } if (entry.state.tool !== 'pan' && event.button !== 1) return; const sx = event.clientX, sy = event.clientY, ox = entry.state.panX, oy = entry.state.panY; target.classList.add('slate-page-view-panning'); const move = e => { entry.state.panX = ox + e.clientX - sx; entry.state.panY = oy + e.clientY - sy; applyAll(); }; const end = () => { target.classList.remove('slate-page-view-panning'); target.releasePointerCapture?.(event.pointerId); target.removeEventListener('pointermove', move); persistAll(entry); }; target.setPointerCapture?.(event.pointerId); target.addEventListener('pointermove', move); target.addEventListener('pointerup', end, { once: true }); event.preventDefault(); }); });
        let delegatedPan = null; let spacePressed = false;
        doc.addEventListener('keydown', event => { if (event.code === 'Space') spacePressed = true; }, true);
        doc.addEventListener('keyup', event => { if (event.code === 'Space') spacePressed = false; }, true);
        doc.addEventListener('pointerdown', event => { const target = event.target.closest?.('[data-page-view-pane]'); if (!target || !target.classList.contains('slate-page-view-viewport')) return; const entry = stateFor(target.dataset.pageViewPane); if (entry.state.mode !== 'page' || (entry.state.tool !== 'pan' && event.button !== 1 && !spacePressed)) return; delegatedPan = { target, entry, sx: event.clientX, sy: event.clientY, ox: entry.state.panX, oy: entry.state.panY }; target.classList.add('slate-page-view-panning'); event.preventDefault(); }, true);
        doc.addEventListener('pointermove', event => { if (!delegatedPan) return; delegatedPan.entry.state.panX = delegatedPan.ox + event.clientX - delegatedPan.sx; delegatedPan.entry.state.panY = delegatedPan.oy + event.clientY - delegatedPan.sy; applyAll(); }, true);
        doc.addEventListener('pointerup', () => { if (!delegatedPan) return; delegatedPan.target.classList.remove('slate-page-view-panning'); persistAll(delegatedPan.entry); delegatedPan = null; }, true);
        doc.addEventListener('pointerdown', event => { const ruler = event.target.closest?.('.slate-page-view-ruler-top,.slate-page-view-ruler-left'); if (!ruler) return; const target = ruler.closest('[data-page-view-pane]'); if (!target) return; const entry = stateFor(target.dataset.pageViewPane); const rect = target.getBoundingClientRect(); const type = ruler.classList.contains('slate-page-view-ruler-top') ? 'h' : 'v'; const value = type === 'h' ? event.clientY - rect.top : event.clientX - rect.left; if (entry.state.guides) { entry.state.guidesList = [...entry.state.guidesList, { type, value }]; persistAll(entry); applyAll(); } event.preventDefault(); });
        const api = { apply: applyAll, stateFor, setMode: (pane, mode) => { const entry = stateFor(pane); entry.state.mode = mode; persistAll(entry); applyAll(); } }; doc.__slatePageViewer = api; doc.__slatePageViewerReady = true; applyAll(); return api;
    }

    function createEditorBridge(frame) {
        if (!frame) return false;
        const doc = frame.contentDocument || frame.contentWindow?.document;
        if (!doc || !doc.body) return false;
        if (doc.__slateNotesEditorBridgeMounted) return true;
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

        // The bundled reader schedules an optional live Notion sync for any
        // non-empty `url`, including malformed placeholders. Gate only that
        // invalid optional request; valid imports still reach the server's
        // strict URL validation unchanged.
        const view = doc.defaultView;
        if (view && !view.__slateNotesOptionalSyncGuard) {
            const nativeFetch = view.fetch.bind(view);
            view.fetch = (input, init = {}) => {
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
            view.__slateNotesOptionalSyncGuard = true;
        }

        const rootEl = doc.getElementById('root');
        if (!rootEl || !doc.getElementById('left-sidebar') || !doc.querySelector('main') || !doc.getElementById('right-sidebar')) return false;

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
                    session.workingContent = surface.innerHTML;
                    session.dirty = true;
                    session.syncState = 'DIRTY';
                }
                clearTimeout(autosaveTimer);
                // Keep an independent durable recovery draft while the editor is dirty.
                requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: idInfo.source, id: idInfo.id }, content: surface.innerHTML, editorSessionId: surface.dataset.slateSessionId || null, reason: 'DIRTY' }) }).catch(() => {});
                autosaveTimer = setTimeout(() => {
                    localStorage.setItem(idInfo.key, surface.innerHTML);
                    if (idInfo.source === 'local' && navigatorCtrl?.getLocalNotes) {
                        const notes = navigatorCtrl.getLocalNotes();
                        const targetNote = notes.find(n => n.id === idInfo.id);
                        if (targetNote) {
                            targetNote.content = surface.innerHTML;
                            targetNote.updatedAt = new Date().toISOString();
                            saveStoredLocalNotes(notes);
                            requestSlateNotesHistory('/api/slate-notes/history/snapshots', { method: 'POST', body: JSON.stringify({ documentIdentity: { source: 'local', id: idInfo.id }, title: targetNote.title, content: surface.innerHTML, metadata: targetNote.storyMetadata, storyRelationships: targetNote.relationships, reason: 'AUTO', editorSessionId: surface.dataset.slateSessionId || null }) }).catch(() => {});
                        }
                    }
                    if (idInfo.source === 'local') {
                        navigatorCtrl?.setDirty?.(idInfo.id, false);
                    }
                    requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'DELETE', body: JSON.stringify({ source: idInfo.source, documentId: idInfo.id }) }).catch(() => {});
                    inspectorCtrl?.refresh?.();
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
                if (e.target.closest('[data-recovery-compare]')) { doc.defaultView.alert(`RECOVERY DRAFT differs by ${requestSlateNotesHistory ? 'available' : 'unknown'} content; choose RECOVER or DISCARD.`); }
                if (e.target.closest('[data-recovery-discard]')) { await requestSlateNotesHistory('/api/slate-notes/recovery', { method: 'DELETE', body: JSON.stringify({ source: active.source || 'local', documentId: active.id }) }).catch(() => {}); banner.remove(); }
            });
            doc.body.appendChild(banner);
        }).catch(() => {});

        doc.__slateNotesEditorBridgeMounted = true;
        doc.__slateNotesEditorLifecycle = 'READY';

        return true;
    }

    VAM.mountSlateNotesEditor = function mountSlateNotesEditor(frame) {
        if (!frame) return;
        frame.__slateNotesEditorLifecycle = 'IFRAME_LOADING';
        let attempts = 0;
        const attempt = () => {
            if (createEditorBridge(frame)) { frame.__slateNotesEditorLifecycle = 'READY'; return; }
            if (attempts++ > 60) { frame.__slateNotesEditorLifecycle = 'ERROR'; return; }
            setTimeout(attempt, 150);
        };
        if (!frame.dataset.slateEditorLoadBound) {
            frame.dataset.slateEditorLoadBound = 'true';
            frame.addEventListener('load', () => { frame.__slateNotesEditorLifecycle = 'READER_READY'; attempt(); });
        }
        attempt();
    };
})();
