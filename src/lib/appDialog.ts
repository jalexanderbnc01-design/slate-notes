/* R7.6: one styled dialog service for the whole Notes document.
 *
 * Replaces native alert()/confirm()/prompt(). React components import
 * `appDialog`; the editor bridge (plain JS in the same document) reaches the
 * same service through `document.__slateDialogs`, which AppDialogHost
 * registers while it is mounted. Requests queue and show one at a time.
 */

export type DialogTone = "default" | "danger";

export interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
  /* prompt only */
  defaultValue?: string;
  placeholder?: string;
  inputLabel?: string;
}

export type DialogKind = "alert" | "confirm" | "prompt";

export interface DialogRequest extends DialogOptions {
  id: number;
  kind: DialogKind;
  resolve: (value: unknown) => void;
}

type Listener = (queue: readonly DialogRequest[]) => void;

let queue: DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener(queue);
}

function enqueue<T>(kind: DialogKind, input: DialogOptions | string): Promise<T> {
  const options: DialogOptions = typeof input === "string" ? { title: input } : input;
  return new Promise<T>((resolve) => {
    queue = [...queue, { ...options, kind, id: nextId++, resolve: resolve as (value: unknown) => void }];
    emit();
  });
}

export const appDialog = {
  /** Resolves when dismissed. */
  alert: (options: DialogOptions | string) => enqueue<void>("alert", options),
  /** Resolves true for the confirm button, false for cancel / Escape / backdrop. */
  confirm: (options: DialogOptions | string) => enqueue<boolean>("confirm", options),
  /** Resolves the entered text, or null when cancelled. */
  prompt: (options: DialogOptions | string) => enqueue<string | null>("prompt", options),
};

export type AppDialogApi = typeof appDialog;

export function settleDialog(id: number, value: unknown) {
  const request = queue.find((item) => item.id === id);
  if (!request) return;
  queue = queue.filter((item) => item.id !== id);
  emit();
  request.resolve(value);
}

export function subscribeDialogs(listener: Listener): () => void {
  listeners.add(listener);
  listener(queue);
  return () => {
    listeners.delete(listener);
  };
}
