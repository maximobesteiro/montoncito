import { useId } from "react";
import type { Card as GameCard, Rank, Suit } from "@mont/core-game";
import { WildCourt } from "./WildCourt";
import { Experiment, isExperiment } from "./Experiment";

export const samples = [
  { id: "J", label: "Jack of clubs", suit: "club" },
  { id: "A", label: "Ace of spades", suit: "spade" },
  { id: "3", label: "Three of hearts", suit: "heart" },
  { id: "8", label: "Eight of clubs", suit: "club" },
  { id: "10", label: "Ten of diamonds", suit: "diamond" },
  { id: "Q", label: "Queen of hearts", suit: "heart" },
  { id: "K", label: "King of spades", suit: "spade" },
  { id: "joker", label: "Joker", suit: "" },
  { id: "back", label: "Card back", suit: "" },
];

const ink = "#22131b",
  pink = "#ffadca",
  red = "#ba1534",
  cream = "#fff3cc",
  gold = "#ffc542";
const burst =
  "M0-12 4-6 10-8 8-2 13 2 6 4 6 11 0 7-6 11-6 4-13 2-8-2-10-8-4-6Z";
const shapes: Record<string, string> = {
  heart:
    "M0 11C-3 6-12 1-12-5A6.6 6.6 0 0 1 0-8A6.6 6.6 0 0 1 12-5C12 1 3 6 0 11Z",
  diamond: "M0-13 10 0 0 13-10 0Z",
  club: "M-3-1a6 6 0 1 1 6 0A6 6 0 1 1 2 6Q2 10 6 12H-6Q-2 10-2 6A6 6 0 1 1-3-1Z",
  spade:
    "M0-13C3-9 12-4 12 1A6 6 0 0 1 2 6Q2 10 6 12H-6Q-2 10-2 6A6 6 0 0 1-12 1C-12-4-3-9 0-13Z",
  "": burst,
};

function Pips({
  rank,
  shape,
  bold,
  outlined,
}: {
  rank: string;
  shape: string;
  bold: boolean;
  outlined: boolean;
}) {
  const count = rank === "A" ? 1 : Number(rank);
  const rows =
    count < 4
      ? []
      : count < 6
        ? [49, 151]
        : count < 9
          ? [49, 100, 151]
          : [46, 82, 118, 154];
  const center =
    count === 2
      ? [55, 145]
      : count === 3
        ? [55, 100, 145]
        : count === 7
          ? [69]
          : count === 8 || count === 10
            ? [69, 131]
            : count % 2
              ? [100]
              : [];
  const points = [
    ...rows.flatMap((y) => [
      [48, y],
      [92, y],
    ]),
    ...center.map((y) => [70, y]),
  ];
  return points.map(([x, y], i) => (
    <path
      key={i}
      d={shape}
      strokeWidth={outlined && rank === "A" ? 1.15 : undefined}
      transform={`translate(${x} ${y}) scale(${count === 1 ? 3.4 : count <= 3 ? 1.65 : outlined ? 0.87 : bold ? 1 : 0.88}) rotate(${y! > 100 ? 180 : 0})`}
    />
  ));
}

