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

The [original Study 02 family](http://localhost:3000/studio/playground?variant=wild-wink&stock=physical&build=stamp&discard=direct&hand=arc&opponent=row&layout=pieces&clean=1)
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

Study 03 replaces Rank stamp with **Soft label · Pointer** for all subsequent
studies. The original selection stays pinned at `a47d1b8` (#134).
Compare [Rank stamp and Plain caption](http://localhost:3000/studio/components?component=build&variant=stamp&compare=caption&rank=3)
or [Soft label and Rank only](http://localhost:3000/studio/components?component=build&variant=tint&compare=number&rank=3).
Check the candidates in [Compact](http://localhost:3000/studio/playground?layout=compact&build=caption)
using the Build selector. Rank stamp remains the pinned Study 02 default.
On the dense 320px board, compare [Soft label](http://localhost:3000/studio/playground?layout=compact&viewport=phone&scenario=dense&build=tint),
[Tab](http://localhost:3000/studio/playground?layout=compact&viewport=phone&scenario=dense&build=tab)
and [Pointer](http://localhost:3000/studio/playground?layout=compact&viewport=phone&scenario=dense&build=pointer).
Tab meets the card edge. Pointer uses a subtle cream label with a continuous
1px black outline. The tip ties the effective rank to the pile above it even
when Builds wrap. Keep the exposed stack layers visible at higher ranks.

Open in Playground carries the primary variant from Components or a compatible
full pack from Deck. [Try a mixed configuration](http://localhost:3000/studio/playground?variant=wild-wink-line&stock=counter&discard=cascade&hand=fan&opponent=side).
All listed pieces can be combined. Reset restores the approved pieces
and the approved Deck. Links restore selectors; taps, inspection toggles and
the completion demonstration are local to the preview.

## Selected Board layout (#137)

**[A · Compact](http://localhost:3000/studio/layout?variant=compact&clean=1)**
keeps Builds, Stock and Hand, then Discards in a predictable order across
screen sizes. Desktop Chat sits above opponents. Below 1024px opponents
follow local Discards and Chat opens from a reserved dock. Start with
the [full table on a short laptop](http://localhost:3000/studio/layout?variant=compact&scenario=full&viewport=laptop&clean=1).
Use Left/Right outside selectors to switch layouts at the same width. Available
space follows the preview; Clean view gives it the whole browser. Fixed sizes
preserve card dimensions, so an oversized preview can require panning. Use
Next turn to cycle seats. Tap covered cards to inspect, or use Tab and Enter.
Chat has sample messages only. The link captures selectors; inspection, Turn,
selection and Chat are temporary. Open in Playground carries the scenario and
layout. Pieces only preserves the Study 02 reference.

With four players, four Discard piles and Chat open at 1280 × 640 in Chromium:

| Layout | First view and trade-off |
| --- | --- |
| A · Compact | Chat comes first. The whole local area and one rival Stock count fit. |
| B · Players first | Two rival counts fit. Chat moves below the third opponent. Below 1024px this matches A. |
| C · Across the table | All three counts fit above Builds. Local Discards extend below the fold. Inspecting a rival can push play down. |
| D · Adaptive | Two counts fit. Moving local Discards alongside the Hand saves about 172px of height and increases sideways reach. |

D puts one opponent above play when space permits. With more opponents it
uses the side column on desktop. On narrow boards with rivals below play,
a Stock summary abbreviates names. Check [close finishes](http://localhost:3000/studio/layout?variant=adaptive&viewport=phone&scenario=finish),
[landscape](http://localhost:3000/studio/layout?variant=adaptive&viewport=landscape),
[24 Builds](http://localhost:3000/studio/layout?scenario=dense) and
[expanded histories](http://localhost:3000/studio/layout?scenario=histories&viewport=phone).
On a [320px phone](http://localhost:3000/studio/layout?variant=compact&viewport=phone&clean=1),
A reclaims the outer gutters and reduces the gap between Builds to 6px.
Four Builds plus New Build fit on one row at the approved card size. Compare
B for the original phone spacing. Dense Builds still wrap. Scenarios exercise
geometry and can repeat cards; they do not simulate legal Action sequences.

## Themes and surfaces (#139)

Discuss color directions before moving Themes to Exploring. Reuse `Board`,
`selectedLayout` and `boardSettings` from `Board.tsx` with the approved
[Playground defaults](http://localhost:3000/studio/playground?layout=compact&build=pointer&clean=1).
Keep the same seven scenarios, card sizes and Turn geometry. Preserve Pointer,
both full packs and the existing archive links. Test contrast in Light, Dark
and grayscale, including the dense phone case. Check inspection discovery,
Hand reach and Chat safe areas on physical phones.

Foundation has no Playground exports. Chromium touch emulation leaves physical
comfort for device review.
