"use client";

import { useEffect, useMemo, useRef } from "react";
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow, useNodesInitialized, useReactFlow, type NodeTypes } from "@xyflow/react";
import { useStore } from "@/lib/store";
import { buildGraph, buildTodayGraph, type FlowNode } from "@/lib/layout";
import { ChapterNode, TaskNode } from "./TaskNode";

const FIT = { padding: "40px", maxZoom: 1.1 } as const;

const nodeTypes: NodeTypes = { task: TaskNode, chapter: ChapterNode } as NodeTypes;

export default function TaskGraph({ compact = false }: { compact?: boolean }) {
  const activeView = useStore((s) => s.activeView);
  const chapterId = useStore((s) => s.activeChapterId);
  const chapter = useStore((s) => (chapterId ? s.chapters[chapterId] : undefined));
  const tasks = useStore((s) => s.tasks);
  const showArchived = useStore((s) => s.showArchived);
  const collapsed = useStore((s) => s.collapsed);
  const direction = useStore((s) => s.direction);
  const focusRequest = useStore((s) => s.focusRequest);
  const select = useStore((s) => s.select);
  const showList = useStore((s) => s.showList);
  const theme = useStore((s) => s.theme);
  const { setCenter, getZoom, fitView } = useReactFlow();
  const initialized = useNodesInitialized();

  const { nodes, edges } = useMemo(() => {
    if (activeView === "today") {
      return buildTodayGraph(Object.values(useStore.getState().chapters), Object.values(tasks), {
        showArchived,
        direction,
      });
    }
    if (!chapter) return { nodes: [] as FlowNode[], edges: [] };
    const chapterTasks = Object.values(tasks).filter((t) => t.chapterId === chapter.id);
    return buildGraph(chapter, chapterTasks, { showArchived, collapsed, direction });
  }, [activeView, chapter, tasks, showArchived, collapsed, direction]);

  // Fit once nodes are measured, and again when the chapter, layout direction
  // or panel layout changes (the short delay lets the panels settle first).
  // (Adding a task must not re-fit, so remember which view we last fitted.)
  const fitKey = `${activeView}|${chapterId}|${direction}|${showList}`;
  const lastFit = useRef<string | null>(null);
  const userMoved = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (lastFit.current === fitKey) return;
    // The very first fit has to wait until React Flow has measured the nodes.
    if (lastFit.current === null && !initialized) return;
    const id = setTimeout(() => {
      lastFit.current = fitKey;
      userMoved.current = false;
      void fitView({ ...FIT, duration: 250 });
    }, 60);
    return () => clearTimeout(id);
  }, [initialized, fitKey, fitView]);

  // Keep the tree fitted while the container resizes (panels settling, window
  // resizes), until the user pans or zooms themselves.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      // Wait a frame so React Flow has picked up the new size first.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!userMoved.current) void fitView(FIT);
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [fitView, chapter]);

  // Pan to a task when the list (or a new task) asks for it.
  useEffect(() => {
    if (!focusRequest) return;
    const n = nodes.find((x) => x.id === focusRequest.id);
    if (!n) return;
    userMoved.current = true;
    void setCenter(n.position.x + (n.width ?? 0) / 2, n.position.y + (n.height ?? 0) / 2, {
      zoom: Math.max(getZoom(), 0.85),
      duration: 400,
    });
    // Only react to new focus requests, not every layout change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  if (activeView === "chapters" && !chapter) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Create a chapter to get started.
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="h-full w-full">
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      elementsSelectable={false}
      fitView
      fitViewOptions={FIT}
      minZoom={0.15}
      maxZoom={2}
      onNodeClick={(_, node) => {
        if (node.type === "task") select(node.id);
      }}
      onPaneClick={() => select(null)}
      onMoveStart={(e) => {
        if (e) userMoved.current = true; // e is null for programmatic moves
      }}
      deleteKeyCode={null}
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={20}
        size={1.2}
        color={theme === "dark" ? "#334155" : "#cbd5e1"}
        bgColor={theme === "dark" ? "#020617" : "#f1f5f9"}
      />
      <Controls showInteractive={false} position="bottom-left" />
      {!compact && (
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeColor={(n) => (n.type === "chapter"
            ? (chapter?.color ?? "#6366f1")
            : theme === "dark" ? "#475569" : "#cbd5e1")}
          maskColor={theme === "dark" ? "rgba(2,6,23,0.7)" : "rgba(241,245,249,0.7)"}
          bgColor={theme === "dark" ? "#0f172a" : "#ffffff"}
        />
      )}
    </ReactFlow>
    </div>
  );
}
