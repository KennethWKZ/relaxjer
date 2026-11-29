---
id: ADR-20261128-map-trip-area
date: 2026-11-28
title: 'The Map Keeps to the Trip: A Day Frames Its Own Stops, a Far Phone Never Pulls the Camera Out, and the Page Always Gets Back to 1×'
domain: engine
status: accepted
decision: 'A day picked frames its own stops; a phone outside the places box plus a margin is far; on the home screen the page itself does not pinch-zoom.'
tags: [design]
---

# The Map Keeps to the Trip: A Day Frames Its Own Stops, a Far Phone Never Pulls the Camera Out, and the Page Always Gets Back to 1×

## Summary

Three things about the map, asked for by Kenneth on 2026-11-28. A day picked on the map frames that day's own stops,
the same on the Google map and the free one, at street zoom at most and clear of the pane and the map's buttons. A
phone far outside the trip's area (still at home, in another country) never pulls the camera out to it: the map stays on
the trip and says how far away the phone is, its locate button says so instead of flying across the world, and near me
counts from where the plan has the group. And the page itself: once it had been pinch-zoomed, the installed page had no
way back, so on the home screen the page no longer pinch-zooms (the phone's text size still scales every word), the map
never hands a pinch to the page, and a page zoomed anyway gets a "Back to normal size" pill and a map that lets go.

## Context

- **The day fit.** Picking a day fitted every pin shown for it: its stops, but also the wishlist places and food spots
  hung on it, and the hotel was left out only on one map. One far wishlist place pulled the camera out to the whole
  city. Google's fit read its zoom cap right after `fitBounds`, before the camera had moved, so a day at one place zoomed
  in to its doorstep. The free map never framed the trip's first area on load; the Google one did.
- **Far away.** "Far" was more than 60 km from every hotel. A road trip's hotels are far apart, and a day out of town can
  be 60 km from all of them; the trip's own places box (`GEO.bbox`) says where the trip is. Far, the locate button still
  flew the camera to the phone, thousands of km away, and near me said "you're not in the city" without saying from
  where it counted.
- **The zoom trap.** The page let a pinch zoom it anywhere (`touch-action: manipulation` on `html`: no double-tap zoom,
  pinch kept for reading; a viewport with no maximum scale). Getting back was the problem. Double-tap zoom is off; an
  app on the home screen has no browser bar and no reload; and what fills the screen takes a pinch for itself: the map
  (MapLibre's canvas, Google's gestures), a sheet's head (`touch-action: none`, it drags the sheet). Once the page was
  zoomed, the full-screen map (a fixed layer over the whole screen) caught every further pinch and zoomed the map, so the
  page stayed zoomed, and its Exit could be out of sight. Reproduced headless in Chromium (a synthesized pinch on a
  390 px touch page): zoomed to 2× on Today, the full-screen map opened, two pinches out left the page at 2×. A pinch
  also reached the page from the map's own controls, its popups, the list pane and its loading line, which sit outside
  the map's canvas. On an iPhone, Safari starts a page zoom from its own `gesturestart`, which `touch-action` on the
  canvas doesn't always stop; that couldn't be reproduced headless (Playwright's WebKit can't pinch).

## Decision

- **A day picked frames that day's own stops** (`dayFitPts`, `mapAim`, `DAY_FIT` in 16-map.js; both maps' `filter`):
  its schedule's places and points less the stops skipped (all of them when every one is), plus the stops this phone
  added; never the hotel, the wishlist or the food around them. Padding `panePad(56)` (the pane's cover and the map's
  buttons), street zoom 15.5 at most; Google caps the zoom once the map is idle (`Fit.boxOf` for its bounds). A kind alone
  fits its pins as before; nothing picked fits the trip's first area (`TRIP.mapViews[0]`, else `GEO.bbox`), on both maps.
