import { useSearchParams } from "next/navigation";
import { Review } from "./Review";
import {
  decks,
  playgroundAppearance,
  selectedAppearance,
  selectedComposition,
} from "./Themes";
import { Board, layouts, boardSettings, selectedBuild } from "./Board";
import { packDesigns, selectedDeck } from "./Print";
import { Build, Discard, Hand, NewBuild, Opponent, Stock } from "./Pieces";

function choices(label: string, entries: [string, string][]) {
  return { label, options: entries.map(([id, label]) => ({ id, label })) };
}

const pieces = {
  stock: choices("Stock", [
    ["physical", "Physical Stack"],
    ["counter", "Printed Counter"],
  ]),
  build: choices("Build", [
    [selectedBuild, "Soft label · Pointer"],
    ["stamp", "Rank stamp"],
    ["caption", "Plain caption"],
    ["tint", "Soft label"],
    ["tab", "Soft label · Tab"],
    ["number", "Rank only"],
  ]),
  discard: choices("Discard", [
    ["direct", "Cascade · Tap stack"],
    ["cascade", "Cascade · Show all"],
    ["compact", "Compact Stack"],
    ["index", "Indexed Stack"],
  ]),
  hand: choices("Hand", [
    ["arc", "Wide fan"],
    ["straight", "Straight"],
    ["fan", "Subtle fan"],
  ]),
  opponent: choices("Opponent", [
    ["row", "Name strip"],
    ["side", "Side label"],
  ]),
};
const archive = [
  { component: "stock", id: "progress", label: "Progress Stack" },
  { component: "build", id: "track", label: "Progress track" },
];
type Component = keyof typeof pieces;
const components = Object.entries(pieces).map(([id, { label }]) => ({
  id,
  label,
}));
const quantities = (label: string, numbers: number[]) =>
  choices(
    label,
    numbers.map((n) => [String(n), String(n)]),
  );
const stockCounts = [20, 10, 3, 1];
const fixtures = {
  stock: { count: quantities("Cards", stockCounts) },
  build: {
    top: choices("Top card", [
      ["joker", "Joker"],
      ["king", "King"],
      ["natural", "Natural"],
    ]),
    rank: quantities("Effective rank", [7, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11]),
  },
  discard: {
    view: choices("View", [
      ["auto", "Your piles · Auto"],
      ["six", "Your piles · 6"],
      ["rival", "Opponent · 3"],
    ]),
    history: choices("History", [
      ["9", "Long · 9"],
      ["6", "Stacked · 6"],
      ["0", "Empty"],
      ["1", "Single"],
      ["3", "Stacked · 3"],
      ["expanded", "Expanded · 9"],
    ]),
  },
  hand: {
    count: quantities("Cards", [5, 2, 1, 0]),
    width: choices("Width", [
      ["auto", "Available"],
      ["tight", "Constrained"],
    ]),
  },
  opponent: {
    turn: choices("Turn", [
      ["active", "Active"],
      ["waiting", "Waiting"],
    ]),
    piles: quantities("Discard piles", [3, 4, 2, 1]),
  },
};

function Study({
  component,
  variant,
  values,
}: {
  component: Component;
  variant: string;
  values: Record<string, string>;
}) {
  const { count, rank, top, history, width, turn, piles } = values;
  switch (component) {
    case "stock":
      return (
        <>
          <Stock count={Number(count)} variant={variant} />
          <div
            className="piece-row piece-strip"
            role="group"
            aria-label="Stock comparison"
          >
            {stockCounts.map((n) => (
              <Stock key={n} count={n} variant={variant} />
            ))}
          </div>
        </>
      );
    case "build":
      return (
        <div className="piece-row">
          <NewBuild />
          <Build variant={variant} rank={Number(rank)} top={top!} />
        </div>
      );
    case "discard":
      return (
        <Discard
          variant={variant}
          count={history === "expanded" ? 9 : Number(history)}
          opponent={values.view === "rival" || undefined}
          limit={values.view === "six" ? 6 : undefined}
          expanded={history === "expanded"}
        />
      );
    case "hand":
      return (
        <Hand
          variant={variant}
          count={Number(count)}
          tight={width === "tight"}
        />
      );
    case "opponent":
      return (
        <Opponent
          variant={variant}
          turn={turn === "active"}
          piles={Number(piles)}
        />
      );
  }
}

export function Components() {
  const query = useSearchParams();
  const component = (components.find((o) => o.id === query.get("component"))
    ?.id ?? "stock") as Component;
  const variants = [
    ...pieces[component].options,
    ...archive.filter((item) => item.component === component),
  ];
  return (
    <Review<string>
      title="Game components"
      group={{
        name: "component",
        label: "Component",
        value: component,
        options: components,
      }}
      variants={variants}
      baseline={variants[0]!.id}
      settings={fixtures[component]}
      playgroundLink={(id) =>
        pieces[component].options.some((o) => o.id === id)
          ? `/studio/playground?${component}=${id}`
          : undefined
      }
    >
      {({ id, label }, values) => (
        <article className="piece-sheet" key={id} aria-label={label}>
          <h2>{label}</h2>
          <Study
            key={JSON.stringify(values)}
            component={component}
            variant={id}
            values={values}
          />
        </article>
      )}
    </Review>
  );
}

export function Playground() {
  return (
    <Review
      title="Playground"
      variantLabel="Deck"
      variants={decks}
      baseline={selectedDeck}
      initial={{ composition: selectedComposition, ...selectedAppearance }}
      settings={{
        ...pieces,
        layout: {
          label: "Layout",
          options: [...layouts, { id: "pieces", label: "Pieces only" }],
        },
        ...boardSettings,
        ...playgroundAppearance,
      }}
      canCompare={() => false}
      explainFallback
    >
      {({ id }, values) => {
        const design = packDesigns.find((d) => d === id)!;
        if (values.layout !== "pieces")
          return (
            <Board
              key={id + JSON.stringify(values)}
              layout={values.layout}
              values={values}
              design={design}
            />
          );
        return (
          <article
            className="piece-sheet piece-play"
            key={id + JSON.stringify(values)}
          >
            <Opponent
              design={design}
              variant={values.opponent}
              stock={values.stock}
              discard={values.discard}
              turn={false}
            />
            <section>
              <h2>Shared Build piles</h2>
              <div className="piece-row">
                <Build
                  variant={values.build}
                  design={design}
                  top="natural"
                  rank={6}
                />
                <Build
                  variant={values.build}
                  design={design}
                  top="joker"
                  rank={9}
                />
                <Build
                  variant={values.build}
                  design={design}
                  top="king"
                  rank={10}
                />
                <NewBuild />
              </div>
            </section>
            <div className="piece-local">
              <section>
                <h2>Your Stock</h2>
                <Stock count={20} variant={values.stock} design={design} />
              </section>
              <section>
                <h2>Your Hand</h2>
                <Hand count={5} variant={values.hand} design={design} />
              </section>
            </div>
            <section>
              <h2>Your Discard piles</h2>
              <div className="piece-row">
                {[9, 3, 0].map((count, index) => (
                  <Discard
                    key={index}
                    index={index}
                    count={count}
                    variant={values.discard}
                    design={design}
                  />
                ))}
              </div>
            </section>
          </article>
        );
      }}
    </Review>
  );
}
