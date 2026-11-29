---
id: ADR-20261129-notices-on-the-page
date: 2026-11-29
title: "The Page Shows What Changed Since the Plan Was Written: a Line on the Place, Today's Warnings by the Weather"
domain: design
status: amended
decision: "A notice is a short line on the first stop at its place that day; warnings show by today's weather only, under a day old; unconfirmed reads softer."
tags: [engine, trip-data]
---

# The Page Shows What Changed Since the Plan Was Written: a Line on the Place, Today's Warnings by the Weather

## Summary

The autopilot ([ADR-20261129-autopilot](ADR-20261129-autopilot.md)) ships three new things into the page:
`window.NOTICES` (what an agent read on a place's own page: a closed day, that day's hours, or a short notice),
`window.WARNINGS` (the official weather warnings in force, from JMA) and `window.WX_LINKS` (pages the group opens
themselves). The forecast also gains snow and wind, and a second source. This decides how the page shows them,
inside the glance layer of [ADR-20261128-progressive-disclosure](ADR-20261128-progressive-disclosure.md): one short
line where the group looks, the whole notice one tap away, nothing drawn when there's nothing to say. Built for the
first trip that runs the autopilot (2026-11-29).

## Context

- A notice is about a place on a date, and a day can visit one place several times (a ski hill's taxi, gear, lesson
  and free ski are four rows). Repeating the line on each row is noise.
