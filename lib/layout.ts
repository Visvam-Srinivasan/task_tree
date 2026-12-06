import type { Edge, Node } from "@xyflow/react";
import type { Chapter, LayoutDirection, Task } from "./types";
import { buildChildrenMap, todayISO, type ChildrenMap } from "./tree";

export const TASK_W = 260;
export const TASK_H = 108;
export const CHAPTER_W = 240;
export const CHAPTER_H = 64;

export type TaskNodeData = {
  taskId: string;
  direction: LayoutDirection;
  childCount: number; // visible direct children
  doneCount: number; // completed visible direct children
  hiddenCount: number; // descendants hidden because the node is collapsed
};
export type ChapterNodeData = { chapterId: string; direction: LayoutDirection };

export type TaskFlowNode = Node<TaskNodeData, "task">;
export type ChapterFlowNode = Node<ChapterNodeData, "chapter">;
export type FlowNode = TaskFlowNode | ChapterFlowNode;

export const chapterNodeId = (id: string) => `chapter:${id}`;

/** Children map for one chapter with archived tasks optionally filtered out. */
export function visibleChildren(tasks: Task[], showArchived: boolean): ChildrenMap {
  return buildChildrenMap(showArchived ? tasks : tasks.filter((t) => !t.archivedAt));
}

function countDescendants(id: string, children: ChildrenMap): number {
  let n = 0;
  const stack = [...(children.get(id) ?? [])];
  while (stack.length) {
    const t = stack.pop()!;
    n++;
    stack.push(...(children.get(t.id) ?? []));
  }
  return n;
}

/**
 * Tidy tree layout. Each subtree gets a band as wide as its children need, and
 * the parent is centred over its children. Unlike general graph layouters this
 * keeps siblings in their saved order, so the graph matches the list view.
 */
export function buildGraph(
  chapter: Chapter,
  chapterTasks: Task[],
  opts: { showArchived: boolean; collapsed: Record<string, true>; direction: LayoutDirection },
): { nodes: FlowNode[]; edges: Edge[] } {
  const { direction } = opts;
  const tb = direction === "TB";
  const children = visibleChildren(chapterTasks, opts.showArchived);

  const SIB_GAP = tb ? 32 : 18; // gap between siblings
  const RANK_GAP = tb ? 64 : 80; // gap between levels
  const taskBreadth = tb ? TASK_W : TASK_H;
  const taskDepth = tb ? TASK_H : TASK_W;
  const rootBreadth = tb ? CHAPTER_W : CHAPTER_H;
  const rootDepth = tb ? CHAPTER_H : CHAPTER_W;

  const rootId = chapterNodeId(chapter.id);
  const shownKids = (taskId: string | null): Task[] => {
    if (taskId && opts.collapsed[taskId]) return [];
    return children.get(taskId) ?? [];
  };

  // 1) Measure subtree breadths bottom-up.
  const breadth = new Map<string, number>();
  const measure = (taskId: string | null, key: string, own: number): number => {
    const kids = shownKids(taskId);
    let sum = 0;
    kids.forEach((k, i) => {
      sum += measure(k.id, k.id, taskBreadth) + (i > 0 ? SIB_GAP : 0);
    });
    const b = Math.max(own, sum);
    breadth.set(key, b);
    return b;
  };
  measure(null, rootId, rootBreadth);

  // 2) Place nodes top-down. `start` is where this subtree's band begins.
  const depthOf = (level: number) => (level === 0 ? 0 : rootDepth + RANK_GAP + (level - 1) * (taskDepth + RANK_GAP));
  const nodes: FlowNode[] = [];
  const edges: Edge[] = [];

  const toXY = (b: number, d: number) => (tb ? { x: b, y: d } : { x: d, y: b });

  const placeChildren = (taskId: string | null, parentKey: string, centre: number, level: number) => {
    const kids = shownKids(taskId);
    if (!kids.length) return;
    const total = kids.reduce((acc, k, i) => acc + breadth.get(k.id)! + (i > 0 ? SIB_GAP : 0), 0);
    let cursor = centre - total / 2;
    for (const t of kids) {
      const band = breadth.get(t.id)!;
      const c = cursor + band / 2;
      const allKids = children.get(t.id) ?? [];
      const isCollapsed = Boolean(opts.collapsed[t.id]) && allKids.length > 0;
      nodes.push({
        id: t.id,
        type: "task",
        position: toXY(c - taskBreadth / 2, depthOf(level)),
        data: {
          taskId: t.id,
          direction,
          childCount: allKids.length,
          doneCount: allKids.filter((k) => k.completedAt).length,
          hiddenCount: isCollapsed ? countDescendants(t.id, children) : 0,
        },
        width: TASK_W,
        height: TASK_H,
        draggable: false,
      });
      edges.push({
        id: `${parentKey}->${t.id}`,
        source: parentKey,
        target: t.id,
        type: "smoothstep",
        style: {
          stroke: t.archivedAt ? "var(--edge-archived)" : t.completedAt ? "var(--edge-done)" : "var(--edge)",
          strokeWidth: 1.5,
          strokeDasharray: t.completedAt || t.archivedAt ? "5 4" : undefined,
        },
      });
      placeChildren(t.id, t.id, c, level + 1);
      cursor += band + SIB_GAP;
    }
  };

  const rootCentre = breadth.get(rootId)! / 2;
  nodes.push({
    id: rootId,
    type: "chapter",
    position: toXY(rootCentre - rootBreadth / 2, 0),
    data: { chapterId: chapter.id, direction },
    width: CHAPTER_W,
    height: CHAPTER_H,
    draggable: false,
    selectable: false,
  });
  placeChildren(null, rootId, rootCentre, 1);

  return { nodes, edges };
}

