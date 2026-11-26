"use client";

import { useEffect, useRef } from "react";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";
import confetti from "canvas-confetti";
import { useStore } from "@/lib/store";

// Only the checkbox the user actually clicked fires confetti (the same task
// can be visible in both the list and the graph).
let lastClicked: HTMLButtonElement | null = null;

type Props = {
  checked: boolean;
  onToggle: () => void;
  size?: "sm" | "md";
  color?: string;
  label?: string;
};

export default function AnimatedCheckbox({ checked, onToggle, size = "md", color = "#6366f1", label }: Props) {
  const reduce = useReducedMotion();
  const controls = useAnimationControls();
  const ref = useRef<HTMLButtonElement>(null);
  const prev = useRef(checked);
  const dark = useStore((s) => s.theme === "dark");

  // Celebrate only on a real false -> true change (not on first render).
  useEffect(() => {
    if (checked && !prev.current) {
      if (!reduce) {
        void controls.start({ scale: [1, 1.25, 0.95, 1], transition: { duration: 0.45, ease: "easeOut" } });
        const r = lastClicked === ref.current ? ref.current?.getBoundingClientRect() : undefined;
        if (r) {
          lastClicked = null;
          void confetti({
            particleCount: 22,
            spread: 60,
            startVelocity: 18,
            gravity: 0.9,
            ticks: 70,
            scalar: 0.6,
            colors: [color, "#22c55e", "#facc15", "#38bdf8"],
            origin: { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight },
            disableForReducedMotion: true,
          });
        }
      }
    }
    prev.current = checked;
  }, [checked, reduce, controls, color]);

  const px = size === "sm" ? 18 : 22;

  return (
    <motion.button
      ref={ref}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label ?? (checked ? "Mark as not done" : "Mark as done")}
      onClick={(e) => {
        e.stopPropagation();
        lastClicked = ref.current;
        onToggle();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      animate={controls}
      whileTap={reduce ? undefined : { scale: 0.85 }}
      className="nodrag relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      style={{ width: px, height: px }}
    >
      <svg viewBox="0 0 24 24" width={px} height={px} className="block">
        <motion.circle
          cx="12"
          cy="12"
          r="10.5"
          strokeWidth="2"
          initial={false}
          animate={{
            fill: checked ? color : dark ? "rgba(15,23,42,1)" : "rgba(255,255,255,1)",
            stroke: checked ? color : dark ? "#64748b" : "#94a3b8",
          }}
          transition={{ duration: reduce ? 0 : 0.2 }}
        />
        <motion.path
          d="M7 12.5l3.2 3.2L17 9"
          fill="none"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: reduce ? 0 : 0.28, delay: checked && !reduce ? 0.08 : 0, ease: "easeOut" }}
        />
      </svg>
    </motion.button>
  );
}