- The agent's reading can be wrong. Only the business, its official account or the tourist board may close a place or
  change its hours (the autopilot's rule); anything else is a report the group should weigh, not obey.
- JMA's warnings are about now, not about a day in the plan: a heavy snow warning in force at 10:00 says nothing about
  Day 5. The file is written hourly while the laptop at home runs; offline, or after a failed run, a warning lifted
  since can still be in it.
- Stops are two lines at most on their closed row, and a note the group must act on (`todo`) already takes the
  second line. A shut place already has its line under the row, with Skip.
- Open-Meteo's data is CC BY 4.0, so its credit must stay where its forecast shows; tenki.jp now lays its days over
  Open-Meteo's for the spots it covers.
- The engine names no country: the warning's issuer (気象庁 / JMA) is Japan's.

## Decision

- **A notice is a short line on the first stop at its place that day** (`ntcFirst`, 07-sections.js), inside the row's
  summary: its mark and its words, two lines at most like a to-do note, so a tap on it opens the stop. Opened, the line
  steps aside for the whole notice: its words, whose word it is, the day it was read and its source as an outside link
  named by its host. A second notice there shows as "+1" on the line.
- **The owner's word reads firm, a report reads softer and says so.** Unconfirmed (`owner: false`): quieter ink, a
  lighter weight, the word "Unconfirmed" before it on the line and a dashed edge on its card. Never colour alone.
  `Notice.role` gives the rule: only a confirmed `closed` is the shut state and only a confirmed `hours` changes the
  hours; an unconfirmed one of either is a line.
- **A place's hours that day show where hours show, marked as that day's:** on the stop's line ("That day
  10:00–16:00") and, on a food option's card, under its usual hours with its date ("(that day only)").
- **A closed day keeps the shut state** the build folded into `closed_dates` (engine/notices.mjs) and adds the reason
  after "Closed today · " on the shut line; a meal's closed option, gone from its chips, keeps a line saying "Closed"
  and why.
- **A food option's notice** is a line under its meal's chips and, since those wait in the stop's sheet, also in the
  opened meal stop; the option's card lists every notice on it, dated.
- **Official warnings show by today's weather only, and only while the check is under 24 hours old**
  (`Notice.warningsFor`): one 48 px line under the forecast and before what to wear (in a sky's band, or under the
  facts on a day's card without a sky, and in Today's band), the strongest first, the issuer's short name and the time
  it was checked; the strongest level sets its emphasis (an advisory in `warn`, a warning in `bad`, an emergency a
  solid `alarm` bar, the same deep red in both themes; never the seal's red). A tap lists each warning with its own
  Japanese name, the issuer and its page, and says a lifted warning stays until the page next updates. Another day,
  none in force, or a stale file: nothing at all.
- **The issuer comes from the country pack** (`Pack.warnSource`: name, short name, its own name, page; `jp` names the
  Japan Meteorological Agency). Without it the banner says "Official".
- **Snow and wind join the forecast line from 1 cm and 8 m/s** (`Notice.wxExtras`), on the day's weather and the
  days' rows' words for screen readers. The Weather view credits each source the forecast uses, the laid-over one
  first, and Open-Meteo's licence whenever its data shows (`Notice.sources`).
- **The outside pages are plain links** that open beside the trip: the day's forecast page on its weather ("Full
  forecast" and its host), a place's own page as "Weather here" among an opened stop's actions, and the roads page in a
  drive's details (the route sheet of a day that drives, and a long drive's stops fold). Offline they wait for a
  network; nothing new loads.
- **The live demo moves them with its year:** `NOTICES`, `WARNINGS` and `GEO` (where a closed day lands) join the side
  data `01-demo-year.js` moves, and `Time.shiftDates` moves a moment's date too ("2027-02-08T01:00:00Z").

## Alternatives

| Option                                                 | Why not                                                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| The line on every stop at the place                    | A ski day said it four times; the first stop there is where the group arrives and reads it                  |
| The line outside the row's summary, like the shut line | It would need its own tap to open the stop; inside, the row's own tap opens it and a screen reader reads it |
| A sheet for the whole notice                           | A dialog for four lines; the opened stop already has room, and search finds what's inside it                |
| Unconfirmed shown in a paler colour only               | Colour alone fails rule 21 and in glare; the word says it                                                   |
| Warnings on every day of the trip                      | They're about now; on Day 5 a warning in force on Day 3 reads as Day 5's                                    |
| Warnings as a toast or a bar over every view           | A bar that follows every view is a hint repeated; by the day's weather is where the group looks for it      |
| Showing a warning whatever the file's age              | Offline or after a failed run, a lifted warning would stay up for days                                      |
| JMA named in the engine                                | The engine names no country; a Korean or Taiwanese issuer comes in through its own pack the same way        |
| The source credited on every day's weather line        | A credit on every glance line is noise; the Weather view is where the forecast's details and sources live   |

## Consequences

- **Security:** a notice's source comes from a page an agent read, so it opens only as http(s) (`Notice.safeHref`) and
  its words are escaped like any trip text. Nothing new loads: the links are anchors, the policy is unchanged.
- **Operational:** one optional pack export (`warnSource`, `destinations/README.md`). The demo's notices, warnings and
  links are synthetic (`example.org` sources and pages) and dated to its own days. `--alarm` and `--alarm-ink` are new
  tokens (`DESIGN.md`). A planner reading a stale page sees no warning rather than an old one; the warnings' check time
  is on the banner.
- **Cost:** none.

## Read when

You're changing how a notice, a warning, the forecast's snow and wind or the autopilot's links show on the page
(`engine/src/app/06-notices.js`, `engine/src/core/notice.mjs`), or adding a country whose weather service issues
warnings.

## Amendment 2026-11-29

On a phone the line under a stop's name was cut to "Unconfirmed Posts online say the summit lif…", which said neither
what kind of notice it was nor all of it. Kenneth's call: a stop's row now carries the notice as one round mark at
the row's end, before its chevron (in its own column, so a long name's two-line cut never hides it), as an app badges a row: a red alert for closed, a clock for that day's hours, an info mark for anything
else, a grey mark in a dashed ring when the place didn't confirm it, and "+1" for more (`ntcBadge`,
`engine/src/app/06-notices.js`). Its words are the mark's screen-reader name and hover title, and the opened stop shows
the whole notice as before. The line stays under a meal's chips, where it names the option it is about. The same day
the warnings banner stopped repeating itself when opened: its summary then only counts what's in force ("2 in force
now"), and the body names each one with its issuer and check time.
