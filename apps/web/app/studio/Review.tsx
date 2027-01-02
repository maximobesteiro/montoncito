"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Variant = { id: string; label: string };
type Setting = {
  label: string;
  options: readonly Variant[];
  disabled?: (values: Record<string, string>) => boolean;
};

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

export function Review<Key extends string = never>({
  title,
  variants,
  baseline,
  initial,
  settings,
  variantLabel = "Variant",
  shiftCycle,
  group,
  playgroundLink,
  explainFallback = false,
  children,
  canCompare = () => true,
}: {
  title: string;
  variants: Variant[];
  baseline: string;
  initial?: Record<string, string>;
  settings?: Record<Key, Setting>;
  variantLabel?: string;
  shiftCycle?: NoInfer<Key>;
  group?: Setting & { value: string; name: string };
  playgroundLink?: (
    id: string,
    values: Record<Key, string>,
  ) => string | undefined;
  explainFallback?: boolean;
  children: (variant: Variant, values: Record<Key, string>) => ReactNode;
  canCompare?: (left: Variant, right: Variant) => boolean;
}) {
  const query = useSearchParams();
  // Explicit study links retain the option defaults from their original review.
  const opening = !Array.from(query.keys()).some((key) => key !== "clean");
  const keys = Object.keys(settings ?? {}) as Key[];
  const values = {} as Record<Key, string>;
  for (const key of keys) {
    const options = settings![key].options;
    values[key] = (
      options.find(
        (o) => o.id === (opening ? initial?.[key] : query.get(key)),
      ) ?? options[0]!
    ).id;
  }
  const active =
    variants.find((v) => v.id === query.get("variant")) ??
    variants.find((v) => v.id === baseline)!;
  const alternatives = variants.filter(
    (v) => v !== active && canCompare(active, v),
  );
  const comparison = alternatives.find((v) => v.id === query.get("compare"));
  const fallback =
    explainFallback &&
    ((query.has("variant") && query.get("variant") !== active.id) ||
      keys.some((key) => query.has(key) && query.get(key) !== values[key]));
  const clean = !fallback && query.get("clean") === "1";
  const href = playgroundLink?.(active.id, values);
  const toggle = useRef<HTMLButtonElement>(null);
  const wasClean = useRef(clean);
  useEffect(() => {
    if (wasClean.current && !clean) toggle.current?.focus();
    wasClean.current = clean;
  }, [clean]);

  function change(
    variant: string,
    compare?: string,
    hide = clean,
    sample = values,
  ) {
    const params = new URLSearchParams({ variant });
    if (group) params.set(group.name, group.value);
    if (compare) params.set("compare", compare);
    for (const key of keys) {
      if (sample[key] !== settings![key].options[0]!.id)
        params.set(key, sample[key]);
    }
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
        document.querySelector(".studio dialog[open]") ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        (event.shiftKey && !shiftCycle) ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest("input, textarea, select, [role=textbox]")))
      )
        return;
      if (event.key === "Escape" && clean && !event.shiftKey) toggleControls();
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      if (event.shiftKey && shiftCycle && settings) {
        const { options } = settings[shiftCycle];
        const index = options.findIndex((o) => o.id === values[shiftCycle]);
        change(active.id, comparison?.id, clean, {
          ...values,
          [shiftCycle]:
            options[(index + step + options.length) % options.length]!.id,
        });
        return;
      }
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
          {group && (
            <label>
              {group.label}
              <select
                name={group.name}
                value={group.value}
                onChange={(e) =>
                  history.pushState(
                    null,
                    "",
                    `?${group.name}=${e.target.value}`,
                  )
                }
              >
                {group.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {variantLabel} (← →)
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
          {keys.map((key) => (
            <label key={key}>
              {settings![key].label}
              {key === shiftCycle && (
                <span aria-hidden="true"> (Shift ← →)</span>
              )}
              <select
                name={key}
                disabled={settings![key].disabled?.(values)}
                value={values[key]}
                onChange={(e) =>
                  change(active.id, comparison?.id, clean, {
                    ...values,
                    [key]: e.target.value,
                  })
                }
              >
                {settings![key].options.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {href && <Link href={href}>Open in Playground</Link>}
          {fallback && (
            <p role="status">
              Unsupported choices were reset to defaults. Only full Card packs
              and listed pieces work together.
            </p>
          )}
          <button ref={toggle} onClick={toggleControls}>
            Clean view
          </button>
          <button
            onClick={() =>
              history.pushState(
                null,
                "",
                `?${new URLSearchParams({ variant: baseline, ...initial, ...(group ? { [group.name]: group.value } : {}) })}`,
              )
            }
          >
            Reset
          </button>
          <CopyLink key={query.toString()} />
        </aside>
      )}
      <section aria-label="Preview" className="studio-preview">
        {children(active, values)}
        {comparison && <>{children(comparison, values)}</>}
      </section>
    </div>
  );
}
