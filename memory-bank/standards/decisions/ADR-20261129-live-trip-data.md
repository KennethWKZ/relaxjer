---
id: ADR-20261129-live-trip-data
date: 2026-11-29
title: "A Live Trip's Weather, Warnings and Notices Reach the Phones Through Group Sync"
domain: sync
status: amended
decision: 'On a trip with group sync, the autopilot sends the forecast, warnings and notices as sync records and never republishes; the plan stays in the HTML.'
tags: [engine, tooling]
---

# A Live Trip's Weather, Warnings and Notices Reach the Phones Through Group Sync

## Summary

On a trip with group sync, the autopilot ([ADR-20261129-autopilot](ADR-20261129-autopilot.md)) stops rebuilding and
republishing the page. It sends what it reads (the forecast, today's official warnings, and notices about places) as
records through the trip's group sync ([ADR-20261001-group-sync](ADR-20261001-group-sync.md)), and every phone shows
them within seconds, the same way it already shows the group's own changes. The HTML changes only when the planner
changes the plan and publishes it. Decided by Kenneth on 2026-11-29 in a design review of 25 questions, for the first
trip that has both.

## Context

- **A publish is heavy for a weather change.** Each one rebuilds the page, uploads it, proves it on two phones, may
  roll back, and shows every phone the Update bar. The autopilot published only past thresholds (3 °C, rain appearing)
  to keep the bar rare, so the page lagged small changes.
- **The publish key is the biggest risk the autopilot added.** An unattended publish can't answer the Keychain's
  dialog, so the key had to be readable by any program on the laptop.
- **Group sync already reaches every phone.** Each phone reads the trip's encrypted records over Firebase's REST API and
  listens for changes, keeps them on the phone, and redraws once the page has settled. A phone ignores a record kind it
  doesn't know.
- **The page read this data only at build time.** `forecast.json`, `warnings.json` and `notices.json` became
  `window.FORECAST`, `WARNINGS` and `NOTICES`, and an owner-confirmed closure was folded into a place's closed dates by
  the build (`engine/notices.mjs`).
- **The first trip's sync uses a write token**, not device approval, so a script holding the token can write without
  signing in.

## Decision

- **What goes live:** the forecast, today's official warnings and the notices (the agent's, and the JR and road lines).
  The plan itself (days, stops, food, places, budget) and Google's data from `pnpm resync` stay in the HTML and change
  only by the planner's own publish.
- **With sync, the autopilot never publishes.** A trip without sync keeps the autopilot as it was: rebuild, publish
  past the thresholds, prove, roll back.
- **The script writes, with the trip's write token**, as its own fixed device. The agent still writes only
  `notices.json` and never sees the sync key; the script checks that file and sends it.
- **The records**, sealed like every other (AES-GCM, named by HMAC, `engine/src/core/sync.mjs`):
  - `fc:<date>`: one trip day's forecast for every forecast area (well under the 4,096-character cap);
  - `fcat`: when the forecast was checked and its source;
  - `warn`: today's warnings and when they were checked;
  - `ntc:<id>`: one notice.

  A run sends only the records that changed. A notice that no longer applies (gone from `notices.json`) is sent once
  as an empty record, which phones treat as removed; a notice for a past date simply stops showing.

- **Every change goes live**, with no thresholds; the thresholds now only decide when a short message pops up (a new
  official warning, a new closure on today's plan, new rain or snow today). Every successful run updates `fcat`, so
  the weather line's "checked 14:00" says the refresh is current within the hour.
- **On the phone:**
  - per record, the newer check time wins, the built-in copy or the live record, so a fresh publish is never
    overruled by an old record and an old built-in copy never hides a fresh one;
  - an owner-confirmed closure acts at run time as the build does now: the stop shows closed, and its food options and
    Near me skip it;
  - live records wait for the page to settle (`whenSettled`: no sheet open, no scroll or typing) and redraw once;
  - each phone keeps the last live data it received, so offline it shows the newest it saw, with its check time.
- **A trip with device approval:** only approved phones read the records; a phone not yet approved shows the built-in
  copy. The guide says so.
- **Failures:** a write that fails is retried on the next run; two failed runs in a row push an alert. There is no
  fallback to publishing.
- **The planner's side:**
  - `pnpm sync live --trip trips/<slug>` lists what the phones show now (the forecast's check time, the warnings, each
    notice and its source). A wrong notice is taken out of `notices.json`, and the next run clears it.
  - `pnpm publish:trip` compares the new build's stops with the plan inside the live page (the copy it saves for
    rollback) and warns, without blocking, when a stop the group skipped, pushed back or added beside has a new time,
    name or place: those changes are keyed to the stop as written.
  - The setup step that made the publish key readable without a dialog is dropped for a trip with sync.
- **After the trip,** `pnpm sync end` removes the live records with the rest; the page shows its built-in copy.
- **The first run on a real database** writes test records, checks them with `pnpm sync live` and clears them before
  the page that reads them is published. A phone on the older page ignores the new kinds, so the group never sees test
  data.

## Alternatives

| Option                                     | Why not                                                                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep republishing                          | A publish per change, an Update bar on every phone, and a publish key any program on the laptop can read                                      |
| Publish once a day as well, as a backstop  | Helps only a phone opened offline, which shows the last data it saw either way                                                                |
| The whole plan as live records             | The contract's checks would run on every phone, a plan split under the 4,096-character cap, and a bad record could stop the page for everyone |
| A separate open path for these records     | Weakens device approval on a trip that uses it                                                                                                |
| Fall back to publishing when a write fails | Brings back the dialog-free publish key                                                                                                       |
| A delete command for a wrong notice        | Records can't be deleted; editing `notices.json` already clears it, with no second door to guard                                              |
| Keep the thresholds for live records       | They existed to keep publishes rare; a record write costs the group nothing visible                                                           |

## Consequences

- **Security:** the dialog-free publish key goes away for a trip with sync, the largest risk the autopilot added. The
  script holds the sync key, which can read the whole plan; it already sits on the same laptop. Any phone holding the
  token could, with a tampered page, overwrite a live record; accepted, as for group sync, since the page's password
  is the real protection. The agent never sees the sync key.
- **Operational:** a broken write no longer risks a broken page or a rollback. The engine reads the forecast, warnings
  and notices on every redraw instead of once, and folds a live closure at run time; that is the change that needs the
  most testing. A record that fails the page's checks is dropped, like any other.
- **Cost:** a few hundred small writes over a trip, inside Firebase's free tier. No change to Google.

## Read when

You're changing how the autopilot delivers its findings, the sync record kinds, how the page reads the forecast,
warnings or notices, or the planner's publish check.

## Amendment 2026-11-29

A trip with device approval keeps publishing ([ADR-20261129-autopilot](ADR-20261129-autopilot.md) as it was). Its
database takes a record only from a signed-in device a planner approved, and the autopilot writes with the trip's write
token, which such a trip doesn't have. Having the autopilot join as an approved device (an anonymous sign-in kept on the
laptop, approved once with `pnpm sync approve`) would bring that trip live records too, at the cost of a sign-in to
keep and more to go wrong unattended; no trip needs it yet. `scripts/autopilot/live.mjs` (`liveSync`) and
`pnpm sync live` say so and leave such a trip alone.
