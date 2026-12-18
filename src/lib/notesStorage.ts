/* R7.6: the browser storage that belongs to Slate Notes.
 *
 * The Notes frame shares Slate's origin (localhost:3002), so
 * localStorage.clear() would also wipe every other Slate app's data and any
 * Slate OS settings kept there. "Reset all Notes data" removes only the keys
 * listed here. tests/slate-notes-r7-css-integrity.test.cjs fails if Notes
 * source starts using a storage key this list does not cover.
 *
 * Deliberately not a "slate_notes_" prefix: other Slate apps use keys that
 * start with it (e.g. sports-predictor-pro's slate_notes_resizable_panel_demo_v1).
 */

export const NOTES_STORAGE_KEYS: readonly string[] = Object.freeze([
  // React reader
  "notion_integration_token",
  "notion_last_checked_times",
  "notion_last_synced_at",
  "notion_link_statuses",
  "notion_reskinner_library",
  "slate_cyber_clips",
  "slate_cyber_factions",
  "slate_cyber_tasks",
  "slate_recent_docs",
  // Editor bridge
  "slate_inspector_sections_v1",
  "slate_notes_acceptance_backup_v1",
  "slate_notes_active_tab_v1",
  "slate_notes_ai_chats_v1",
  "slate_notes_document_status_v1",
  "slate_notes_reading_state_v1",
  "slate_notes_custom_groups_expanded_v1",
  "slate_notes_custom_groups_v1",
  "slate_notes_custom_groups_v1_last_good",
  "slate_notes_inspector_collapsed_v1",
  "slate_notes_inspector_tab_v1",
  "slate_notes_inspector_width_v1",
  "slate_notes_local_library_v1",
  "slate_notes_nav_collapsed_v1",
  "slate_notes_nav_expanded_nodes_v1",
  "slate_notes_nav_state_v1",
  "slate_notes_nav_width_v1",
  "slate_notes_navigation_v1",
  "slate_notes_navigator_prefs_v1",
  "slate_notes_notion_tree_expanded_v1",
  "slate_notes_open_tabs_v1",
  "slate_notes_page_view_defaults_v1",
  "slate_notes_page_view_v1",
  "slate_notes_read_width_v1",
  "slate_notes_workspace_v1",
  // Phase 2 studio preferences
  "slate_notes_ui_density_v1",
  "slate_notes_glass_blur_v1",
  "slate_notes_diagnostics_expanded_v1",
  "slate_notes_compare_mode_v1",
  // Bot system (Section 1.8)
  "slate_notes_bots_v1",
  "slate_notes_bot_approvals_v1",
  "slate_notes_bot_history_v1",
  "slate_notes_bot_workflows_v1",
  "slate_notes_bot_settings_v1",
  // Shell window host state for the Notes window
  "slate_notes_active_page",
  "slate_notes_search",
]);

/* Families of keys Notes creates per document or per setting. Only Notes
 * uses these prefixes. */
export const NOTES_STORAGE_PREFIXES: readonly string[] = Object.freeze([
  "stylo_",
  "notion_reader_summary_cache_",
  "slate-notes-editor-document-v2:",
]);

export function isNotesStorageKey(key: string): boolean {
  return NOTES_STORAGE_KEYS.includes(key) || NOTES_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** Removes every Notes-owned key and returns how many were removed. */
export function clearNotesStorage(storage: Storage = window.localStorage): number {
  const doomed: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key !== null && isNotesStorageKey(key)) doomed.push(key);
  }
  doomed.forEach((key) => storage.removeItem(key));
  return doomed.length;
}