// Draw around the eyes so a single portrait can also be printed head-to-head.
function Portrait({ rank, pop }: { rank: string; pop: boolean }) {
  const joker = rank === "joker",
    queen = rank === "Q",
    king = rank === "K";
  return (
    <g
      stroke={ink}
      strokeWidth={pop ? 4 : 2.7}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path fill={queen ? red : ink} d="M-25 16Q-41-26 0-26T25 16L36 27H-36Z" />
      <path fill={pop ? pink : "#28549b"} d="M-38 44V33L-12 20H12L38 33V44Z" />
      <path fill={gold} d="M-32 31-20 25 0 40 20 25 32 31 16 44H-16Z" />
      <path fill={cream} d="M-21-14H21V5Q19 27 0 29Q-19 27-21 5Z" />
      <path fill={ink} d="M-21 0V-18H21Q14-5 4-9L8-15Q0-5-21 0Z" />
      <ellipse cx="-9" cy="3" rx="2" ry="4" fill={ink} />
      {joker || pop ? (
        <path d="M6 4Q10-2 15 3" fill="none" />
      ) : (
        <ellipse cx="9" cy="3" rx="2" ry="4" fill={ink} />
      )}
      {king ? (
        <path fill={ink} d="M-21 11Q-16 21 0 12Q16 21 21 11V23L0 37-21 23Z" />
      ) : (
        <path
          d={queen ? "M-5 16Q0 21 6 15" : "M-10 12Q0 30 12 11Z"}
          fill={red}
        />
      )}
      {joker ? (
        <g fill={pink}>
          <path d="M-24-11Q-26-31-40-18Q-32-53-11-31Q-2-59 13-44L10-28Q30-54 40-17Q25-30 23-11Z" />
          <path fill={red} d="M-11-14-11-31Q-2-59 13-44L9-13Z" />
          {[-40, 40, 13].map((x) => (
            <circle
              key={x}
              cx={x}
              cy={x === 13 ? -44 : -17}
              r="5"
              fill={gold}
            />
          ))}
          <circle cy="9" r="5" fill={red} />
        </g>
      ) : rank === "J" ? (
        <>
          <path fill={red} d="M-26-12Q-44-31-15-33L16-36Q37-31 22-16Z" />
          <path fill={gold} d="M-17-15Q-22-47 8-42Z" />
        </>
      ) : (
        <path
          fill={gold}
          d={
            queen
              ? "M-22-12-29-33-12-25 0-42 12-25 29-33 22-12Z"
              : "M-23-12-30-42-10-28 0-45 10-28 30-42 23-12Z"
          }
        />
      )}
      <path d="M-22-14H22" stroke={gold} strokeWidth="5" />
      <path fill={queen ? pink : red} d="M0-22 5-15 0-9-5-15Z" />
    </g>
  );
}

function Reverse({ design }: { design: string }) {
  const id = useId();
  const classic = design === "classic";
  const ground = classic ? "#244988" : design === "ticket" ? red : ink;
  return (
    <>
      <defs>
        <pattern
          id={id}
          patternUnits="userSpaceOnUse"
          width="32"
          height="32"
          style={{ fill: classic ? "white" : pink }}
        >
          {isExperiment(design) ? (
            <Experiment
              design={design}
              name="back"
              shape={shapes.spade!}
              color={ink}
            />
          ) : classic ? (
            <path
              stroke="white"
              fill="none"
              d="M0 0 16 16 32 0M0 32 16 16 32 32M0 16 16 0 32 16 16 32Z"
            />
          ) : design === "pop" ? (
            <path d={burst} transform="translate(16 16)" />
          ) : design === "numeric" ? (
            <path d="M0 0H16V16H0ZM16 16H32V32H16Z" />
          ) : design === "ticket" ? (
            <path d="M6 0H11V22H6ZM22 10H27V32H22Z" />
          ) : design === "type" ? (
            <text x="16" y="27" fontSize="30">
              M
            </text>
          ) : (
            <path d={shapes.spade} transform="translate(16 16)" />
          )}
        </pattern>
      </defs>
      <rect x="8" y="8" width="124" height="184" rx="9" fill={ground} />
      <rect
        x="12"
        y="12"
        width="116"
        height="176"
        rx="6"
        fill={`url(#${id})`}
      />
      <path
        d="M70 42 119 100 70 158 21 100Z"
        fill={ground}
        stroke={cream}
        strokeWidth="3"
      />
      <path
        d={shapes.club}
        transform="translate(70 100) scale(2)"
        fill={cream}
      />
    </>
  );
}

