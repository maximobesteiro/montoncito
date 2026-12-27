"use client";

// Throwaway: should Home show the sequence, teach the last move, or deal the menu?
// Compare /?variant=fan, last, deal with ink and original.
// New round: can a Joker, a race, or a wall of suit tiles carry Home? /?variant=joker, sprint, tiles
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PrototypeSwitcher } from "@/components/PrototypeSwitcher";
import styles from "./home.prototype.module.css";

const variants = [
  { key: "original", label: "Original" },
  { key: "ink", label: "Ink & Stock" },
  { key: "fan", label: "Ace to Twelve" },
  { key: "last", label: "Last Card" },
  { key: "deal", label: "Your Hand" },
] as const;

const archive = [
  { key: "table", label: "Table Cut" },
  { key: "twelve", label: "Twelve Up" },
] as const;
const fresh = [
  { key: "joker", label: "Wild Print" },
  { key: "sprint", label: "Stock Sprint" },
  { key: "tiles", label: "Tile Club" },
] as const;
const allVariants = [...variants, ...archive, ...fresh];

const actions = ["Casual Game", "Join a Game", "Create a Game"] as const;
type Action = (typeof actions)[number];
type SketchProps = {
  onChoose: (action: Action) => void;
  onRules: () => void;
};

function InkStock({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.ink} ${styles.inkPanel}`}
      aria-label="Ink & Stock"
    >
      <div className={styles.inkPoster}>
        <div className={styles.inkCopy}>
          <h1 aria-label="Montoncito">
            Monton<span>cito</span>
          </h1>
          <p>First to empty their Stock pile wins.</p>
        </div>
        <div className={styles.inkPile} aria-hidden="true">
          <div className={styles.inkFace}>
            <span>A</span>
            <strong>♠</strong>
          </div>
        </div>
      </div>
      <div className={styles.inkMenu}>
        <button
          className={`${styles.inkLine} ${styles.inkLead}`}
          onClick={() => onChoose("Casual Game")}
        >
          <strong>Casual Game</strong>
          <span>Find a game with an open seat.</span>
        </button>
        <button
          className={styles.inkLine}
          onClick={() => onChoose("Join a Game")}
        >
          Join a Game
        </button>
        <button
          className={styles.inkLine}
          onClick={() => onChoose("Create a Game")}
        >
          Create a Game
        </button>
        <button className={styles.rules} onClick={onRules}>
          How to Play
        </button>
      </div>
    </section>
  );
}

export function AceToTwelve({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.ink} ${styles.fan}`}
      aria-label="Ace to Twelve"
    >
      <div className={styles.arc} aria-hidden="true">
        {["", "A", 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, ""].map(
          (rank, index) => (
            <div
              key={index}
              style={{ transform: `rotate(${(index - 6.5) * 7}deg)` }}
            >
              {rank && (
                <>
                  {rank}
                  <span>{["♣", "♦", "♠", "♥"][index % 4]}</span>
                </>
              )}
            </div>
          ),
        )}
      </div>
      <h1>Montoncito</h1>
      <p>Build from 1 to 12. Empty your Stock pile first.</p>
      <div className={styles.fanMenu}>
        {actions.map((action) => (
          <button key={action} onClick={() => onChoose(action)}>
            {action}
          </button>
        ))}
      </div>
      <button className={styles.rules} onClick={onRules}>
        How to Play
      </button>
    </section>
  );
}

const hints = ["Find an open seat", "Enter a game ID", "Host your own game"];

