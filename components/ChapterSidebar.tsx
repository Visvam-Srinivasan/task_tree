"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { CHAPTER_COLORS, isDueTodayOrOverdue } from "@/lib/tree";

export default function ChapterSidebar({ onPicked }: { onPicked?: () => void }) {
  const chapters = useStore((s) => s.chapters);
  const tasks = useStore((s) => s.tasks);
  const activeId = useStore((s) => s.activeChapterId);
  const activeView = useStore((s) => s.activeView);
  const {
    setActiveChapter,
    setTodoToday,
    setNotesView,
    addChapter,
    updateChapter,
    reorderChapter,
    requestDeleteChapter,
    requestDeleteArchivedTasks,
  } = useStore.getState();
  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<{ id: string; placement: "before" | "after" } | null>(null);
  const [chapterMenu, setChapterMenu] = useState<{ id: string; x: number; y: number } | null>(null);

  const sorted = Object.values(chapters).sort((a, b) => a.position - b.position);
  const todayCount = Object.values(tasks).filter((t) => isDueTodayOrOverdue(t) && !t.archivedAt).length;
  const progress = (id: string) => {
    let total = 0;
    let done = 0;
    for (const t of Object.values(tasks)) {
      if (t.chapterId !== id || t.archivedAt) continue;
      total++;
      if (t.completedAt) done++;
    }
    return { total, done };
  };

  return (
    <nav className="flex h-full w-48 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
      <button
        type="button"
        onClick={() => {
          setNotesView();
          onPicked?.();
        }}
        className={[
          "mx-2 mt-3 flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm",
          activeView === "notes"
            ? "bg-white dark:bg-slate-900 font-medium text-slate-900 dark:text-slate-100 shadow-sm"
            : "text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70",
        ].join(" ")}
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-100 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M5 2.5h7l3 3v12H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Zm6 1.5v3h3" />
            <path d="M6.5 10h6M6.5 13h6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </span>
        <span className="flex-1">Notes</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setTodoToday();
          onPicked?.();
        }}
        className={[
          "mx-2 mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm",
          activeView === "today"
            ? "bg-white dark:bg-slate-900 font-medium text-slate-900 dark:text-slate-100 shadow-sm"
            : "text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70",
        ].join(" ")}
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-100 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
          {todayCount}
        </span>
        <span className="flex-1">To-do Today</span>
      </button>
      <div className="px-4 pb-2 pt-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Chapters</div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2">
        {sorted.map((c) => {
          const { total, done } = progress(c.id);
          const active = activeView === "chapters" && c.id === activeId;
          return (
            <li
              key={c.id}
              draggable={editingId !== c.id}
              onDragStart={(e) => {
                setDraggedId(c.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/tasktree-chapter", c.id);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOver(null);
              }}
              onDragOver={(e) => {
                if (!draggedId || draggedId === c.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                const rect = e.currentTarget.getBoundingClientRect();
                const placement = e.clientY > rect.top + rect.height / 2 ? "after" : "before";
                setDragOver({ id: c.id, placement });
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = e.dataTransfer.getData("text/tasktree-chapter") || draggedId;
                if (from) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  reorderChapter(from, c.id, e.clientY > rect.top + rect.height / 2 ? "after" : "before");
                }
                setDraggedId(null);
                setDragOver(null);
              }}
              className={[
                dragOver?.id === c.id && dragOver.placement === "before" ? "border-t-2 border-indigo-500" : "",
                dragOver?.id === c.id && dragOver.placement === "after" ? "border-b-2 border-indigo-500" : "",
              ].join(" ")}
            >
              {editingId === c.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateChapter(c.id, { title: editTitle.trim() || c.title });
                    setEditingId(null);
                  }}
                  className="px-1 py-1"
                >
                  <input
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onBlur={() => {
                      updateChapter(c.id, { title: editTitle.trim() || c.title });
                      setEditingId(null);
                    }}
                    onKeyDown={(e) => e.key === "Escape" && setEditingId(null)}
                    className="w-full rounded-md border border-indigo-400 bg-white dark:bg-slate-900 px-2 py-1 text-sm outline-none"
                  />
                  <div className="mt-1.5 flex gap-1 px-0.5">
                    {CHAPTER_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => updateChapter(c.id, { color: col })}
                        className={`h-4 w-4 rounded-full ${c.color === col ? "ring-2 ring-slate-700 dark:ring-slate-200 ring-offset-1 dark:ring-offset-slate-900" : ""}`}
                        style={{ background: col }}
                        aria-label={`Colour ${col}`}
                      />
                    ))}
                  </div>
                </form>
              ) : (
                <div
                  onClick={() => {
                    setActiveChapter(c.id);
                    onPicked?.();
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setChapterMenu({
                      id: c.id,
                      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 232)),
                      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 60)),
                    });
                  }}
                  onDoubleClick={() => {
                    setEditingId(c.id);
                    setEditTitle(c.title);
                  }}
                  className={[
                    "group flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
                    active ? "bg-white dark:bg-slate-900 font-medium text-slate-900 dark:text-slate-100 shadow-sm" : "text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70",
                  ].join(" ")}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 group-hover:hidden">
                    {done}/{total}
                  </span>
                  <span className="hidden items-center gap-0.5 group-hover:flex">
                    <IconButton
                      label="Rename"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditTitle(c.title);
                      }}
                      path="M4 13.5V16h2.5l7.4-7.4-2.5-2.5L4 13.5zM15.7 6.8a.7.7 0 000-1l-1.5-1.5a.7.7 0 00-1 0l-1.2 1.2 2.5 2.5 1.2-1.2z"
                    />
                    <IconButton
                      label="Delete"
                      danger
                      onClick={() => requestDeleteChapter(c.id)}
                      path="M6 6h8l-.7 10H6.7L6 6zm2-2h4l.5 1H15v1H5V5h2.5L8 4z"
                    />
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {chapterMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setChapterMenu(null)} />
          <div
            role="menu"
            className="fixed z-50 min-w-56 rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900"
            style={{ left: chapterMenu.x, top: chapterMenu.y }}
          >
            <button
              type="button"
              role="menuitem"
              disabled={!Object.values(tasks).some((t) => t.chapterId === chapterMenu.id && t.archivedAt)}
              onClick={() => {
                const chapterId = chapterMenu.id;
                setChapterMenu(null);
                requestDeleteArchivedTasks(chapterId);
              }}
              className="w-full rounded-md px-3 py-2 text-left text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              Delete archived tasks
            </button>
          </div>
        </>
      )}
      <form
        className="border-t border-slate-200 dark:border-slate-800 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newTitle.trim()) return;
          addChapter(newTitle);
          setNewTitle("");
          onPicked?.();
        }}
      >
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="+ New chapter"
          className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400"
        />
      </form>
    </nav>
  );
}

function IconButton({ label, onClick, path, danger }: { label: string; onClick: () => void; path: string; danger?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`rounded p-0.5 ${danger ? "text-slate-400 dark:text-slate-500 hover:text-red-600" : "text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"}`}
    >
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor">
        <path d={path} />
      </svg>
    </button>
  );
}
