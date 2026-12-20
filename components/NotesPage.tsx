"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store";
import type { Note, NoteBlock } from "@/lib/types";

export default function NotesPage() {
  const notes = useStore((s) => s.notes);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const orderedNotes = Object.values(notes).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const selectedNote = selectedId ? notes[selectedId] : undefined;

  useEffect(() => {
    if (!selectedId) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedId]);

  return (
    <section className="flex h-full flex-col bg-white dark:bg-slate-900">
      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Notes</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {orderedNotes.length} note{orderedNotes.length === 1 ? "" : "s"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedId(useStore.getState().addNote())}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          + New note
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5">
        {orderedNotes.length === 0 ? (
          <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <NoteIcon />
            </div>
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Your notes, all in one place</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Create a note for ideas, plans, or quick reminders.</p>
            <button
              type="button"
              onClick={() => setSelectedId(useStore.getState().addNote())}
              className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Create your first note
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {orderedNotes.map((note) => (
              <NoteCard key={note.id} note={note} onOpen={() => setSelectedId(note.id)} />
            ))}
          </div>
        )}
      </div>

      {selectedNote && <NoteEditor note={selectedNote} onClose={() => setSelectedId(null)} />}
    </section>
  );
}

function NoteCard({ note, onOpen }: { note: Note; onOpen: () => void }) {
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="group flex h-56 min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-400 dark:border-amber-900/50 dark:bg-amber-500/[0.06]"
    >
      <h2 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{note.title || "Untitled note"}</h2>
      <div className="mt-3 min-h-0 min-w-0 flex-1 space-y-1.5 overflow-hidden text-[13px] leading-5 text-slate-600 dark:text-slate-300">
        {note.body.length ? (
          note.body.slice(0, 5).map((block) => <BlockPreview key={block.id} block={block} />)
        ) : (
          <p className="italic text-slate-400 dark:text-slate-500">Empty note</p>
        )}
        {note.body.length > 5 && <p className="text-xs text-slate-400">…</p>}
      </div>
      <p className="mt-3 shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
        Edited {new Date(note.updatedAt).toLocaleDateString()}
      </p>
    </article>
  );
}

function BlockPreview({ block }: { block: NoteBlock }) {
  if (block.type === "checklist") {
    return (
      <p className="flex min-w-0 items-start gap-2">
        <span className="mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border border-slate-400 text-[10px] text-white dark:border-slate-500">
          {block.checked ? "✓" : ""}
        </span>
        <span className={`min-w-0 flex-1 whitespace-pre-wrap break-words ${block.checked ? "text-slate-400 line-through" : ""}`}>
          {block.text || "Checklist item"}
        </span>
      </p>
    );
  }
  return (
    <p className="flex min-w-0 gap-2">
      {block.type === "bullet" && <span aria-hidden="true">•</span>}
      <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{block.text || (block.type === "bullet" ? "Bullet point" : "")}</span>
    </p>
  );
}