export function LastCard({ onChoose, onRules }: SketchProps) {
  const [won, setWon] = useState(false);
  return (
    <section
      className={`${styles.sketch} ${styles.ink} ${styles.last}`}
      aria-label="Last Card"
    >
      <div className={styles.lastMenu}>
        <h1>Montoncito</h1>
        {actions.map((action, index) => (
          <button key={action} onClick={() => onChoose(action)}>
            {action}
            <span>{hints[index]}</span>
          </button>
        ))}
        <button className={styles.rules} onClick={onRules}>
          How to Play
        </button>
      </div>
      <div className={styles.lesson}>
        <p aria-live="polite">
          {won
            ? "You win! Your Stock pile is empty."
            : "One card left. Play the 12 to win."}
        </p>
        <div className={styles.piles}>
          <div>
            <div className={styles.slot}>{!won && <strong>11</strong>}</div>
            {won ? "Build cleared" : "Shared Build pile"}
          </div>
          <div>
            <div className={styles.slot}>
              <button
                onClick={() => setWon(!won)}
                aria-label={won ? "Try again" : "Play 12 on 11"}
              >
                {won ? "Try again" : <strong>12</strong>}
              </button>
            </div>
            <span>Your Stock pile</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function YourHand({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.ink} ${styles.deal}`}
      aria-label="Your Hand"
    >
      <div className={styles.dealTitle}>
        <h1>Montoncito</h1>
        <button className={styles.rules} onClick={onRules}>
          How to Play
        </button>
      </div>
      <div className={styles.hand}>
        {actions.map((action, index) => (
          <button key={action} onClick={() => onChoose(action)}>
            <svg
              aria-hidden="true"
              viewBox="0 0 120 100"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <rect
                x="34"
                y="12"
                width="52"
                height="76"
                rx="5"
                transform="rotate(-16 60 88)"
                fill="var(--citron)"
              />
              <rect
                x="34"
                y="12"
                width="52"
                height="76"
                rx="5"
                transform="rotate(10 60 88)"
                fill="var(--paper)"
              />
              <path
                d={
                  [
                    "M56 42h5c9 0 9 18 18 18h4l-4 -5m4 5-5 4M56 60h4l4-3M73 44l4-3h6l-5-4m5 4-4 5",
                    "M13 51h67m-14-14 14 14-14 14",
                    "M56 49h28M70 35v28",
                  ][index]
                }
              />
            </svg>
            <strong>{action}</strong>
            <span>{hints[index]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function TableCut({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.table}`}
      aria-label="Table Cut"
    >
      <div className={styles.tableTitle}>
        <h1>Montoncito</h1>
        <button className={styles.rules} onClick={onRules}>
          How to Play
        </button>
      </div>
      <div className={styles.tableSurface}>
        <div className={styles.tableCards} aria-hidden="true">
          <div className={styles.tableSlot} />
          <div className={styles.tableBuild}>
            <span>7</span>
            <div className={styles.pips}>
              {Array.from({ length: 7 }, (_, index) => (
                <span key={index} />
              ))}
            </div>
          </div>
          <div className={styles.tableMarker}>
            <span>8</span>
          </div>
        </div>
        <div className={styles.tableMenu}>
          <p>
            Build together.
            <br />
            Empty your Stock pile first.
          </p>
          <button
            className={styles.tableLead}
            onClick={() => onChoose("Casual Game")}
          >
            Casual Game
          </button>
          <button onClick={() => onChoose("Join a Game")}>Join a Game</button>
          <button onClick={() => onChoose("Create a Game")}>
            Create a Game
          </button>
        </div>
      </div>
    </section>
  );
}

