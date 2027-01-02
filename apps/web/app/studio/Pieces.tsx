import { useState, useSyncExternalStore } from "react";
import { PackCard, cardPack, type packDesigns } from "./Print";

type Deck = (typeof packDesigns)[number];
type Piece = { variant: string; design?: Deck; opponent?: boolean };
type Card = (typeof cardPack)[number];
const card = (id: string) => cardPack.find((c) => c.id === id)!;

function Layers({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => {
    const depth = count - i;
    return (
      <span
        aria-hidden="true"
        className="piece-layer"
        key={depth}
        style={{
          transform: `translate(${depth % 2 ? -1 : 1}px, ${depth * 3}px) rotate(${depth % 2 ? -3 : 2}deg)`,
        }}
      />
    );
  });
}

function Source({
  face,
  design,
  opponent,
}: {
  face: Card;
  design?: Deck;
  opponent?: boolean;
}) {
  const [picked, pick] = useState(false);
  if (opponent) return <PackCard card={face} design={design} size="opponent" />;
  return (
    <button
      className="piece-source"
      aria-pressed={picked}
      onClick={() => pick(!picked)}
    >
      <PackCard card={face} design={design} />
    </button>
  );
}

export function Stock({
  count,
  face,
  variant,
  opponent,
  design,
}: Piece & { count: number; face?: string }) {
  const layers =
    count === 1 ? 0 : variant === "counter" ? 1 : Math.ceil(count / 5);
  return (
    <figure
      className="piece-pile piece-stock"
      data-small={opponent}
      aria-label={`Stock pile, ${count} ${count === 1 ? "card" : "cards"}`}
    >
      {opponent && <strong>Stock</strong>}
      <div className="piece-stack">
        <Layers count={layers} />
        <Source
          face={card(face ?? (opponent ? "Clubs-4" : "Hearts-7"))}
          opponent={opponent}
          design={design}
        />
      </div>
      <figcaption className="piece-count" data-treatment={variant}>
        {variant === "progress" && (
          <meter aria-label="Stock remaining" value={count} max={20} />
        )}
        {count}
      </figcaption>
    </figure>
  );
}

export function NewBuild() {
  return (
    <figure
      className="piece-pile"
      aria-label="New Build pile: Ace, King or Joker"
    >
      <div className="piece-slot">+</div>
      <figcaption>A · K · ★</figcaption>
    </figure>
  );
}

export function Build({
  variant,
  design,
  rank,
  top,
}: Piece & { rank: number; top: string }) {
  const [cleared, clear] = useState(false);
  const face = card(
    top === "king"
      ? "Spades-13"
      : top === "joker"
        ? "Joker-1"
        : `Diamonds-${rank}`,
  );
  return (
    <figure className="piece-pile" aria-label="Build pile">
      {cleared ? (
        <span role="status">12 played · Pile cleared</span>
      ) : (
        <>
          <div className="piece-stack">
            <Layers count={Math.floor(rank / 3)} />
            <PackCard card={face} design={design} />
          </div>
          <figcaption className="piece-rank" data-rank-style={variant}>
            {top !== "natural" && (
              <strong>
                <span className={variant === "number" ? "sr-only" : undefined}>
                  As{" "}
                </span>
                {rank}
              </strong>
            )}
            {variant === "track" && (
              <meter aria-label="Build progress" value={rank} max={12} />
            )}
          </figcaption>
        </>
      )}
      {rank === 11 && (
        <button className="piece-clear" onClick={() => clear(!cleared)}>
          {cleared ? "Replay" : "Play Q"}
        </button>
      )}
    </figure>
  );
}

const histories = [
  [
    "Clubs-10",
    "Diamonds-9",
    "Spades-8",
    "Hearts-6",
    "Clubs-5",
    "Hearts-3",
    "Diamonds-8",
    "Spades-5",
    "Hearts-4",
  ],
  [
    "Spades-12",
    "Diamonds-4",
    "Clubs-2",
    "Hearts-8",
    "Clubs-3",
    "Diamonds-5",
    "Hearts-10",
    "Spades-2",
    "Clubs-7",
  ],
  ["Hearts-11", "Clubs-9", "Spades-6"],
  ["Clubs-1", "Hearts-2"],
];

