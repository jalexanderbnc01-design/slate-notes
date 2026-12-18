# Changelog

## 1.1.0 - 2026-12-17

Synchronization with the Slate OS integrated implementation (R1–R8 and the W1 foundations-repair phase). Same application, verified against the running integrated runtime.

### Design system
- Graphite Glass design system: single authoritative token source (`src/styles/tokens.css`, `--sn-*`), palette `#101012` app / `#18181A` navigator / `#1C1C1E` canvas / `#262628` elevated / `#303033` hover, `#F2F2F3`/`#A1A1A6` text, `#FF9038` accent reserved for selection, focus and primary actions.
- Glass material system (blur 20px, inner highlight, `@supports` fallback) for menus, toolbars, popovers and dialogs; sidebars and document canvas stay opaque.
- Monochrome line-icon treatment for controls; emoji removed from application chrome; document icons preserved.

### Workspace and navigation
- Unified 44px workspace header with integrated document tabs; consolidated View and Layout dropdown menus.
- Notion-first Navigator: continuous file tree with lazy-loaded branches, pagination, refresh, expansion persistence, active-document reveal; secondary sources (Local, Obsidian, Google) below it.
- Custom groups: nesting, drag-and-drop (references only — source documents are never moved or deleted), icons/colors, overflow menus, export/import.
- Story Vault as a workspace mode with a workspace selector and structured story tree (Dashboard, Bible, Timeline, Cast, Places); legacy dashboard-style navigation removed.
- Non-overlapping Navigator/Inspector collapse toggles with dedicated reserved slots; unified Navigator shell across Personal and Story Vault modes.

### Reading and editing
- Reading modes: Read View, Page View (paper presets, rulers, guides, measure, minimap, per-pane state), RSVP, Bionic Reader, Focus Mode, Audio Reader (TTS), auto-scroll.
- Editor: contenteditable surface with formatting toolbar, 650 ms autosave, recovery drafts, snapshots and version history with compare, restore, undo and restore-as-copy.
- Independent split-pane document sessions with per-pane identity; session/tab restoration across reloads.
- Inspector with Details / Outline / AI tabs bound to the active pane; outline navigation with active-heading highlighting.
- Import (Notion URL/tree/databases, paste with AI enhancement, Obsidian vault); export to Markdown and print/PDF; styled dialogs replace all native `alert`/`confirm`/`prompt`.

### AI and safety
- Inspector AI with document-aware context (selection, related story entities, manual additional references, per-item toggles, per-message context snapshot), proposals with `BEFORE_AI_APPLY` snapshots, provider status badge, per-document conversation persistence.
- AI usage gate blocking automatic inference on startup and document open (`AIApprovalDialog`); story quick actions (continuity check, contradiction finder, extraction).
- Reset clears only Slate Notes storage keys (curated list enforced by test) — never other Slate apps' data or credentials.

### Performance and CSS
- CSS consolidation: dead/inert rules removed, `!important` count reduced (704 → 429 measured live during R7), single token source, deterministic stylesheet order, React components own their presentation (header, sidebars, main column).
- Idle mutation activity eliminated (1 Hz sync countdown isolated into a leaf component); host file-index/watcher load fixes.

### Fixed in this sync
- Reset coverage: `slate_recent_docs` (PagesMenu recents) added to the Notes-owned storage key list (caught by the R7 integrity test).
- Inspector header row with dedicated collapse button (no overlap with panel titles).

### Known limitations
- `tests/integrated/` requires a Slate OS checkout and is not run by the standalone npm scripts.
- Export HTML / Plain Text buttons are present but not yet wired; generic `.md` file upload import is not implemented.
- Google Docs read relies on a host route that is only available in the Slate OS integration.
- The bundle exceeds 500 kB minified (Vite warning); code-splitting is future work.

## 1.0.0 - 2026-12-17

- Initial standalone Slate Notes extraction.
- Replaced private workspace registry and embedded credential with synthetic public examples.
- Added standalone runtime documentation and public-repository exclusions.
- Restored the production bridge-driven Story Vault, contextual workspace, navigator, and split-pane UI through a standalone iframe shell.
