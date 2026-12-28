# Montoncito – UI Vision

**Purpose:** Provide a foundational description of the **UI/UX vision** for Montoncito so an AI agent can build on top of it coherently — evolving the experience, structure, and code progressively while respecting the core direction.

---

## 🎨 Design Philosophy

- The visual style follows **Neo-Brutalism** — bold, geometric, functional, and expressive.  
  - Embrace solid color blocks, thick outlines, minimal gradients.  
  - Avoid photorealism or excessive skeuomorphism.  
  - Use deliberate spacing, flat shadows, strong hierarchy, and subtle motion.
- The tone is **playful yet minimal**, balancing a sense of handcrafted imperfection with crisp readability.
- The focus is on **clarity**, **speed**, and **player presence** rather than heavy animation.

---

## 🧩 High-Level UI Structure

### 1. **Home and pre-game Lobby**
#### Home (`/`): approved Wild Print design

Home is the Guest's entry point. The pre-game Lobby begins after entry. The [chosen study](https://github.com/maximobesteiro/montoncito/tree/f9d5a73875497ab505305b9e5b23d4eb3b8fd921) is Wild Print with the original **Bubblegum** palette and **Coiny** title. To compare with the archived study, run `pnpm dev` on `prototype/home-identity` and open `/?variant=joker&palette=pink&font=coiny`.

- In Light mode, use pink paper `#ffadca` across Home, including its shared header and footer. Use ink `#22131b` for text and outlines, vermilion `#ff4727` for the offset title shadow and ticket ends, and cream `#fff3cc` for tickets.
- In Dark mode, use plum paper `#261423`, dark berry tickets and dialogs `#48243b`, and cream text. Use Bubblegum pink for the title, outlines, flat shadows, primary dialog actions, Joker halftone and center hat panel. Keep the vermilion accents and dark ticket symbols in both modes.
- Place the [winking Joker](../apps/web/public/joker.svg) with its angled halftone burst on the left. On the right, tilt the title and ticket menu together by −4°. Stack the smaller Joker above the title on narrow screens. Keep the artwork clear of text and controls.
- Set the single **Montoncito** heading in locally bundled Coiny Regular. Keep interface text in the existing sans serif. Follow the title with “Kings and Jokers are wild.” Treat the Joker as decorative beside the heading. When used alone as a brand link, give the link an accessible name.
- Give **Casual Game**, **Join a Game** and **Create a Game** equal visual weight in that order. Use full-width ticket buttons with a shared outline, flat shadow and dashed perforations. Decorative symbols stay out of accessible names. Keep **How to Play** underlined below.
- Preserve the real entry flows, pending states, retries, errors, dialogs, keyboard focus and compact header controls. Follow the shared Light, Dark or System mode preference. Home retains its Bubblegum palette; the pre-game Lobby uses the cream-and-pink adaptation below. The Game room retains its existing palette.
- The [palette archive](./wild-print-palettes.md) records future options. Prototype pickers, variant navigation and preview actions stay on the prototype branch.

#### Pre-game Lobby (`/room/[slug]`): approved Wild Print shell

