"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { useStore } from "@/lib/store";

export function DialogHost() {
  const dialog = useStore((s) => s.dialog);
  const close = useStore((s) => s.closeDialog);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, close]);

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 dark:bg-black/60 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-2xl"
            initial={{ scale: 0.95, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 8 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{dialog.title}</h3>
            {dialog.message && <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{dialog.message}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {dialog.actions.map((a, i) => (
                <button
                  key={a.label}
                  autoFocus={i === dialog.actions.length - 1}
                  onClick={() => {
                    close();
                    a.run?.();
                  }}
                  className={[
                    "rounded-lg px-3 py-1.5 text-sm font-medium",
                    a.tone === "danger"
                      ? "bg-red-600 text-white hover:bg-red-700"
                      : a.tone === "primary"
                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                        : "border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800",
                  ].join(" ")}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toast() {
  const toast = useStore((s) => s.toast);
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-slate-700"
        >
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
