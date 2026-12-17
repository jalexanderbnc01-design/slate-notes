import { useState } from "react";
import { HighlightNote, ReadingTheme } from "../types";
import { BookMarked, Trash2, Edit2, Check, ExternalLink, Sparkles, PlusCircle } from "lucide-react";

interface HighlightsListProps {
  theme: ReadingTheme;
  docId: string;
  highlights: HighlightNote[];
  onDeleteHighlight: (id: string) => void;
  onUpdateHighlightNote: (id: string, note: string) => void;
  onPushHighlightToNotion?: (highlight: HighlightNote) => void;
  isNotionConnected?: boolean;
}

export default function HighlightsList({
  theme,
  docId,
  highlights,
  onDeleteHighlight,
  onUpdateHighlightNote,
  onPushHighlightToNotion,
  isNotionConnected = false
}: HighlightsListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNoteText, setEditNoteText] = useState("");

  const docHighlights = highlights.filter(h => h.docId === docId);

  const startEditing = (id: string, currentNote: string) => {
    setEditingId(id);
    setEditNoteText(currentNote || "");
  };

  const saveEditing = (id: string) => {
    onUpdateHighlightNote(id, editNoteText);
    setEditingId(null);
  };

  return (
    <div className={`p-4 rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md text-white ${theme.shadow} space-y-4 font-sans select-none`} id="highlights-notes-panel">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider font-semibold text-amber-500">
          <BookMarked className="w-4 h-4" />
          <span>My Notes & Highlights</span>
        </div>
        <span className="text-[10px] font-mono text-neutral-400 bg-white/5 px-2 py-0.5 rounded-full">
          {docHighlights.length} Saved
        </span>
      </div>

      {/* Highlights List */}
      {docHighlights.length === 0 ? (
        <div className="text-center py-6 space-y-2">
          <p className="text-xs opacity-70 leading-relaxed text-neutral-300">
            No highlights saved yet.
          </p>
          <p className="text-[10px] opacity-45 leading-normal">
            Simply select/highlight any text inside the main reader to save your favorites and write margin notes!
          </p>
        </div>
      ) : (
        <div className="space-y-3.5 max-h-[50vh] overflow-y-auto scrollbar-thin pr-1">
          {docHighlights.map((highlight) => (
            <div 
              key={highlight.id} 
              className="p-3 rounded-lg border border-white/5 bg-black/15 hover:bg-black/25 transition-all space-y-2.5"
              id={`highlight-item-${highlight.id}`}
            >
              {/* Highlighted text snippet */}
              <div className="relative pl-3 border-l-2" style={{ borderLeftColor: highlight.color }}>
                <p className="text-xs leading-relaxed text-neutral-200 italic font-serif">
                  "{highlight.text}"
                </p>
              </div>

              {/* Note / Annotation block */}
              <div className="space-y-1.5 pt-1 border-t border-white/5">
                {editingId === highlight.id ? (
                  <div className="flex gap-1.5 items-center">
                    <input
                      type="text"
                      value={editNoteText}
                      onChange={(e) => setEditNoteText(e.target.value)}
                      placeholder="Add margin annotation..."
                      className="flex-1 text-[11px] px-2 py-1 rounded bg-[#121212] border border-white/10 text-white focus:outline-none focus:border-amber-500"
                      id="input-edit-annotation"
                    />
                    <button
                      onClick={() => saveEditing(highlight.id)}
                      className="p-1 rounded bg-amber-600 hover:bg-amber-700 text-white transition-all cursor-pointer"
                      title="Save note"
                      id="btn-save-annotation"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="group flex justify-between items-start gap-2">
                    <div className="space-y-0.5 flex-1">
                      {highlight.note ? (
                        <p className="text-[11px] text-amber-200/95 leading-relaxed">
                          📝 {highlight.note}
                        </p>
                      ) : (
                        <p className="text-[10px] text-neutral-500 italic">
                          No notes written. Click edit to add a note.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => startEditing(highlight.id, highlight.note || "")}
                        className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer"
                        title="Edit note"
                        id="btn-edit-annotation"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400 pt-1 border-t border-white/5">
                <span>{new Date(highlight.createdAt).toLocaleDateString()}</span>
                <div className="flex items-center gap-2">
                  {isNotionConnected && onPushHighlightToNotion && (
                    <button
                      onClick={() => onPushHighlightToNotion(highlight)}
                      className="text-[10px] text-amber-500 hover:text-amber-400 flex items-center gap-0.5 font-bold transition-colors cursor-pointer"
                      title="Push this highlight to official Notion page"
                      id="btn-push-to-notion"
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>Sync Notion</span>
                    </button>
                  )}
                  <button
                    onClick={() => onDeleteHighlight(highlight.id)}
                    className="p-1 rounded hover:bg-red-500/10 text-neutral-400 hover:text-red-400 transition-all cursor-pointer"
                    title="Delete highlight"
                    id="btn-delete-highlight"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
