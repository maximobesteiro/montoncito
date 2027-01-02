"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { Review } from "../Review";
import { Deck } from "../Deck";
import { Components, Playground } from "../Components";
import { PackCard, cardPack } from "../Print";
import "../studio.css";
import "../pieces.css";
import { Layout } from "../Board";
import "../board.css";
import { Themes } from "../Themes";
import "../themes.css";

type Study = {
  slug: string;
  title: string;
  status: "Upcoming" | "Exploring" | "Refining" | "Selected";
  preview?: React.ReactNode;
};

const studies: Study[] = [
  { slug: "foundation", title: "Studio foundation", status: "Selected" },
  {
    slug: "deck",
    title: "Deck",
    status: "Selected",
    preview: (
      <div aria-hidden="true">
        <PackCard card={cardPack[10]!} size="opponent" />
      </div>
    ),
  },
  {
    slug: "components",
    title: "Game components",
    status: "Selected",
    preview: (
      <div className="piece-preview" aria-hidden="true">
        <PackCard card="back" size="opponent" />
        <PackCard card={cardPack[32]!} size="opponent" />
      </div>
    ),
  },
  {
    slug: "layout",
    title: "Board layout",
    status: "Selected",
    preview: (
      <svg aria-hidden="true" width="56" height="44" viewBox="0 0 56 44">
        <g stroke="currentColor" strokeWidth="2" fill="#fff9e6">
          <rect x="1" y="2" width="34" height="15" rx="2" />
          <rect x="1" y="21" width="34" height="21" rx="2" />
          <rect x="39" y="2" width="16" height="40" rx="2" />
          <path d="M39 18h16M8 6v7m7-7v7m7-7v7m-14 13v10m9-7v7m5-7v7m5-7v7" />
        </g>
      </svg>
    ),
  },
  {
    slug: "themes",
    title: "Themes and surfaces",
    status: "Selected",
    preview: (
      <svg aria-hidden="true" width="56" height="44" viewBox="0 0 56 44">
        <pattern
          id="studio-dots"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
        >
          <rect width="5" height="5" fill="#ffe1df" />
          <circle cx="2" cy="2" r="1" fill="#ffadca" />
        </pattern>
        <rect
          x="1"
          y="2"
          width="54"
          height="17"
          fill="url(#studio-dots)"
          stroke="currentColor"
        />
        <rect
          x="1"
          y="23"
          width="54"
          height="19"
          fill="#fff9e6"
          stroke="currentColor"
        />
      </svg>
    ),
  },
  { slug: "shape", title: "Shape and character", status: "Upcoming" },
  { slug: "motion", title: "Interaction and motion", status: "Upcoming" },
  { slug: "game", title: "Game room", status: "Upcoming" },
];

function Archive() {
  return (
    <div className="studio-archive">
      <h1>Game room Studio</h1>
      <ol start={0}>
        {studies.map(({ slug, title, status, preview }, index) => {
          const entry = (
            <>
              <span>0{index}</span>
              <strong>{title}</strong>
              {status === "Selected" && preview}
              <span>{status}</span>
            </>
          );
          return (
            <li key={slug}>
              {status === "Upcoming" ? (
                <div>{entry}</div>
              ) : (
                <Link href={`/studio/${slug}`}>{entry}</Link>
              )}
            </li>
          );
        })}
      </ol>
      <Link href="/studio/playground">Playground</Link>
    </div>
  );
}

function Foundation() {
  return (
    <Review
      title="Studio foundation"
      variants={[
        { id: "solid", label: "Solid" },
        { id: "dots", label: "Dots" },
        { id: "stripes", label: "Stripes" },
      ]}
      baseline="solid"
    >
      {({ id, label }) => (
        <figure className="studio-sample">
          <div data-print={id} />
          <figcaption>{label}</figcaption>
        </figure>
      )}
    </Review>
  );
}

export default function Studio() {
  const slug = useParams<{ path?: string[] }>().path?.join("/");
  const study = studies.find((item) => item.slug === slug);
  return (
    <div className="studio">
      <title>Game room Studio · Montoncito</title>
      {!slug ? (
        <Archive />
      ) : slug === "layout" || slug === "themes" ? (
        <Suspense>{slug === "themes" ? <Themes /> : <Layout />}</Suspense>
      ) : slug === "components" || slug === "playground" ? (
        <Suspense>
          {slug === "components" ? <Components /> : <Playground />}
        </Suspense>
      ) : slug === "foundation" || slug === "deck" ? (
        <Suspense>{slug === "deck" ? <Deck /> : <Foundation />}</Suspense>
      ) : (
        <div className="studio-archive">
          <Link href="/studio">Back to Studio</Link>
          <h1>{study?.title ?? "Study unavailable"}</h1>
          <p>
            {study?.status ?? "Check the Studio index for available studies."}
          </p>
        </div>
      )}
    </div>
  );
}
