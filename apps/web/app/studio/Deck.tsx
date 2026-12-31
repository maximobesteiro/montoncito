import { Review } from "./Review";
import { Card, samples } from "./Print";

const directions = [
  { id: "blend", label: "Pop + Bold" },
  { id: "blend-line", label: "Pop + Bold · Outline" },
  { id: "wild", label: "Wild Court" },
  { id: "wild-line", label: "Wild Court · Outline" },
  { id: "wild-wink", label: "Wink Court" },
  { id: "wild-wink-line", label: "Wink Court · Outline" },
  { id: "classic", label: "French Classic" },
  { id: "bold", label: "Bold French" },
  { id: "pop", label: "Pop Court" },
  { id: "type", label: "Typographic" },
  { id: "numeric", label: "Numeric" },
  { id: "ticket", label: "Ticket Press" },
];

const settings = {
  card: {
    label: "Card",
    options: [
      samples[0]!,
      { id: "court", label: "All characters" },
      { id: "suits", label: "All suits" },
      ...samples.slice(1),
    ],
  },
  size: {
    label: "Proof size",
    options: [
      { id: "large", label: "Enlarged" },
      { id: "local", label: "56 × 80" },
      { id: "opponent", label: "48 × 64" },
    ],
  },
  overlap: {
    label: "Hand overlap",
    options: [
      { id: "tight", label: "Constrained" },
      { id: "none", label: "Straight" },
    ],
  },
};

export function Deck() {
  return (
    <Review
      title="Deck"
      variants={directions}
      baseline="wild-wink"
      settings={settings}
    >
      {({ id, label }, { card, size, overlap }) => {
        const print = (name: string, scale: string) => (
          <Card key={name} name={name} design={id} size={scale} />
        );
        return (
          <article className="deck-sheet" aria-label={label}>
            <h2>{label}</h2>
            <div className="deck-row" role="group" aria-label="Proof">
              {(card === "court"
                ? ["joker", "K", "Q", "J"]
                : card === "suits"
                  ? ["A", "3", "8", "10"]
                  : [card, card === "back" ? "J" : "back"]
              ).map((name) => print(name, size))}
            </div>
            {["local", "opponent"].map((scale) => (
              <figure key={scale}>
                <figcaption>
                  {scale === "local" ? "Local · 56 × 80" : "Opponent · 48 × 64"}
                </figcaption>
                <div className="deck-row">
                  {samples.map((sample) => print(sample.id, scale))}
                </div>
              </figure>
            ))}
            <figure aria-label="Hand">
              <figcaption>
                Hand · {overlap === "tight" ? "Constrained" : "Straight"}
              </figcaption>
              <div className="deck-row" data-overlap={overlap}>
                {["10", "J", "joker", "K", "Q"].map((rank) =>
                  print(rank, "local"),
                )}
              </div>
            </figure>
          </article>
        );
      }}
    </Review>
  );
}
