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

## Add Deck (#135)

1. In `[[...path]]/page.tsx`, keep the `deck` slug, change its status to
   `Exploring` and render the Deck component for that slug inside `Suspense`,
   following `Foundation`. Leave subsequent studies `Upcoming`.
2. Wrap the local fixture in `Review`. Supply unique stable `id` values,
   English `label` values and a `baseline` matching one ID. Render one preview
   root per variant via the child function. Keep IDs stable when renaming
   labels or changing order. Unknown variants fall back to the baseline.
3. Use `canCompare(left, right)` to allow only supported pairs, or return
   false for a single preview. Unknown, duplicate and unsupported comparisons
   are ignored. Keep additional settings explicit in the URL parser and writer
   in `Review.tsx` when a study needs them; verify their defaults and reset.
4. Exercise links and controls in `test/game-journey.test.ts` at desktop and
   touch widths. Advance to `Refining` for finalists. After maintainer approval,
   mark `Selected`, add a compact `preview` to the archive entry, and set the
   approved baseline. Record the pinned commit, URL, rationale, limitations
   and compatible exports in the study issue and #133. Brief the next study.

Foundation has no Playground exports. Chromium touch emulation leaves physical
comfort for device review.