function TwelveUp({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.twelve}`}
      aria-label="Twelve Up"
    >
      <div className={styles.twelvePoster}>
        <div className={styles.rankPrint} aria-hidden="true">
          <span>12</span>
          <span>12</span>
        </div>
        <div className={styles.twelveCopy}>
          <h1>Montoncito</h1>
          <p>Build from 1 to 12. Empty your Stock pile first.</p>
        </div>
      </div>
      <div className={styles.twelveMenu}>
        {actions.map((action) => (
          <button key={action} onClick={() => onChoose(action)}>
            {action}
          </button>
        ))}
      </div>
      <button className={styles.rules} onClick={onRules}>
        How to Play
      </button>
    </section>
  );
}

const palettes = [
  ["pink", "Bubblegum"],
  ["mint", "Mint pop"],
  ["mango", "Mango punch"],
  ["lilac", "Lilac fizz"],
  ["sky", "Blue raspberry"],
  ["midnight", "Midnight show"],
] as const;
const fonts = [
  ["georgia", "Georgia"],
  ["coiny", "Coiny"],
  ["shrikhand", "Shrikhand"],
  ["spicy", "Spicy Rice"],
  ["bungee", "Bungee"],
] as const;

function printChoices() {
  const query = new URLSearchParams(window.location.search);
  return {
    palette:
      palettes.find(([id]) => id === query.get("palette")) ?? palettes[0],
    font: fonts.find(([id]) => id === query.get("font")) ?? fonts[0],
  };
}

export function WildPrint({ onChoose, onRules }: SketchProps) {
  const [choices, setChoices] = useState(printChoices);
  useEffect(() => {
    const sync = () => setChoices(printChoices());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  function choose(key: keyof typeof choices, value: string) {
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
    setChoices(printChoices());
  }

  return (
    <>
      <section
        className={`${styles.sketch} ${styles.joker}`}
        aria-label="Wild Print"
        data-palette={choices.palette[0]}
      >
        <svg viewBox="0 0 450 430" aria-hidden="true">
          <defs>
            <pattern
              id="screen"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(30)"
            >
              <circle cx="3" cy="3" r="1.7" fill="currentColor" />
            </pattern>
          </defs>
          <path
            fill="url(#screen)"
            d="M12 167 130 147 115 38 205 114 282 4 291 136 448 92 370 207 448 282 347 290 401 412 260 366 188 429 155 350 13 401 70 282 0 252 88 226Z"
          />
          <g
            transform="rotate(-12 224 220)"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinejoin="round"
            fill="var(--cream)"
          >
            <path d="M132 294 54 321 150 351 129 403 224 363 309 408 300 351 398 327 312 289Z" />
            <path
              fill="currentColor"
              d="M131 294 153 353 225 321 300 353 319 284Z"
            />
            <circle cx="224" cy="222" r="124" />
            <path
              fill="var(--red)"
              d="M100 211Q98 90 43 112 121 18 179 115 201 37 301 41 245 81 267 137 373 38 400 171 345 118 347 231L301 176 270 207 219 147 160 193 141 163Z"
            />
            <path
              fill="currentColor"
              d="M179 115 218 146 267 137Q245 81 301 41 201 37 179 115Z"
            />
            <circle cx="42" cy="117" r="17" />
            <circle cx="305" cy="40" r="17" />
            <circle cx="402" cy="174" r="17" />
            <path fill="currentColor" d="m174 197 14 23-14 21-14-21Z" />
            <path fill="none" strokeLinecap="round" d="M247 226q18-28 39 1" />
            <circle cx="219" cy="244" r="16" fill="var(--red)" />
            <path d="M148 249Q208 285 301 247 232 376 148 249Z" />
            <path
              fill="none"
              strokeWidth="5"
              d="m184 266 10 29m18-30 3 39m25-41-6 39m31-45-11 38"
            />
          </g>
        </svg>
        <div className={styles.bill}>
          <h1 data-font={choices.font[0]}>Montoncito</h1>
          <p>Kings and Jokers are wild.</p>
          {actions.map((action, i) => (
            <button key={action} onClick={() => onChoose(action)}>
              {action}
              <span aria-hidden="true">{["✸", "✦", "✿"][i]}</span>
            </button>
          ))}
          <button className={styles.rules} onClick={onRules}>
            How to Play
          </button>
        </div>
      </section>
      <div
        className={styles.pickers}
        role="group"
        aria-label="Wild Print options"
      >
        <label>
          Palette
          <select
            value={choices.palette[0]}
            onChange={(event) => choose("palette", event.target.value)}
          >
            {palettes.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title font
          <select
            value={choices.font[0]}
            onChange={(event) => choose("font", event.target.value)}
          >
            {fonts.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}

export function StockSprint({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.sprint}`}
      aria-label="Stock Sprint"
    >
      <div className={styles.finish}>
        <h1>Montoncito</h1>
        <p>Race to empty your Stock pile.</p>
      </div>
      <div className={styles.track}>
        {actions.map((action, i) => (
          <button key={action} onClick={() => onChoose(action)}>
            <strong>{action}</strong>
            <span>{hints[i]}</span>
          </button>
        ))}
      </div>
      <div className={styles.ranks}>
        <div aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <button className={styles.rules} onClick={onRules}>
          How to Play
        </button>
      </div>
    </section>
  );
}