export const selectedDeck = "wild-wink";
export const packDesigns = [selectedDeck, "wild-wink-line"] as const;
const suits: Suit[] = ["Clubs", "Diamonds", "Hearts", "Spades"];
const ranks: Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const rankNames = [
  "Ace",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Jack",
  "Queen",
  "King",
];
export const cardPack: GameCard[] = [
  ...suits.flatMap((suit) =>
    ranks.map((rank) => ({
      kind: "standard" as const,
      id: `${suit}-${rank}`,
      suit,
      rank,
    })),
  ),
  { kind: "joker", id: "Joker-1" },
  { kind: "joker", id: "Joker-2" },
];

export function PackCard({
  card,
  design = selectedDeck,
  size = "local",
}: {
  card: GameCard | "back";
  design?: (typeof packDesigns)[number];
  size?: "local" | "opponent" | "large";
}) {
  if (card === "back" || card.kind === "joker")
    return (
      <Card
        name={card === "back" ? "back" : "joker"}
        design={design}
        size={size}
      />
    );
  const { rank, suit } = card;
  const name =
    rank === 1
      ? "A"
      : rank === 11
        ? "J"
        : rank === 12
          ? "Q"
          : rank === 13
            ? "K"
            : String(rank);
  return (
    <Face
      name={name}
      suit={suit.toLowerCase().slice(0, -1)}
      label={`${rankNames[rank - 1]} of ${suit.toLowerCase()}`}
      design={design}
      size={size}
    />
  );
}

type PrintProps = { name: string; design: string; size: string };

export function Card(props: PrintProps) {
  const { label, suit } = samples.find((s) => s.id === props.name)!;
  return <Face {...props} label={label} suit={suit} />;
}

