"use client";

import { useEffect } from "react";

export function PrototypeSwitcher({
  label,
  onStep,
  roundLabel,
  onRound,
}: {
  label: string;
  onStep: (direction: -1 | 1) => void;
  roundLabel: string;
  onRound: () => void;
}) {
  useEffect(() => {
    function handleArrow(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest(
          "input, textarea, select, [contenteditable], dialog",
        )
      ) {
        return;
      }
      if (event.defaultPrevented) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        onStep(event.key === "ArrowLeft" ? -1 : 1);
      }
    }

    window.addEventListener("keydown", handleArrow);
    return () => window.removeEventListener("keydown", handleArrow);
  }, [onStep]);

  return (
    <nav
      aria-label="Prototype variants"
      className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-white/40 bg-[#231d2b] px-1 text-sm font-medium text-white shadow-lg"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className="h-11 w-11 rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-[-4px]"
        onClick={() => onStep(-1)}
      >
        ←
      </button>
      <span className="text-center" aria-live="polite">
        {label}
      </span>
      <button
        type="button"
        aria-label="Next variant"
        className="h-11 w-11 rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-[-4px]"
        onClick={() => onStep(1)}
      >
        →
      </button>
      <button
        type="button"
        className="h-11 cursor-pointer border-l border-white/30 px-3 text-xs hover:underline"
        onClick={onRound}
      >
        {roundLabel}
      </button>
    </nav>
  );
}
