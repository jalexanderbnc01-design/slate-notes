import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { appDialog, settleDialog, subscribeDialogs, type DialogRequest } from "../lib/appDialog";

declare global {
  interface Document {
    __slateDialogs?: typeof appDialog;
  }
}

/* R7.6: renders the head of the dialog queue (see lib/appDialog.ts).
 * Graphite Glass styling, focus kept inside the dialog, Escape cancels,
 * Enter in the text field confirms. Sits above every bridge overlay. */
export default function AppDialogHost() {
  const [queue, setQueue] = useState<readonly DialogRequest[]>([]);

  useEffect(() => subscribeDialogs(setQueue), []);

  useEffect(() => {
    document.__slateDialogs = appDialog;
    return () => {
      if (document.__slateDialogs === appDialog) delete document.__slateDialogs;
    };
  }, []);

  const current = queue[0];
  if (!current) return null;
  return <DialogPanel key={current.id} request={current} />;
}

function DialogPanel({ request }: { request: DialogRequest }) {
  const { id, kind, title, message, tone = "default", placeholder, inputLabel } = request;
  const [value, setValue] = useState(request.defaultValue ?? "");
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();

  const confirmLabel = request.confirmLabel ?? (kind === "alert" ? "OK" : kind === "prompt" ? "Save" : "Confirm");
  const cancelLabel = request.cancelLabel ?? "Cancel";
  const danger = tone === "danger";

  const cancel = () => settleDialog(id, kind === "confirm" ? false : kind === "prompt" ? null : undefined);
  const confirm = () => settleDialog(id, kind === "confirm" ? true : kind === "prompt" ? value : undefined);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (kind === "prompt") {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (danger) cancelRef.current?.focus();
    else confirmRef.current?.focus();
    return () => {
      if (previous && previous.isConnected) previous.focus?.({ preventScroll: true });
    };
  }, [kind, danger]);

  // Capture phase so Settings, the editor and bridge shortcuts never see
  // keys meant for the dialog.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      if (event.key === "Enter" && event.target === inputRef.current) {
        event.preventDefault();
        event.stopPropagation();
        confirm();
        return;
      }
      if (event.key === "Tab") {
        const focusables = Array.from(
          panelRef.current?.querySelectorAll<HTMLElement>("input, button") ?? [],
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const inside = panelRef.current?.contains(document.activeElement);
        if (event.shiftKey && (document.activeElement === first || !inside)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <div
      className="fixed inset-0 z-[2147483640] flex items-center justify-center p-4"
      id="slate-app-dialog"
      data-dialog-kind={kind}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={cancel} aria-hidden="true" />
      <div
        ref={panelRef}
        role={kind === "prompt" ? "dialog" : "alertdialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
        className="relative w-full max-w-[420px] rounded-xl border border-white/[0.09] bg-[#202124] text-[#F2F2F3] shadow-[0_24px_60px_rgba(0,0,0,0.7)]"
      >
        <div className="flex items-start gap-3 px-5 pt-5">
          {danger && (
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5484D]/30 bg-[#E5484D]/15 text-[#E5484D]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-sm font-semibold leading-6 tracking-tight">
              {title}
            </h2>
            {message && (
              <p id={messageId} className="mt-1 whitespace-pre-line break-words text-[13px] leading-5 text-[#A1A1A6]">
                {message}
              </p>
            )}
          </div>
        </div>

        {kind === "prompt" && (
          <div className="px-5 pt-4">
            {inputLabel && (
              <label htmlFor={`${titleId}-input`} className="mb-1.5 block text-xs font-medium text-[#A1A1A6]">
                {inputLabel}
              </label>
            )}
            <input
              ref={inputRef}
              id={`${titleId}-input`}
              type="text"
              value={value}
              placeholder={placeholder}
              onChange={(event) => setValue(event.target.value)}
              aria-label={inputLabel ? undefined : title}
              className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#151618] px-3 text-[13px] text-[#F2F2F3] placeholder-[#6B6D73] focus:outline-none focus:ring-1 focus:ring-[#FF9038]"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 px-5 pb-5 pt-5">
          {kind !== "alert" && (
            <button
              ref={cancelRef}
              type="button"
              onClick={cancel}
              className="h-8 rounded-lg border border-white/[0.09] px-3.5 text-[13px] font-medium text-[#F2F2F3] transition-colors hover:bg-white/[0.06] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#FF9038]"
            >
              {cancelLabel}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={confirm}
            data-dialog-confirm=""
            className={`h-8 rounded-lg px-3.5 text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#202124] ${
              danger
                ? "bg-[#E5484D] text-white hover:bg-[#EC5D61] focus-visible:ring-[#E5484D]"
                : "bg-[#FF9038] text-[#101012] hover:bg-[#FF9F52] focus-visible:ring-[#FF9038]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
