/**
 * Notifications: one at a time, low on the screen, with an optional action
 * (usually Undo). Call toast() from anywhere; <Toaster /> renders it.
 */
import { useEffect, useSyncExternalStore } from "react";

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

let current: Toast | null = null;
let visible = false;
let timer = 0;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

const DURATION = 2200;
const WITH_ACTION = 4200;

export function toast(message: string, action?: Toast["action"]) {
  current = { id: nextId++, message, action };
  visible = true;
  clearTimeout(timer);
  timer = window.setTimeout(dismiss, action ? WITH_ACTION : DURATION);
  emit();
}

/** A notification with an Undo button. */
export function toastUndo(message: string, undo: () => void) {
  toast(message, { label: "Undo", run: undo });
}

export function dismiss() {
  visible = false;
  emit();
}

let snapshot: { current: Toast | null; visible: boolean } = { current, visible };
function getSnapshot() {
  if (snapshot.current !== current || snapshot.visible !== visible) snapshot = { current, visible };
  return snapshot;
}

export function Toaster() {
  const { current: t, visible: shown } = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot,
  );
  useEffect(() => () => clearTimeout(timer), []);
  return (
    <div className={`toast${shown && t ? " is-visible" : ""}`} role="status" aria-live="polite">
      {t?.message}
      {t?.action && (
        <>
          {" "}
          <button
            className="toast-action"
            type="button"
            onClick={() => {
              t.action?.run();
              dismiss();
            }}
          >
            {t.action.label}
          </button>
        </>
      )}
    </div>
  );
}
