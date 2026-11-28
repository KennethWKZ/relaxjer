---
id: ADR-20261128-budget-paid-insurance
date: 2026-11-28
title: 'The Budget Shows What Was Paid and What Is Still to Come, and a Trip Can Carry Its Travel Insurance'
domain: trip-data
status: amended
decision: 'Budget rows can be paid (date, where, ref), in the home currency, in parts, or price TBD; the glance is the paid total. INSURANCE: a tile, no IDs.'
tags: [engine, design]
---

# The Budget Shows What Was Paid and What Is Still to Come, and a Trip Can Carry Its Travel Insurance

## Summary

The budget was an estimate list in the destination's currency that left out flights and lodging. It now says what the
group has paid and what is still to come. A row can be paid (the day, where, a booking number), in the home currency
(flights booked at home) or the trip's, in parts (a deposit now, the balance on the day), or still without a price.
The Budget view leads with one big number, the total paid in the home currency, and one line for what's still to come
and each person's share. A trip can also carry its travel insurance (`INSURANCE`): a tile in Today's bookings opens the
policies, the numbers to call and what to keep for a claim. Asked for by Kenneth on 2026-11-28, with the
[progressive-disclosure](ADR-20261128-progressive-disclosure.md) batch.

## Context

- Planners book flights and hotels months ahead, in their home currency, and pay a coach or a guide in parts. The
  budget could only hold estimates in the destination's currency, so the paid things sat in `excludes` and the group
  couldn't see what was already settled.
