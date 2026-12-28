"use client";

import { useEffect } from "react";

export function PrototypeSwitcher({
  variants,
  current,
  onChange,
}: {
  variants: ReadonlyArray<{ key: string; label: string }>;
  current: string;
  onChange: (key: string) => void;
}) {
  const index = variants.findIndex(({ key }) => key === current);
  const previous =
    variants[(index - 1 + variants.length) % variants.length]?.key ?? current;
  const next = variants[(index + 1) % variants.length]?.key ?? current;

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input, textarea, select"))
      )
        return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      onChange(event.key === "ArrowLeft" ? previous : next);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onChange, previous, next]);

  if (process.env.NODE_ENV === "production") return null;

  return (
    <nav
      aria-label="Prototype variants"
      className="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#22131b] px-2 text-sm font-bold text-white shadow-lg"
    >
      <button
        className="size-11 cursor-pointer"
        type="button"
        aria-label="Previous variant"
        onClick={() => onChange(previous)}
      >
        ←
      </button>
      <span>
        {current} · {variants[index]?.label}
      </span>
      <button
        className="size-11 cursor-pointer"
        type="button"
        aria-label="Next variant"
        onClick={() => onChange(next)}
      >
        →
      </button>
    </nav>
  );
}