export function TileClub({ onChoose, onRules }: SketchProps) {
  return (
    <section
      className={`${styles.sketch} ${styles.tiles}`}
      aria-label="Tile Club"
    >
      <div className={styles.mosaic} aria-hidden="true">
        {Array.from({ length: 80 }, (_, i) => (
          <div key={i}>
            <span>{["♣", "♥", "♠", "♦"][i % 4]}</span>
          </div>
        ))}
      </div>
      <h1>Montoncito</h1>
      <div className={styles.quartet}>
        {[...actions, "How to Play" as const].map((action, i) => (
          <button
            key={action}
            onClick={() =>
              action === "How to Play" ? onRules() : onChoose(action)
            }
          >
            <span aria-hidden="true">{["♣", "♥", "♠", "♦"][i]}</span>
            {action}
          </button>
        ))}
      </div>
    </section>
  );
}

export function HomePrototype({
  children,
  onRules,
}: {
  children: ReactNode;
  onRules: () => void;
}) {
  const [variant, setVariant] = useState<(typeof allVariants)[number]>(
    variants[0],
  );
  const [notice, setNotice] = useState<{ variant: string; action: Action }>();

  useEffect(() => {
    function syncVariant() {
      const key = new URLSearchParams(window.location.search).get("variant");
      setVariant(
        allVariants.find((option) => option.key === key) ?? variants[0],
      );
      setNotice(undefined);
    }

    syncVariant();
    window.addEventListener("popstate", syncVariant);
    return () => window.removeEventListener("popstate", syncVariant);
  }, []);

  const round = fresh.some((option) => option.key === variant.key)
    ? fresh
    : variants;
  const select = useCallback((next: typeof variant) => {
    const url = new URL(window.location.href);
    url.searchParams.set("variant", next.key);
    window.history.replaceState(null, "", url);
    setVariant(next);
    setNotice(undefined);
  }, []);

  const step = useCallback(
    (direction: -1 | 1) => {
      const index = Math.max(
        0,
        round.findIndex((option) => option.key === variant.key),
      );
      const next = round[(index + direction + round.length) % round.length]!;
      select(next);
    },
    [variant, round, select],
  );

  const props: SketchProps = {
    onChoose: (action) => setNotice({ variant: variant.key, action }),
    onRules,
  };

  return (
    <div className={styles.preview}>
      {variant.key === "original" && children}
      {variant.key === "ink" && <InkStock {...props} />}
      {variant.key === "fan" && <AceToTwelve {...props} />}
      {variant.key === "last" && <LastCard {...props} />}
      {variant.key === "deal" && <YourHand {...props} />}
      {variant.key === "joker" && <WildPrint {...props} />}
      {variant.key === "sprint" && <StockSprint {...props} />}
      {variant.key === "tiles" && <TileClub {...props} />}
      {variant.key === "table" && <TableCut {...props} />}
      {variant.key === "twelve" && <TwelveUp {...props} />}
      {variant.key !== "original" && (
        <p className={styles.notice} role="status">
          {notice?.variant === variant.key
            ? `${notice.action} is a preview here. Use Original to enter a game.`
            : ""}
        </p>
      )}
      <PrototypeSwitcher
        label={variant.label}
        onStep={step}
        roundLabel={round === fresh ? "Earlier" : "New trio"}
        onRound={() => select(round === fresh ? variants[0] : fresh[0])}
      />
    </div>
  );
}
