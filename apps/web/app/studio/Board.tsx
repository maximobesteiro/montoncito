import { useLayoutEffect, useRef, useState } from "react";
import { Build, Discard, Hand, NewBuild, Opponent, Stock } from "./Pieces";
import { selectedDeck, type packDesigns } from "./Print";
import { Review } from "./Review";

export const selectedLayout = "compact";
export const selectedBuild = "pointer";
export const layouts = [
  { id: selectedLayout, label: "A · Compact" },
  { id: "first", label: "B · Players first" },
  { id: "table", label: "C · Across the table" },
  { id: "adaptive", label: "D · Adaptive" },
];

const sizes = {
  desktop: [1440, 900],
  laptop: [1280, 640],
  wide: [1024, 768],
  narrow: [1023, 768],
  tablet: [768, 1024],
  phone: [320, 568],
  landscape: [667, 375],
} as const;

function setting(label: string, entries: Record<string, string>) {
  return {
    label,
    options: Object.entries(entries).map(([id, label]) => ({ id, label })),
  };
}

export const boardSettings = {
  viewport: setting("Viewport", {
    auto: "Available space",
    ...Object.fromEntries(
      Object.entries(sizes).map(([id, [w, h]]) => [id, `${w} × ${h}`]),
    ),
  }),
  scenario: setting("Scenario", {
    typical: "Typical game",
    opening: "Opening",
    full: "Full table",
    dense: "Dense Builds",
    histories: "Expanded histories",
    finish: "Close finish",
    names: "Long names",
  }),
  players: setting("Players", {
    auto: "Scenario default",
    two: "2",
    three: "3",
    four: "4",
  }),
  piles: setting("Discard piles", {
    auto: "Scenario default",
    one: "1",
    two: "2",
    three: "3",
    four: "4",
  }),
};

export function Layout() {
  return (
    <Review
      title="Board layout"
      variantLabel="Layout"
      variants={layouts}
      baseline={selectedLayout}
      settings={boardSettings}
      canCompare={() => false}
      playgroundLink={(layout, values) =>
        `/studio/playground?${new URLSearchParams({ layout, ...values })}`
      }
    >
      {({ id }, values) => (
        <Board key={JSON.stringify(values)} layout={id} values={values} />
      )}
    </Review>
  );
}

const numbers: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
const defaults = {
  stock: "physical",
  build: selectedBuild,
  discard: "direct",
  hand: "arc",
  opponent: "row",
};
type Settings = Record<keyof typeof boardSettings, string> &
  Partial<typeof defaults> &
  Partial<
    Record<
      | "theme"
      | "surface"
      | "composition"
      | "mode"
      | "vision"
      | "texture"
      | "sample"
      | "placement"
      | "treatment"
      | "density",
      string
    >
  >;

function fixture({ scenario, players, piles }: Settings) {
  const crowded = !["typical", "opening"].includes(scenario);
  const count = numbers[players] ?? (crowded ? 4 : 2);
  const pileCount = numbers[piles] ?? (crowded ? 4 : 3);
  const opening = scenario === "opening";
  const expanded = scenario === "histories";
  const names = ["Rafa", "Valentina", "Nico", "Marisol"]
    .slice(0, count)
    .map((name) =>
      scenario === "names"
        ? (name + "Montoncito").repeat(3).slice(0, 32)
        : name,
    );
  const ranks = [6, 9, 10, 3, 2, 7, 5, 1, 8, 4];
  return {
    names,
    expanded,
    pileCount,
    builds: Array.from(
      { length: opening ? 0 : scenario === "dense" ? 24 : 4 },
      (_, i) => ranks[i % ranks.length]!,
    ),
    stocks: opening
      ? [20, 20, 20, 20]
      : scenario === "finish"
        ? [2, 1, 4, 3]
        : [12, 10, 7, 14],
    histories: opening
      ? names.map(() => [0, 0, 0, 0])
      : expanded
        ? names.map(() => [9, 9, 3, 2])
        : [
            [3, 2, 0, 1],
            [6, 0, 1, 2],
            [2, 4, 3, 0],
            [1, 3, 0, 2],
          ],
  };
}

function Chat({ sender }: { sender: string }) {
  const [open, setOpen] = useState(true);
  const sheet = useRef<HTMLDialogElement>(null);
  const messages = (
    <div className="board-messages">
      <p>
        <strong>{sender}</strong> Good luck!
      </p>
      <p>
        <strong>You</strong> You too!
      </p>
      <p>
        <strong>{sender}</strong> Ready for another game after this?
      </p>
    </div>
  );
  return (
    <>
      <section className="board-chat" aria-label="Chat">
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          Chat <span aria-hidden>{open ? "−" : "+"}</span>
        </button>
        {open && messages}
      </section>
      <button className="board-dock" onClick={() => sheet.current?.showModal()}>
        Chat
      </button>
      <dialog
        aria-label="Chat"
        ref={sheet}
        onClick={(e) => {
          if (e.target === sheet.current) sheet.current.close();
        }}
      >
        <div>
          <button
            aria-label="Close Chat"
            onClick={() => sheet.current?.close()}
          >
            Chat <span aria-hidden>×</span>
          </button>
          {messages}
        </div>
      </dialog>
    </>
  );
}