const narrowBoard = "(width < 1024px)";
function watchWidth(update: () => void) {
  const media = window.matchMedia(narrowBoard);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function Discard({
  variant,
  design,
  opponent,
  count,
  index = 0,
  expanded = false,
  limit,
}: Piece & {
  count: number;
  index?: number;
  expanded?: boolean;
  limit?: number;
}) {
  const narrow = useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(narrowBoard).matches,
    () => false,
  );
  const [expandedHistory, toggle] = useState(expanded);
  const cards = histories[index]!.slice(0, count).map(card);
  const top = cards.pop();
  const direct = variant === "direct";
  const cascade = variant === "cascade" || direct;
  const visible = opponent ? 3 : (limit ?? (narrow ? 6 : count));
  const hidden = Math.max(0, count - (cascade ? visible : 1));
  const open = hidden > 0 && expandedHistory;
  const action = open ? "Show less" : "Show all";
  const controls = {
    "aria-expanded": open,
    "aria-label": `${action} · Discard pile ${index + 1}, ${count} cards`,
    onClick: () => toggle(!open),
  };
  const covered = (c: Card) => (
    <div className="piece-covered" key={c.id}>
      <PackCard
        card={c}
        design={design}
        size={opponent ? "opponent" : "local"}
      />
    </div>
  );
  return (
    <figure
      className="piece-pile piece-discard"
      data-small={opponent}
      aria-label={`Discard pile ${index + 1}, ${count} ${count === 1 ? "card" : "cards"}`}
    >
      {top ? (
        <div className="piece-history">
          <div className="piece-earlier">
            {cascade && hidden > 0 && !open && (
              <span className="piece-peek" aria-hidden="true">
                <Layers count={Math.min(3, hidden)} />
              </span>
            )}
            {hidden > 0 && (
              <div className="piece-reveal" aria-hidden={!open}>
                <div>{cards.slice(0, hidden).map(covered)}</div>
              </div>
            )}
            {cards.slice(hidden).map(covered)}
            {direct && hidden > 0 && (
              <button className="piece-tap" {...controls} />
            )}
          </div>
          <div className="piece-stack">
            {!open && !cascade && <Layers count={Math.min(3, cards.length)} />}
            <Source
              key={top.id}
              face={top}
              design={design}
              opponent={opponent}
            />
          </div>
        </div>
      ) : (
        <div
          className="piece-slot"
          aria-label="Empty Discard pile"
          role="img"
        />
      )}
      {!direct && hidden > 0 && (
        <figcaption>
          {!open && variant === "index" && cards.length > 0 && (
            <div className="piece-index">
              {cards.map(
                (c) =>
                  c.kind === "standard" && (
                    <span key={c.id}>
                      {({ 1: "A", 11: "J", 12: "Q" } as Record<number, string>)[
                        c.rank
                      ] ?? c.rank}
                    </span>
                  ),
              )}
            </div>
          )}
          <button className="piece-inspect" {...controls}>
            {action}
          </button>
        </figcaption>
      )}
    </figure>
  );
}

const hand = [
  "Diamonds-10",
  "Clubs-11",
  "Joker-2",
  "Hearts-13",
  "Spades-7",
].map(card);

export function Hand({
  sample,
  variant,
  design,
  count,
  tight,
}: Piece & { count: number; tight?: boolean; sample?: string }) {
  const [selected, select] = useState<string>();
  const angle = variant === "straight" ? 0 : variant === "fan" ? 3 : 8;
  return (
    <div
      role="group"
      aria-label="Your Hand"
      className="piece-hand"
      data-tight={tight}
    >
      {!count && "Empty Hand"}
      {hand.slice(0, count).map((face, i) => {
        const step = i - (count - 1) / 2;
        return (
          <button
            key={face.id}
            className="piece-source"
            aria-pressed={
              sample ? i === 2 && sample !== "error" : selected === face.id
            }
            aria-disabled={sample ? true : undefined}
            style={{
              transform: `translateY(${(step * step * angle) / 2}px) rotate(${step * angle}deg)`,
            }}
            onClick={() =>
              !sample && select(selected === face.id ? undefined : face.id)
            }
          >
            <PackCard card={face} design={design} />
          </button>
        );
      })}
    </div>
  );
}

export function Opponent({
  variant,
  design,
  stock = "physical",
  discard = "direct",
  turn,
  piles = 3,
  name = "Valentina",
  remaining = 10,
  stockFace,
  counts = [6, 0, 1, 2],
  expanded,
}: Piece & {
  name?: string;
  remaining?: number;
  stockFace?: string;
  counts?: number[];
  expanded?: boolean;
  stock?: string;
  discard?: string;
  turn: boolean;
  piles?: number;
}) {
  return (
    <section
      className="piece-seat"
      aria-label="Opponent"
      data-turn={turn}
      data-seat={variant}
    >
      <div className="piece-name">
        <strong>{name}</strong>
        {turn && <b>Turn</b>}
      </div>
      <div className="piece-row piece-public">
        <Stock
          count={remaining}
          face={stockFace}
          variant={stock}
          design={design}
          opponent
        />
        <section>
          <strong>Discard piles</strong>
          <div className="piece-row">
            {counts.slice(0, piles).map((count, index) => (
              <Discard
                expanded={expanded}
                key={index}
                index={index}
                count={count}
                variant={discard}
                design={design}
                opponent
              />
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
