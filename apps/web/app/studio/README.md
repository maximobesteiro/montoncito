# Game room Studio

Run `pnpm --filter web dev` on `prototype/game-room-identity` and open
[/studio](http://localhost:3000/studio). The six studies follow Foundation.
Playground starts in Study 02. Keep all examples local to this branch.

## Review a comparison

Open [Dots beside Stripes](http://localhost:3000/studio/foundation?variant=dots&compare=stripes).
Use the variant selector or Left/Right outside editing controls. Choosing the
other visible variant swaps sides. Reset restores Solid alone. Copy link
shares the current address; if clipboard access fails, select the URL shown.
Each change works with Back, Forward and reload.

Clean view adds `clean=1`. The recovery button hides after inactivity.
Move the pointer, tap or press Tab to reveal it, or press Escape to return.
Copy the browser address to share the clean view.

## Selected Deck (#135)

Open [Wink Court](http://localhost:3000/studio/deck?variant=wild-wink&card=court)
and expand **Full Card pack** below the Hand. Reset restores Wink Court without
suit outlines. French indices and the Bold French pip layout keep familiar
ranks visible under overlap. J identifies the Jack. Dark badges distinguish
wild cards: K for Kings and a star for the Home Joker.

For local fixtures, import `PackCard`, `cardPack`, `selectedDeck` and
`packDesigns` from `Print.tsx`. `PackCard` takes a core Card or `"back"` as
`card`, a `size` (`local` by default, `opponent` or `large`) and an optional
`design`. The 54 fixture cards include two distinct Jokers with identical art.
Only `wild-wink` and `wild-wink-line` support the full pack. Other studies of
the artwork use nine samples and stay in the archive. Keep the approved design
as the Playground default. No production integration.

## Add Game components and Playground (#134)

1. Discuss directions first. In `[[...path]]/page.tsx`, change `components`
   to `Exploring` and render its component inside `Suspense`, following `Deck`.
   Add `/studio/playground` and replace the availability note with its link.
   Leave subsequent studies `Upcoming`.
2. Wrap the local fixture in `Review`. Supply unique stable `id` values,
   English `label` values and a `baseline` matching one ID. Render one preview
   root per variant via the child function. Keep IDs stable when renaming
   labels or changing order. Unknown variants fall back to the baseline.
3. Use `canCompare(left, right)` to allow only supported pairs, or return
   false for a single preview. Unknown, duplicate and unsupported comparisons
   are ignored. Pass `settings` to `Review` for URL-backed selectors. The
   first option is the default. Verify links, unsupported choices and reset.
4. Exercise links and controls in `test/game-journey.test.ts` at desktop and
   touch widths. Advance to `Refining` for finalists. After maintainer approval,
   mark `Selected`, add a compact `preview` to the archive entry, and set the
   approved baseline. Record the pinned commit, URL, rationale, limitations
   and compatible exports in the study issue and #133. Brief the next study.

Foundation has no Playground exports. Chromium touch emulation leaves physical
comfort for device review.