function Face({
  name,
  design,
  size,
  label,
  suit,
}: PrintProps & { label: string; suit: string }) {
  const character = ["J", "Q", "K", "joker"].includes(name);
  const outlined = design.endsWith("-line");
  const experimental = isExperiment(design);
  const hybrid = design.startsWith("blend") || design.startsWith("wild");
  const wildCourt = design.startsWith("wild") && character;
  const classic = design === "classic",
    pop = design === "pop" || (design.startsWith("blend") && character),
    ticket = design === "ticket";
  const numeric = design === "numeric",
    bold = design === "bold" || (hybrid && !character);
  const wild = name === "joker" || name === "K";
  const shape = shapes[suit]!;
  const rank = numeric ? ({ A: "1", J: "11", Q: "12" }[name] ?? name) : name;
  const color = suit === "heart" || suit === "diamond" ? red : ink;
  const suitStyle = outlined
    ? {
        fill: color === red ? color : "#67516c",
        stroke: ink,
        strokeWidth: 2.6,
        strokeLinejoin: "round" as const,
      }
    : {};
  const corner = (
    <g transform="translate(22 24)">
      {wild && (
        <rect x="-17" y="-19" width="34" height="36" rx="8" fill={ink} />
      )}
      {name === "joker" ? (
        <path d={burst} fill={pink} transform="scale(1.16)" />
      ) : (
        <text
          y="11"
          fill={wild ? pink : color}
          fontSize={wild ? 31 : 35}
          textLength={rank.length === 2 ? 34 : 24}
          lengthAdjust="spacingAndGlyphs"
        >
          {rank}
        </text>
      )}
      {suit && (
        <path
          {...suitStyle}
          d={shape}
          transform={
            (hybrid && character) || experimental
              ? "translate(-4 28) scale(.7)"
              : "translate(0 29) scale(.82)"
          }
        />
      )}
    </g>
  );
  return (
    <svg
      role="img"
      aria-label={label}
      data-size={size}
      width={size === "opponent" ? 48 : 56}
      height={size === "opponent" ? 64 : 80}
      viewBox="0 0 140 200"
      preserveAspectRatio="none"
      textAnchor="middle"
      fontFamily={
        classic
          ? "Georgia, serif"
          : bold || pop || hybrid || experimental
            ? "Coiny, sans-serif"
            : ticket
              ? "monospace"
              : "Arial, sans-serif"
      }
      fontWeight={bold || pop || hybrid || experimental ? 400 : 900}
      fill={color}
    >
      <rect
        x="2"
        y="2"
        width="136"
        height="196"
        rx={classic ? 9 : 14}
        fill={classic ? "white" : ticket ? cream : "#fffaf0"}
        stroke={ink}
        strokeWidth={classic ? 2 : 4}
      />
      {name === "back" ? (
        <Reverse design={hybrid ? "bold" : design} />
      ) : (
        <>
          {experimental && (
            <Experiment
              design={design}
              name={name}
              shape={shape}
              color={color}
            />
          )}
          {ticket && (
            <>
              <path fill={pink} d="M5 71H135V129H5Z" />
              <path
                stroke={ink}
                strokeWidth="2"
                strokeDasharray="5 4"
                d="M4 71H136M4 129H136"
              />
              <text x="70" y="119" fontSize="59">
                {name === "joker" ? "★" : rank}
              </text>
              <path d={shape} transform="translate(90 39) scale(1.7)" />
              <path
                d={shape}
                transform="translate(50 161) rotate(180) scale(1.7)"
              />
            </>
          )}
          {wildCourt && (
            <WildCourt rank={name} playful={design.startsWith("wild-wink")} />
          )}
          {(bold || classic) &&
            (character ? (
              <g>
                {bold ? (
                  <>
                    <path
                      d="M70 20 100 44V64L128 84V114L70 180 40 156V136L12 116V86Z"
                      fill={pink}
                      stroke={ink}
                      strokeWidth="4"
                    />
                    <g transform="translate(70 100) scale(.96)">
                      <Portrait rank={name} pop />
                    </g>
                  </>
                ) : (
                  <>
                    <rect
                      x="38"
                      y="29"
                      width="64"
                      height="142"
                      fill={cream}
                      stroke={ink}
                      strokeWidth="2"
                    />
                    {[0, 180].map((angle) => (
                      <g
                        key={angle}
                        transform={`rotate(${angle} 70 100) translate(70 66) scale(.77)`}
                      >
                        <Portrait rank={name} pop={false} />
                      </g>
                    ))}
                  </>
                )}
              </g>
            ) : (
              <g {...suitStyle}>
                <Pips
                  rank={name}
                  shape={shape}
                  bold={bold}
                  outlined={outlined}
                />
              </g>
            ))}
          {pop && (
            <>
              <path
                d={burst}
                transform="translate(70 100) scale(4.7)"
                fill={pink}
              />
              {character ? (
                <g
                  transform={`translate(70 100) rotate(-8) scale(${hybrid ? 0.94 : 1.24})`}
                >
                  <Portrait rank={name} pop />
                </g>
              ) : (
                <path
                  d={shape}
                  transform="translate(70 100) rotate(-12) scale(3.6)"
                />
              )}
            </>
          )}
          {(design === "type" || numeric) && (
            <>
              {numeric && (
                <g>
                  <rect
                    x="9"
                    y="66"
                    width="122"
                    height="68"
                    rx="10"
                    fill={color}
                  />
                  {!wild &&
                    Array.from({ length: 12 }, (_, i) => (
                      <rect
                        key={i}
                        x={17 + i * 9}
                        y="121"
                        width="6"
                        height="8"
                        fill={i < Number(rank) ? cream : "#777"}
                      />
                    ))}
                </g>
              )}
              {name === "joker" ? (
                <path
                  d={burst}
                  transform={`translate(70 100) scale(${numeric ? 2.45 : 3.8})`}
                  fill={numeric ? pink : ink}
                />
              ) : (
                <text
                  x="70"
                  y={numeric ? 116 : 141}
                  fill={numeric ? cream : color}
                  fontSize={numeric ? 63 : 124}
                  textLength={rank.length === 2 ? 101 : numeric ? 52 : 78}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {rank}
                </text>
              )}
            </>
          )}
          {corner}
          <g transform="rotate(180 70 100)">{corner}</g>
        </>
      )}
    </svg>
  );
}