- **The trip's area** (core/fit.mjs): `GEO.bbox` grown by a quarter of its diagonal, at least 25 km and at most 80 km
  (`areaMargin`). A point outside it is far (`outsideArea`), measured to the box (`toBox`); without a box the 60 km
  hotel rule stays. `farAway()` (and so the route planner, the late check, the finder) reads it. A far distance is said
  as a straight line deserves (`roundKm`: "about 3,200 km").
- **Far, the map keeps to the trip.** One quiet line over the map's top left, "You're about 3,200 km away · the map
  shows the trip" (`.map-far`), while the phone's position is known and far; the locate button keeps the camera where it
  is and says the same line as a toast; no fit ever includes the phone. **Near me** counts from where the plan has the
  group (`nearAnchor`: during the trip the nearest stop, else the first night's hotel) and says how far away the phone
  is; nothing is ranked by a distance of thousands of km.
- **The page's own zoom.** On the home screen (`display-mode: standalone`, or `navigator.standalone` on an iPhone:
  `html.is-app`) the page doesn't pinch-zoom (`touch-action: pan-x pan-y`); the coupon viewer turns it back on while
  it's open (`html.zoom-ok`) and puts the page back to 1× as it closes. In a browser tab pinch-zoom stays for reading,
  except from the map's box and the full-screen map (`pan-x pan-y`), and Safari's `gesturestart` on the map is the
  map's. A page zoomed anyway (`visualViewport.scale` over 1.05) while the map, a sheet or the coupon viewer is on
  screen gets a pill at the top of the zoomed view, at its usual size and over any sheet (a popover): "Back to normal
  size" sets the viewport's maximum scale to 1 for a moment; where the browser keeps its zoom anyway, the pill says
  "Pinch two fingers together to zoom out". While zoomed, the map lets go of a pinch and a drag (MapLibre's handlers off,
  Google's gestures `none`), so a pinch out on the map zooms the page out.

## Alternatives

| Option                                                          | Why not                                                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Fit a day to every pin shown for it                             | One far wishlist place or food spot pulls the camera out of the day's area                                          |
| Far = 60 km from every hotel (as before)                        | A road trip's hotels are far apart; a day out of town looked "far". The places' box is where the trip is            |
| Fit the phone too when it's far, so the reader sees themselves  | A world map with two dots; the trip is what the map is for. The line says how far, and Directions still work        |
| `maximum-scale=1, user-scalable=no` in the viewport, everywhere | Seniors read the page in a browser tab with pinch-zoom; iOS ignores it in Safari anyway                             |
| No page zoom anywhere, tab included                             | Same reason: pinch is how some read small print in a tab. The trap is the installed app's and the map's             |
| Only the pill                                                   | A browser that keeps its zoom when the maximum scale drops leaves a pill that does nothing: the map must let go too |

## Consequences

- **Security:** none. The position stays on the phone; the far line and near me read it there. No new host.
- **Operational:** no new trip field; `GEO.bbox` already comes with every trip's geo data. The trade-off, stated: on the
  home screen a reader can't pinch the page to read small print; the phone's text size (Settings → Display → Text Size,
  which the page follows through `-apple-system-body` and rem) is the way to enlarge it, and the map and the coupon
  viewer keep their own zoom. In a tab nothing changes for reading. The iPhone behaviour (Safari's own gesture events,
  whether the maximum-scale reset brings an installed page back) is checked on a real phone, not headless.
- **Cost:** a few dozen lines of engine and CSS; no paid API.

## Read when

You're changing how the map frames a day, an area or a place; anything that reads the phone's position against the
trip; the viewport, `touch-action`, or anything that fills the screen and takes a gesture (the map, a sheet, a viewer).

## Amendment 2026-11-28

Re-audit: the locate button's toast said what the far line over the map already said, both read out as status; the
toast is gone where the line shows. A day's frame also leaves room for the part of the map under the bottom bar (a map
taller than the screen above the bar hid its last stops there), whichever of that and the list pane is more.
