# Game room Studio

Run `pnpm --filter web dev` on `prototype/game-room-identity` and open
[/studio](http://localhost:3000/studio). The seven studies follow Foundation.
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

## Selected Themes and surfaces (#139)

**Bubblegum in [Light](http://localhost:3000/studio/themes?clean=1) and
[Dark](http://localhost:3000/studio/themes?variant=minimal&theme=bubblegum&mode=dark&texture=dots&placement=builds&treatment=duotone&density=light&surface=hairline&clean=1).**
Minimal keeps the player areas quiet. Light-density Duotone Halftone gives
Shared Builds a distinct printed surface. Hairline groups inactive players
without competing with the 3px Turn frame. Use `selectedComposition` and
`selectedAppearance` from `Themes.tsx`. New visits and Reset in Themes
and Playground use this combination. Explicit older links keep their original
settings. Blue Raspberry and Mint Pop remain available for comparison.

Compare [Candy and Paper](http://localhost:3000/studio/themes?variant=candy&compare=paper&texture=dots&viewport=phone)
or cycle compositions with Left/Right on [one full board](http://localhost:3000/studio/themes?variant=paper&texture=dots&clean=1).

For the [Minimal + Hairline reference](http://localhost:3000/studio/themes?variant=minimal&texture=dots&placement=builds&treatment=duotone&density=light&surface=hairline&scenario=full&players=three&clean=1),
use Shift+Left/Right to cycle Player surface while keeping the Turn and
composition fixed. Compare Original, Hairline, Paper tint, Printed corners,
Cut paper, Printed edge and Tinted corners. Next turn moves the solid 3px
perimeter. Check the local area while a rival owns the Turn. At phone widths
below 368px Cut paper casts its shadow downward to fit the narrow gutters.

Keep Theme and Mode fixed first. Candy uses Home's colored surround, Paper
uses the Lobby ticket, Soft Print mutes the surround, Ink Table reverses
the shared area, and Minimal limits the brand color to smaller details.
Compare Flat, Halftone, Diagonal hatch and Paper grain on the same board.
Original · Edges keeps the first surround and fading Build treatment.

Compare [Printed against Solid](http://localhost:3000/studio/themes?variant=paper&texture=dots&placement=builds&treatment=printed&against=flat&viewport=phone).
The left board uses the selected treatment. The right board is the reference.
Set Compare treatment to None before comparing compositions. Printed puts
the family ink on neutral paper, Duotone tints the paper, and Faded print
clears the center. Overlay keeps the composition's underlying fill.
Density changes dot radius or stripe width at fixed spacing. Grain varies
in scale and has no separate ink treatment. Placement isolates the surround,
Shared Builds, players or header strips. [Mixed materials](http://localhost:3000/studio/themes?variant=paper&texture=dots&placement=mixed&treatment=printed&clean=1)
uses a grain surround, patterned Builds, plain player areas and ticket Chat.
Check the [active target](http://localhost:3000/studio/themes?variant=paper&theme=blue-raspberry&mode=dark&texture=dots&placement=builds&treatment=duotone&against=flat&viewport=phone&sample=active)
on both boards. The pattern leaves solid backing behind the title, New Build
slot and starter legend. Test dense scenarios and physical screens for moiré.

Then check the finalists across potential site-wide themes. Bubblegum and
Blue Raspberry are pre-approved families. Mint Pop is exploratory. The
original After Hours and Card Factory hypotheses are deferred in favor of
testing how the same compositions translate between Home palettes.
Bubblegum uses the existing Home and Lobby dark anchors. The other dark
palettes are proposals. System follows the browser locally.

Shared Builds, player areas, utilities and the surround have separate color
roles. The Turn perimeter follows the player; the printed cards, layers and
Pointer keep their colors. Use [static samples](http://localhost:3000/studio/themes?variant=ink&theme=blue-raspberry&mode=dark&sample=active&texture=hatch)
to check Joker targeting, pending and error contrast. Samples hold the local
Turn and replace Next turn with status text. Study 06 owns gestures,
sequencing and motion. No Actions are submitted. Playground exports apply
to board layouts with a Study 04 composition; Study 03 and Pieces only
retain their original presentation.

## Study 05 · Shape and character (#141)

Start a separate session from the pinned #139 board. Discuss
Soft Brutalism, Cut & Paste, Ticket Factory, Playful Geometry and Loose Table.
Compare complete still boards at `/studio/shape` before mixing individual
choices. Explore silhouette, type, labels and visual rhythm while preserving
Compact, the approved materials, hit areas and card positions. Hand off the
selected board to Study 06 (#138) before Study 07 integration (#140).

Foundation has no Playground exports. Chromium touch emulation leaves physical
comfort for device review.
