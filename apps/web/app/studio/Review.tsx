"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Variant = { id: string; label: string };

function CopyLink() {
  const [result, setResult] = useState<"idle" | "copied" | "manual">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }
  return (
    <>
      <button onClick={copy}>Copy link</button>
      <span role="status">{result === "copied" && "Link copied"}</span>
      {result === "manual" && (
        <label>
          Copy this URL manually
          <input
            readOnly
            value={location.href}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </>
  );
}

function Restore({ onShow }: { onShow: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = button.current!;
    let timer: number;
    function reveal() {
      element.hidden = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!element.matches(":focus-visible, :hover")) element.hidden = true;
      }, 2500);
    }
    reveal();
    window.addEventListener("pointermove", reveal);
    window.addEventListener("pointerdown", reveal);
    window.addEventListener("keydown", reveal);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", reveal);
      window.removeEventListener("pointerdown", reveal);
      window.removeEventListener("keydown", reveal);
    };
  }, []);
  return (
    <button className="studio-restore" ref={button} onClick={onShow}>
      Show controls (Esc)
    </button>
  );
}

export function Review({
  title,
  variants,
  baseline,
  children,
  canCompare = () => true,
}: {
  title: string;
  variants: Variant[];
  baseline: string;
  children: (variant: Variant) => ReactNode;
  canCompare?: (left: Variant, right: Variant) => boolean;
}) {
  const query = useSearchParams();
  const active =
    variants.find((v) => v.id === query.get("variant")) ??
    variants.find((v) => v.id === baseline)!;
  const alternatives = variants.filter(
    (v) => v !== active && canCompare(active, v),
  );
  const comparison = alternatives.find((v) => v.id === query.get("compare"));
  const clean = query.get("clean") === "1";
  const toggle = useRef<HTMLButtonElement>(null);
  const wasClean = useRef(clean);
  useEffect(() => {
    if (wasClean.current && !clean) toggle.current?.focus();
    wasClean.current = clean;
  }, [clean]);

  function change(variant: string, compare?: string, hide = clean) {
    const params = new URLSearchParams({ variant });
    if (compare) params.set("compare", compare);
    if (hide) params.set("clean", "1");
    history.pushState(null, "", `?${params}`);
  }
  function select(id: string) {
    const next = variants.find((v) => v.id === id)!;
    const other = next === comparison ? active : comparison;
    change(id, other && canCompare(next, other) ? other.id : undefined);
  }
  function toggleControls() {
    change(active.id, comparison?.id, !clean);
  }
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest("input, textarea, select, [role=textbox]")))
      )
        return;
      if (event.key === "Escape" && clean) toggleControls();
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      select(
        variants[
          (variants.indexOf(active) + step + variants.length) % variants.length
        ]!.id,
      );
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  return (
    <div className="studio-review">
      {clean ? (
        <Restore onShow={toggleControls} />
      ) : (
        <aside aria-label="Studio controls">
          <Link href="/studio">Back to Studio</Link>
          <h1>{title}</h1>
          <label>
            Variant (← →)
            <select value={active.id} onChange={(e) => select(e.target.value)}>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          {alternatives.length > 0 && (
            <label>
              Compare with
              <select
                value={comparison?.id ?? ""}
                onChange={(e) => change(active.id, e.target.value)}
              >
                <option value="">None</option>
                {alternatives.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button ref={toggle} onClick={toggleControls}>
            Clean view
          </button>
          <button onClick={() => change(baseline)}>Reset</button>
          <CopyLink key={query.toString()} />
        </aside>
      )}
      <section aria-label="Preview" className="studio-preview">
        {children(active)}
        {comparison && children(comparison)}
      </section>
    </div>
  );
}
