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
    <div className={`glass-companion-card p-4 rounded-xl border border-white/[0.09] bg-[#202124]/80 backdrop-blur-xl text-[#F1F1F1] ${theme.shadow} space-y-4 font-sans select-none`} id="highlights-notes-panel">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
        <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider font-semibold text-[#FF8C32]">
          <BookMarked className="w-4 h-4" />
          <span>My Notes & Highlights</span>
        </div>
        <span className="text-[10px] font-mono text-[#A0A0A0] bg-white/[0.06] px-2 py-0.5 rounded-full tabular-nums">
          {docHighlights.length} Saved
        </span>
      </div>

      {/* Highlights List */}
      {docHighlights.length === 0 ? (
        <div className="text-center py-6 space-y-2">
          <p className="text-xs leading-relaxed text-[#A0A0A0]">
            No highlights saved yet.
          </p>
          <p className="text-[10px] text-[#585A60] leading-normal">
            Select any text inside the main reader to save highlights and margin notes.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5 max-h-[50vh] overflow-y-auto scrollbar-thin pr-1">
          {docHighlights.map((highlight) => (
            <div 
              key={highlight.id} 
              className="p-3 rounded-xl border border-white/[0.07] bg-[#18191B] hover:bg-[#292B2E]/60 transition-all space-y-2.5"
              id={`highlight-item-${highlight.id}`}
            >
              {/* Highlighted text snippet */}
              <div className="relative pl-3 border-l-2" style={{ borderLeftColor: highlight.color }}>
                <p className="text-xs leading-relaxed text-[#F1F1F1] italic font-serif">
                  "{highlight.text}"
                </p>
              </div>

              {/* Note / Annotation block */}
              <div className="space-y-1.5 pt-1 border-t border-white/[0.07]">
                {editingId === highlight.id ? (
                  <div className="flex gap-1.5 items-center">
                    <input
                      type="text"
                      value={editNoteText}
                      onChange={(e) => setEditNoteText(e.target.value)}
                      placeholder="Add margin annotation..."
                      className="flex-1 text-[11px] px-2 py-1 rounded bg-[#151618] border border-white/[0.09] text-[#F1F1F1] focus:outline-none focus:border-[#FF8C32]"
                      id="input-edit-annotation"
                    />
                    <button
                      onClick={() => saveEditing(highlight.id)}
                      className="p-1 rounded bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] transition-all cursor-pointer"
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
                        <p className="text-[11px] text-[#FF8C32] leading-relaxed">
                          📝 {highlight.note}
                        </p>
                      ) : (
                        <p className="text-[10px] text-[#585A60] italic">
                          No notes written. Click edit to add a note.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => startEditing(highlight.id, highlight.note || "")}
                        className="p-1 rounded hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-all cursor-pointer"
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
              <div className="flex items-center justify-between text-[10px] font-mono text-[#A0A0A0] pt-1 border-t border-white/[0.07]">
                <span>{new Date(highlight.createdAt).toLocaleDateString()}</span>
                <div className="flex items-center gap-2">
                  {isNotionConnected && onPushHighlightToNotion && (
                    <button
                      onClick={() => onPushHighlightToNotion(highlight)}
                      className="text-[10px] text-[#FF8C32] hover:text-[#ffa55c] flex items-center gap-0.5 font-bold transition-colors cursor-pointer"
                      title="Push this highlight to official Notion page"
                      id="btn-push-to-notion"
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>Sync Notion</span>
                    </button>
                  )}
                  <button
                    onClick={() => onDeleteHighlight(highlight.id)}
                    className="p-1 rounded hover:bg-red-500/10 text-[#A0A0A0] hover:text-red-400 transition-all cursor-pointer"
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
