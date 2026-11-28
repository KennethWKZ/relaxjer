---
id: ADR-20261128-group-wishlist
date: 2026-11-28
title: 'The Group Adds to the Wishlist: Anyone Adds, Its Phone or a Planner Takes It Off, and It Comes Back'
domain: sync
status: amended
decision: 'Anyone adds a place to the wishlist (from a ＋ or by name); the phone that added it or a planner takes it off, with Undo and Put back.'
tags: [engine, design]
---

# The Group Adds to the Wishlist: Anyone Adds, Its Phone or a Planner Takes It Off, and It Comes Back

## Summary

The wishlist was the planner's alone: places came from the trip's data and nobody on the trip could add one. Now
anyone can, from the same ＋ that adds a stop (the add sheet's **Add to wishlist**, from a Google result, a map card,
a food card or a free-time idea) or by typing a name (**Add a place** at the top of the wishlist). The group's places
sit first in the wishlist under **大家加的 / Added by the group**, one line each, saying who added it and the day it's
on once it became a stop. A place found through the page or Google keeps where it is and its hours, so it gets nearby
chips and a pin; a typed name is a name only, and Map searches for it. **Add to plan** turns one into a stop through
the existing add sheet. With group sync a place reaches every phone as its own record; the phone that added it, or a
planner, takes it off, with Undo on the toast and Put back in Recently removed. Without group sync it stays on the
phone. Kenneth approved it on 2026-11-28. It amends who may do what in
[ADR-20261002-sync-planners](ADR-20261002-sync-planners.md) and the Recently removed list of
[ADR-20261128-skip-planned-stops](ADR-20261128-skip-planned-stops.md).

## Context

- On the trip the group finds places worth a visit (a café a friend sent, a shop seen from the bus) and had nowhere to
  keep them but a chat. Adding one as a stop forces a day and a time nobody has decided.
- The add sheet already finds a place (the page's own places, then Google with the planner's key) and knows where it
  is; the wishlist already shows nearby chips and pins for places with a location.
- With group sync every change is a sealed record the database can't read
  ([ADR-20261001-group-sync](ADR-20261001-group-sync.md)), and who may change what is the page's guard against slips,
  not security ([ADR-20261002-sync-planners](ADR-20261002-sync-planners.md)).

## Decision

- **Anyone adds; the phone that added a place, or a planner, takes it off**, as with added stops. Taking one off has
  Undo on the toast for 8 seconds, and with group sync it goes on every phone's Recently removed (`Sync.wishLog`), with
  who took it off; Put back is offered to the phone that added it and to planners.
- **A record of its own:** `wish:<id>`, `{ id, name, q, lat?, lng?, gpid?, addr?, hours?, kind?, by?, dev?, at? }`
  (`Sync.cleanWish`; the name at most 80 characters, the hours 160). A place from a ＋ keeps what the page knew of it;
  a typed one has its name, and `q` is the name for the map's search. It's kept on the phone under `gwish` and shared
  through the same outbox as stops. The largest one fits the database's 4,096-character record, so the database rules
  don't change (`pnpm test:sync-rules`: they can't see a record's kind).
