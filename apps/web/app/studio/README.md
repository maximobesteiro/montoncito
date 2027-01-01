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

## Selected Game components and Playground (#134)

The [approved family](http://localhost:3000/studio/playground?variant=wild-wink&stock=physical&build=stamp&discard=direct&hand=arc&opponent=row&clean=1)
uses Physical Stack, Rank stamp, Cascade · Tap stack, Wide fan at
available width and Name strip without an opponent Hand count. Progress Stack
and Progress track remain in Components only. Cascade shows all local cards
from 1024px, six below that width and three for opponents at any width,
including the top. A few offset edges behind the oldest visible card mark
hidden history. Expand to reveal it at the same spacing. Compare
[Show all and Tap stack](http://localhost:3000/studio/components?component=discard&view=six&variant=cascade&compare=direct)
with View set to six local cards or three opponent cards. Tap stack reserves
the exposed history for inspection and the local top for selection.

Compare [Stock treatments](http://localhost:3000/studio/components?variant=physical&compare=counter)
or use Component to switch to Build, Discard, Hand or Opponent. Both previews
use the same fixtures. Build shows a wild card's effective rank without a
next-rank hint, per maintainer feedback. Set rank 11 and use Play Q to see
the pile clear. Tap the covered cards to inspect longer Discard histories.
Show all remains available as an alternative. Selecting
local cards only demonstrates their exposed hit areas; previews do not
submit Actions or simulate a Turn.

Open in Playground carries the primary variant from Components or a compatible
full pack from Deck. [Try a mixed configuration](http://localhost:3000/studio/playground?variant=wild-wink-line&stock=counter&discard=cascade&hand=fan&opponent=side).
All listed pieces can be combined. Reset restores the approved pieces
and the approved Deck. Links restore selectors; taps, inspection toggles and
the completion demonstration are local to the preview.

## Board layout (#137)

1. Discuss directions before moving Layout to `Exploring`. Reuse `Stock`,
   `Build`, `NewBuild`, `Discard`, `Hand` and `Opponent` from `Pieces.tsx`.
   The Playground in `Components.tsx` demonstrates composition. Its fixtures
   have fixed cards and one Match Nickname; parameterize them for crowded
   scenarios. Keep the approved defaults and earlier studies reproducible.
   Check long histories, inspection discoverability and reflow. Only the
   playable Discard top lifts on selection. Preserve the 44px inspection area.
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
