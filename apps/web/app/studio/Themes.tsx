import { Board, boardSettings, selectedLayout } from "./Board";
import { packDesigns, selectedDeck } from "./Print";
import { Review } from "./Review";
import { useSearchParams } from "next/navigation";

export const selectedComposition = "minimal";
export const selectedAppearance = {
  theme: "bubblegum",
  texture: "dots",
  placement: "builds",
  treatment: "duotone",
  density: "light",
  surface: "hairline",
};

const compositions = [
  { id: "candy", label: "A · Candy" },
  { id: "paper", label: "B · Paper" },
  { id: "soft", label: "C · Soft Print" },
  { id: "ink", label: "D · Ink Table" },
  { id: "minimal", label: "E · Minimal" },
];

export const decks = packDesigns.map((id) => ({
  id,
  label: id === selectedDeck ? "Wink Court" : "Wink Court · Outline",
}));

const treatments = [
  { id: "overlay", label: "Overlay" },
  { id: "printed", label: "Printed" },
  { id: "duotone", label: "Duotone" },
  { id: "fade", label: "Faded print" },
];

const flat = (v: Record<string, string>) => v.texture === "flat";
const noInk = (v: Record<string, string>) => flat(v) || v.texture === "grain";
const appearance = {
  surface: {
    label: "Player surface",
    options: [
      { id: "plain", label: "Original" },
      { id: "hairline", label: "A · Hairline" },
      { id: "tint", label: "B · Paper tint" },
      { id: "corners", label: "C · Printed corners" },
      { id: "cut", label: "D · Cut paper" },
      { id: "edge", label: "E · Printed edge" },
      { id: "combined", label: "B + C · Tinted corners" },
    ],
  },
  theme: {
    label: "Theme",
    options: [
      { id: "bubblegum", label: "Bubblegum" },
      { id: "blue-raspberry", label: "Blue Raspberry" },
      { id: "mint-pop", label: "Mint Pop" },
    ],
  },
  mode: {
    label: "Mode",
    options: [
      { id: "light", label: "Light" },
      { id: "dark", label: "Dark" },
      { id: "system", label: "System" },
    ],
  },
  texture: {
    label: "Texture",
    options: [
      { id: "flat", label: "Flat" },
      { id: "dots", label: "Halftone" },
      { id: "hatch", label: "Diagonal hatch" },
      { id: "grain", label: "Paper grain" },
    ],
  },
  placement: {
    label: "Placement",
    disabled: flat,
    options: [
      { id: "original", label: "Original · Edges" },
      { id: "builds", label: "Shared Builds" },
      { id: "environment", label: "Environment" },
      { id: "players", label: "Players" },
      { id: "accents", label: "Accents" },
      { id: "mixed", label: "Mixed materials" },
    ],
  },
  treatment: {
    label: "Treatment",
    disabled: noInk,
    options: treatments,
  },
  density: {
    label: "Density",
    disabled: flat,
    options: [
      { id: "medium", label: "Medium" },
      { id: "light", label: "Light" },
      { id: "heavy", label: "Heavy" },
    ],
  },
  vision: {
    label: "View",
    options: [
      { id: "color", label: "Color" },
      { id: "gray", label: "Grayscale" },
    ],
  },
  sample: {
    label: "State sample",
    options: [
      { id: "rest", label: "None" },
      { id: "targets", label: "Joker · Legal targets" },
      { id: "active", label: "Joker · Active target" },
      { id: "pending", label: "Pending Action" },
      { id: "error", label: "Rejected Action" },
    ],
  },
};

export const playgroundAppearance = {
  composition: {
    label: "Board surfaces",
    options: [{ id: "archive", label: "Study 03" }, ...compositions],
  },
  ...appearance,
};

export function Themes() {
  const query = useSearchParams();
  const comparisons = [
    { id: "none", label: "None" },
    { id: "flat", label: "Solid" },
    ...(query.get("texture") === "grain" ? [] : treatments),
  ];
  const comparePrint =
    comparisons.slice(1).some((t) => t.id === query.get("against")) &&
    !query.has("compare");
  return (
    <Review
      title="Themes and surfaces"
      variantLabel="Composition"
      shiftCycle="surface"
      variants={compositions}
      baseline={selectedComposition}
      initial={selectedAppearance}
      canCompare={() => !comparePrint}
      settings={{
        ...appearance,
        against: {
          label: "Compare treatment",
          disabled: (v) => (flat(v) && !comparePrint) || query.has("compare"),
          options: comparisons,
        },
        deck: { label: "Deck", options: decks },
        ...boardSettings,
      }}
      playgroundLink={(composition, { deck, ...values }) => {
        const params = new URLSearchParams({
          variant: deck,
          layout: selectedLayout,
          composition,
          ...values,
        });
        params.delete("against");
        return `/studio/playground?${params}`;
      }}
    >
      {({ id, label }, values) => (
        <>
          <Board
            key={[values.scenario, values.players, values.piles].join(":")}
            layout={selectedLayout}
            values={{ ...values, composition: id }}
            label={label}
            design={packDesigns.find((d) => d === values.deck)}
          />
          {comparePrint && !flat(values) && values.against !== "none" && (
            <Board
              key={`reference:${values.scenario}:${values.players}:${values.piles}`}
              layout={selectedLayout}
              values={{
                ...values,
                composition: id,
                texture: values.against === "flat" ? "flat" : values.texture,
                treatment: values.against,
              }}
              label={
                values.against === "flat"
                  ? "Solid"
                  : treatments.find((t) => t.id === values.against)?.label
              }
              design={packDesigns.find((d) => d === values.deck)}
            />
          )}
        </>
      )}
    </Review>
  );
}