export function Board({
  label,
  layout,
  values,
  design = selectedDeck,
}: {
  label?: string;
  layout: string;
  values: Settings;
  design?: (typeof packDesigns)[number];
}) {
  const { names, expanded, pileCount, builds, stocks, histories } =
    fixture(values);
  const pieces = { ...defaults, ...values };
  const [turn, setTurn] = useState(0);
  const sample =
    values.composition &&
    values.composition !== "archive" &&
    values.sample !== "rest"
      ? values.sample
      : undefined;
  const activeTurn = sample ? 0 : turn;
  const frame = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ narrow: false, small: false });
  const { narrow, small } = size;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      resize({ narrow: width < 1024, small: width < 640 || height < 500 });
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  const [width, height] = sizes[values.viewport as keyof typeof sizes] ?? [];
  const table =
    layout === "table" ||
    (layout === "adaptive" && names.length === 2 && !small);
  const opponents = (
    <div className="board-rivals" role="group" aria-label="Opponents">
      {names.slice(1).map((name, i) => (
        <Opponent
          key={name}
          name={name}
          remaining={stocks[i + 1]}
          stockFace={["Clubs-4", "Hearts-12", "Spades-3"][i]}
          counts={histories[i + 1]}
          expanded={expanded}
          piles={pileCount}
          turn={activeTurn === i + 1}
          variant={pieces.opponent}
          stock={pieces.stock}
          discard={pieces.discard}
          design={design}
        />
      ))}
    </div>
  );
  const play = (
    <div className="board-play">
      <section className="board-builds" aria-label="Shared Build piles">
        <header>
          <h2>Shared Build piles</h2>
          <div role="status">
            {names.map((name, i) => (
              <strong key={name} aria-hidden={i !== activeTurn}>
                {i ? `${name}’s turn` : "Your turn"}
              </strong>
            ))}
          </div>
        </header>
        <div className="piece-row">
          {builds.map((rank, i) => (
            <Build
              key={i}
              variant={pieces.build}
              rank={rank}
              top={i === 1 ? "joker" : i === 2 ? "king" : "natural"}
              design={design}
            />
          ))}
          <NewBuild />
        </div>
      </section>
      <section
        className="board-own"
        aria-label="Your cards"
        data-turn={activeTurn === 0}
      >
        <div className="piece-local">
          <div inert={!!sample}>
            <h2>Your Stock</h2>
            <Stock count={stocks[0]!} variant={pieces.stock} design={design} />
          </div>
          <div>
            <h2>Your Hand</h2>
            <Hand
              count={5}
              variant={pieces.hand}
              design={design}
              sample={sample}
            />
          </div>
        </div>
        <div inert={!!sample}>
          <h2>Your Discard piles</h2>
          <div className="piece-row">
            {histories[0]!.slice(0, pileCount).map((count, index) => (
              <Discard
                key={index}
                count={count}
                index={index}
                expanded={expanded}
                limit={narrow ? 6 : count}
                variant={pieces.discard}
                design={design}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
  const chat = <Chat sender={names[1]!} />;
  return (
    <div
      className="board-stage"
      role={label ? "group" : undefined}
      aria-label={label}
    >
      <div
        className="board-frame"
        ref={frame}
        style={{ width, height }}
        data-layout={layout}
        data-composition={
          values.composition === "archive" ? undefined : values.composition
        }
        data-theme-family={values.theme}
        data-player-surface={values.surface}
        data-mode={values.mode}
        data-vision={values.vision}
        data-texture={values.texture}
        data-placement={
          values.texture === "flat" ? undefined : values.placement
        }
        data-treatment={
          values.texture === "grain" ? "overlay" : values.treatment
        }
        data-density={values.density}
        data-sample={sample}
      >
        <header className="board-header">
          <strong title={names[0]}>{names[0]}</strong>
          {sample ? (
            <span role="status">
              {sample === "pending"
                ? "Sending Joker…"
                : sample === "error"
                  ? "⚠ Play rejected"
                  : sample === "active"
                    ? "Joker → New Build"
                    : `Joker · ${builds.length + 1} targets`}
            </span>
          ) : (
            <button onClick={() => setTurn((turn + 1) % names.length)}>
              Next turn ↻
            </button>
          )}
        </header>
        <div
          className="board-scroll"
          role="region"
          aria-label="Game board"
          tabIndex={0}
        >
          {layout === "adaptive" && !table && (
            <div
              className="board-scores"
              aria-label="Opponent Stock counts"
              role="group"
            >
              <strong>Stock</strong>
              {names.slice(1).map((name, i) => (
                <span key={name}>
                  <span title={name}>{name}</span> <b>{stocks[i + 1]}</b>
                </span>
              ))}
            </div>
          )}
          {table && opponents}
          {play}
          <div className="board-side">
            {layout === "compact" && chat}
            {!table && opponents}
            {layout !== "compact" && chat}
          </div>
        </div>
      </div>
    </div>
  );
}
