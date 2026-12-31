import { useId } from "react";
import { WildCourt } from "./WildCourt";

const ink = "#22131b",
  paper = "#fffaf0",
  pink = "#ffadca",
  fire = "#ff4727",
  yellow = "#ffce46";
const directions = ["living", "stack", "monster", "misprint"] as const;
type Direction = (typeof directions)[number];
export function isExperiment(id: string): id is Direction {
  return directions.some((value) => value === id);
}

type Art = { name: string; shape: string; color: string };

function Eyes({ look = 0, wink = false }: { look?: number; wink?: boolean }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${side * 6} 0)`}>
          {wink && side === 1 ? (
            <path
              d="M-4 1Q0-5 4 1"
              stroke={paper}
              strokeWidth="2"
              fill="none"
            />
          ) : (
            <>
              <ellipse
                rx="5.6"
                ry="8"
                fill={paper}
                stroke={ink}
                strokeWidth="1.5"
              />
              <ellipse cx={look * 2} cy="1" rx="2.8" ry="5" fill={ink} />
              <circle cx={look * 2 - 1} cy="-1" r="1" fill={paper} />
            </>
          )}
        </g>
      ))}
    </>
  );
}

// Each small troupe contains exactly the printed number of performers.
const troupes: Record<string, number[][]> = {
  "3": [
    [69, 54, -10],
    [43, 104, 12],
    [78, 143, -12],
  ],
  "8": [
    [57, 42, -14],
    [102, 49, 12],
    [29, 84, -10],
    [75, 82, 8],
    [111, 102, 18],
    [46, 123, 7],
    [84, 138, -8],
    [43, 163, -12],
  ],
  "10": [
    [57, 35, -8],
    [96, 41, 12],
    [45, 70, -7],
    [84, 76, 6],
    [116, 87, 14],
    [23, 108, -14],
    [62, 112, 7],
    [95, 120, -6],
    [43, 147, -10],
    [76, 162, 9],
  ],
};

function Living({ name, shape, color }: Art) {
  const cast = troupes[name] ?? [[70, 105, -9]];
  const scale =
    cast.length === 1 ? 2.85 : name === "3" ? 1.55 : name === "8" ? 1.08 : 0.96;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {cast.map(([x, y, angle], i) => (
        <g
          key={i}
          transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}
        >
          <g fill="none" stroke={ink} strokeWidth="1.5">
            <path d="M-4 6Q-3 14-9 13M4 6Q8 10 5 15" />
            <path d="M-11 13h3M5 15h3" strokeWidth="3" />
            <path d="M-8 1Q-15 4-15-4M7 1Q15-1 15 6" />
            <circle cx="-15" cy="-5" r="1.9" fill={paper} />
            <circle cx="15" cy="7" r="1.9" fill={paper} />
          </g>
          <path d={shape} fill={color} stroke={ink} strokeWidth="1" />
          <g transform="translate(0 -2) scale(.57)">
            <Eyes
              look={i % 2 ? -1 : 1}
              wink={name === "A" || name === "J" || i % 4 === 2}
            />
          </g>
          {name === "10" ? (
            <path fill={paper} d="M-5-6 0-3 5-6 4-4H-4Z" />
          ) : name === "3" && i === 1 ? (
            <circle cy="4" r="2" fill={paper} />
          ) : (
            <path
              d="M-4 3Q0 8 4 2"
              fill="none"
              stroke={paper}
              strokeWidth="1.2"
            />
          )}
          {cast.length === 1 && (
            <g stroke={ink} strokeWidth="1">
              {name === "joker" ? (
                <path
                  fill={fire}
                  d="M-10-7Q-12-17-16-12Q-13-22-5-15L1-22 5-15Q13-21 16-12Q12-16 9-7Z"
                />
              ) : name === "J" ? (
                <path fill={fire} d="M-9-9Q-14-18 7-17L14-21 10-13 12-10Z" />
              ) : (
                name !== "A" && (
                  <path
                    fill={name === "Q" ? pink : yellow}
                    d="M-8-10-11-20-4-15 0-22 4-15 11-20 8-10Z"
                  />
                )
              )}
              {name === "K" && (
                <path fill={fire} d="M0 2Q-8 0-9 5Q-4 7 0 4Q4 7 9 5Q8 0 0 2Z" />
              )}
            </g>
          )}
        </g>
      ))}
    </g>
  );
}

function Stack({ name, shape, color }: Art) {
  const broken = name === "K" || name === "joker";
  const court = broken || name === "J" || name === "Q";
  const count = court ? 4 : name === "A" ? 1 : Number(name);
  const gap = count > 8 ? 12 : count > 4 ? 14 : court ? 16 : 20;
  const base = court ? 154 : 96 + ((count - 1) * gap) / 2;
  return (
    <g stroke={ink} strokeLinejoin="round">
      <ellipse cx="70" cy={base + 26} rx="34" ry="5" fill={ink} />
      {court && (
        <g
          transform={`translate(70 ${broken ? 100 : 62}) rotate(${broken ? 12 : 0}) scale(.7) translate(-70 -100)`}
          stroke="none"
        >
          <WildCourt rank={name} playful />
        </g>
      )}
      {Array.from({ length: count }, (_, i) => {
        const top = i === count - 1;
        const [x, y, a] = broken
          ? [
              [42, 155, 27],
              [83, 153, -36],
              [65, 35, -24],
              [105, 51, 37],
            ][i]!
          : [70 + Math.sin(i * 1.6) * 6, base - i * gap, Math.sin(i * 2.3) * 7];
        return (
          <g
            key={i}
            transform={`translate(${x} ${y}) rotate(${a}) scale(${broken ? 0.48 : name === "A" ? 1.25 : count > 3 ? 0.72 : 0.91})`}
            strokeWidth="3"
          >
            <path fill={i % 2 ? pink : yellow} d="M-43 0V11L0 29 43 11V0Z" />
            <path fill={ink} d="M0 18V29L43 11V0Z" />
            <path
              fill={top || broken ? paper : pink}
              d="M-43 0 0-18 43 0 0 18Z"
            />
            {(top || broken) && (
              <path
                fill={color}
                stroke="none"
                d={shape}
                transform="scale(1.45 .9)"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

// Letter skeletons, drawn with a heavy rounded stroke, leave room for faces.
const glyphs: Record<string, string> = {
  A: "M37 145 68 53Q71 46 75 55L105 145M51 111H91",
  "3": "M42 70C76 32 132 83 68 98C130 93 86 175 37 135",
  "8": "M70 97C6 79 73 23 97 64C122 104 17 89 43 136C67 179 143 122 70 97Z",
  "10": "M23 90 43 73V139M96 62C58 58 57 143 91 143C125 144 129 62 96 62Z",
  J: "M49 58H104M87 58V121Q86 167 34 134",
  Q: "M72 54C19 54 17 146 69 146C127 146 122 54 72 54ZM81 121 105 145",
  K: "M44 60V143M103 54 46 102 98 144",
  joker: "M70 54V146M28 77 112 123M28 123 112 77",
};

function Monster({ name, color }: Art) {
  const glyph = glyphs[name];
  const ten = name === "10";
  const wild = name === "K" || name === "joker";
  return (
    <g
      strokeLinecap="round"
      strokeLinejoin="round"
      transform="translate(70 100) scale(.8 .9) translate(-70 -100)"
    >
      <g fill={yellow} stroke={ink} strokeWidth="3">
        <path d="M48 66Q32 61 46 35Q48 52 65 51ZM79 55Q98 46 94 27Q116 52 94 66Z" />
        {wild && <path d="M46 51 39 22 58 35 70 13 83 35 103 20 94 51Z" />}
      </g>
      <g fill="none" stroke={ink} strokeWidth={ten ? 26 : 33}>
        <path d={glyph} transform="translate(-3 5)" />
        <path d={glyph} />
        <path
          d={glyph}
          stroke={color === ink ? pink : fire}
          strokeWidth={ten ? 18 : 24}
        />
      </g>
      <g
        transform={
          ten ? "translate(94 64) scale(1.55)" : "translate(71 57) scale(1.8)"
        }
      >
        <Eyes look={ten ? -1 : 1} wink={name === "J"} />
      </g>
      {ten && (
        <g transform="translate(42 80) scale(.84)">
          <Eyes look={1} />
        </g>
      )}
      <g transform={ten ? "translate(90 141) scale(.69)" : "translate(70 104)"}>
        <path fill={ink} d="M-24-5Q0 3 24-9Q5 26-24-5Z" />
        <path fill={paper} d="M-14-1-7 0-10 7ZM7-1 15-3 12 5Z" />
      </g>
    </g>
  );
}

function Misprint({ name, color, shape }: Art) {
  const id = useId();
  const court = ["J", "Q", "K", "joker"].includes(name);
  const wild = name === "K" || name === "joker";
  return (
    <>
      <defs>
        <clipPath id={id}>
          <path
            d={
              wild
                ? "M4 78 46 61 28 45 136 9V116L89 139 110 147 4 189Z"
                : "M4 76 136 10V124L4 190Z"
            }
          />
        </clipPath>
        <pattern
          id={`${id}-dots`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <circle cx="3" cy="3" r="1.6" fill={ink} />
        </pattern>
      </defs>
      <g clipPath={`url(#${id})`}>
        <path fill={pink} d="M0 0H140V200H0Z" />
        <path fill={`url(#${id}-dots)`} d="M0 0H140V65L0 176Z" />
        <path fill={fire} d="M0 154 140 86V200H0Z" />
        {court ? (
          <g transform="translate(70 104) rotate(-13) scale(1.75) translate(-70 -100)">
            <WildCourt rank={name} playful />
          </g>
        ) : (
          <g transform="translate(87 91) rotate(-18) scale(5.5)">
            <path d={shape} fill={paper} transform="translate(-2 -1)" />
            <path d={shape} fill={color} />
            <path
              d={shape}
              transform="translate(-1 1)"
              fill="none"
              stroke={yellow}
              strokeWidth=".6"
            />
          </g>
        )}
      </g>
      {!court && (
        <text
          x="54"
          y="146"
          transform="rotate(-18 54 146)"
          fontSize={name === "10" ? 65 : 85}
          fill={paper}
          stroke={ink}
          strokeWidth="6"
          paintOrder="stroke"
        >
          {name}
        </text>
      )}
    </>
  );
}

export function Experiment({ design, ...art }: Art & { design: Direction }) {
  if (art.name === "back") {
    switch (design) {
      case "living":
        return (
          <g transform="translate(16 16)">
            <Eyes look={1} />
          </g>
        );
      case "monster":
        return <path d="M0 0H32L24 19 16 6 8 19Z" />;
      case "stack":
        return (
          <path d="M0 8 16 0 32 8 16 16ZM0 16 16 24 32 16V23L16 31 0 23Z" />
        );
      case "misprint":
        return (
          <g>
            <circle cx="13" cy="13" r="10" fill={fire} />
            <circle cx="19" cy="19" r="10" />
          </g>
        );
    }
  }
  const Face = {
    living: Living,
    stack: Stack,
    monster: Monster,
    misprint: Misprint,
  }[design];
  return <Face {...art} />;
}