[Spec #128](https://github.com/maximobesteiro/montoncito/issues/128) selects **E · Brand · Back arrow** from the [pinned study at `23b5bd0`](https://github.com/maximobesteiro/montoncito/tree/23b5bd0f529ce35a73b6f5ccfa597d904bdcb1e1). This supersedes Home-only palette/header guidance for this route, not for Home or the Game room. The study's selectors, data and simulated actions are not production features.

- Use cream paper `#fff3cc`, pale panels `#fff9e6`, pink `#ffadca`, ink `#22131b` and vermilion `#ff4727` ticket ends and wordmark shadow. Dark mode uses berry paper `#48243b`, plum panels `#261423`, cream text and pink outlines/shadows. Bright accents retain dark text. Header, footer, controls and dialogs follow the same shared Light/Dark/System preference.
- Keep one compact header row: a named back arrow on the left, confirmed Nickname and theme controls on the right. Show one decorative Joker beside a tilted Coiny Montoncito wordmark below. Keep a semantic Lobby heading available to assistive technology; omit the visible Lobby title, abbreviated identifier, duplicate header brand and separate Leave link. Use upright Coiny panel headings with pink title bands, strong outlines and flat shadows.
- Both arrow and wordmark deliberately return Home, never through browser history. Before admission, return without a departure request; alone, depart immediately; with others, confirm giving up the seat and permit cancellation. Navigate only after successful departure, prevent duplicate requests and retain recoverable errors, membership cleanup, Casual Game bookkeeping and late Nickname-response safeguards.
- Pair the brand with a perforated invitation ticket. The entire ticket copies the real shareable Lobby URL. Keep the complete code visible and usable; announce success only after clipboard success, explain failure and permit retry or manual code sharing.
- Keep the invitation ticket at a fixed angle on hover, focus, and tap. Briefly show `Link copied` in the stub without moving the ticket or surrounding content. Each successful copy leaves a notch on the outer edge, up to four per Lobby visit. Notches stay when `Copy invite` returns, and the ticket still copies at the limit. On failure, keep retry and manual-sharing guidance in the ticket until the next successful copy.
- Desktop columns are Players (widest), Game settings and Chat. At 980px and below, Chat spans both columns. At 740px and below, stack brand, ticket, Players, Game settings and Chat, without overflow at 320px. Accommodate long names, codes and messages; preserve usable touch targets and visible keyboard focus.
- Theme the actual Chat rather than a stand-in. Preserve recovered history, live messages, sender names, own-message identification, bounded scrolling and sending; retain unsent text during a disconnected send for retry after reconnection.
- Ticket #129 establishes this shell while preserving the existing roster, settings and Ready/Start behavior. The playing-card seats and Players action area belong to #131; settings choice groups belong to #130. Both build on these scoped panel/layout styles. Admission, recovery, REST membership/configuration and WebSocket updates remain production boundaries; there are no protocol or game-rule changes.

#### Lobby Players: approved playing-card seats and readiness

- [Ticket #131](https://github.com/maximobesteiro/montoncito/issues/131) adopts the pinned E study's two-column playing-card seats. Render exactly the configured two to four seats in server roster order, with an explicit occupancy count and dashed Open seats. Use outlined rounded cards with flat shadows, a pink −3° local card with a plain You label, a vermilion crown and Host label, and distinct check/circle marks paired with Ready/Waiting text. Do not rely on color alone.
- Keep full Nicknames readable by wrapping, including unbroken 32-character names at 320px. Open the Nickname editor from the header; no seat is editable and no Guest IDs are shown. Preserve confirmed-name updates, already-ready guests, conflict recovery, unsaved drafts and late-response safeguards.
- Host-only Remove controls name the target and open the shared confirmation dialog. Cancellation sends nothing. Pending removal prevents duplicate confirmation and dismissal; failures stay beside the confirmation for retry. A live departure or lost host role dismisses an obsolete confirmation. Names and errors wrap in narrow dialogs.
- Put exactly one readiness/start action area below the seats, never in Game settings. Announce contextual guidance: invite a friend when alone, name waiting non-hosts for the host, report everyone ready, and tell ready guests when the host can start. Guests toggle server-confirmed readiness with a pressed-state button; pending updates disable duplicate submission and rejection retains the confirmed state with a retryable error.
- During the five-second reconnect window, show `Disconnected · 5s` in place of readiness on each affected seat and keep the Nickname and any Host label visible. Use each seat's own countdown, without announcing every tick. Explain a disconnected host and announce host handoff in the readiness/start area, without toasts. [Presence prototype](https://github.com/maximobesteiro/montoncito/tree/10bd3b5): variant A was selected because it keeps each countdown next to its player, including when multiple players disconnect.
- Start game is disabled until at least two players are present and every non-host is ready; unfilled seats never block it. Starting is explicit and host-only, with duplicate-request protection, pending/rejection feedback and the existing confirmed Game room navigation. Settings and Chat keep their own boundaries and remain usable. There is no automatic start or rule/protocol change.
- Rendered Lobby and Chromium fixture checks cover live roster/capacity/readiness, host and guest actions, removal, Nickname preservation, full long names, two-across geometry, Light/Dark/System, narrow touch and desktop keyboard use. Browser emulation does not establish physical-device touch comfort.

#### Lobby settings choices (#130)

- Use three labeled, single-choice rows matching the approved study: **Visibility** (Public/Private), **Max players** (2–4) and **Discard piles** (1–4). Give every segment a 44px minimum hit height, a strong outline and a full-contrast inverted selected value in both themes. Keep the existing sans serif for labels and choices.
- An admitted host in an open Lobby edits with native radio groups: Tab enters each group, arrow keys move between valid choices and Space selects. Visible focus surrounds the whole segment. Capacity below occupancy is unavailable and explained beside the choices.
- Show guests and closed Lobbies the same legible choices as read-only text, not faded disabled inputs. Identify the confirmed selection in screen-reader text and explain that only the host can change settings. Live room updates replace the confirmed selections without changing readiness.
- Keep server-confirmed values while saving and announce pending feedback. Pending choices retain focus but cannot submit another request. Rejections retain current values and explain retry; a lost response triggers an authoritative read before presenting current settings for review. Preserve remembered host settings and Casual Game's server-owned entry settings, with no new transport contracts.

#### Guest entry and Nickname

- The homepage shows the confirmed Nickname in the shared header, not in a separate `Playing as` card above the game menu. New guests receive a short invented nickname and can enter without completing a naming form. This header change leaves the homepage menu hierarchy unchanged.
- The reusable nickname editor opens in an accessible modal titled `Edit nickname`, prefills the confirmed name, and offers Shuffle, Save, and Cancel. Shuffle changes only the draft. Enter saves; Escape, Cancel, and backdrop dismissal discard the draft when idle. Saving prevents dismissal and duplicate submissions. Closing returns focus to the opening control when it remains available. A failed save keeps the draft and confirmed name, with an adjacent error; controls show Saving. The labeled input explains the 32-character limit and supports desktop, touch, and keyboard use.
- Generated and custom confirmed nicknames persist in this browser for the same Guest identity. Entry through an invite initializes the same profile before joining. Successful saves display the server's trimmed canonical nickname.
- Tabs sharing Guest identity update confirmed-name displays when another tab saves. An open editor keeps its unsaved draft. Saving a draft based on an older profile shows the latest confirmed name and asks for an explicit retry. Retained browser data restores the latest confirmed nickname after tab closure or server restart before entering a new Lobby. Clearing browser data resets the identity and nickname on next entry; rooms and games do not survive server restart.
- In the pre-game Lobby, nickname editing is available from the shared header, including for the host and already-ready guests. Rows show nicknames without raw guest IDs. Saving updates every joined Lobby live without changing readiness. Nicknames must be distinct ignoring capitalization in each Lobby. A conflict message beside the editor retains the draft and previous confirmed name and explains that another joined Lobby may be the source of the conflict.
- Lobby Shuffle fetches suggestions available across all current Lobby memberships. If none remain, the editor invites the guest to enter a custom name. Save checks availability again on the server. Departure, kick and match-start navigation close the editor and discard late responses; a late save cannot replace newer client state or change names in an existing match.
- Direct invites and Join a Game enter immediately with an available confirmed nickname. A conflicting name opens the same modal design before admission and explains that the guest has not joined. This remains a distinct admission step; the header cannot open a competing editor. The initial suggestion and Shuffle change only the draft. Save confirms the shared name and admission together; Cancel returns home without either. A rejected replacement keeps the useful draft and previous confirmed name. Full or started Lobbies retain their admission errors. If an admission response is lost, the page checks the confirmed profile and membership before reporting the result; an unavailable check explains the uncertain outcome and offers retry.

#### Shared header identity

- On Home, place the Nickname on the left and the display mode selector on the right. The poster title is the only visible Montoncito wordmark. In the pre-game Lobby, use the back arrow and brand arrangement above. On other routes, keep the brand/home link on the left and controls on the right.
- Place a plain user silhouette before the Nickname. Both controls use matching monochrome outlines and transparent backgrounds. Keep the icon-only mode selector on every screen, including Home, with a checkmark beside the selected mode (Light, Dark or System) in its menu.
- **The nickname is editable from the shared header only on Home and in the pre-game Lobby, never in Game.**
- On Home and in the Lobby, display the shared confirmed Nickname and follow cross-tab updates. While the profile loads, show a compact loading placeholder rather than a fabricated or stale name; initialization failure offers retry.
- In Game, show the local player's Match identity: the Nickname captured at match start, with no pencil or editing interaction. Keep that name during reconnects and after game over, even if another tab changes the shared Nickname. Wait for the match name rather than substituting the shared profile name; hide the identity control if no local match participant can be identified.
- Keep the header in one compact row on narrow screens. Truncate long nicknames with an ellipsis while retaining access to the full name and keeping the edit and theme controls visible and accessible. The editor shows the full nickname.
- Leaving the page or transitioning from Lobby to Game closes the editor and discards its draft without an unsaved-changes prompt. Preserve late-response safeguards; an already accepted server save is not undone.
- Identity controls are scoped to Home, Lobby, and Game. Other routes retain the brand and theme control without nickname controls.

#### Casual Game

The entry path, pending/error feedback, and existing Lobby controls are implemented in [#99](https://github.com/maximobesteiro/montoncito/issues/99). Automatic nickname replacements and canonical cross-tab persistence are implemented in [#100](https://github.com/maximobesteiro/montoncito/issues/100). Lost-response recovery is implemented in [#101](https://github.com/maximobesteiro/montoncito/issues/101), completing [spec #98](https://github.com/maximobesteiro/montoncito/issues/98).

- Casual Game returns the guest to their oldest open public Lobby membership. Otherwise it joins the oldest public, open Lobby with space, or creates a public Lobby with default settings if none exists. Custom settings are eligible, and disconnected Lobbies remain eligible during their deletion grace period.
- Entry shows a pending state such as `Finding a game...` and prevents duplicate submissions. Success opens the existing Lobby screen, where players review settings, edit their nickname, mark ready, and wait for the host to start. Casual Game does not start the match automatically.
- Nickname conflicts do not open a pre-admission editor. The server appends the first available `_2`, `_3`, and so on to the current confirmed name, trimming the base when needed to fit 32 characters. This becomes the shared confirmed nickname shown on the homepage and in joined open Lobbies. Players can edit it after entry. Invitations and Join a Game keep their existing confirmation flow.
- A failed entry shows a recoverable error. Retrying Casual Game checks the same uncertain attempt, including after reload. A lost response recovers the original selection even if it is now private, full or started. Confirmed members of started matches open the Game room directly.
- If the original destination or membership disappears, the page explains that it is unavailable and offers `Find another game` as an explicit fresh attempt. Restart recovery restores the remembered nickname but cannot restore a lost room or uncertain operation. Successful entry completes the attempt; later Casual Game clicks perform normal selection.

### 2. **Game Room / Board**
- The heart of the UI — renders the current match state via **WebSocket** events.
- Key zones:
  - **Central Build Piles** – a dynamic collection of shared 1→12 sequences.
  - **Player Area** – own stock, Hand (5 cards), and 1–4 Discard piles.
  - **Opponent Area(s)** – compact visual of other players’ stock/discards.
- Layout adapts fluidly between desktop and mobile; orientation awareness is required (e.g. vertical stack on mobile).
- Core design goal: clarity of *whose turn it is* and *what moves are available*.
- Board labels and new Game room chat messages keep each player's confirmed nickname captured at match start, including after game over. The board offers no nickname editor. Editing on the homepage or in another Lobby updates the shared preference for future matches. Chat history retains the sender name stored at send time.

#### Compact own-play circuit

- Build piles center within the play column, with Turn ownership in the shared surface header. The app header retains read-only Match identity; the room identifier, Sequence number, separate Turn row and redundant local-player title are not shown. Connection/synchronization notices, rejection and submission errors, Pending Action feedback and game over remain available.
- Own cards and empty destinations use 56 × 80 footprints. Stock stays left of Hand at every width. The Hand group, including its label, centers in the remaining space at its natural width; cards overlap only when that width is constrained, following the actual card count. An empty Hand retains card-height context.
- Discard piles follow Stock/Hand, retaining inspection, targeting and pending collapse. Inspection controls keep at least 44 × 44 hit areas. Dense Builds and landscape use the existing board scroll container, never a separate Build scroller or a filtered collection.
- Exposed Hand corners remain pointer sources; each eligible card also supports keyboard selection. Overlap does not promise 44px exposed touch widths. Existing tap/hold/scroll, drag, whole-stack destination and Authoritative-state behavior still apply.
- Visual reference: [sixth exploration at f524020](https://github.com/maximobesteiro/montoncito/blob/f524020/apps/web/app/game/%5BroomId%5D/layout.prototype.md), E alignment with D's in-flow mobile opponents. The prototype selector and experimental CSS are not production features. Browser geometry and touch emulation are not physical-device comfort validation; that check remains pending and non-blocking.

#### Board surfaces

- Use surface hierarchy to distinguish ownership, not move legality. The shared Build area is the strongest board surface: a flat, unframed tone block even when only the New Build pile slot is present. Put `Shared Build piles` on the left and Turn ownership on the right, allowing long Match Nicknames to wrap. Draw and Recycle counts are not shown on the board.
- Group the local player's Stock pile, Hand, and Discard piles on one quieter continuous surface. Use explicit ownership in existing labels (`Shared Build piles`, `Your Stock`, `Your Hand`, `Your Discard piles`), not another heading row or a repeated Nickname. Give each opponent the same flat player surface, without a permanent frame or hard shadow: gaps and Match nicknames distinguish adjacent players. Chat keeps its separate utility-panel and overlay styling; it is not a play surface.
- The hierarchy must read in both grayscale light and dark modes without relying on an accent color. Define surface roles independently of palette. Theme presets, custom colors, and theme controls are out of scope. Preserve the compact geometry, single board scroller, and existing interactions.
- Use the same contrasting 3px solid grayscale perimeter for whichever player owns the Turn according to Authoritative state. The frame takes no layout or hit-test space. It clears at game over while winner feedback remains. Keep the shared Build tone steady and the Turn text visible. Card focus, selection, legal targets and Pending Action feedback remain distinct.
- Give Build and player surfaces 12px of inner padding, reduced to 8px on narrow phones. Reclaim outer gutters to preserve the compact card layout. Dense Builds still use the existing board scroller.

#### Compact opponents

- [#120](https://github.com/maximobesteiro/montoncito/issues/120), part of spec #118, follows the sixth exploration in [`prototype/spec-118-source` at `f524020`](https://github.com/maximobesteiro/montoncito/blob/f524020/apps/web/app/game/%5BroomId%5D/layout.prototype.md): E's own-area alignment with D's mobile opponents. The experimental selector, styles and stand-in chat are not production components.
- Below 1024px, every opponent remains in seated order after the own Discard piles, inside the existing board scroll flow, during every player's Turn. There is no fixed opponent panel, reserved opponent height, tab selection or nested opponent scroller. Landscape and dense boards may require scrolling.
- Opponent areas use compact 48 × 64 public cards, Match identity, active-Turn indicator and concealed Hand count. Stock and Discard tops and counts remain readable, including empty piles; expandable Discard histories retain at least 44 × 44 inspection controls. Opponent and covered cards are never gameplay sources.
- From 1024px, retain chat above opponents in the side column. The real chat's collapse preference, history, drafts, unread and offline/Pending Action behavior remain unchanged; mobile chat retains its reserved safe-area-aware dock and modal sheet.
- Chromium geometry and touch emulation do not establish touch comfort. Manual validation on a physical mobile device remains pending and non-blocking.

### 3. **Action Panel / Interaction Layer**
- Displays available moves (playable cards, discard options) based on current reducer state.
- Click-to-play (desktop) or drag-and-drop (mobile/desktop hybrid).
- Keeps the current Authoritative state while one Action is pending and waits for server confirmation.
- Includes minimal **feedback cues** (pulse, color flash, outline) to show accepted/rejected moves.

#### Compact destinations and selection

Implemented in [#104](https://github.com/maximobesteiro/montoncito/issues/104), part of [spec #103](https://github.com/maximobesteiro/montoncito/issues/103).

- The New Build pile slot and empty Discard slots use the board's card dimensions. The initial Build row reserves card height. Labels sit outside slot footprints.
- A selected card outlines each legal destination's whole collapsed stack, including exposed covered-card portions. Labels, counts, and inspection controls remain outside the destination boundary. Covered cards and opponent cards remain unavailable as sources.
- Completing a tap or activating a source with Enter or Space temporarily collapses its legal Discard destinations. The board remembers each pile's expansion preference separately from its rendered collapse. Unrelated histories stay open, and temporarily collapsed destinations cannot expand while targeting.
- Selecting another available source recalculates destinations and restores histories that cease to be destinations. Tapping the selected source or unused board space, or pressing Escape, clears selection and restores remembered expansion. Inspection controls and chat keep their own behavior.
- While a non-wild Hand card is selected, activating a legal Discard stack, including its playable top, submits that Hand discard and ends the Turn on server acceptance. Deselect the Hand card before selecting the Discard top as a source.
- Enter and Space activate destination buttons. Screen-reader status reports the selected source, legal destination counts, and cancellation. Keyboard play uses selection and destination activation.
- A pile reduced to zero or one card forgets its expansion preference, including during temporary collapse. Later growth stays collapsed. Entering a different Game room resets inspection.
- Cards stay in their Authoritative locations until the server accepts an Action.

#### Visible desktop card movement

Implemented in [#105](https://github.com/maximobesteiro/montoncito/issues/105), part of [spec #103](https://github.com/maximobesteiro/montoncito/issues/103).

- Eligible Hand cards, Stock tops, and Discard tops use dnd-kit dragging with a five-pixel movement threshold. Ordinary clicks still select or deselect. Keyboard play continues to use source selection and destination activation.
- A floating card starts at its captured pickup position and follows the pointer. Legal destination histories collapse at drag activation, without moving the preview when collapse reflows or scrolls the board. The source keeps its footprint and dims while dragging.
- Legal destinations have a thick primary-color outline. The destination under the pointer adds an outer foreground ring and a light primary-color fill. Screen-reader status names the hovered destination and explains outside-drop cancellation.
- Drops require pointer coordinates inside the entire collapsed stack or card-sized empty slot. Exposed covered Build and Discard layers accept legal drops. Labels, counts, inspection controls, and the space outside a stack do not. Card overlap alone never accepts a drop or snaps to a nearby pile.
- Only the visible portion of a destination accepts a drop. Board viewport clipping and occluding controls, including the mobile chat dock, exclude hidden rectangles from hover and release targeting.
- Destination measurements refresh after collapse and scrolling. Stack height changes have no animation. dnd-kit handles gesture tracking, collision detection, edge scrolling, and the click following a drag.
- Legal release submits one existing Action through the Game room session. Outside release, including returning to the source, clears selection and restores inspection. Escape, pointer cancellation, lost capture, focus loss, chat opening, a new Authoritative state, and lost gameplay eligibility cancel an unsubmitted gesture and remove its preview and collapse override.
- The overlay disappears on release or cancellation. Authoritative cards remain in their confirmed locations during a Pending Action, with existing pending feedback.
- Active drags scroll the actual board container to reach off-screen destinations and stop scrolling on release or cancellation.

#### Pending Action collapse

Implemented in [#106](https://github.com/maximobesteiro/montoncito/issues/106), part of [spec #103](https://github.com/maximobesteiro/montoncito/issues/103).

- Successful submission freezes the source's legal Discard destination set separately from selection and gameplay eligibility. Selection and the floating card clear, but those destinations remain collapsed with expansion controls disabled until the Pending Action resolves. Unrelated inspection remains usable.
- Chat opening, focus loss, changed snapshots, disconnection, and reconnect cancel unsubmitted targeting. They do not clear a submitted Action's collapse override. Cards remain in Authoritative locations with source and destination pending feedback, and gameplay cannot submit a second Action. Connected chat remains usable.
- Acceptance or rejection restores remembered expansion. Rejection can resolve at the same Sequence number, so restoration follows the Action result or pending-state resolution rather than snapshot advancement. This restoration does not recover an old inspection reading position.
- A pile reaching zero or one card still forgets its expansion preference during the override. Later growth stays collapsed after resolution. Entering another Game room resets retained presentation and inspection.
- Acceptance has one screen-reader status announcement per Action result. Rejection uses the existing readable alert and Dismiss control. Replayed results and chat updates do not remount the same result announcement.

#### Mobile tap, hold and scroll

Implemented in [#107](https://github.com/maximobesteiro/montoncito/issues/107), part of [spec #103](https://github.com/maximobesteiro/montoncito/issues/103).

- A short tap selects or deselects a playable card. Selection collapses legal destination histories only after the tap completes. A stationary touch hold of about 200 ms activates the floating card. Mouse and pen retain the five-pixel movement threshold; keyboard play retains selection and destination activation.
- Playable cards allow native panning before activation. Moving before the hold completes abandons the drag attempt and scrolls without selecting a card or collapsing destinations. Sources prevent text selection without disabling native touch scrolling.
- Pre-hold movement beyond the five-pixel tolerance suppresses the gesture's synthesized click, even when the browser has not started native scrolling. The next tap and keyboard activation remain available.
- The floating card starts at the source geometry captured before collapse and follows the finger. Finger coordinates inside the whole collapsed stack or card-sized empty slot determine the drop. Counts, inspection controls, labels and outside space never accept drops based on preview overlap.
- Active edge scrolling uses the board's scroll container, whose mobile bottom edge stays above the chat dock and safe-area inset. Destination measurements refresh after collapse and scrolling. Submission, outside release, touch cancellation and chat interruption remove the preview and stop drag scrolling.
- Touch uses its own cancellation events. Normal implicit pointer-capture release does not cancel a completed touch drop. Opening mobile chat on a primary press interrupts an active drag even while drag click suppression is in effect. Switching back to mouse or keyboard remains available after cancellation or server resolution.

#### Inspection and viewport restoration

Implemented in [#108](https://github.com/maximobesteiro/montoncito/issues/108), part of [spec #103](https://github.com/maximobesteiro/montoncito/issues/103).

- Before temporary destination collapse, remember the board's reading position. Invalid drops, release back on the source, deselection, unused-space taps, Escape and unsubmitted interruptions reopen remembered histories. Recover the reading position when the player has not navigated during targeting, even if collapse alone clamped browser scrolling.
- Wheel, native touch, keyboard navigation and active-drag edge scrolling take precedence over the remembered reading position. Cancellation preserves the current visible board anchor as far as the restored geometry permits. Restoration also works without native browser scroll anchoring.
- Switching between sources with the same Discard destinations retains their reading context. When a source switch reopens histories that cease to be destinations, preserve the current anchor and consume their old context. If those histories become destinations again, capture their current reading position before the new collapse.
- Submission discards the old reading position. Pending collapse survives chat and reconnect. Acceptance, same-Sequence rejection, or pending-state resolution reopens histories around the current viewport anchor, including when a rejection alert or changed Authoritative state alters the layout. Chat scrolling does not replace board navigation, and the mobile chat dock stays outside the board scroll container.
- Multiple histories restore together. Shorter histories constrain recovery to the available geometry. Zero/one-card histories still forget expansion before later growth, and a different Game room starts with fresh inspection and scroll context.

### 4. **Chat & Presence**
- On wide screens, a collapsible chat panel sits above opponents with bounded message scrolling. An accessible chevron button at the right of the Chat title row collapses or expands the panel; there is no separate toggle bar. Collapsing keeps only that row visible and shows live unread arrivals beside the title, e.g. `Chat (5 unread)`, omitting the count when zero. Expanding clears unread. Its collapse preference lasts for the browser session.
- Expanding desktop chat cancels unsubmitted targeting and restores inspection. A Pending Action retains its destination collapse. The open desktop panel still allows fresh board interactions.
- Below 1024px, chat starts closed. A safe-area-aware bottom entry has reserved space outside the scrollable board. It opens a bounded modal sheet with an accessible × close button in the Chat title row and backdrop dismissal. Opening the sheet clears selection and cancels drag without submitting a gameplay Action.
- Recovered history does not raise unread; only live arrivals while closed do. Chat retains messages and drafts offline, disables Send until connected, and stays available during a Pending Action and after game over.
- Shows connected players and presence indicators.
- WebSocket-driven updates.

### 5. **End-of-Game Screen**
- Displays final state, winner, and stats (cards left, turns, duration).
- “Play Again” or “Return to Lobby” actions.

---

## 🔌 Technical Architecture (Frontend)

- Built with **Next.js (React)**, TypeScript, and TailwindCSS.
- **Server Components** for static/lobby pages; **Client Components** for live game view.
- **Zustand** (or similar lightweight store) to manage transient UI state.
- The `useGameRoom(roomId)` interface hides connection, synchronization, retry, and Pending Action rules.
- Shared **game-room** schemas and pure session transitions come from the local package; game rules remain in **core-game**.

---

## ⚙️ Data & Communication Model

| Layer | Transport | Description |
|-------|------------|--------------|
| Lobby / Account | REST | Fetch lobbies, profiles, rulesets |
| Game Room | WebSocket | Sync a full Authoritative state snapshot through protocol v1 |
| UI Actions | WebSocket | Submit one Action with `actionId` and `baseSeq` |
| Rehydration | WebSocket | Receive a full snapshot, then retry the persisted Pending Action |

---

## 🪄 Aesthetic & Interaction Guidelines

- Use **flat geometry** and **consistent visual rhythm** — elements should look intentional and slightly oversized.
- Typography: large sans-serif headers, monospaced or rounded body text.
- Colors: limited, expressive palette (2–3 strong hues + neutral background).
- Motion: subtle, no physics-based animations; fast spring transitions or step animations only.
- Avoid depth illusions except flat drop shadows or outlines.
- Maintain accessibility contrast (WCAG AA+).

---

## 🧭 Phase-Out Vision

| Phase | Focus | Deliverable |
|-------|--------|--------------|
| **Phase 1** | Static board mock-up | Hand + discard + build pile layout; hardcoded data |
| **Phase 2** | Connect to mock WS | Simulate state changes and basic action feedback |
| **Phase 3** | Real WS integration | Real-time sync with backend and valid action flow |
| **Phase 4** | UI polish | Add Neo-Brutalist styling, typography, and transitions |
| **Phase 5** | Extended UX | Spectator view, chat overlay, post-game stats |

---

## 🧠 Design Intent Summary

- Every visible element corresponds directly to **a piece of game state**.
- The board should read like a live diagram, not a decorative table.
- Visual hierarchy > realism.
- Interaction must stay **predictable and snappy**.
- Favor *functional clarity* over ornamental detail.

---

*© Montoncito Project — UI Vision (v1.0)*
