"use client";

// Throwaway palette study on Home and the existing pre-game Lobby.
const previews = {
  vermilion: "A · Vermilion",
  ink: "B · Ink",
  carry: "C · Carry Wild Print",
};

export type DialogPreview = keyof typeof previews;

export function readDialogPreview(title: string): DialogPreview | null {
  if (
    process.env.NODE_ENV === "production" ||
    !["Edit nickname", "Join a Game", "How to Play"].includes(title)
  ) {
    return null;
  }
  const selected = new URLSearchParams(location.search).get("variant");
  return selected === "vermilion" || selected === "ink" || selected === "carry"
    ? selected
    : null;
}

export function DialogPreviewSwitcher({
  current,
  onChange,
}: {
  current: DialogPreview;
  onChange: (preview: DialogPreview) => void;
}) {
  const onHome = location.pathname === "/";
  const scope =
    current === "carry"
      ? "Wild Print on Home and in the Lobby"
      : onHome
        ? "Wild Print on Home; active theme in the Lobby"
        : "Active Lobby theme";

  return (
    <aside className="dialog-preview-switcher" aria-label="Prototype controls">
      <p>Dialog palette study · {scope}</p>
      <div
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const buttons = Array.from(
            event.currentTarget.querySelectorAll("button"),
          );
          const from = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          if (from < 0) return;
          event.preventDefault();
          const offset = event.key === "ArrowRight" ? 1 : -1;
          const next =
            buttons[(from + offset + buttons.length) % buttons.length];
          next?.focus();
          next?.click();
        }}
      >
        {(Object.keys(previews) as DialogPreview[]).map((preview) => (
          <button
            key={preview}
            type="button"
            aria-pressed={current === preview}
            onClick={() => {
              const url = new URL(location.href);
              url.searchParams.set("variant", preview);
              history.replaceState(null, "", url);
              onChange(preview);
            }}
          >
            {previews[preview]}
          </button>
        ))}
      </div>
    </aside>
  );
}