- **Where it shows:** the group's fold leads the wishlist's card, the rows in the wishlist's row form (audit batch 2),
  and **Add a place** is the card's first row, an action. A row opens the place's card in the place sheet: who added it
  and when, the day it's on, its address and hours, Map, Directions (with a location), Add to plan, and Remove for whoever
  may. A typed name's Add to plan opens the add sheet's search with the name in it. A place with a location gets a pin
  (the wishlist's star) and, if it isn't food, a nearby chip at stops within 700 m. The add sheet says "On the
  wishlist" instead of offering a place twice, and doesn't offer a place that's on the trip's own wishlist.
- **Without group sync** the places stay on the phone, as added stops do; a share link carries stops, not wishes.

## Alternatives

| Option                                            | Why not                                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Only planners add to the wishlist                 | The places come from whoever is out walking; the planner would type in what the group sends in a chat        |
| Anyone takes anyone's place off                   | One slip clears someone else's find; the stops' rule (its phone or a planner) is the one the group knows     |
| A wish is an added stop with no day               | A stop needs a day and a time on every phone's plan; a wish is a list, and must not move the day's string    |
| Mix the group's places into the trip's day groups | The trip's wishlist is the planner's, grouped by where it fits; the group's own find is better seen together |
| Require a location (no typed names)               | Without the planner's Google key a place can't be found; a name and a map search are still worth keeping     |

## Consequences

- **Security:** none new. The record is sealed like every other; the database sees a name it can't read and a size.
  Taking a place off is guarded on the page, as stops are, and a planner can block a phone that misuses it.
- **Operational:** one more record kind and one more key on the phone (`gwish`); the Recently removed list now holds
  places too. A phone on an older build ignores `wish:` records (they don't fit its shapes) and keeps working. The
  e2e covers one phone (`group-wish.spec.mjs`) and two (`sync.spec.mjs`); the rules stay as they were.
- **Cost:** a few hundred bytes a place in the planner's database; no Google call of its own (a place found through
  Google was already looked up by the add sheet).

## Read when

You're changing the wishlist, the add sheet, what group sync shares, who may remove what, or Recently removed.

## Amendment 2026-11-28

A place added to the wishlist from a Google result in the add sheet kept no hours: Google's text search asked only for
the id, name, address and location, and the add took hours from what the page itself knew of the place. The search now
also asks for `regularOpeningHours`, keeps them for the page view by Google id (`gHoursMemo`, beside the details'
`placeMemo`), and gives the result its hours at once: Google's seven lines in the page's language and the week they say
(`Opening.weekFromPeriods`, Monday first, each day `24h`, `closed` or up to four ranges). The add sheet then says the
day's hours or "closed that day" before any details are fetched, and Add to wishlist keeps both: the record gains
`week` (`Sync.cleanWish` keeps it only when it is a week) and its hours may hold 320 characters, so the largest record
still fits the database's 4,096. The place's card says the hours on the day it's on (else today on the trip), with
Google's seven lines behind a fold; a nearby chip at a stop leaves out a group place closed that day.

**Cost:** asking a text search for opening hours bills it as Text Search Enterprise (1,000 free a month, then US$35 per
1,000) instead of Pro (5,000 free, US$32), per Google's field tiers as `guides/google-maps.md` lists them. Searches are
typed by hand, a few a day for a group, so a trip stays well inside the free amount.

## Amendment 2026-11-28

Step 2 re-audit and the live check of a Google place:

- **Every trip has a wishlist.** It used to draw only with the planner's `WISH` or once a place was added, and the
  menus read that once, so Add a place was out of reach on a trip without one. The view is always there; its foot note
  says when the planned places were checked, and only when there are planned places.
- **One add.** A place's id and its time are read once (two reads of the clock gave the record an id it didn't carry,
  so it didn't fit and a null went in); nothing goes in when it still doesn't fit. The keyboard's Done adds a typed name.
- **The whole place.** A place from a ＋ keeps the rating the add sheet showed (`rating`, `reviews`, `rsrc`: the page's
  own, or Google's from its details) beside its hours and the week they say, and its card shows it as every place
  card does. Outside the trip, a week of the same hours reads "Daily 8:45–17:10", the week still behind its fold.
- **Who.** The newest place comes first. Without group sync the card says "Added to the wishlist · just now". With it,
  a place that names no phone (nor a version from one) is a planner's to take off, never this phone's by default; The
  group in the sync sheet counts each phone's places beside its stops, and the sheet says places are shared.
- **One row.** The wishlist's places use the place row of Optional's plans and the shop lists (a kind's tile, the name
  in two lines at most, a tag, ›).

**Google's terms:** keeping a Google place's hours and rating on the phones and in the planner's database (sealed) is
the same open risk the data refresh already carries (ADR-20260930-google-keys, `guides/google-maps.md` § Google's
terms): Places content other than ids may not be stored. A private page for the planner's own group is the planner's
call under their own agreement with Google.
