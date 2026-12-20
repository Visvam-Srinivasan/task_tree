export type Chapter = {
  id: string;
  title: string;
  color: string;
  position: number;
  createdAt: string;
};

export type Task = {
  id: string;
  chapterId: string;
  parentId: string | null; // null = top-level task in its chapter
  kind: TaskKind;
  repeat: RepeatInterval | null;
  title: string;
  description: string;
  urgent: boolean;
  important: boolean;
  deadline: string | null; // YYYY-MM-DD
  completedAt: string | null;
  archivedAt: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
};

export type TaskKind = "task" | "habit";
export type RepeatInterval = "daily" | "weekly" | "monthly";

export type NoteBlock =
  | { id: string; type: "text" | "bullet"; text: string }
  | { id: string; type: "checklist"; text: string; checked: boolean };

export type Note = {
  id: string;
  title: string;
  body: NoteBlock[];
  createdAt: string;
  updatedAt: string;
};

export type Quadrant = "do" | "plan" | "delegate" | "drop";

export type LayoutDirection = "TB" | "LR";

export type Snapshot = {
  chapters: Chapter[];
  tasks: Task[];
  notes: Note[];
};
