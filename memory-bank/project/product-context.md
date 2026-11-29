---
created: 2026-10-01
updated: 2026-11-29
---

# Product Context

RelaxJer has two products: the **framework** (this repo, used by a planner and an AI agent) and the **trip page** it
builds (used by the travelling group). This file covers the framework. The trip page's users, purpose and principles
are in `PRODUCT.md` at the repo root, and its design system in `DESIGN.md`. Design tools read both from there.

## Consumers as Personas

| Persona          | Who                                                                                                          | Needs from RelaxJer                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Planner          | One person in a family or group who plans the trip; comfortable with a terminal, not necessarily a developer | Describe the trip in plain words, and get a page the group can use, without learning the engine. Keys and hosting explained step by step |
| AI agent         | Claude Code, Codex, Cursor, Gemini CLI or another agent working in a clone                                   | One instruction file (`AGENTS.md`), skills for each workflow, tests that say when a step is done, and hard stops before anything leaks   |
| Travelling group | Everyone who opens the page during the trip, often including seniors                                         | See `PRODUCT.md`: what's next at a glance, costs per person, a plan that never moves the fixed times, works offline                      |
| Contributor      | Someone adding a destination pack, a lesson or an engine fix                                                 | A layout that says where things go, a fast test loop, and the reasons behind past decisions                                              |

In group sync, "planner" is also a role a phone can hold on the page (see the glossary). The person above gives the
code that makes the first one.

## Primary Journeys

1. **Plan a new trip** (skills in order):
   1. Clone, `corepack enable`, `pnpm install`.
   2. Optionally set up your own Google keys ([ADR-20260930-google-keys](../standards/decisions/ADR-20260930-google-keys.md)).
   3. Write the requirements (`trips/<slug>/requirements.md`), and turn them into a trip folder (`trip-intake`).
   4. Pull places, hours, weather and links (`data-sync`).
   5. Optionally, share the group's changes across phones on your own Firebase database, before the build embeds it
      (`sync-setup`).
   6. Build the page (`build-page`), and check it with the tests and a real browser (`verify-page`).
   7. Publish it behind a password (`publish-htmlapp`).
2. **During the trip:** refresh the data, rebuild, verify, and republish to the same link (`data-sync` →
   `build-page` → `verify-page` → `publish-htmlapp`). The group's saved state carries over because the trip keeps its
   `fileName` and `storageKey`, and its sync file when it has group sync.
3. **After the trip:** end the trip's group sync if it had one (`sync-setup`), and turn what went wrong or right into
   proposed lessons for `knowledge/` or `destinations/<cc>/knowledge.md`, as a reviewed change (`trip-retro`).
4. **A new destination:** research the country and city, then add a pack with its tests and knowledge
   (`destination-pack`).
5. **An engine change:** tier 0 + tier 1 green, parity at the known diffs, a real-browser pass at 390 px and desktop in
   Chromium and WebKit ([`../standards/patterns/engine.md`](../standards/patterns/engine.md)).
6. **Hand the plan to the group** (a trip with group sync, `sync-setup`): the planner sets a planner code
   (`pnpm sync planner`), rebuilds with the sync file and republishes. On their own phone they give the code under
   "I'm a planner" in Group sync, and make another phone a planner from "The group" list when they want a second one.
   A leaked code means setting a new one and republishing; phones already planners stay planners. A tester's or a
   stray phone gets "Block this phone" in the same list: its added stops and last changes go back to the plan, and
   what it writes next reaches nobody. Someone who shouldn't see the trip any more needs a new page password and new
   sync keys too, since a block is only the page's.
7. **A senior removes a stop by mistake:** Undo on the toast puts it back for 8 seconds. After that, with group sync,
   the phone that added the stop finds it under "Recently removed" and taps Put back; a planner can put back any.
   Every page has the Undo; the list is group sync only.
8. **A place turns out closed, or the group is tired:** anyone opens the stop and taps Skip (a booked one asks once
   more). It folds into "1 skipped" at the day's foot, Undo is on the toast, and the page offers to move the next stops
   earlier, which happens only if someone taps it. With group sync every phone sees it, and Recently removed says who
   skipped it; anyone can put it back. Flights and the hotel can't be skipped
   ([ADR-20261128-skip-planned-stops](../standards/decisions/ADR-20261128-skip-planned-stops.md)).

