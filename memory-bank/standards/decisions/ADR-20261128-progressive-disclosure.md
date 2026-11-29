---
id: ADR-20261128-progressive-disclosure
date: 2026-11-28
title: 'The Page Shows a Glance Layer and Hides the Rest: Folds for Lists, Icon Tiles for Single Parts, One-Line Stops'
domain: design
status: amended
decision: 'Glance layer open (Now/Next, hotel, week, day card, one-line stops); lists fold with a count; single parts are icon tiles; one money number.'
tags: [engine, trip-data]
supersedes: [ADR-20261127-stop-detail-fold]
---

# The Page Shows a Glance Layer and Hides the Rest: Folds for Lists, Icon Tiles for Single Parts, One-Line Stops

## Summary

The trip page stops printing everything at once. What the group needs at a glance stays open, one line each: Now and
Next, tonight's hotel, the week, a day's card and its string of stops. Everything else is one tap away, through one of
two kinds of disclosure, each for its kind of content. A list you scan (the backups, the trip's facts, the days in
Days, the places on the map) is a **fold**: a big heading with its count and a chevron that turns, opened in place. A
single thing you open and close (a day's route, its costs, its rain plan, a decision, the flights) is a **tile**: a
32 px icon over a short word, which opens the sheet that part already had. Money on the glance layer is one number:
each person's share, in the currency this phone reads, marked "about". Asked for by Kenneth on 2026-11-28 after the
Sapporo demo at 390 px: "Why is our layout so full of text? People see so many words and think it's complicated.
Airbnb and Wanderlog look clean: details are hidden until you press expand." It replaces the dense-but-calm direction
in `DESIGN.md`, and [ADR-20261127-stop-detail-fold](ADR-20261127-stop-detail-fold.md).

## Context

- At 390 px a day showed its money four ways (each person, in two currencies, and the group, in two), a text chain of
  its route with mode icons, two long "Whole route 1/2 · hotel → …" buttons and three icon buttons on its card, then
  "Plans and details" as nine full-width summary buttons with a heading and a sentence each, then a schedule where
  every stop had a two-line time range, a note and an identical lantern knot. Today's facts were a key/value table of
  sentences (the hotel's address in two scripts, a note, and a phone line that read "undefined" when the hotel had
  none), and the location ask was a paragraph and two buttons.
- The group opens the page tens of times a day for one answer each time. The answer was there, but buried; the
  planner's sentences, written once, were read by nobody on the tenth open.
- Kenneth sent eleven screenshots of Airbnb's trip view and Wanderlog's itinerary. What we took from them, in our own
  look (the lanterns, the day colours and the seal stay): sections collapsed by default with a big heading and a
  chevron; "bookings & attachments" as a row of big icons with small words; a day collapsed to its date and title,
  with only one open; the ⋯ that holds what's rarely used; one big number on a money view; a hint shown in full once
  and as one line after.
- Affordances rule 13 says what most readers need is never folded away, and PRODUCT.md says seniors use the page. So
  the glance layer is chosen by what a reader needs on most opens, and every icon keeps its word.

## Decision

- **The glance layer stays open.** Today: Now and Next (or the countdown), tonight's hotel, the week, one line a day. A
  day: its card and its string of stops. Nothing else is open by default.
- **Folds for lists you scan** (a native `details`, so the page's search finds what's inside and opens it, and a reload
  reopens what was open: `spotSave`): Today's trip facts and backups (`foldHTML`), the budget's notes, the hotel's
  address, the map's places by day, and the days in Days. A fold's heading is big, says what's inside, carries its count
  and a chevron that turns.
- **Tiles for single parts** (`partsHTML`, `partBtn`; `.parts.tiles`, `.tile`): a 32 px icon over a word at the Label
  size (0.8125rem, never smaller, so it follows the phone's text size), in a grid that wraps, never a sideways scroller;
  a small count for a part that holds a list. Four to a row on a phone, five when there are exactly five, and on a wider
  screen as many as split them into even rows, so no tile is left alone on a row. A tile opens the sheet the part
  already had; the sentence that summed it up moved to the top of that sheet. A day shows two rows at most on a phone:
  past eight parts, seven tiles and a More tile whose sheet lists every part with its heading and its line. A tile that
  goes to another view (Today's Airport, Entry, Checklist, Budget) is a link that looks like the others: no corner
  mark, the tile is the cue. Its word
  is the block's `tile: [zh, en]`, else its heading when that's short (five characters, sixteen in English), else the
  word for its kind.
- **A day's card** is its picture, its date big with its number small, its wish (the brush identity), its title, one
  line of icon facts (time on the way, each person's share, the forecast where no sky shows it, a rain plan) and ⋯. The
  route chain, the whole-route buttons and the day's focus moved into the Route tile's sheet; copy for chat, copy link
  and the map moved into ⋯'s sheet, with their words.
- **A stop is one line**: its start time, its kind on the string (a meal, a ride, a walk, a sight, the hotel, a flight,
  shopping; read from the stop, or the data's `icon`), its name, and a chevron. A fixed time keeps the seal-red diamond
  and a second line with the seal and its range. A note the group must act on (`todo: true`: wear a hat, book ahead,
  be on time) stays as a short second line. Two lines at most. Opened in place, a stop shows its whole time, its note
  and longer note, where a split rejoins, its actions as labelled icons (map, directions, show the driver, Add after)
  and its sheet (nearby and more). Nothing sits on the string between stops: the "+" that stood under every stop moved
  into the opened stop as Add after, and the day's Add a stop stays at the schedule's foot. In Snow Light Path the kind
  sits on a ring as in the default world, and only the stop under way keeps a candle. A clash after a push-back stays
  visible: it asks the group to act.
- **One number for money on the glance layer** (`Money.glanceShare`): the middle of the range divided by the group,
  rounded as converted figures round, in the currency the phone reads, marked 约 / ≈ and 估 / est. where the plan marks
  an estimate. The range, the group's figure and the other currency stay in the sheets (Spend, the budget view).
- **Labels stay; sentences go.** Every icon keeps its word, the place actions too (`placeActs`: Map, Directions, Show
  driver, Call, Copy name, each an icon over its word). The copy and link buttons that were icon-only on a phone have
  their words in ⋯'s sheet.
- **Today's hotel** is a card: its name, its dates and nights, and a row of labelled icons; the address folds under it.
  Its phone shows only when the data has one (it printed "undefined" before).
- **Repeated hints: in full once, one row after, gone for good on ✕** (`Plan.hintForm`, `hint(id)`, `store` `hints`,
  never synced). The location ask shows what it does, where the position stays and its button the first time on this
  phone; every later opening it is one row (a pin, "Late alerts", Turn on, ✕). The header's Install shows with its word
  the first time this phone can install; every later opening it is a row in More's settings, and the header keeps the
  brand, search, the currency and the language. ✕ puts the location ask away for good; Location stays in More's
  settings while it's off. There is no rain notice to shrink: the rain plan is a fact on the day's card and a tile. The
  group-sync name bar stays (it already is one line, its Later waits a day, and without a name the group can't tell who
  changed what); running late, a clash and a blocked device are states to act on, not hints.
- **A day row reads the same everywhere** (the week, Days, the rail, Sections, the map's list): its mark, its date with
  the seal's small diamond when it holds a fixed time, its short name (`days[].short`; without one, the first place of
  its route and how many: `Plan.shortFromTitle`) on one line, and its forecast (icon and high) on the right only while
  the day is inside the forecast the page already has. The name gives way to an ellipsis; the forecast never does. The
  full route is in the opened day.
- **Days** lists every day as one line (its mark, short date, Day number and short name, a turning chevron), one of them
  open with its stops one line each and a row into the day. The open one is the day on screen, else today; **before
  the trip, the first day; after it, none** (the list is the trip's summary then, and nobody needs one day). No row of
  date chips: with each day one line, every day fits the sheet without scrolling sideways, and a chip row would bring
  back the sideways scroller [ADR-20261124-bottom-app-bar](ADR-20261124-bottom-app-bar.md) took away.
- **The map's places by day** fold the same way, the same day open, a closed day's name on one line. **Another day's
  pins stay drawn, quieter** (their picture at 40 % and smaller, under the day's own: MapLibre writes the marker's own
  opacity) while one day is picked; they were hidden before. No accepted decision named hiding them; the list and its
  count keep to the picked day. **One Filters button** over the map holds the day, the kind and the area, and what the
  pins mean, in its sheet; the chip row and the intro line are gone (amends
  [ADR-20261124-map-first-search](ADR-20261124-map-first-search.md)).
- **Repeated hints shrink**: the countdown is one number, one line and one action (the to-dos coming due are a count on
  its button); empty and status lines are one line.

### What we took from the references, and what we didn't

| Reference                                            | Taken                                                       | Not taken, and why                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Headings of a few big words; the rest under ⋯        | A day's date big, its number small, its title quieter; ⋯    |                                                                                   |
| Sections collapsed by default, big heading, chevron  | Folds (`details.fold`) with a count                         |                                                                                   |
| "Bookings & attachments": big icons, small words     | Tiles; Today's Flights, Airport, Entry, Checklist, Budget   |                                                                                   |
| Itinerary: one day open, the others one line         | Days and the map's list                                     |                                                                                   |
| Two lines at most on a closed row                    | Stops, the week, Days                                       | A date in a circle: the time column already anchors a stop                        |
| A jump list of names and dates only                  | Days: a date and a title per day                            | The rail and Sections keep their one line under a name; each row is one line now  |
| A sticky row of date chips above the days            |                                                             | A sideways scroller to reach a day (bottom-bar ADR); every day already fits       |
| ⋯ opening a sheet of icon + label rows               | A day's ⋯ (copy, link, map); the More tile                  |                                                                                   |
| One big number on the money tab                      | The fact line's one share; the budget leads with its total  | Pill actions: the budget's parts are tiles, like every other view                 |
| A hint in full once, one line after                  | The location ask and Install: full once, one row after      | Kept for each hint on this phone, not per day; ✕ is for good, Settings keeps it   |
| A countdown: one number, one line, one action        | Before the trip: the number, the flight's line, Checklist   | The to-do list itself: a count on the button                                      |
| Empty states in one line                             | They already were; kept                                     |                                                                                   |
| A trip header: title, dates with a calendar, icons   | Today's band: a calendar, the dates, the Day number         | The group's size moved into Trip facts; the header's icons already had words      |
| Header actions as icons                              | Install leaves the header after its first showing, for More | Currency and language stay worded buttons: the group uses them daily              |
| Their look: white cards, brand purple, illustrations |                                                             | RelaxJer keeps its own world (lanterns or Snow Light Path, day colours, the seal) |

## Alternatives

| Option                                                  | Why not                                                                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Keep the summary buttons and shorten their sentences    | Still nine full-width cards a day; the shape, not the words, made the wall                                             |
| Fold everything, the schedule too                       | The string of stops is what the group opens the page for (rule 13); folding it costs a tap on every open               |
| Icon-only tiles (no words)                              | Seniors use the page (PRODUCT.md, affordances rule 9); "Rain plan" and "Spend" aren't conventional glyphs              |
| A sideways scroller of tiles, as some apps do           | Rule 14 and 15: nothing reached only sideways; a wrapping grid shows every tile                                        |
| Collapse a stop to its name and open its sheet on a tap | Its note is usually what's needed; a sheet for one line is a dialog too many (the reason stop-detail-fold rejected it) |
| Show each person's range, not one number                | Two figures per line is what made the card read as a table; the range is one tap away in Spend                         |

## Consequences

- **Security:** none. No new host or permission; one more key in the phone's own storage (`hints`), never synced. A stop's open state is kept for the page view only; a
  reload reopens open folds through the existing `reloadSpot`.
- **Operational:** four optional trip fields, checked by the contract: a stop's `todo` (needs a note) and `icon` (one
  of `Plan.stopKinds`), a block's `tile` (at most 6 characters in Chinese and 16 in English), and a day's `short` (at
  most 10 and 24). A trip without them renders with the page's own words and kinds. trip-intake and trip-customize
  write `short` for every day. The hints a phone has seen or put away live in its own storage (`hints`); clearing the
  site's data shows them in full again. `DESIGN.md` is rewritten around the glance layer; the e2e specs that
  read the old summary buttons, the always-visible notes and the copy buttons on the card now open the tile, the stop
  or ⋯ first. The landing page's phone screenshots are retaken; its drawn postcards still show the old day card, a
  known issue in the story index until they are redrawn (`.claude/rules/docs.md`).
- **Cost:** a few kilobytes of CSS and markup, three icons (`i-bed`, `i-sight`, `i-phone`). Fewer nodes at first
  paint: the stops' notes and actions are drawn but folded, and the tiles are smaller than the buttons they replace.

## Read when

You're adding anything a day, Today, Days or the map shows; deciding whether something is open, a fold or a tile;
adding a hint or a banner the page repeats; writing a stop's note, `todo` or `icon`, a block's `tile` or a day's `short`;
or changing how money shows on the glance layer or a day's row.

## Amendment 2026-11-28

An opened stop's labelled icons end in **Skip** (跳过) on every stop but a flight or the lodging, and a stop whose
place is closed that day says so under its name with Skip beside it
([ADR-20261128-skip-planned-stops](ADR-20261128-skip-planned-stops.md)). A day's skipped stops are a fold, the kind for a
list: one row on the string at the schedule's foot, "N skipped", with its count and a chevron that turns, each inside
with Put back. Right after a skip, the stop stays greyed where it was with the suggestion to move the next stops
earlier, until it's taken or declined.

## Amendment 2026-11-28

Rare actions live in ⋯. After a skip, an added stop or a push-back, two big buttons appeared at the foot of the day's stops, "Share my changes"
(blue) and "Back to the original plan (clear what I added or changed)" (red, wrapping to two lines): louder than the
plan, and repeating the "N skipped" row above them. Kenneth's call the same day: both move into the day card's ⋯ sheet,
as a second grouped card under "我的改动 / My changes", shown only once this phone has added or changed something. Share
is a link-blue row and only without group sync (sync already shares); Back to the original plan is the settings' red
row, "恢复原计划 / Back to the original plan" with "Clears what I added or changed" under it, still asking first and
offering Undo for 8 seconds. With group sync that row clears only this phone's own stops, and putting everyone's plan
back stays a planner's, in the Group sync sheet. Both act on the whole trip, as before. The "N skipped" fold stays the
last row under the stops, Put back inside it. The rule: what the group does rarely sits behind ⋯, never as a button on
the glance layer.

## Amendment 2026-11-28

A checklist item is one line too (Kenneth, the same day): its tick, its words and the date it's due by as a chip (the
wait tint within a week and not ticked). Its note and its link wait behind a tap on its words: the item is a native
`details` (`details.ck-x`), so search still finds and opens it, and the tick is its own 44 px target beside it, so
ticking never opens the note and opening never ticks. An item with nothing more stays one label: a tap anywhere ticks
it. The ticks keep their keys (`<group>-<item>`), so every phone's ticks still match. Where the ticks are kept is one
quiet line at the list's foot, beside clearing them, no longer a sentence over it. A part's sheet that holds several
parts of its own (the tax refund's, the insurance's) folds them the same way: the Fold, one line with its icon, its
words, a count and a chevron, shut each time the sheet opens (`sheetFold`, `data-keep-shut`).

## Amendment 2026-11-28

Re-audit: a checklist date that has passed, not ticked, read as one coming up. Late is its own state, in words ("已过 N
天 / N days late") on the bad tone; the wait tint is for 0 to 7 days ahead. An item's chevron keeps its column with or
without a date chip. The countdown counts every list's dated to-dos, not Entry prep's alone.

## Amendment 2026-11-28

Lists you scan are rows, not cards (audit batch 2: Optional ran to 23,669 px at 390 px on the first trip). Optional's
plans are a fold of one-line rows (a picture, the name, each person's share of the cost, ›) and each shop list a fold of
its own, its shops one line each and its "before going in" ticks inside it; the wishlist is Days' folds, a day's group
headed by its row as in Days (the mark, the short date and Day N, the short name), a place a line inside. A row opens its
card in the place sheet over the page (`placeCardHTML`: `opt-…`, `shop-…`, `wish-…`), so the reader keeps their place,
and the sheet's "Show in the list" comes back to the row; the rows carry the cards' ids, so an address lands on the row
with its fold opened. No card is drawn in these views. What the planner wrote about a view or a list is one quiet line
at its foot, not a sentence over it, and a plan's cost is written once (`cost`), not again in its list.

## Amendment 2026-11-28

A stop's kind read from its words got rides and meals wrong (audit batch 6): 饭店 (a hotel) read as a meal, a stop at
the hotel read as the bed before its ride ("Leave for the airport"), and a bare 去 made 去吃饭 a ride. The reading is
now one pure function, `Plan.stopKind`, with a ride first: a named vehicle (地铁, 巴士, taxi, the city's own metro name
from the pack) is that vehicle; a ride verb (搭, 坐, 出发, take, leave for) is the mode of the day's leg there, else on
the way; then a meal (never a bare 饭), the hotel, the day's `mealAt`, a walk, a move (到, 回, to: a ride only by the
day's route, else on the way; never a bare 去), shopping, and a sight. A stop the words can't tell (a line name such
as a rail company's, a gondola with tea) gets the data's `icon`: trip-intake and trip-customize write it.

## Amendment 2026-11-28

A weather decision (`type: 'weather'` with `flow: true`) drew a fixed flowchart over its rows: "Should we ride?", cancel
the ride, check five good bikes. It was one trip's bike-share rule, drawn on any trip's rain or snow decision (audit
batch 4). It is gone, not redrawn from the options: the go / wait / stop rows already say each branch once, with its
mark and tone, and a chart of the same names would say them twice. `flow` is ignored; the demos no longer set it.

## Amendment 2026-11-28

A part's sheet said its title twice and its first line twice (audit batch 1): the head named it, the card's own heading
said it again under the summary line, and the summary repeated what the body led with (the wear, the rain plan, a
total). A sheet now says its name once, in its head: a day's card in a sheet (`renderBlock(b, day, { inSheet: true })`)
draws no heading, and a part shows its summary line in the sheet only when it says what the body doesn't lead with
(`sheetSum`: the option the group chose, how many ticks are done). The line stays where it is the only text, in More's
list of every part. An e2e opens every tile's sheet on Today, each day, the airport, entry and the budget and checks it.

## Amendment 2026-11-28

An added stop was always open (about 230 px a stop at 390 px), its Remove an icon alone, and the drinks and toilets
under it, a day's split card, a stop's meal and nearby options and a long drive's rest stops reached under the time
column on a phone, across the string (audit batch 3). An added stop is now one line in the planned stop's shape, opened
in place, its actions labelled icons; and nothing opened under a stop leaves its text column, so the string reads
unbroken from the first stop to the last. A clash or a missed leave-by time stays in sight under the line.

## Amendment 2026-11-29

Today and the desktop (audit batch 8). The list of days on Today is "Each day", not "The week" (a trip can run twelve
days): today says so where its weekday goes and is ringed, the days gone by are quieter, and from 1024 px, where the
rail lists the days, the list steps aside. The band says the trip and its dates; the Now card says which day it is, not
both. A row of labelled buttons takes its columns from how many it holds, so none sits alone on a last row. In a sky's
band the day's wear line opens the day's wear card, which then has no tile (`noTile`): the tile said what the band said.

## Amendment 2026-11-29

Search and a stop's sheet (audit batch 9). Search listed every element that held the words, grouped under section
headings: a stop came back three times (its row, its sheet's heading, a note), and a day's full title stood in for
where. A result is now one thing (a stop, a place, a checklist item, a way to the airport, a budget line, else the
sheet, fold or view it sits in; a stop's own sheet is the stop's, and a place listed on several days is one, by name),
saying its name and where it is (Day N · the day's short name, or the view and card), then the sentence the words were
found in, about 60 letters around them with them marked, none when they are its name, and how many more places hold
them. A note beats a heading or a route for the sentence; the day's route list and the list of days aren't searched
(their names are the stops' and days' own). A stop's sheet no longer repeats the opened stop's Map, Directions and Show
driver as bare icons: it holds what the row doesn't (the website, Google's details). The map finder's Details opens
the page's own card for the place, or Google's details with the key, and is gone when it would show less than the pane.

## Amendment 2026-11-29

Only two disclosures (audit batch 10). A third kind had crept back: grey `details.more` boxes with no count (the drink
guide, the map's list of places, My Maps, the free-time ideas' groups, a split's plans and rules, near me's other
starting points, the photo credits). Each is now a fold with its count (`foldHTML`, which takes a class, a lazy body
and attributes; `sfold` inside a sheet), or for My Maps, a set-up done once, a row in More's settings that opens its
steps in a sheet. The Group sync sheet keeps its state, name and Sync now in sight; what syncs moves behind an ⓘ with
its words, The group and Recently removed are folds with their counts (kept open across the sheet's redraws), and the
bar that asks for a name is one short line.

## Amendment 2026-11-29

The airport and entry (audit batch 11). The ways to the hotel were four open cards in their sheet (about 1,300 px at
390), and the pick said twice. Each way is now one row, opened in place, and the pick is said once, on its row. A
tile's word goes through the same fit as a day's (`tileFit`: a heading too long takes its kind's word), and one English
word too wide for a phone's tile stays whole at the Label size (tighter, into the tile's padding) instead of breaking. A button under the entry view's tiles that a
tile's sheet already holds is gone; the lucky draw's sites move into its sheet.

## Amendment 2026-11-29

Small copy (audit batch 12). The Full Once Rule now covers the page's opening sentences too (the airport's lede, Food &
drinks', the drinks, sit-down and refill sheets', near me's privacy line, the push-back rule, the map's first hint,
Optional's and the wishlist's notes), counted as seen once on screen (its view shown or its sheet open), not when drawn:
in full the first time this phone sees one, then one line that opens in place (`onceHTML`, kept with the other hints in
`store` `hints`). The leaving day's times worked back from the flight are a tile; a plan whose leaving time is later
than the flight allows says so on the day, since the group must act on it. The map's key shows only what no kind button shows (the
shops, named by the trip's shop lists, and the hotel), drawn by the map's own pin code, no fixed colours; its Filters
button names the day and the kind without the date when a kind is picked. A suggestions note goes before its list,
outfit cards carry a chevron, and the budget's notes say the shared pot once.

## Amendment 2026-11-29

The last grey boxes (step 4 re-audit). A ticket on its own (a way to the hotel's, the transit card's, a plan's, a day's
only one) is its sheet's content under its name; several in a day's sheet are folds with the count of their steps. The
shop box's other shops and a place card's other branches are folds with their counts; a wishlist place's note is a
line. While you were away's earlier changes are a fold. No `details.more` is left, and an e2e opens every sheet and
place card to keep it so. Search counts a control's words (Show driver, Directions, a link's label) as an action, not as
what a thing says; the map's list of places folds into the stop or the hotel card that is the same place.

## Amendment 2026-11-29

A place's actions (`.ibtn`: Map, Directions, Show driver, Call, Copy name, Website, Weather here, Add after, Nearby and
more, Skip; and Show driver as a link) are icons alone on a phone, the way an app's are: a 390 px row had room for four
labelled buttons, so an opened stop's seven took two tall rows, and "Directions" and "Weather here" overflowed their
buttons. Kenneth's call: the right icon for each meaning is enough. Each keeps its name for a screen reader and as its
hover title, and a 48 px target; from 600 px the word comes back under the icon. Tiles and facts keep their words at
every width, and a sentence-like action keeps its words (`memory-bank/standards/patterns/affordances.md` rule 9).