/** Build a forest containing today's tasks and every parent up to their chapter. */
export function buildTodayGraph(
  chapters: Chapter[],
  allTasks: Task[],
  opts: { showArchived: boolean; direction: LayoutDirection },
): { nodes: FlowNode[]; edges: Edge[] } {
  const today = todayISO();
  const matches = allTasks.filter((t) => t.deadline === today && (opts.showArchived || !t.archivedAt));
  if (!matches.length) return { nodes: [], edges: [] };

  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const included = new Set<string>();
  for (const match of matches) {
    included.add(match.id);
    let parentId = match.parentId;
    while (parentId) {
      if (included.has(parentId)) break;
      included.add(parentId);
      parentId = byId.get(parentId)?.parentId ?? null;
    }
  }

  const chapterIds = new Set(matches.map((t) => t.chapterId));
  const orderedChapters = chapters
    .filter((chapter) => chapterIds.has(chapter.id))
    .sort((a, b) => a.position - b.position);

  const nodes: FlowNode[] = [];
  const edges: Edge[] = [];
  let offset = 0;

  for (const chapter of orderedChapters) {
    const closure = allTasks.filter((t) => t.chapterId === chapter.id && included.has(t.id));
    const result = buildGraph(chapter, closure, {
      showArchived: opts.showArchived,
      collapsed: {},
      direction: opts.direction,
    });

    if (opts.direction === "TB") {
      const minX = Math.min(...result.nodes.map((node) => node.position.x));
      const maxRight = Math.max(...result.nodes.map((node) => node.position.x + (node.width ?? TASK_W)));
      for (const node of result.nodes) {
        node.position = { ...node.position, x: node.position.x - minX + offset };
      }
      offset += maxRight - minX + SIB_GAP_FOR_FOREST;
    } else {
      const minY = Math.min(...result.nodes.map((node) => node.position.y));
      const maxBottom = Math.max(...result.nodes.map((node) => node.position.y + (node.height ?? TASK_H)));
      for (const node of result.nodes) {
        node.position = { ...node.position, y: node.position.y - minY + offset };
      }
      offset += maxBottom - minY + SIB_GAP_FOR_FOREST;
    }

    nodes.push(...result.nodes);
    edges.push(...result.edges);
  }

  return { nodes, edges };
}

const SIB_GAP_FOR_FOREST = 80;
