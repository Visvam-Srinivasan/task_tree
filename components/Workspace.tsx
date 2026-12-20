"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Group, Panel, Separator } from "react-resizable-panels";
import type { Session } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "motion/react";
import { useStore } from "@/lib/store";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import ChapterSidebar from "./ChapterSidebar";
import TaskGraph from "./TaskGraph";
import TaskList from "./TaskList";
import TaskDrawer from "./TaskDrawer";
import NotesPage from "./NotesPage";
import { DialogHost, Toast } from "./Overlays";
import Login, { Logo } from "./Login";

export default function Workspace() {
  return isSupabaseConfigured ? (
    <AuthGate>
      <App />
    </AuthGate>
  ) : (
    <App />
  );
}

function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const sb = getSupabase();
    void sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <FullScreenMessage>Loading…</FullScreenMessage>;
  if (!session) return <Login />;
  return <>{children}</>;
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || el.isContentEditable;
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (s.dialog || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const id = s.selectedTaskId;
      if (e.key === "n" && s.activeView === "chapters" && s.activeChapterId) {
        e.preventDefault();
        s.addTask(s.activeChapterId, null);
        return;
      }
      if (!id || !s.tasks[id]) return;
      if (e.key === "Tab") {
        e.preventDefault();
        s.addTask(s.tasks[id].chapterId, id);
      } else if (e.key === "Enter") {
        e.preventDefault();
        s.addSibling(id);
      } else if (e.key === " ") {
        e.preventDefault();
        s.toggleComplete(id);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        s.requestDeleteTask(id);
      } else if (e.key === "a") {
        s.toggleArchive(id);
      } else if (e.key === "Escape") {
        s.select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function App() {
  const status = useStore((s) => s.status);
  const error = useStore((s) => s.error);
  const showList = useStore((s) => s.showList);
  const mobileView = useStore((s) => s.mobileView);
  const activeView = useStore((s) => s.activeView);
  const desktop = useIsDesktop();
  const [menuOpen, setMenuOpen] = useState(false);
  useShortcuts();

  useEffect(() => {
    void useStore.getState().init();
  }, []);

  if (status === "error") {
    return (
      <FullScreenMessage>
        <p className="font-medium text-red-600 dark:text-red-400">Couldn&apos;t load your tasks.</p>
        <p className="mt-1 max-w-md whitespace-pre-wrap break-words text-sm text-slate-500 dark:text-slate-400">{error}</p>
        <button
          onClick={() => void useStore.getState().init()}
          className="mt-4 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm text-white"
        >
          Retry
        </button>
      </FullScreenMessage>
    );
  }
  if (status !== "ready") return <FullScreenMessage>Loading your tasks…</FullScreenMessage>;

  return (
    <ReactFlowProvider>
      <div className="flex h-dvh flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Toolbar desktop={desktop} onMenu={() => setMenuOpen(true)} />
        <div className="flex min-h-0 flex-1">
          {desktop && <ChapterSidebar />}
          <main className="relative min-w-0 flex-1">
            {activeView === "notes" ? (
              <NotesPage />
            ) : (
              <>
                {desktop ? (
                  showList ? (
                    <Group orientation="horizontal" className="h-full">
                      <Panel id="list" defaultSize="24" minSize="15" maxSize="50">
                        <TaskList />
                      </Panel>
                      <Separator className="w-1.5 bg-slate-200 dark:bg-slate-800 transition-colors hover:bg-indigo-300 data-[separator=active]:bg-indigo-400" />
                      <Panel id="graph" minSize="30">
                        <TaskGraph />
                      </Panel>
                    </Group>
                  ) : (
                    <TaskGraph />
                  )
                ) : mobileView === "list" ? (
                  <TaskList />
                ) : (
                  <TaskGraph compact />
                )}
                <TaskDrawer />
              </>
            )}
          </main>
        </div>

        {!desktop && menuOpen && (
          <div className="fixed inset-0 z-40 flex bg-slate-900/30 dark:bg-black/60" onClick={() => setMenuOpen(false)}>
            <div onClick={(e) => e.stopPropagation()} className="h-full shadow-xl">
              <ChapterSidebar onPicked={() => setMenuOpen(false)} />
            </div>
          </div>
        )}
        <DialogHost />
        <Toast />
      </div>
    </ReactFlowProvider>
  );
}

function Toolbar({ desktop, onMenu }: { desktop: boolean; onMenu: () => void }) {
  const activeView = useStore((s) => s.activeView);
  const showList = useStore((s) => s.showList);
  const showArchived = useStore((s) => s.showArchived);
  const direction = useStore((s) => s.direction);
  const mobileView = useStore((s) => s.mobileView);
  const storageKind = useStore((s) => s.storageKind);
  const archivedCount = useStore((s) => Object.values(s.tasks).filter((t) => t.archivedAt).length);
  const s = useStore.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(s.exportData(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tasktree-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3">
      {!desktop && (
        <button onClick={onMenu} className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Chapters">
          <svg viewBox="0 0 20 20" className="h-5 w-5">
            <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      )}
      <Logo />
      <span className="font-semibold">TaskTree</span>
      {storageKind === "local" && (
        <span
          className="ml-1 whitespace-nowrap rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
          title="Data is saved in this browser only. Add Supabase keys to sync across devices."
        >
          Local only
        </span>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        {activeView === "notes" ? null : desktop ? (
          <Toggle on={showList} onClick={() => s.setShowList(!showList)} label="List view" />
        ) : (
          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700">
            {(["graph", "list"] as const).map((v) => (
              <button
                key={v}
                onClick={() => s.setMobileView(v)}
                className={`rounded-md px-2 py-1 capitalize ${
                  mobileView === v
                    ? "bg-slate-900 text-white dark:bg-indigo-600"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        {activeView !== "notes" && <Toggle on={showArchived} onClick={() => s.setShowArchived(!showArchived)} label="Show archived" />}
        <ThemeToggle />
        <div className="relative">
          <button
            onClick={() => setMoreOpen((v) => !v)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="More options"
            aria-expanded={moreOpen}
          >
            •••
          </button>
          {moreOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} />
              <div className="absolute right-0 z-40 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {activeView !== "notes" && (
                  <>
                    <button
                      onClick={() => {
                        setMoreOpen(false);
                        s.requestDeleteArchivedTasks();
                      }}
                      disabled={archivedCount === 0}
                      className="flex w-full items-center rounded-lg px-3 py-1.5 text-left text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      Delete archived for all chapters
                    </button>
                    <div className="flex items-center justify-between px-3 py-1.5 text-slate-700 dark:text-slate-200">
                      Layout
                      <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700">
                        {(
                          [
                            ["TB", "↓ Top-down"],
                            ["LR", "→ Left-right"],
                          ] as const
                        ).map(([d, label]) => (
                          <button
                            key={d}
                            onClick={() => s.setDirection(d)}
                            className={`rounded-md px-2 py-0.5 ${
                              direction === d
                                ? "bg-indigo-600 text-white"
                                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <MenuItem onClick={() => { exportJson(); setMoreOpen(false); }}>Export JSON backup</MenuItem>
                <MenuItem onClick={() => { fileRef.current?.click(); setMoreOpen(false); }}>Import JSON backup</MenuItem>
                {activeView !== "notes" && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <div className="px-3 py-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Shortcuts (task selected): <b>Tab</b> subtask · <b>Enter</b> sibling · <b>Space</b> done · <b>A</b> archive ·{" "}
                      <b>Del</b> delete · <b>N</b> new task · <b>Esc</b> close
                    </div>
                  </>
                )}
                {storageKind === "supabase" && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <MenuItem
                      onClick={async () => {
                        setMoreOpen(false);
                        s.reset();
                        await getSupabase().auth.signOut();
                      }}
                    >
                      Sign out
                    </MenuItem>
                  </>
                )}
              </div>
            </>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              await s.importData(JSON.parse(await f.text()));
            } catch {
              s.showToast("Couldn't read that file.");
            }
          }}
        />
      </div>
    </header>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
        on
          ? "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      }`}
      aria-pressed={on}
    >
      <Switch on={on} />
      {label}
    </button>
  );
}

function Switch({ on }: { on: boolean }) {
  return (
    <span className={`relative inline-block h-3 w-5 shrink-0 rounded-full transition-colors ${on ? "bg-indigo-500" : "bg-slate-300 dark:bg-slate-600"}`}>
      <span className={`absolute top-0.5 h-2 w-2 rounded-full bg-white transition-all ${on ? "left-2.5" : "left-0.5"}`} />
    </span>
  );
}

function ThemeToggle() {
  const dark = useStore((s) => s.theme === "dark");
  const toggle = useStore((s) => s.toggleTheme);
  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className="relative flex h-[26px] w-[30px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.svg
          key={dark ? "moon" : "sun"}
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.18 }}
        >
          {dark ? (
            <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
          ) : (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </>
          )}
        </motion.svg>
      </AnimatePresence>
    </button>
  );
}

function MenuItem({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="block w-full rounded-lg px-3 py-1.5 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
      {children}
    </button>
  );
}

function FullScreenMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center text-slate-600 dark:text-slate-300">
      {children}
    </div>
  );
}