function NoteEditor({ note, onClose }: { note: Note; onClose: () => void }) {
  const updateNote = useStore((s) => s.updateNote);
  const toggleChecklist = useStore((s) => s.toggleNoteChecklist);
  const requestDelete = useStore((s) => s.requestDeleteNote);

  const addBlock = (type: NoteBlock["type"]) => {
    const block: NoteBlock =
      type === "checklist"
        ? { id: crypto.randomUUID(), type, text: "", checked: false }
        : { id: crypto.randomUUID(), type, text: "" };
    updateNote(note.id, { body: [...note.body, block] });
  };

  const updateBlock = (blockId: string, text: string) => {
    updateNote(note.id, {
      body: note.body.map((block) => (block.id === blockId ? { ...block, text } : block)),
    });
  };

  const removeBlock = (blockId: string) => {
    updateNote(note.id, { body: note.body.filter((block) => block.id !== blockId) });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-3 backdrop-blur-[2px] sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={note.title || "Untitled note"}
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500">NOTE</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => requestDelete(note.id)}
              className="rounded-lg px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close note"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <CloseIcon />
            </button>
          </div>
        </header>
        <div className="min-w-0 overflow-x-hidden overflow-y-auto px-5 py-5 sm:px-8 sm:py-7">
          <input
            autoFocus
            value={note.title}
            onChange={(event) => updateNote(note.id, { title: event.target.value })}
            placeholder="Note title"
            aria-label="Note title"
            className="w-full border-0 bg-transparent text-2xl font-semibold text-slate-900 outline-none placeholder:text-slate-300 dark:text-slate-100 dark:placeholder:text-slate-600 sm:text-3xl"
          />
          <div className="mt-6 min-w-0 space-y-2.5">
            {note.body.map((block) => (
              <div key={block.id} className="group flex min-w-0 items-start gap-2">
                {block.type === "checklist" ? (
                  <input
                    type="checkbox"
                    checked={block.checked}
                    onChange={() => toggleChecklist(note.id, block.id)}
                    aria-label={`Mark ${block.text || "checklist item"} ${block.checked ? "incomplete" : "complete"}`}
                    className="mt-2 h-4 w-4 shrink-0 cursor-pointer accent-indigo-600"
                  />
                ) : (
                  <span className="mt-1.5 flex h-5 w-4 shrink-0 items-center justify-center text-slate-400">
                    {block.type === "bullet" ? "•" : ""}
                  </span>
                )}
                <AutoTextarea
                  value={block.text}
                  onChange={(text) => updateBlock(block.id, text)}
                  placeholder={block.type === "checklist" ? "Checklist item" : block.type === "bullet" ? "Bullet point" : "Write something…"}
                  aria-label={block.type === "checklist" ? "Checklist item text" : block.type === "bullet" ? "Bullet point text" : "Note body text"}
                  className={`min-w-0 flex-1 border-0 bg-transparent py-1 text-sm leading-6 text-slate-700 outline-none placeholder:text-slate-300 dark:text-slate-200 dark:placeholder:text-slate-600 ${
                    block.type === "checklist" && block.checked ? "text-slate-400 line-through dark:text-slate-500" : ""
                  }`}
                />
                <button
                  type="button"
                  onClick={() => removeBlock(block.id)}
                  aria-label="Remove line"
                  title="Remove line"
                  className="mt-1 rounded p-1 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-red-500 group-hover:opacity-100 focus:opacity-100 dark:text-slate-600 dark:hover:bg-slate-800"
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <span className="mr-1 text-xs text-slate-400">Add to note</span>
            <AddBlockButton onClick={() => addBlock("text")}>Text</AddBlockButton>
            <AddBlockButton onClick={() => addBlock("bullet")}>• Bullet</AddBlockButton>
            <AddBlockButton onClick={() => addBlock("checklist")}>☐ Checklist</AddBlockButton>
          </div>
        </div>
        <footer className="shrink-0 border-t border-slate-100 px-5 py-2.5 text-right text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
          Changes save automatically
        </footer>
      </section>
    </div>
  );
}

function AutoTextarea({
  value,
  onChange,
  className,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
  className: string;
  placeholder: string;
  "aria-label": string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const textarea = ref.current;
    if (!textarea) return;
    const resize = () => {
      textarea.style.height = "auto";
      textarea.style.height = `${textarea.scrollHeight}px`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`w-full resize-none overflow-hidden whitespace-pre-wrap break-words ${className}`}
      {...props}
    />
  );
}

function AddBlockButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-300"
    >
      {children}
    </button>
  );
}

function NoteIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-6 w-6" fill="currentColor" aria-hidden="true">
      <path d="M5 2.5h7l3 3v12H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Zm6 1.5v3h3" />
      <path d="M6.5 10h6M6.5 13h6" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" />
    </svg>
  );
}