- A money view in the apps the group uses (Wanderlog's spending tab) leads with one big number; the reference set the
  same discipline for the page (ADR-20261128-progressive-disclosure, "one big number on a money view").
- Insurance details lived in a chat message. In an emergency abroad the group needs the number to call in one tap, and
  after a delay the documents to keep. The page is shared with the whole group behind one password, so it must never
  hold anyone's ID number, address or birth date.

## Decision

- **Four row shapes** in `BUDGET.rows`: the old estimate array; a payment object (`label`, `min`, `max`, `cur`,
  `paid`, `via`, `ref`); a payment in parts (`parts: [{ amt, cur, paid, via, label }]`, simpler than two rows linked
  by an id, and the row's paid and still-to-pay halves fall out of its parts); and `tbd: true` for a planned add-on
  whose price isn't known (extra baggage). A paid row has one exact amount (`min` = `max`), never ≈.
- **`cur`**: `'home'` (or the home code) for the home currency; left out, the trip's. The tally (`Money.budgetTally`)
  sums in the home currency at the page's rate, and a sum that converted anything is marked ≈. A trip without a home
  currency keeps its own figures.
- **The glance** is the paid total, big, and one line: "还要花 ≈ RM a–b · 每人 ≈ RM c–d". A budget with no payment
  yet keeps its estimate total as before (`total`, `totalMin`, `totalMax`, checked by the contract only for an
  estimate-only budget). The glance is drawn again when the rate changes.
- **Two tiles**: Paid (each payment with where and when; its booking number in the opened row) and To pay (each estimate
  with each person's share, a balance with where it's paid, a price TBD row that's listed but never counted). By day
  and Cash & cards stay. `excludes` keeps what's truly outside (shopping). The group pot (`pool`, `poolText`,
  `suggest`) and the by-day chart stay as they were.
- **`INSURANCE`**: `policies` (name, insurer, plan, who, from, to, covers, note, site, app, contacts with `tel` and
  `wa`) and `claims` (what to keep, by event). Numbers are tel: links and WhatsApp a wa.me link, 44 px each. The tile
  shows only when the trip has a policy.
- **No personal identifiers**: the contract allows only the listed `INSURANCE` fields and refuses keys like `ic`,
  `nric`, `passport`, `dob` or `address`; trip-format states the rule for the whole trip.

## Alternatives

| Option                                                | Why not                                                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| A deposit and its balance as two rows linked by an id | Two rows to keep in step and a link to check; `parts` keeps one row and its halves                         |
| Keep flights and lodging in `excludes`                | The group can't see what's settled; the paid total would leave out the biggest sums                        |
| An invented estimate for a price not known yet        | A made-up number reads as a plan; "price TBD" outside the totals is honest                                 |
| Insurance as a fact row or a note                     | A long block of numbers and rules on the glance layer; a tile and its sheet keep it one tap away           |
| A policy number or the insured's details on the page  | The page is shared with the group behind one password; the insurer's app and the hotline are enough to act |

## Consequences

- **Security:** the contract refuses personal identifiers in `INSURANCE`, and trip-format says none belong anywhere in
  a trip. Booking numbers (`ref`) are the planner's call; the demos carry synthetic ones. No new host: tel: and wa.me
  are links the reader taps.
- **Operational:** new optional fields, all checked by the contract and documented in trip-format: a budget row's
  `cur`, `paid`, `via`, `ref`, `parts`, `tbd`, and `INSURANCE`. trip-intake and trip-customize write them. An
  estimate-only budget renders as before. The live demo shifts the policy's dates with the trip's.
- **Cost:** a few hundred lines of engine and CSS, two icons (`i-shield`, `i-chat`). No paid API.

## Read when

You're changing the Budget view, the budget's rows or the money tally; adding a way to pay; adding insurance or any
field that could hold a person's details.

## Amendment 2026-11-28

The budget also says what kind of spend each sum is (Kenneth, the same day). A row may carry a kind from a closed list,
`transport`, `car`, `lodging`, `food`, `tickets`, `activity`, `insurance` or `other` (`Money.budgetKinds`): `cat` on an
object row, the last item of an estimate array (after its anchor when there is one), so every old row stays valid. A
row without one counts as `other`, and an estimate anchored at the airport as `transport`; the page never guesses a kind
from a row's words, so a row lands where the planner put it. A fifth tile, 按类别 / By kind, opens one row a kind,
biggest first (paid plus the middle of what's to come): its icon, its share of the whole, a share bar (paid solid, still
to pay hatched as an estimate, against the biggest kind's), what's paid (exact) and what's still to pay (a range) in the
home currency, and each person's share. `Money.budgetByKind` sums the very items `Money.budgetTally` sums, so the kinds
add up to the view's totals, and the sheet's foot repeats them; a unit test and an e2e test hold it. A split is bars,
never a donut. A day card's budget tags (`train`, `food`, `ticket`, `car`) read as the same kinds (`Money.kindOfTag`) and
draw the kind's icon on their row; `card` (a transit card top-up) names none. The contract checks `cat` against the list.

## Amendment 2026-11-28

The Budget view is a small dashboard, two widgets that each answer one question (Kenneth, the same day: the Paid, To pay
and By kind sheets were too much text; dashboards-and-charts' rules). The first: one headline, each person's share of the
whole trip (paid and still to pay) in the home currency, always "about"; under it the group's whole once, saying how
many rows have no price yet; one bar for that whole, paid solid from the start, still to pay hatched after it (the
chart rule's estimate), the end a range could reach as a dashed outline, so a range never reads as exact; and its two
halves as folds under it, each one line (a swatch, Paid or To pay, its sum, its count, a chevron). Inside, a row is one
line, its name and its figure in the dashboard's one currency (a converted one marked ≈), so the rows add up to the sum
over them; where and when it was paid, its booking number, and what the plan wrote in the trip's currency wait behind a
tap on the row (no share each there: a row can be for part of the group; the headline splits the whole). A price not known yet is a dashed "Price TBD" chip where a figure would be, never a
zero, and never counted. The second widget: the kinds as ranked bars, biggest first, each its icon, its name and one
figure (a range where any of it is an estimate), its bar drawn as the whole is, against the biggest kind's; a kind with
only a price TBD says so with no bar; a key under them names the three marks. The Paid, To pay and By kind tiles and
their sheets are gone (the dashboard is them); By day and Cash & cards stay tiles. Each number shows once on the screen:
no footer repeats a sum, and the two sheets left no longer repeat their tile's line over a body that says it.

The insurance sheet is glance first too: each policy one line (who runs it, the plan, the dates, who it covers) and its
first number to call as the big Call and WhatsApp buttons, in sight without scrolling; what it covers, the other
numbers and the app with its notes fold under it, shut; what to keep for a claim is a fold of events, one line each,
its list on a tap.

## Amendment 2026-11-28

The insurance sheet's buttons say what they do, not the number (Kenneth, the same day): Call (致电) with the phone glyph
and WhatsApp with its own, beside each other, under the row's label that says who answers (the 24-hour line, the charter
company). The number stays in the `tel:` and `wa.me` link and in each button's accessible name ("Call the 24-hour
emergency line: +1 …"), so a screen reader reads it and a long-press shows it. A printed number was the longest thing on
the card, pushed WhatsApp onto its own line at 390 px, and told the group nothing the label didn't; nobody dials it by
hand when the button dials it.

## Amendment 2026-11-28

An independent re-audit of the dashboard found it ignored the header's currency switch: the dashboard stayed in the
home currency while By day and Cash & cards followed the switch, three figures in two currencies on one view. The whole
budget view now reads in one currency, the one the phone reads (`Money.budgetTally` and `budgetByKind` take `inTrip` to
sum in the trip's currency): a row written in the other is converted and marked ≈, and what the plan wrote is one tap
away. By day is drawn in By kind's form (a row a day, one figure, a bar from zero, hatched to the least and dashed to
the most, the same key), not floating min–max bars with two figures a row under a title that explained the chart; By
day and Cash & cards are named as their tiles. The headline says "Average each" (平均每人) when a row is for part of the
group (`Money.forPart` reads its label, "four of us"), since the whole split by everyone is then an average; who each
row is for, as a field, is a later change. In By kind a name keeps its width and a "+1 TBD" chip wraps under the sum,
which had overlapped the name at 390 px; a fold's count sits by its word, not after the sum it read as part of.

## Amendment 2026-11-28

Step 2 re-audit (H2, L6). By day counted each day's own budget block (food, rides, tickets), never the flights or the
hotel, so its days never added up to the dashboard's To pay; it is named for what it counts, **Day-to-day spend**
(每天花费), and says so over its list, for the whole group. Its bars are hatched only where the plan calls a day a rough
estimate (`est`), solid elsewhere, with the dashed outline to the most; today is drawn hollow (the running period) and
the days gone by quieter; its key names only the marks it draws (no Paid).

Cash & cards is the one exception to the view's one currency: shared cash is the notes the group carries, so it says the
trip's currency first and about how much that is at home after it, on the shared figure and on each person's share,
whichever currency the phone reads.

## Amendment 2026-11-28

Honest figures and charts (audit batch 5). A summary line never merges figures counted differently into one range: a
group total with a price each, or a figure in another currency (`Money.figureKind`); a list of costs says how many
things it holds, not the lowest and the highest of them. A day's spend row for part of the group ("Ski lesson (four of
us)") shows each share among those it's for ("each of 4"), not the whole group (`Money.forPart` now says how many). The
airport's ways run cheapest first, each with each person's share, the recommended one marked in words beside its
darker bar. The Weather view draws each day's low and high on one scale with its chance of rain, and says "No forecast
yet" for a day outside the forecast.

## Amendment 2026-11-29

Step 3 re-audit (M1, M2, L4, L5). A day whose spend rows are partly for part of the group (a lesson for four, a bus
for two) no longer says one "each" for its whole total, which divided every row by the whole group. Its total, its
tile, the day's card and Copy for chat give one share per part, in Kenneth's form: "4 skiing ≈ ¥8.5–11.4k each · 2 at
the onsen ≈ ¥4.9–6.2k each" (zh 「4 人滑雪 每人约 ¥8.5–11.4k · 2 人泡汤 每人约 ¥4.9–6.2k」). A part's share is the rows
everyone shares split by the whole group, plus its own rows split by its people; anyone in no part shows as "the other
N" (其余 N 人) with the shared rows only. A part is named by the row's optional fourth item, a part word `[zh, en]`,
else by its label without who it's for and a cost word. Figures of 10,000 and up read in thousands, a range stays a
range, and a phone's line wraps only between parts (`dayParts`, `partShares`). Days without part rows keep one figure
each. `Money.forPart` reads people, not a span or a seat count: "for 2 hours", "for 3 days" and "12人座"
are not part of the group; "四人", "for 4" and "four of us" are. The transit card's top-up reads in the trip's own
currency first, its home value after it, as the shared cash does. The airport's chart says "≈" on a converted share
each, drops a fact that only repeats a way's share each, and its axis takes round steps between one and two and past
three too (`Chart.axis`), so its top sits near the largest bar.