## The Quality Bar

What every trip page keeps. It came from the first trip, and the tests characterise it. Every part of the page, for
planners, is in [`guides/trip-page.md`](../../guides/trip-page.md).

- **A glance layer, the rest one tap away** (ADR-20261128-progressive-disclosure): Now and Next, tonight's hotel,
  the week, a day's card and its stops stay open, one line each; lists fold under a big heading with their count, and
  single parts are tiles (an icon over its word) that open their sheets. Words stay under every icon. A cost on the
  glance layer is one number, each person's share, marked "about"; the range and the group's figure are in the sheet.
  A row for part of the group is never divided by everyone: a day with one gives a share for each part ("4 skiing ≈
  ¥8.5–11.4k each · 2 at the onsen ≈ ¥4.9–6.2k each"), its line wrapping only between parts.
  A day reads the same on every list: a short name, the seal on a day with a fixed time, the forecast while it has one.
  A hint the page repeats (the location ask, Install) shows in full once, then one row, and its ✕ is for good; the
  feature stays in More's settings. A view's or sheet's opening sentence is the same: in full the first time it is on
  screen, then one line that opens in place. A checklist item is one line, its note behind a tap and its tick a target of its
  own; More lists everything the trip has (near me, Today's bookings, the rest of the plan), each only when it's there.
  Lists you scan (Optional's plans, a shop list, the wishlist) are one line a thing, in one row form, each opening its
  card over the page; no view draws a wall of cards. Every trip has a wishlist, and anyone can add a place to it, from
  a ＋ or by name; it keeps what the page knew of the place (where, its hours, its rating), and with group sync
  everyone sees it and who added it.
- **Money spent and to come:** the budget is a small dashboard, all in the currency the phone reads: each person's
  share of the whole (an average when a row is for part of the group), one
  bar for paid and still to pay (a range never drawn as exact), its rows folded behind their sums, the kinds as ranked
  bars, each number once; a price not known yet is shown as such, never guessed or drawn as zero. Each day's own spend
  is named for what it counts, hatched only where it's a rough estimate, today hollow; shared cash reads in the notes
  the group carries, with its home value beside it. A row's name is the thing alone, its details in a note on a tap,
  and each card is one line, its fees and rules on a tap. The group's insurance
  is one tap from Today and More, its first hotline number a button in sight, and no one's ID details on the page.
- **The map keeps to the trip** (ADR-20261128-map-trip-area): a day picked frames its own stops; a phone far away never
  pulls the map out (it says how far), and near me never ranks by it. The installed page never gets stuck zoomed in.
- **Costs:** per-person costs next to group totals in the detail sheets, both converted to the home currency (the rate is editable, in the
  budget and the Sections menu, and resets to the trip's). A currency switch beside the language switch shows every
  figure in the trip's currency, including amounts inside notes, in the home currency first, never losing the
  original (beside it or on the line under it), rounded to what a rate can claim; other currencies, times and
  distances stay as written. The choice and the rate stay on each phone; group sync never carries them.
- **Timeline:**
  - each day's timeline with fixed times that never move;
  - times tied to the flights, and a flight-delay editor;
  - a running-late re-plan that uses location and time, only suggests, never moves anything by itself, with fixed items
    anchoring the day;
  - your own added stops: a per-day button, Add after in an opened stop that lands right after it, a
    getting-there check (walk ×1.4, taxi, metro; "Use HH:MM" when too early; when to leave for the next timed stop),
    clash and deadline checks, a caution when a day already has 4 added stops, and Undo on the toast after a removal (every page). A place picked
    from the add sheet's list opens first (what the page knows of it, with Add), and Back finds the list as it was. With group sync, a link isn't
    needed: they reach every phone marked with who added them. Each phone changes or removes only the stops it added,
    and "Remove the N stops I added" (in a day's ⋯ sheet and the settings) clears them; a planner can change any, clear one phone's, block one, and put the
    whole plan back. A phone's "Recently removed" list (30 kept, the newest 10 shown) offers Put back. Only added stops
    are guarded: skips, pushed-back times, flight changes and ticks stay open to every phone;
  - skipping a planned stop: anyone can, except a flight or the lodging; a fixed time asks once more. It folds into one
    "N skipped" line with Put back, leaves Now and Next, the late check and the route, keeps its pin quieter, and comes
    back with Undo; a stop closed that day says so with Skip beside it. Moving the next stops earlier is offered, never
    done by itself, and never moves a fixed time;
  - a day that splits: part of the group takes its own plan for a few hours, forked from the day's string with its
    go / wait / skip rule, and the stop where they come back says so.
- **Near each stop, and "near me":** food, drinks, rest spots, toilets (plus places that let you borrow a toilet) and free water refill (a tap, a shop or an indoor place, outdoor taps left out in a cold winter),
  the group's wishlist where it fits, and the optional plans the trip suggests at that stop, which open over the day. A
  long drive lists its rest stops on the way (service areas, roadside stations, petrol, with their hours that day), for
  reference only, and marks the next one by the clock while it's under way. Near me's All lists every place to eat or
  drink that's open now; a far wishlist chip says the metro or the drive, not only the distance.
- **Each day:** Now and Next on a trip day (a countdown and the to-dos coming due before it), Copy for chat and Copy
  link (in the day's ⋯), today's route as one line with a whole-route link (in its Route tile), decide-on-the-day options (an option that goes somewhere
  with its own route line and leg minutes), and the rain plan.
- **One part at a time** (ADR-20261122-day-views): each day and each section is its own view with its own address,
  so a long trip never becomes one long page: a day fits in a few phone screens. Back steps through the views and
  restores each one's scroll; every jump (Now and Next, search, the map, the Sections menu, a link) opens its view
  first. A day's planning cards are tiles, each opening a sheet that scrolls on its own, says in one line what's
  inside, and closes with Back; big Previous day and Next day buttons end every day. On a phone and a tablet a bottom bar
  (Today, Days, Map, More) is on every view, like an app's, and nothing needs a sideways scroll to reach; a computer has
  the week rail and the Sections button. Every list that goes somewhere (Days, More, the rail, the Sections menu) is
  one grouped list, as a phone's own settings: full-width rows of 52 px or more, each ending in › if it goes somewhere,
  in its value and ⌃⌄ if it changes in place (ADR-20261124-grouped-lists); Days folds every day to one line, with one
  open.
- **Map:**
  - Google first, MapLibre as fallback;
  - Map and Directions links in Google Maps or Apple Maps, chosen per phone;
  - categories, search, a list and sorting; Google's results stay put while the phone's location updates;
  - map-first: a search never hides the map; the results and the finder lie over it, a sheet on a phone and a side
    panel on a wide screen, with the picked place's pin in the open part (ADR-20261124-map-first-search);
  - a picked place framed with where the group is (the phone, else the plan's stop or the hotel) and its pin marked with
    its name; no line or distance on the map, since a straight line isn't the way a group walks: Directions, right
    under the place's name, opens the real route;
  - a place finder: a searched place's nearest stop on each day, the day it fits best, and one tap into the add sheet,
    from the page's own data and estimates, never a paid routing call (ADR-20261122-place-finder-best-day); with a key,
    one line from Google says how far the place is by road from the group, the walk at the group's pace or the ride
    (ADR-20261124-finder-google-distance);
  - one details view for any place (our photo, the day's hours, the address), with Google's rating and photos on a tap
    when the page has the key;
  - a live location dot, asked for only from a card that says why;
  - an offline transit planner that needs no routing API;
  - live bike-share counts where the city has them.
- **The native layer:** where the group doesn't read the local language, every stop and place also shows its local
  name and romanization under the page's language, one tap to copy, and the driver card shows it in the local script.
- **The destination's own look:** a pack may dress the page in its world (Sapporo: Snow Light Path), with its own
  colours, drawings, browser-bar colour and home-screen icon, while everything the group operates stays the same; each
  day can show an activity mark the planner picks. Day colours stay at 4.5:1 for their text and 3:1 on the page in both
  themes, and motion never runs behind what people read (ADR-20261117-destination-themes). A world's pictures may move
  (each activity its own way: steam, a van on the road, penguins waddling), only inside the picture, only while it's on
  screen, and never under reduced motion; its sky behind the page follows the scroll alone and keeps every word at
  4.5:1; its stickers never cover a word or a tap; on a phone the overview's scene never pushes Now and Next off the
  first screen (ADR-20261121-world-motion, ADR-20261121-world-stickers). A world with a sky (Snow Light Path) draws one
  over every view, chosen per trip (`TRIP.sky`: live weather, a snow globe, snow piling on the tabs, or off): it
  follows each day's forecast, falls behind the words, has a pause button the phone remembers, stops while the page is
  hidden and holds still under reduced motion (ADR-20261122-day-views).
- **What changed since the plan was written** (ADR-20261129-autopilot, ADR-20261129-notices-on-the-page): a notice the
  autopilot read is a short line on the first stop at its place that day (or under its meal), its whole text, whose
  word it is, when it was read and its source on a tap; a report the place didn't make reads softer and says
  "Unconfirmed", and only the place's own word closes it or changes its hours. Official weather warnings show by
  today's weather only, from a check under a day old, the strongest setting the emphasis. The forecast says snow and
  wind when they matter and credits its sources. Nothing is drawn when there's nothing to say, and nothing new loads.
- **Destination info:** a checklist (groups marked shared tick for everyone with group sync), weather, tax refund with
  minimum spend, airport transfer options decided on the day, a shopping box, a free-day time budget worked back from
  the flight.
- **Page behaviour:**
  - an offline notice;
  - a home-screen install button, with the iPhone steps as a guide;
  - an update bar when a newer build is live (never while offline);
  - site search, the bottom bar on a phone and a tablet (Today, Days, Map, More, with the settings and the sky's pause
    in More), a Back pill above it, instant jumps with a landing glow; on a computer a week rail beside the view, the
    Sections menu (Now and Next at the top on a trip day) and sheets as a side panel;
  - with group sync, a phone's first open asks once for a name in a welcome sheet (Not now is fine), and until it has
    one a bar under the header asks again (Add name, or Later, which hides it for a day). Group sync itself stays a row
    in the Sections menu;
  - a language switch that keeps your place, a currency switch beside it that does the same, and a theme switch
    (light, dark, follow the phone);
  - search in both languages (a Traditional character finds its Simplified form), with highlights and previous / next;
    one result a thing, saying its name, where it is (its day's short name) and the sentence the words were found in;
  - location asked for only from a card that explains a refusal, a forgotten answer or an approximate position.
- **Speed and build:**
  - closed lists built only when opened, late-loaded images, section skipping only where the browser has scroll
    anchoring;
  - a single-file build, published behind a password.

## Non-Functional Expectations

- **One file.** The page is a single self-contained HTML file: fonts subset, photos and icons inlined, no service worker.
- **Offline.** It renders and works without network, apart from the live map tiles, Google and live bike counts, and
  says so when offline. Group sync, when a trip has it, waits for a connection and never blocks the page.
- **Locked down.** The page carries its own Content-Security-Policy, and its one CDN library loads with an integrity
  hash ([ADR-20261001-page-csp](../standards/decisions/ADR-20261001-page-csp.md)).
- **Phones first.** 390 px is the reference width, with iPhone WebKit and Android Chromium as the reference browsers.
  Tier 1 runs Chromium and WebKit at 390 px and desktop.
- **No page errors.** Any page or console error fails a test.
- **Private by default.** A real trip page is published only behind a password, and never on GitHub Pages.
- **Cost.** Free to run: static hosting, and each user's own Google usage, usually within Google's monthly credit. Group
  sync adds the planner's own Firebase database, which a family trip keeps within its free amounts.

## Key Product Decisions

See [`../standards/decision-index.md`](../standards/decision-index.md). The ones that shape the product most: each user
brings their own keys ([ADR-20260930-google-keys](../standards/decisions/ADR-20260930-google-keys.md)), and real trips
never enter the repo ([ADR-20260930-repo-layout](../standards/decisions/ADR-20260930-repo-layout.md)).

## References

- [`project-brief.md`](./project-brief.md), [`glossary.md`](./glossary.md), [`../story-index.md`](../story-index.md).
