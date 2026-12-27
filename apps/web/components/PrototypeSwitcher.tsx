"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";

export function PrototypeSwitcher({
  variants,
  current,
  children,
}: {
  variants: Record<string, string>;
  current: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams();
  const keys = Object.keys(variants);
  function cycle(step: number) {
    const params = new URLSearchParams(query);
    params.set(
      "variant",
      keys[(keys.indexOf(current) + step + keys.length) % keys.length]!,
    );
    router.replace(`${path}?${params}`, { scroll: false });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof Element &&
          e.target.closest(
            "input,textarea,select,[contenteditable],[role=dialog]",
          ))
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        cycle(e.key === "ArrowLeft" ? -1 : 1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (process.env.NODE_ENV === "production") return null;
  return (
    <aside aria-label="Prototype controls" className="prototype-switcher">
      <div>
        <button aria-label="Previous variant" onClick={() => cycle(-1)}>
          ←
        </button>
        <strong aria-live="polite">
          {current} · {variants[current]}
        </strong>
        <button aria-label="Next variant" onClick={() => cycle(1)}>
          →
        </button>
      </div>
      {children}
    </aside>
  );
}
