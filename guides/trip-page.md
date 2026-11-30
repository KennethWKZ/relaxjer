# Your trip page, part by part

What the group gets: one page for the whole trip, on every phone, working offline. This guide walks through each part
of it, for the planner who'll explain it to the group and for anyone in the group who wants to know what a button does.
The last section says what turns each part on, so a planner (or their agent) knows what to put in the trip.

The examples come from the synthetic demo trip (`pnpm build --trip examples/demo-trip`): five people, a week in Taipei,
two of them seniors.

## Opening it

- **One link, one password.** The planner sends both to the group chat. The password page remembers you for a day,
  so pick one the seniors can type.
- **Add it to the home screen.** The first time a phone opens the page, Install sits in the header with its word; from
  then on it is a row in More's settings (Add to the home screen), and the header keeps the name, Search, the currency
  and the language. Either uses Android's own prompt; on an iPhone it shows the steps (Share → Add to Home Screen) and
  what to know: the home-screen copy keeps its own ticks and settings, location
  should be set to Allow for it, the password is asked again every day, and it can't start offline: open it once
  online, then it keeps working when the signal goes.
- **It works offline.** The plan, the costs and the lists live inside the page. A bar says when you're offline ("plans
  and lists work; the map, Google and live bikes wait; don't reload").
- **It keeps the destination's clock.** "Now", "today" and the running-late check use the trip's time zone, whatever
  the phone says. Now and Next refresh every minute and whenever you come back to the page.
- **New version?** When the planner republishes, a bar offers the update (checked when you come back or get online, at
  most every 10 minutes, never offline). Ticks, added stops, the language, the theme, the currency and the rate you set
  are kept.

## Finding your way

- **The header** stays on screen: the trip's name (in brush lettering; on a phone too narrow for all of it, the trip's
  short name) and dates, Search (its field takes the header's row while you search), the theme button (light, dark, or
  follow the phone, with a toast saying which; the page follows the phone until someone picks, and on a phone the button
  sits in More's settings), the currency
  button, the language button (it names the other
  language, and keeps your place; the browser tab's title switches with it, and in English the brush name is read out
  and shown on hover by the trip's English name), and on the first opening, Install.
- **The currency button**, beside the language button, works the same way: it names the currency the figures would
  switch to (RM while they're in NT$, NT$ while they're in RM). Pressed, every figure in the trip's currency shows in the
  group's home currency: totals, shares, the budget and its chart, day budgets and their chips, optional plans,
  tickets, the airport options, taxi estimates, and the amounts written inside notes. Each keeps its original beside
  it, "≈ RM 710 (NT$5,500)", or on the line under it, and keeps your place; a toast says which currency and the rate.
  Figures in another currency ("USD 680"), times and distances stay as written. The choice stays on this phone (the
  rest of the group chooses for themselves), and copied text keeps the trip's currency. A trip without a home currency
  of its own has no button.
- **The bottom bar** on a phone and a tablet (narrower than 1024 px), the same whether the page is on the home screen
  or in the browser, like an app's: **Today** (its calendar shows today's date) opens Now and Next and the week;
  **Days** opens a list of every day, one line each (its date and weekday, Day number, short name and forecast, today
  flagged and the day you're on lit), with one day open showing its stops one line each and "Open Day N": the day on
  screen, else today (before the trip the first day; after it none). A tap on another day opens it in place; **Map** opens the map; **More** lists everything the trip
  has, each only when the trip has it: **Near me** as tiles that use your location (Food, Toilets, and Refill, Drinks
  and Sit down when the trip has places of that kind; each opens near me on its kind); **Bookings and info**, the same
  tiles as Today's in the same order with tonight's hotel among them (Flights, Airport, Entry, Hotel, Checklist,
  Budget, Tax refund, Insurance), each opening what Today's opens (the very sheet, and Back closes it); **Trip info**,
  the rest of the plan as rows (Optional, the shop lists, Wishlist, Food & drinks, Weather, Priorities, Cash & cards,
  Trip facts, and Today's Backups if we have time); with group sync, **Recently removed or skipped** and how many, into the Group sync sheet; then the
  settings: the theme, the snow's pause (in a look with a sky), which maps app opens, the Group sync
  row, Amounts and rate, Location (while it's off), Install, and the reset. The item for what's on screen is lit, in the day's colour on a day.
- **Lists like a phone's settings.** Days, More, the rail and the Sections menu are all drawn the same way, as an
  iPhone's Settings: rounded cards of full-width rows, one under the other. A row that opens something ends in ›; a
  setting that changes where it is (the theme, which maps app) shows its value and ⌃⌄, and a tap moves it to the next
  one; an action (pause the snow, Location, Install, the reset) has neither. The part you're on is lit in its colour, with a ring
  and heavier words.
- **One part at a time.** Each part opens its own view, from its top: Today, one day, the budget, the airport. The
  phone's Back steps back through the views you opened, each where you left it (a tap on the bar is a step too), and a
  link to a part (`#d3`, `#budget`) opens its view. At the foot of every day, big **Previous day** and **Next day**
  buttons (the first day's goes back to Today); on a phone a sideways swipe across the day does the same.
- **On a computer** (1024 px and wider) a rail on the left takes the bar's place: Today, every day with its date, its
  title, its forecast and Today, then the other sections, each group on a card of its own. The view sits beside it, and
  sheets open as a panel on the right.
- **A day bar** slides in under the header once a day's heading scrolls away: Day N, the date, the title. A day's
  heading shows its date short, after a calendar mark ("3/15 周一" in Chinese).
- **The Sections menu** on a computer (the round button at the foot of the screen, there from the first screen of every
  view; it steps aside over the full-screen map, while Search is open, and where it would cover a day's Next day
  button): on a trip day it opens on Now and Next (before the trip, a countdown), then the Near me tiles, Today, every
  day, the Bookings and info tiles, the rest of the plan (the map among it), then the same settings as More. On a phone and a tablet the bottom bar's Today, Days and
  More hold all of it.
- **Amounts and rate** (in More, or the Sections menu on a computer): the same currency choice as the header button, and the rate (1 RM =
  NT$…), the same value as the budget's rate field. Figures follow a new rate as you type it; a rate that isn't a
  number above 0 is outlined and ignored. Under it, the trip's own rate and its note, and "Use the trip's rate" once
  you've set your own: it forgets yours, so a rate the planner updates later reaches your phone too. Both stay on this
  phone.
- **Jumps open their view first** (a stop on Day 3 opens Day 3, a card in a summary sheet opens that sheet), then
  land instantly (nearby ones scroll) and ring where they landed: from Now and Next, Search, the map's pins, Days and
  More, the Sections menu and every link on the page. A **Back pill** then takes you to where you were reading (on a
  phone it sits just above the bottom bar: a home-screen iPhone app has no Back button of its own), and the phone's own
  Back closes an open sheet, dialog or full-screen map before it steps back a view. Whatever floats at the foot of the
  screen (a message, the Back pill, the full-screen map's controls) sits above the bottom bar; a sheet opens over it.
- **Search** (the magnifier) finds any stop, place, note or list item across the whole plan, closed folds and sheets
  included: one result a thing (a stop, a place, a checklist item, a budget line, else the card or view it's in), today's
  day first. Each result says the thing's name and where it is (Day 2 · its short name, or the view and card), then the
  sentence the words were found in, about 60 letters around them with them marked; none when the words are its name. A
  thing that holds them in more places says "+2 more", and a place listed on several days is one result (the map's list
  of places folds into the stop or the hotel it is). A day found by its title says its number and short name too. Words
  that are only on a button (Show driver, Directions) find nothing. Two lines at most, the whole row one tap. It finds names in the language that isn't on screen (the result shows that name), and a
  Traditional character finds its Simplified form (臺 finds 台). Matches are highlighted on the page, with previous /
  next and a count; Enter jumps to the first.
  The **✕** in the field (there while it holds words) clears them, the count and every highlight, and keeps the field
  ready for a new word. **Done** (or Esc) closes the row and leaves the page plain, no highlight left; the words stay
  in the field, so opening Search again finds them again. A jump opens the match's view (and its sheet, when it's in
  one) and lands it just under the header.
- **Links:** every section, day and card has its own address (`#d3`, `#airport`, `#opt-101`), so a link in the group
  chat opens its view right there. A food, drink, wishlist or optional card opens in a sheet over the page, with "Show in the
  list", whether it's tapped or opened from a shared link.
- **Typing in a sheet** (a stop's name or time, your name, the planner code): the sheet moves up to sit on the phone's
  keyboard, and the field you're typing in stays in view.
- **Copying** falls back to a "long-press to select all" box where the phone blocks the clipboard.

## Today: Now and Next, and the week

The page shows a glance layer and keeps the rest one tap away: what most opens need is open, one line each, and the
rest waits behind a **tile** (a big icon over a short word that opens its sheet) or a **fold** (a big heading with a
count and a chevron that opens in place). Search still finds what's inside either, and opens it.

- **Before the trip:** "N days to go", one line with the flight's date and where it lands, and the Checklist button,
  which counts the to-dos coming due (entry registrations, the week-before weather check).
- **On a trip day:** the day's badge and wish, what's on now and what's next (each a link to its stop), "Go to the next
  stop" with Google directions, "Open today", and "Check progress from my location". While a day's split is on, an
  "Apart" row says who went where and when the group meets again, linking to the split.
- **After the trip:** "Trip done. Welcome home."
- **Tonight's hotel** (the first night's before the trip): its name, its dates and nights, and its actions as
  icons (their names show on a wider screen, and on hover): Map, Directions, Show driver, Call (when
  the trip has its number) and, with the destination's own language, Copy name. Its address in both languages, its note and any old-name warning fold under "Address and notes".
- **Each day** (a trip can run past a week): one row per day, the same as in Days, the rail and the map's list; today
  says "Today" where its weekday goes and is ringed in its colour, and the days gone by are quieter. On a desktop the
  rail lists the days, so this list steps aside there. Each row: its lantern (in a destination's own
  look, the day's activity mark on its colour instead; see below), its date, a small red diamond beside it when the day
  holds a fixed time (a flight, a booked entry), its short name ("Old town walk"; a day without one shows its first
  place and how many, "Maokong Gondola +1 more"), and on the right the forecast's icon and high while the day is inside
  the forecast, nothing after. One line each: a long name ends in "…", never the forecast. The full route is on the day.
  The sky's band on Today says the trip and its dates; the Now card says which day it is. On a day, the band's "Wear"
  line opens the day's wear card, which then takes no tile of its own. A row of labelled buttons (the hotel's, an opened
  stop's) never leaves one alone on its last row.
- **Bookings and info:** tiles for the flights (a sheet with both) and, going to their own views, the airport, entry,
  the checklist and the budget; and **Insurance** when the trip has a policy (More has the same tiles). Each policy is
  one line (who runs it, the plan, the dates, who it covers) and its first number to call: who answers, then a big
  Call button and WhatsApp where there is one, in sight as the sheet opens (the buttons don't print the number; a
  long-press on one shows it, and a screen reader reads it); what it covers, the other numbers and its app fold under it,
  and what to keep for a claim is a fold of events (a flight delay, luggage, a doctor), one line each, its list on a
  tap. The page never holds anyone's ID number, address or birth date.
- **Trip facts** (a fold): the dates, the group and the planner's other facts.
- **Backups if we have time** (a fold): the rain or tired-day options and optional sights, as chips.
- **Location:** where the page could use it, a card asks: the first time in full (what it does, that the position
  stays on the phone, Turn on location), from then on one row (Late alerts, Turn on, ✕). ✕ puts it away for good on
  that phone; Location stays in More's settings while it's off.

## Each day

- **The day's mark:** a small icon and its name beside the date for what the group does that day (snowboarding, a hot
  spring, the zoo, a city day, the seaside, a flight…), when the planner gives the day one.
- **The heading:** the date big, with Day N beside it (and Today), the day's brushed wish (and its gloss in English),
  the title, and one line of icon facts: the time on the way, what the day costs each person (one number, "about",
  in the currency the phone shows, marked as an estimate where the plan says so; the range and the group's figure are
  in the Spend tile; on a day with rows for part of the group, a share for each part: "4 skiing ≈ ¥8.5–11.4k each ·
  2 at the onsen ≈ ¥4.9–6.2k each"), the forecast (with the day's snow from 1 cm and its wind from 8 m/s, and when
  it was checked: "checked 05:30" on the day, then "checked yesterday" or the date, so a page that stopped updating
  says so), whether
  there's a rain plan, and **Full forecast**, the day's own forecast page, where the planner has one. Under a sky
  (below) the forecast and what to wear move into the sky's weather line. On today, official weather warnings in
  force sit right under the forecast (below, "Notices and warnings").
- **⋯ beside the title:** **Copy for chat** puts the day as text (times, notes, each person's budget, the rain plan,
  the link) on the clipboard; **Copy link** copies the day's address; **See it on the map** opens the map full screen
  on that day. A day's Spend card shows each row's kind as a small icon where its tag names one (the ride it names:
  a train, a bus, a taxi; a meal, a ticket, a car). A row for part of the group ("Ski lesson (four of us)") is shared by
  those it's for, and the day's total, its card, its tile and Copy for chat then give one share per part: the rows
  everyone shares split by the whole group, plus that part's own rows split by its people ("the other 2" for anyone in
  no part); figures of 10,000 and up in thousands (¥8.5–11.4k). A part is named by the row's part word, else by its
  label. A row's "for 2 hours" or "12-seater" isn't part of the group.
- **The tiles** under the heading, one for each of the day's parts: **Route** (the day's focus, one line of the day's
  places in order with the way between each and its minutes, a **Whole route** button for the directions of all of it,
  and the day on the map; a leg Google can't time, a train in Japan, shows the minutes the planner gave it), then each
  card, the tickets, where to eat and the wishlist. Each tile is a big icon over a short word (the card's `tile`, its
  heading when that's short, else the word for its kind), with a count when it holds a list. Tapping it opens the card
  in a sheet that scrolls on its own and says its name once, in its head; a line over the card only where it adds
  something (the option the group chose, how many ticks are done); ✕, a swipe down on its handle or the phone's Back
  closes it. Past eight tiles, the eighth is **More**, a list of every part with its line (worked out from the card:
  how many options, a table's rows and the range of its price column, the day's total, or the planner's own words).
- **The timeline:** each stop one line: its start time, its kind on the string (a meal, a ride, a walk, a sight, the
  hotel, a flight, shopping: read from the stop, or the planner's `icon`) and its name. A **fixed time** (a flight, a
  show, a booked table) keeps its red 定 seal and its whole time on a second line. A note the group must act on (wear a
  hat, book ahead: the stop's `todo`) stays as a short second line; a notice about its place that day is a small mark at the end of the stop's row
  (below). Tap a stop to open it: its whole time, its note and
  longer note, its Map, **Next stop** (directions from this stop to the next one it goes to, by that leg's walk, drive
  or ride; the last stop of the day has plain Directions) and Show driver (the next stop, so a taxi takes you there) as
  icons, **Nearby and more** for its sheet (the local
  words, a photo where there is one, the shop box, the food, drinks, rest spots and toilets near it, and the place's
  website and Google details; never Map, Directions or Show driver again), and **Skip**
  (below). Search finds what's inside a stop and opens it. On the stop under way and the next one, **Show driver**
  stays under the row, so it's one tap in a taxi. On a trip day the stops on now and next are tagged, past ones dim, and two or more done stops
  fold into "N done" (Hide done folds them again). A free day can number its steps instead of giving times.
- **The cards**, as the plan needs them: option A, B or more to decide on the day (each with its cost, when
  to pick it, and its own map or website link, such as a hotel or a van to book; an option that goes somewhere can
  show its own route line, like Today's route, with each leg's minutes), and any card's website links under it, go / wait / stop rules for a weather-dependent plan (one row each, its mark and its tone), a route of
  stations in their line colours, tables and lists, the day's budget with each person's share, what to wear, the rain
  plan, ticks for the day, and two-column lists.
- **Tickets and how to book** (a tile, like the cards): folded cards with the steps, the price, the hours and the official link, marked when
  some details are unconfirmed.
- **Where to eat** (a tile): researched places for the day's meals (the dish, closed dates, the rating, a notice that
  day), each opening its card, and **Also nearby:** wishlist places that fit the day, must-dos first.
- **Photos** with their caption and credit.

## The destination's own look

Some destinations dress the page in a look of their own, so it feels like the place. Everything works and reads the
same; only the colours and the drawings change. Without one, the page is the sky lanterns shown in the demo.

- **Snow Light Path** (Sapporo and Otaru): snow-white pages that turn into a navy snowy night in dark mode, made like
  a sticker book. Each day is a round frosted snow card with a drift along its foot, in one of seven candy colours
  (soda blue, strawberry, melon, grape, cocoa, lagoon, matcha) that also tint its chips and its row in the week. The
  day's activity mark, the day's number on the Now card and the Today flag are die-cut stickers (a white edge, a soft
  shadow, a little tilt); a penguin sticker sits on the Now card's corner, a sticker (snow bunny, mitten, heart or
  penguin) stands in each day's drift, and each day's picture is taped in with washi tape in the day's colour. None of
  them covers a word or a button. The timeline is a footpath in the snow with a small candle at each stop; a fixed time
  is an ice crystal. The stop the group is on now has its candle lit (it flickers gently, unless the phone asks for
  less motion). The first time a phone opens the trip, a little snow falls once over the countdown.
- **The sky** (Snow Light Path): every view opens under a band of sky with its title; on a day, the band holds the
  date, the wish and the weather line (the forecast in words, the low and high, the chance of snow or rain, and what to
  wear). The planner picks one of three skies for the trip:
  - **Live weather** (the look's own): snow falls by itself, heavier, bigger and faster on a snowy day and none on a
    clear one, and the sky turns to the day's colour as you go from day to day. A day without a forecast gets light
    snow.
  - **Snow globe:** the snow rests at the foot of the band until you press **Shake** (or swipe sideways on the sky),
    then swirls and settles in about five seconds. Nothing reads the phone's motion.
  - **Snow piles:** snow builds up at the band's foot (on a computer, on the snowy ground and the cards).

  **Pause the snow** stops it, and the phone remembers it: on a phone and a tablet it's in More's settings, two taps
  from anywhere; on a computer it's the pause button in the header. When the phone asks for less motion the sky holds
  still and the pause goes; while the page is hidden nothing moves. On a phone the sky fills the header and
  the band, behind the words; on a computer it's behind the whole page, the snow falling in the margins. With the sky
  off, the page keeps the still backdrop below.

- **The sky behind the page** (with the sky off): in Snow Light Path, scrolling down the trip is a night passing behind the cards: dusk at
  the top, a starry night with a faint aurora, falling snow, then dawn.
  At the very end the sun comes up over snowy hills. It moves only as you scroll, never by itself, stays pale by day
  and dark at night so every word stays as readable as on plain paper, and is a calm, still night when the phone asks
  for less motion.
- **Pictures of the day:** in a look that has them (Snow Light Path does), each day card opens with a drawing of its
  activity (`DAYS[i].motif`: snowboarding, the onsen, the penguins, a road trip…), and the overview opens with a snowy
  scene above Now and Next. A day with no mark, or a mark the look hasn't drawn, has no picture. On a phone the scene
  is a strip, and on a trip day a slim ribbon, so Now and Next and their buttons fit the first screen; under a sky the
  band takes its place on a phone.
- **The pictures move, each its own way:** while a picture is on screen, steam rolls off the onsen as rings spread on
  its water, steam curls off the noodles, the van on a road-trip day drives past the snow poles, the penguins waddle,
  the rider and the skier lean through their turn, the wave throws its spray, the train glides in, waits and pulls away,
  the plane flies on past the clouds, someone strolls off down the canal path in the town, the shopper hops at the
  window, and in snow country the lone spruce sways as snow blows off it in a heavy, windy snowfall. It all stays
  inside the picture, never behind the words, stops once the picture is scrolled away, and holds still when the phone
  asks for less motion.
- **Its own icon:** the browser tab, the bar's colour and the home-screen icon (a candle in the snow under a night sky)
  follow the look, unless the trip has its own `img/icon/`. When most of the days carry an activity the look can draw
  (Snow Light Path draws a snowboarder carving through powder), it takes the middle and the candle stands small beside it.

## Notices and warnings

A trip on the autopilot ([the guide](autopilot.md)) updates itself while the group travels. What it learned shows where
the group already looks, and nowhere else; with nothing to say, nothing is drawn. With group sync (below) it arrives
live: a fresher forecast, a warning or a notice shows within seconds of the autopilot's run, without an update to the
page, and a short message pops up only for a new official warning, a stop of today's that's closed, or rain or snow
newly on today's forecast. Offline, the page shows what it last had, its weather line saying when it was checked.

- **A notice about a place:** a small round mark at the end of the row of the first stop at that place that day: a red alert
  for closed, a clock for that day's hours, an info mark for anything else ("Cash only: the card reader is down"), with
  "+1" when there are more. Open the stop for the whole
  notice: whose word it is, the day it was read, and **Source**, the page it came from. A notice about a place to eat
  is a line under its meal's choices (and in the opened meal stop), and its card lists every notice on it with its
  date.
- **On Today's Now/Next card and in the Days list:** a notice about the stop now or next is also a tinted line under
  its row on the Now/Next card, led by what kind it is (**Closed**, **Hours changed** or **Notice**), so a stopped ropeway
  or an early close is seen before anyone sets off. The Days list shows the same line under the stop, so a notice on any
  day reads without opening that day. Tap either to read the whole notice in a sheet over the page, and **Open this stop**
  there to go to the stop. A notice that arrives live while the page is open gives one short highlight on the Now/Next
  card, never a repeating flash.
- **The dot on 今天:** while today has a notice about one of today's stops that you haven't read yet, the 今天 tab in the
  bottom bar shows a small red dot (on a computer, on Today at the top of the list on the left). Open that stop, or the notice's sheet, and the dot goes. It's per phone: someone
  else reading it doesn't clear yours.
- **Unconfirmed:** a report the place itself hasn't made (posts online, a review) is a grey mark in a dashed ring, and its card says
  "Not confirmed by the place" and has a dashed edge. Only the place, its official account or the tourist board can close it or change
  its hours on the page.
- **Hours that day:** "That day 10:00–16:00" on the stop's line, and on a place to eat's card under its usual hours,
  with its date.
- **Closed that day:** the stop says **Closed today** with its reason and **Skip** beside it; a closed place to eat
  leaves that day's choices, and a line under the meal says it's closed and why.
- **Official weather warnings** (today only): a banner under the day's forecast, the strongest warning first, who
  issued it (Japan's: 气象厅 / JMA) and when it was checked. An advisory is amber, a warning red, an emergency a solid
  red bar. Tap it for each warning with its Japanese name and the issuer's own page. A warning shows only on today and
  only from a check under a day old, so an old one never stays up; one lifted since stays until the page next updates.
- **Pages to open yourself:** **Full forecast** on the day's weather (the hourly page for that day's area), **Weather
  here** among a stop's buttons for a place with its own page (a ski hill's summit), and **Road conditions** with a
  day's drive (in its route and its stops on the way). They open in the browser when there's a network.
- **Where the forecast comes from:** the Weather view names it (tenki.jp, and Open-Meteo for any day tenki.jp doesn't
  cover) and when it was checked.

## Fixed times and running late

- **Skip a stop.** Plans change: a place is closed, it rains, everyone's tired. Open any planned stop and tap **Skip**
  (跳过). A booked one (a fixed time) asks once more: "This one is booked. Skip it anyway?". The stop leaves the day's
  string and folds, with the day's other skips, into one line at its foot, **"2 skipped"**; open it to see each one
  struck through and **Put back** (放回来). The toast has **Undo** for 8 seconds. A skipped stop is out of Now and Next,
  the running-late check and the day's route (the way round it shows no minutes until the next data refresh); its pin
  stays on the map, quieter, and search still finds it, marked skipped. The day's cost line stays as it was: a stop
  carries no cost of its own. Flights and the hotel can't be skipped: nothing tied to a flight (landing, the airport
  train, leaving for the airport, check-in), nothing at the airport or at one of the trip's hotels, and no stop the
  planner marked as a flight or a bed. Anyone can skip and put back, not only a planner.
- **Move the next stops earlier?** Right after a skip, the stop stays greyed where it was and the page asks "Move the
  next stops 90 min earlier?", with what that means. Tap it and the next stops move up to the next fixed time, which
  never moves; No thanks leaves the times as they are. The day's banner then says "Moved 90 min earlier", with Back to
  the planned times. Putting the stop back moves those stops back too.
- **Closed that day.** When the data refresh knows a stop's place is shut on its day, the stop says **Closed today**
  (or **Closed that day** before the trip) under its name, with **Skip this stop** right there.
- **Push the rest of the day back.** "Running late? Push the rest back" opens a sheet: from which stop, and by how
  long (15–90 minutes). Flexible stops move; fixed ones hold, and the push stops at the next fixed time. A banner then
  says what moved ("+30 min from … until …", or "to the end of the day", each moved stop showing "was HH:MM"), warns if
  a stop now runs into a fixed time ("shorten or skip", with Skip beside it), and offers Adjust or Back to the planned
  times. On a day that splits, the fork and the rejoin move with the stops; the times inside each plan (pick-up,
  return by) stay as planned. Nothing after "leave for the airport" can be pushed. With group sync, a push reaches
  every phone.
- **The running-late check.** With the phone's location, the page sees when you're 15 minutes or more behind the plan
  near a stop and offers "Push back N min" or No thanks (after No thanks it asks again only when you fall 20 minutes
  further behind). It never moves anything by itself. If a fixed time is about to
  be missed, it says "Hurry for 19:10 …" and suggests a taxi now, with directions.
- **A flight delay.** On the landing day and the going-home day, "Flight delayed? Change the time" takes the new time:
  the flight-tied times and the airport evening are recalculated, and "Back to HH:MM" (the booked time) undoes it. On
  the leaving day a **Leave by** tile opens the times worked back from the flight (its line in More says when to leave
  the hotel); if the plan's own leaving time is later than the flight allows, the day itself says so, with a way to the times. A landing at 21:00 or
  later points to the airport's late-arrival rule.

- **Opening sentences said once.** A view's or a sheet's sentence about what it is (the airport, Food & drinks, the
  drinks, sit-down and refill lists, near me's privacy line, the push-back rule, Optional's and the wishlist's notes)
  shows in full the first time this phone has it on screen; after that it's one line ending in "…" that opens in
  place. The map's "Tap a pin to see details" goes once seen. The day a list is for stays in sight. A list of
  suggested places says so before the list ("Suggestions below…"), not under it. Outfit cards end in › (they open
  their day); the budget's notes say the shared pot once.

## Your own stops

- **Add a stop** from the day's "Add a stop" button at the foot of its schedule, or from **Add after** inside an opened
  stop (or in the links of a stop you added): it lands right after that stop, at a time that fits. There's no Add after
  where nothing can go (the closing "back to the hotel" row, the flight home, or a stop the next one starts with), and
  none on a day that holds only the early flight home.
- **Find it:** search the page's places, all or one of six categories, sorted nearest to the stop before or top
  rated; the first 25 show. A place closed that day is flagged and listed last, and shops with a tax refund are tagged. The keyboard's
  Search key puts the keyboard away and leaves the list. With Google, search Google for more. A ＋ on any food, drink, wishlist, map or idea card adds that place too.
- **A look first:** tapping a place in the list (its name or its ＋) opens it over the list: our photo, its kind and
  rating, its hours on the day picked (or "closed" that day), the address, and with Google its rating, reviews and
  photos, then the day, the time, getting there and Add, which stays at the foot of the sheet. "Back to the list" (or
  the phone's Back) returns to the list as it was: the search, the category and where it was scrolled.
- **The time:** a suggestion to start from (the next full hour today, an hour into the free time, noon, or the gap
  after the stop you tapped Add after on), in 15-minute steps.
- **Getting there:** the sheet works out the trip from the stop before (or from where you are, for the next few hours
  today): the distance, and minutes walking (at the group's pace: 40 % longer than Google for seniors, unless the trip sets its own), by taxi (hailing one included, the same
  minutes the added stop shows later) and by metro. A time too early to get there says so and offers "Use HH:MM",
  only while that time still fits before the next stop and, on the leaving day, before the group must leave; the
  suggested time moves to it by itself the same way. A time already past today says so. It also says when to leave
  for the next timed stop, or warns that it can't be made.
- **It checks the rest:** the going-home deadline on the leaving day ("leave here by HH:MM, bags at …", shown even next
  to a fixed-time note), a clash with a fixed time, and, on
  a day that already has four added stops, a word before one more.
- **On the day:** an added stop is one line, as a planned stop is: its time, a dashed knot, "Added" (or "Added by …"
  with group sync) and its name. A warning (too close to a fixed time, too late on the leaving day) stays in sight
  under it. Its name keeps to two lines, like a planned stop's. Tap it to open it in place: its address, its hours that
  day when the page knows them (a place added from the page's own lists, a drink stand or a meal, keeps its hours and
  address, on every phone), the distance and
  walk or taxi time from the stop before, Map, Directions, Add after, Change time and Remove, and the drinks, rest
  spots, toilets and refill points near it. It appears on the map too, with Change on its card.
- **Undo.** Removing a stop asks first, then shows Undo on the toast for 8 seconds.
- **Share without sync.** In a day's ⋯ sheet, under "My changes", "Share my added stops" makes a link ("Share my
  changes" once you've skipped a stop: the skips go in the link too); opening it on another phone offers "N shared stops
  → Add to my plan", skipping ones it already has. With group sync it isn't there: every phone already has them.
- **Back to the original plan** (the same ⋯ sheet, in red, and at the end of the settings) clears added stops, skipped
  stops, flight changes and push-backs (ticks stay), after asking, with Undo. With group sync that row clears only the
  stops this phone added; putting everyone's plan back is a planner's, in the Group sync sheet. Both rows show only once
  this phone has changed something; nothing about them sits under the day's stops.

## A day that splits

When part of the group goes its own way for an afternoon (a bike ride, a visit), the day forks at a dashed knot on its
string, saying what they do and who goes. Folded under it, "Plans and rules": the go / wait / skip rows, a switch
between the plans (short or long; a plan's words in brackets on a smaller second line), each plan's rows stacked
label over words on a phone, and each plan's distance, ride and stop minutes, where to pick up and return the
bike (with live bikes and free docks when it opens, and "full? return at …"), the time back, the fee and the turn-back
time. A route opens the map full screen, drawn dashed in the day's colour, and Directions opens bike directions. The
stop where they come back says "Rejoining here: who (which plan)". Each phone remembers which plan it shows. The split
itself is the planner's: it's in the trip's data, and nobody makes one on the page.

## Optional plans, shop lists and the wishlist

- **Optional plans** are sights and ideas that never go on the schedule. In the Optional view they're one fold, a plan
  a line (its picture, its name, each person's share of its cost, ›); a tap opens its card over the page: when it's
  worth going, what to know, the cost once (with each person's share), the address, hours, nearest station, links and
  any ticket. A food list follows the fold. Where one suits a stop, the opened stop has a "Nearby options" row: how many ("2 nearby
  options", 附近可选 2) with a chevron, open with the stop, and a tap folds it; each chip, with the distance, opens its
  card over the day. The row stays as you left it until the page is opened again.
  A plan is left out on a day its place is closed.
- **Shop lists** (tea, pharmacies, gear…): each list is its own fold in Optional, with how many shops: a shop a line
  (its name and the day it fits), a tap opening its card (area, when to go, hours and phone where the trip has them),
  and the list's "before going in, check" ticks inside the same fold; the planner's notes on the list are one quiet
  line at its foot. Each list also has a group in the free-time ideas and its pins on the map.
- **The wishlist:** the group's would-love-to places, grouped by the day they fit (each day's group is its row as in
  Days: the day's mark, its date and Day number, its short name), near the hotel any evening, needing their own trip,
  or other, every group shut until tapped. Inside, a place is one line (its kind, a Must badge, its name, "Closed?"
  when Google says so); a tap opens its card over the page: what to order and the price, the rating and its source,
  the days it fits, branches, nearest station, hours ("Google differs: trust Google"), whether it has a toilet, and
  Add.
- **The group's own wishlist** (大家加的 / Added by the group): anyone adds a place, from the same ＋ that adds a stop
  (Add to wishlist in the add sheet, from a Google result, a map card, a food card or a free-time idea) or by typing its
  name under **Add a place** at the top of the wishlist. It's the wishlist's first group, a place a line with who added
  it and the day it's on once it became a stop, the newest first, in the same row as Optional's plans and the shop
  lists. Every trip has a wishlist, so the group can start one the planner didn't write; the keyboard's Done adds a
  typed name. Its card has who added it and when ("Added to the wishlist · just now" without group sync), the rating
  the add sheet showed, its address and hours (a place found through the page or Google keeps them: the hours on the
  day it's on, or today, with "closed that day" when it is; outside the trip "Daily 8:45–17:10" when every day is the
  same; Google's whole week behind a fold; it gets a pin on the map and a nearby chip at stops within 700 m, left out
  on a day it's closed; a typed name is a name only, and Map searches for it), Map, Directions, **Add to plan** (the add sheet, to pick the day) and
  Remove with an Undo. With group sync it's on every phone, and only the phone that added it, or a planner, removes
  it; without group sync it stays on your phone. Places reported closed or moved are flagged and left out of suggestions; a paused one is flagged. Under
  each stop,
  "Nearby" chips name wishlist shops and sights within 700 m, and wishlist food within 1.2 km at meal stops.
- **The free-time day** lists ideas (the wishlist, optional sights, each shop list) with ＋, and notes which days suit
  carrying shopping bags.
- **The shop box** under the free-shopping stop lists the trip's first four supermarkets and pharmacies (in the
  order the planner gave them), with the free-time day's hours, the distance from the hotel and the tax-refund tag,
  and folds out the tourist tax-refund rules.

## Near each stop, and near me

- **Under every stop:** meal chips at meal stops (sorted by rating, Tabelog's lower scale counted against Google's,
  "N closed today", "near the hotel"), and pills for drinks, rest spots (seats and air-conditioning), toilets and water refill, each opening a list sorted by distance with
  that day's hours, the walk, the rating and a tip. Each pill shows when its own data is there: a trip with toilets and no
  drinks still shows its toilets.
- **Refill (装水):** free places to fill a bottle within 600 m, the nearest three: a tap, a shop that fills one, or a
  public indoor place, with the walk, that day's hours and whether it's open when the group is there (now, on today's
  stops), what water it gives and how to ask, and whose data it is. The pill shows the nearest one's distance. In a cold
  place's winter, outdoor taps are turned off: on those days they're left out and counted ("3 closed for winter"), and
  shops and indoor taps stay. Refill is also a kind on the map, and a tab near me.
- **How to order a drink:** sugar, ice, toppings and price, where the destination has a drink culture (Taiwan's).
- **Toilets:** the place's own (and whether it's accessible), public toilets by distance, shops that let you ask (buy
  something first), and station toilets, with the metro's tip where it has one (Taipei's free pass inside the gates).
  Cards say "has a toilet" or the nearest public one.
- **Food & drinks:** the near-me kinds as tiles (Food, Toilets, and Refill, Drinks and Sit down when the trip has
  them, as in More), and breakfast and late-night food near the hotel. **Near me** shows the same kinds as tiles at its
  top, the one open lit; under Food, the meals as choices that wrap (All, breakfast, lunch, dinner, late-night, snacks),
  picked by the clock. It lists a place a line (its name, how far and the walk), nearest first, only what's within
  2.5 km: with none, it says "None within 2.5 km" rather than list far places as if they were near. It hides what's
  closed today (with a count). A place with a card opens it; a toilet or a tap opens the way there. Without location it
  starts from the plan's current stop or the hotel, and "Start from somewhere else" lets you choose. Far from the trip
  (still at home), it starts from there too, and says so in one line ("From the hotel · you're about 3,200 km away"),
  so nothing is ranked by a distance of thousands of km. The add sheet's categories wrap onto a second row.
- **All (全部):** the first of Food's meals lists every place to eat or drink at once (each meal's food and wishlist food,
  the drinks and rest spots), nearest first, with the wishlist's tag; what's shut right now by its hours is left out and
  counted ("4 closed now"), and a place whose hours can't be read stays in. Once you pick All, this phone opens on it
  next time; pick a meal and it goes back to the meal for the hour.
- **A wishlist chip past a short walk** (more than 1.2 km from a meal stop) says how to get there instead of only how
  far: "MRT · ≈ 20 min" from the stop's station to the place's (the walks in and out at the group's pace and a ride
  between, an estimate), "Drive · ≈ 25 min" on a day that goes by car, or "Far · 5.0 km" where neither end has a
  station. A tap opens its card, which names the station. Under 1.2 km it keeps its distance.

## The map

- **Google Maps** when the planner built with their own key (light and dark, Street View, a locate button), with live
  ratings, reviews, hours (today highlighted), photos and Google search. Otherwise a free MapLibre map on OpenFreeMap,
  falling back to OpenStreetMap's own tiles if that fails ([which to choose](google-maps.md)). It follows the theme.
- **Map first:** the map fills the screen under the search and one Filters button, and searching never pushes it
  away. On a phone the results lie in a sheet over the map's foot: drag its top, or use its arrow buttons, to see more
  of the list (it stops at a peek, half and almost the whole map), and ✕ closes it. On a wider screen (a computer, a
  tablet, or the map in full screen there) they sit in a panel down the map's left, with the map open beside it.
- **Filters:** one button names what the map shows (all days or one, it opens on today; then the kind, when one is
  picked, as "Day 3 · Food" without the date so it fits a phone) and opens a sheet with every day, every kind and an area button for each part of the trip; a tap applies it
  and closes the sheet. With one day picked, the map frames that day's own stops (not the hotel, nor the wishlist and
  food around them), as close as street level and clear of the list and the map's buttons, the same on Google's map and
  the free one; All days frames the trip's area. Its pins stand out and the other days' stay on the map, quieter. The kinds
  are sights, food, wishlist, drinks, rest spots, toilets, refill (a blue drop; outdoor taps shut for the winter aren't
  drawn), metro, bike share and bus. The sheet ends with what the pins
  mean: shape is the type and colour is the day.
- **Search and list:** search the map, or list what's on it with a count, by type or nearest first. A search also
  finds the shop box's supermarkets and pharmacies, which have no pin of their own, and works before the map has
  loaded (or when it can't load: the list still works). The keyboard's Search key puts the keyboard away and leaves
  the results in sight; a short list opens tall enough to show all of it, so "Nothing found" shows its "Search Google"
  row whole. With Google,
  "Search Google" finds places the page doesn't have, near where you are (or the hotel), in the trip's country and the
  page's language; those results stay put while your location updates, and "Back to page results" returns to the
  page's own. A toilet, station or bike-share dock tapped in the list shows on the map with its popup, the list lowered
  out of its way.
- **Place finder:** tap a sight, shop, food, drink or wishlist place in the results (or a Google result) and it shows
  in place of the list, its pin marked on the map in the part the list leaves open (or a marker of its own), bigger,
  ringed, with its name beside it and one halo as it lands. The map frames it with where you are, so the two show
  together; without your location (or before you reach the trip's area) with where the plan has the group: the stop
  under way on a trip day, else the hotel. No line is drawn to it and the map gives no distance, since a straight line
  isn't the way you walk: **Directions**, right under the place's name, opens the real route in your maps app. On a
  page built with a Google key, a line under the links says how far it is by road, from you (or the plan's stop, or the
  hotel), as Google measures it: "From the hotel: 800 m · ~14 min walk", the walk at the group's pace, or the minutes
  by car past a 20-minute walk. Then the day it fits best (the day whose stop is nearest, preferring one with free
  time after that stop; never a day it's closed, a day that already has it, or a day that's over), how far that stop
  is and the walk or taxi there (walking at the group's pace), and a warning when it's far from every day. Below, the other days'
  nearest stops, each one tap from adding. "Add to Day N" opens the add sheet on that day, right after that stop.
  Details opens the page's own card for the place (a meal, a wishlist place, a drink, a shop on a list, an optional
  plan), or with a Google key Google's hours, photos and reviews; a place with neither has no Details, and the pane
  shows its address. "Back to results" (or the phone's Back) returns to the list where it was.
  The days' distances are in a straight line and their times are estimates. Only the line by road asks Google, once
  for each place you open ([Google Maps: what it costs](google-maps.md#what-it-costs)).
- **Place details:** our photo, its kind, the rating the trip has (and where it's from), today's hours on a trip day,
  the address, Map, Directions and Add. With Google, "Info · hours, photos, reviews" (资料; on a phone just "Info") on every stop, Optional card, map card and
  place on a day's cards shows Google's live rating, reviews, opening hours (today highlighted) and photos: in the card
  itself, or for a stop in its details over the day. A place with no Google id is found by its name near its pin.
  Google is asked only on a tap, once per place per page view.
- **Pins:** a tapped pin stands out, ringed, the way a searched place does; with your location on, the map also frames
  it with you (no line is drawn to it). A popup with the name, its days, the address, the
  nearest station and how to get there from you, then the full card under the map. Metro stations show their lines and the time to the trip's places; bike-share docks their
  live counts.
- **Full screen**, with one-finger drag and Exit (Back closes it too); search, the filters and the list work there the
  same way. Your live location shows as a dot with an
  accuracy circle and a heading arrow when you move.
- **Far from the trip** (still at home, say: outside the box around the trip's places and a margin of 25–80 km), the
  map stays on the trip and says so in one quiet line over it, "You're about 3,200 km away · the map shows the trip";
  the locate button makes that line flash instead of flying across the world, and near me counts from where the plan
  has the group. Once you're there, it uses where you are. A day picked is framed in the part of the map you can see,
  clear of the bottom bar.
- **Pinching** on the map zooms the map, never the page. On the home screen the page itself doesn't pinch-zoom (the
  map and the coupon viewer keep their own zoom, and the phone's text size makes every word bigger); in a browser it
  still does, for reading. A page zoomed in anyway shows **Back to normal size** at the top over the map, a sheet or the
  coupon viewer (where the phone keeps its zoom, it says to pinch two fingers together), and the map lets go of two
  fingers so a pinch out zooms the page back.
- **All places as a list** (a fold with how many), by day, each tapping to its pin: every day one line with its
  count, the same day open as in Days.
- **If it can't load** (offline, an ad blocker, an old phone), it says why, offers Try again and the hotel in Google
  Maps, and retries when you're back online. It starts loading just before you scroll to it.
- **My Maps** (a row in More's settings, "All pins in the Google Maps app"): a six-step guide and a Download KML
  button put the trip's places into Google My Maps.

## Getting around

- **The offline transit planner:** from a card or a pin, "How to get there from me (est.)" gives the walk, the metro
  line (towards which end, how many stops), any change and the last walk, with no network and no routing service.
  It suggests walking when that's quicker, and a taxi first for long legs.
- **Taxi fares** per car from the city's meter ("about NT$a–b per car; 5 people = 2 cars"), with the night surcharge.
- **The nearest station** to each place, with the walk.
- **Bike share:** live bikes and free docks on each dock, where the city publishes them (Taipei's YouBike).
- **Show the driver:** a full-screen card with the place's local name, Google's name, the local address, the English
  one, the phone, "please take us here" (in the local language where the country pack has one, Chinese otherwise), Copy address and Google
  Maps. On a trip day it's one tap from the current and the next stop in the plan; every place also has it in its
  place sheet.
- **Stops on the way (沿途休息):** a drive of 90 minutes or more folds its rest stops under the row the group drives in
  ("5 stops on the way · 2 open 24 h"), shut until tapped: each service area, parking area, roadside station or petrol
  station in order along the way, as a compact row (its name on one line, then its kind, minutes and km in, then
  whether it's open 24 hours or its hours that day); a tap on the row opens Directions there. In winter it says which are open 24 h. They're for reference, "in case we need one": nothing is
  planned around them and no time moves. On the day, while the drive is under way, the one ahead by the clock (not
  your location) is marked **Next**.
- **Directions** links open the phone's maps app in the right mode (walk, transit, drive, bike).
- **Google Maps or Apple Maps:** "Open maps in" in More (the Sections menu on a computer) switches every Map and Directions link on this
  phone to Apple Maps (at the place's pin, with transit, drive or walk), and back. The whole-day route stays on Google
  Maps and says so: an Apple Maps link can't carry the stops in between.
- **The local words, one tap to copy:** where the group doesn't read the local language (Japanese in Japan), every
  stop, place, restaurant and wishlist entry also shows its name in that language, with its romanization, under the Chinese or English one. Tap
  it to copy the local words, then paste them into a map search, a taxi app or a translator, or hold the phone next to
  a sign to check it's the same place. "Copy for chat" adds them to each stop too, and the driver card shows them in
  the local script. In the lists, where only a name fits (a meal's options, the day's food list, the wishlist), the
  local name follows the Chinese or English one in brackets, unless the name already carries it.

## Money

- **Every group cost also shows each person's share** ("≈ NT$x each", bold figures too, and never twice when the text
  already says it). Totals, each person's shares, the day's spend, the group pot, the shared cash and the airport
  options also show in the home currency, at a rate you can change on the page (in the budget or in More;
  it's remembered, and every figure follows it). The currency button turns that around: the home currency first, the
  trip's original beside or under it.
- **The budget** is a small dashboard, all of it in the currency the header's button picks (the trip's, or the home
  currency): a row written in the other is converted and marked "≈", and what the plan wrote is one tap away. On top,
  **each person's share** of the whole trip, paid and still to pay, always "about" (**Average each** when a row is
  only for some of the group, like a lesson for four of six); under it the group's whole once (and how many rows have
  no price yet, never counted). One bar shows that whole: what's **paid** solid from the left, what's **still to pay** hatched after it
  (an estimate), and the end a range could reach as a dashed outline, so a range never looks exact. Under the bar,
  **Paid** and **To pay** are two lines with their counts and sums; tap one for its rows, a line each (its name and
  its figure, ≈ where converted), and tap a row for its note (what's included, how a figure was worked out), where and
  when it was paid, its booking number and what the plan wrote. A deposit sits under Paid and its balance under To pay; a row
  whose price isn't known yet says "Price TBD" where a figure would be. **By kind** ranks transport, car, lodging, food,
  tickets, activities, insurance and other, biggest first: its icon, one figure and a bar drawn the same way (a row
  with no kind counts as Other; the kinds add up to the whole). Then two tiles, **Day-to-day spend** (each day's own
  food, rides and tickets for the whole group, not the flights or the hotel: a row a day, one figure and a bar from
  zero, solid where the plan prices the day, hatched only where it's a rough estimate, today drawn hollow and the days
  gone by quieter; a tap goes to the day's costs) and **Cash & cards**, the rate, and a fold with
  the suggestion, which costs don't shrink with fewer people (cars), the group pot and what's not included, in the same
  one currency.
- **Cash and cards:** how much shared cash and each person's share of it, in the trip's own currency (the notes you
  carry) with about how much that is at home beside each, what it's for, the cards (each on one line, the card and
  what it's for; a tap shows its fees and rules), and the transit card's top-up,
  in the trip's own currency first too (you top it up at the machine in it).
- **Tax refund:** the tag (with the minimum spend) on shops that qualify, in the add sheet and the shop box, and a
  **Tax refund** tile in Today's bookings and in More (the shop box links to it). Its sheet leads with the minimum
  spend and the deadline, then a card for each **coupon** still good: its barcode small, the shop, its best discount
  (when the coupon prints a percent) and its last day (or "No end date shown"); tap it for full screen on white, sharp,
  for the cashier to scan (✕ or Back closes it). The rest waits in folds, one line each: **How it works** (the rules in
  short and the steps), **To a card, or in cash**, **At the airport** (a line for each place, what · where · when, its
  note on a tap, and the customs Wi-Fi with a Copy button for its name and password), **Coupon terms** (each coupon's
  tiers and rules; one past its last day greyed and folded to "Expired") and **Sources**. The tile's number is how
  many coupons are still good.

## Before you go

- **The checklist:** the entry ticks (the arrival card, registrations) first, then the trip's groups of ticks, and a
  progress bar. Each item is one line: its box, its words and the date it's due by as a small chip (tinted when it's
  due within a week and not ticked yet; once the date has passed, it says how many days late, in red). An item with a note or a link has a chevron: tap its words to read the note and
  find the link; tap the box to tick it, which never opens the note. An item with nothing more ticks wherever you tap
  it. With group sync, a group marked Shared ticks for everyone (bookings, tickets); personal ones (passport, packing)
  stay on each phone; one line at the foot says which, beside "Clear my own ticks", which leaves the shared ones.
- **Entry:** a button for the entry ticks (how many are done, leading to the checklist), one for each entry
  rule with its warnings (a tile each), then the sources and the date checked, and, in Taiwan, the visitor lucky
  draw with a calculator for the group (repeat visitors, companions, who can't join, the total in both currencies) and
  its sites. A rule's site is in its sheet; only the entry's other sites are buttons under the tiles. Its ticks sit at
  the top of the checklist and show in the countdown when due.
- **Weather:** what to expect, when to check (a dated check shows up in the countdown), links, the daily checks, what
  to wear where, and the forecast on each trip day within 16 days, drawn as a row a day: its low, a bar on one scale of
  degrees, its high, and the chance of rain with the day's worst weather as an icon (the same marks as the days' rows:
  snow as snow), today saying "Today" where its date goes (the band over the Weather view then doesn't say today's
  forecast again); a day still outside the forecast
  says "No forecast yet", and with none at all one line says when it comes. A line under it says where the forecast
  comes from, when it was checked, the days it covers, and how to read it (the % is the chance of rain at any time that
  day; the icon is the worst weather expected, even briefly).
- **Priorities:** the group's must-dos, should-dos and if-we-feel-like-it list, the trip's brushed motto, and photo
  credits.

## The airport and going home

- **Arriving:** the facts and the steps from the plane (a fare the chart below already gives each person isn't said
  again), a chart of the ways to the hotel by group total, cheapest first, on an axis whose top sits near the largest
  bar (each person's share under each name, "≈" when it's converted, and the recommended one marked "Pick" in words),
  then tiles for the ways
  (one row each: its name and kind, what it costs the group and each, "Pick" in the recommended one's kind; a tap opens
  door to door, changes, bags, best when and any booking), the rail
  line as a diagram, the rule for deciding on the day, and buying and topping up the transit card; and links from each
  terminal to the hotel.
- **Going home** (a tile): the evening worked back from take-off (back for the bags, leave, at the airport, with the take-off's
  date), a "leave by" warning or the buffer, and links for the ride to the airport. A typed delay moves it all.

## Group sync

Off unless the planner sets it up for the trip (the `sync-setup` skill). With it:

- **What's shared:** added stops, skipped stops, pushed-back times, flight changes, ticks in shared lists and the
  places the group added to the wishlist reach every phone. On a trip with a write token, the autopilot's forecast,
  warnings and notices come the same way (the newer check wins over what the page was built with; they're nobody's
  change, so they never show under "while you were away"); a trip with device approval gets them with each publish. The rest (the language, the theme, personal ticks, which split plan a device shows) stays on each
  device.
- **Your name.** The first open asks for a name once, a moment after the page shows (Not now is fine); until then a bar
  under the header asks again, and Later hides it for a day. The add-stop sheet asks too. The keyboard's Done key saves
  the name (while a Chinese input method is still picking characters, its Enter is left to it). A name given later goes onto
  the stops you already added, on every phone. A planner's name can't be taken, except by another of that planner's
  devices once it has given the planner code.
- **Who can change what.** Each phone changes or removes only the stops it added ("only the person who added it, or a
  planner"), and "Remove the N stops I added" clears them. The same goes for the places it added to the wishlist (The
  group counts them beside each phone's stops; a place that names no phone is a planner's to take off). Skipping a planned stop, pushed-back times, flight changes
  and ticks stay open to everyone.
- **Planners** (a device that gave the planner code under "I'm a planner") can change anyone's stops, remove one
  phone's, put the whole group back on the original plan (skips too), make another phone a planner, and block a stray
  phone: its stops and last changes (its skips included) go back to the plan, and what it writes next reaches nobody.
  Undo brings it all back, and Unblock sends what waited.
- **The Group sync sheet** (a row in More, or the Sections menu on a computer): when it last synced or how many changes
  are waiting, "What syncs, what stays here" behind an ⓘ, your name, the planner box, Sync now (it says when it's
  working and when it's up to date), then "The group" and **Recently removed or skipped**, each a fold with how many
  (More's row into Recently removed opens it there; the newest 10, with who removed or skipped each, and Put back: a removed stop or a
  place taken off the wishlist by the phone that added it or a planner, a skipped one by anyone).
- **The group** lists each person once. Someone on a phone, a tablet and a laptop under one name shows that name with
  each device under it: what kind it is ("iPhone · home-screen app", "Mac · Chrome", "Android · OPPO Browser"), its
  badges (This one, Planner), how many stops it added and when it last changed something. Every browser is its own
  device: an iPhone's Safari and its home-screen copy are two. Blocked devices fold away under **Blocked devices (N)**
  at the end, with Unblock inside.
- **Others' changes** show as a toast: "Ana added … · Day 3 19:30", "Ana skipped …", "Ana added … to the wishlist",
  a push-back, a new landing time, a tick.
- **While you were away:** what the group changed while your page was closed or in the background waits in a card on
  Today, newest first, each with when and a way to its day; a toast says how many, with See. It stays, in either
  language, until you tap **Got it**, and it's only on your device. The first open on a device shows none: everything
  would be new.
- **Offline is fine.** Changes wait on the phone and go when it's back online. Every record is encrypted on the phone
  before it leaves, on the planner's own Firebase database.
- **After the trip** the planner ends sync; each page says so and keeps its own copy.

On a token trip that's a guard against slips, not a lock: the page's password is what keeps the plan to your group.

### Joining with a planner's approval

A trip set up since approval came in is an **approval trip**: the database itself lets in only the devices a planner
approved (ADR-20261127-sync-approval). Trips already syncing keep the older way until they're over.

- **Asking to join.** Each device signs in on its own (nothing to type) the first time it opens with sync on. The name
  you give in the welcome sheet or Group sync is your **join request**, with the kind of device and a 4-digit **join
  code**.
- **While you wait,** the page works as usual and keeps your added stops and ticks on this device; they reach the group
  once you're in. You see none of the group's changes yet, and a bar under the header says "Waiting for a planner to let
  this device into the group's changes", with the join code; Details opens Group sync, where the code shows too and
  you can still fix your name.
- **The first planner** gives the planner code under "I'm a planner" on their own device: it lets itself in as a planner
  at once.
- **Approving.** A planner's Group sync lists **Join requests** as "Mei · iPad · Safari", with each one's join code and
  when it asked. **Approve** takes the name as typed, as someone new. When the name matches someone already in the
  group, **Same person as Mei (iPhone)** puts the device under them. **Edit the name or pick a person**
  changes the name first, or picks any person. **Block** keeps the device out.
- **Once in,** a device's name is fixed: Group sync shows "Your name in the group", and only a planner can change it.
  Under each device in The group a planner has **Change the name or person**: rename the person (on all their devices),
  move the device to another person, or make it a person of its own.
- **Blocking** works as above, and the database now refuses the blocked device too: it can't read the group's changes
  or send its own. Unblock lets it back in, and what waited on it goes.
- **Who can see what.** Someone with the page's password but no approval still sees the trip as published, and nothing
  the group changes after it. Names are sealed with the trip's key before they reach the database, like everything else.

## Location

- **Asked only from a card that says why**, never by itself: in full the first time on a phone, then one row (Late
  alerts, Turn on, ✕). ✕ means not again on that phone; Location in More's settings turns it on later.
- **If the phone said no,** the card shows how to turn it on for iPhone, Android or a computer. If it asks again, it
  says why (an iPhone forgets; "only this time" was picked). If the phone gives only an approximate position, it shows
  how to turn on precise location, which the running-late check needs.
- **Once allowed,** it follows the phone on trip days (and stops while the page is hidden, to save the battery).
  Far from the trip ("not in Taipei yet"), distances start from the hotel.
- **Your position stays on your phone.** It's never sent anywhere.

## Made for seniors

Large text that follows the phone's own text size, buttons no smaller than a fingertip, high contrast in sunlight (and
solid bars and edged links when the phone asks for more contrast), solid surfaces when it asks for less transparency,
no sliding when it asks for less motion, a clear focus ring and screen-reader labels, every walking time counted ×1.4
for seniors (stop cards, the add sheet, the metro planner, the nearby lists and Google's walking minutes alike; a group of fit adults sets `TRIP.walkPace: 1` for Google's own times), a taxi first for long legs, one part of the trip on screen at a time with big Previous day and Next day buttons, and Back after every jump. Redrawing the page (a new language, a push-back, an added stop) keeps you on
the same spot.

## Private and safe

- The page sits behind a password, and every planner brings their own keys (Google, Firebase).
- It runs only its own code: a strict security policy refuses any other script or host, and the map library loads
  with an integrity check.
- It asks for location only from its card, and keeps it on the phone.

## What turns each part on

Everything above that isn't listed here is on every page. The fields are in
[`trip-format.md`](../memory-bank/standards/trip-format.md); ask your agent, with the `trip-customize` skill.

| Part                                                                                       | Turned on by                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A short name in a narrow phone's header (instead of the long one cut with …)               | `TRIP.brandShort`                                                                                                                                                                                                                        |
| Google's map, ratings, photos, hours, Google search                                        | building with your own key (`pnpm build … --keys`, [the guide](google-maps.md))                                                                                                                                                          |
| Info (Google's hours, photos and reviews) on stops and cards, Google results in the finder | building with your own key; Google searches lean to `TRIP.destination` and answer in the country pack's `googleZh` when the page reads Chinese                                                                                           |
| The finder's distance by road                                                              | building with your own key, and a network: Google's place search is asked once for each place opened (`ADR-20261124-finder-google-distance`)                                                                                             |
| The place finder, place details, the add sheet's look first                                | on every page with `geo.json`; the best day reads the days' stops, their times, `freeFrom`, and the place's hours and `closed_dates` from the data refresh                                                                               |
| Group sync, names, planners, Recently removed, join requests                               | `sync-setup`, then building with `--sync`; an approval trip also needs anonymous sign-in and the web API key                                                                                                                             |
| Positions, hours, route legs, food, drinks, toilets                                        | the data refresh (`data-sync`)                                                                                                                                                                                                           |
| Refill under each stop, its kind on the map, Refill near me                                | `refill.json`, from the data refresh's free `refill` step (`pipeline.json` `steps`): OpenStreetMap, plus the trip's own `refill-*.json`                                                                                                  |
| Outdoor taps left out in winter, "N closed for winter"                                     | the city pack's `refillWinter` (Sapporo: November to April); without one, only taps OpenStreetMap marks seasonal, December to February                                                                                                   |
| All near me (every place to eat or drink, open now)                                        | on every page with food, wishlist food or drinks; "closed now" reads each place’s hours (Google’s week, or the English hours line)                                                                                                       |
| A wishlist chip’s metro or drive time past 1.2 km                                          | the nearest station (`mrt`) on the meal stop's place in `geo.json` and on the wishlist branch, from the data refresh; a drive on a day whose route drives and takes no transit                                                           |
| Stops on the way under a long drive, Next while it’s under way                             | `drive-stops.json`, from the data refresh's `drive-stops` step (`pipeline.json` `steps`, after `apply`) for each drive of 90 min or more; the searches come from the country pack's `driveStops` (Japan)                                 |
| Share my changes and Back to the original plan in a day's ⋯                                | something this phone added or changed (a stop, a skip, a flight time, a push-back); Share only without group sync                                                                                                                        |
| The map and its pins, Map in the bottom bar                                                | `geo.json` (from the data refresh)                                                                                                                                                                                                       |
| A day picked on the map framing its own stops; "you're about N km away" when far           | `geo.json`'s places and its `bbox` (the trip's area: the box and a margin of 25–80 km), with each day's `schedule`                                                                                                                       |
| The forecast                                                                               | the data refresh, for trip days within 16 days (`forecast_spots`, `forecastSpot`)                                                                                                                                                        |
| A notice on a stop or a place to eat, that day's hours, a closed day's reason              | `notices.json`, written by the autopilot (`ADR-20261129-autopilot`); closing a place or changing its hours only on the owner's word (`owner: true`); a food notice's `place` is the option's `name_trad`                                 |
| Official weather warnings by today's weather                                               | `warnings.json`, from the autopilot (JMA), for the day's forecast spot (`forecastSpot`); the issuer's name from the country pack's `warnSource` (Japan)                                                                                  |
| Snow and wind on the day's weather                                                         | `snow` and `wind` in `forecast.json` (the data refresh, or the autopilot's tenki.jp days), from 1 cm and 8 m/s                                                                                                                           |
| Full forecast, Weather here on a stop, Road conditions with a drive                        | `links` in `autopilot.json`: a forecast spot's page, a `PLACES` key's page, and `roads` for any day whose `route` drives                                                                                                                 |
| The forecast's source in the Weather view                                                  | the forecast's `source` and each day's `src` (tenki.jp where the autopilot laid it over, else Open-Meteo)                                                                                                                                |
| When the forecast was checked, on its line                                                 | the forecast's `at` (written by the data refresh and the autopilot), else its `checked` date                                                                                                                                             |
| Today's route                                                                              | `DAYS[i].route`, with the legs from the data refresh                                                                                                                                                                                     |
| An option's own route line                                                                 | `route` on a `decide` card's option, same legs as `DAYS[i].route`, with its legs' minutes from the data refresh (`ADR-20261127-decide-option-route`)                                                                                     |
| Tickets and how to book                                                                    | `DAYS[i].tickets`, and `extra.json` `tickets`                                                                                                                                                                                            |
| Where to eat, meal chips                                                                   | `DAYS[i].foodSlots` and `mealAt`, and `extra.json` `food`                                                                                                                                                                                |
| Day cards (decide, rain, budget, wear…)                                                    | `DAYS[i].blocks`                                                                                                                                                                                                                         |
| The budget's Paid and To pay, a deposit and its balance, a price TBD                       | `BUDGET.rows` written as payments (`paid`, `cur`, `via`, `ref`), in `parts`, or `tbd`; estimate rows stay as they were                                                                                                                   |
| The budget's By kind, and its row for each kind                                            | each row's `cat` in `BUDGET.rows` (an estimate's last item); without one, Other (an airport-anchored estimate counts as Transport)                                                                                                       |
| The group's own wishlist (Added by the group, Add to wishlist, Add a place)                | nothing in the trip: every page has a Wishlist view, with the trip's `WISH` or without; with group sync it's shared                                                                                                                      |
| Insurance in Today's bookings                                                              | `INSURANCE` (`policies`, `claims`)                                                                                                                                                                                                       |
| A card's tile word                                                                         | `tile` on a card; else its heading when that's short, else the word for its kind                                                                                                                                                         |
| A day's short name on its row (the week, Days, the rail, the map's list)                   | `DAYS[i].short`; without it, the first place of the day's `title` and how many                                                                                                                                                           |
| A day's forecast on its row                                                                | the forecast from the data refresh, for days inside it (`forecast_spots`, `forecastSpot`); nothing after it ends                                                                                                                         |
| The red diamond beside a day's date                                                        | a stop with `fixed: true` on that day                                                                                                                                                                                                    |
| Skip on a stop, and which stops have none                                                  | every planned stop has it, except one tied to the flights (`rel`), at an airport terminal (`AIRPORT.terminals`), at a hotel (`TRIP.hotel`, `DAYS[i].hotel`), or with `icon: 'plane'` or `'bed'`; `fixed: true` asks once more            |
| Closed today on a stop, with Skip                                                          | the place's `closed_dates` in `geo.json`, from the data refresh (`data-sync`)                                                                                                                                                            |
| A stop's kind on the string, a note kept in sight                                          | a stop's `icon` (else read from the stop), and `todo` for a note the group must act on                                                                                                                                                   |
| A card's one-line summary, the option chosen                                               | worked out from each card; `sum` on a card for the planner's own words, `pick` on a `decide` card for the chosen option                                                                                                                  |
| The currency button, Amounts and rate                                                      | `TRIP.currency`: a `home` currency that isn't the trip's own `sym`, and a `rate`                                                                                                                                                         |
| Tax refund tag and rules                                                                   | the country pack (`TRIP.destination`), `shops.json`, and `TAX`                                                                                                                                                                           |
| The Tax refund tile, its steps, card or cash, the airport, coupons                         | `TAX` (`steps`, `methods`, `airport`, `deadline`, `coupons` with images in `img/`, `src`); the minimum spend from the country pack                                                                                                       |
| Lucky draw, drink guide                                                                    | the country pack, and `ENTRY.lucky` for the draw                                                                                                                                                                                         |
| Metro name, transit card, taxi meter, bike share, toilet tip                               | the city pack (`TRIP.region`); the transit card also `AIRPORT.transitCard` / `MONEY.transitCard`                                                                                                                                         |
| The local words, one tap to copy                                                           | the country pack's `native`, with each place's `trad` and `roma` (a stop's own `native`, `roma`; a food, drink or wishlist entry's `name_trad`, `name_roma`)                                                                             |
| The destination's own look, its icon and bar colour                                        | the city pack's `theme` (Sapporo: Snow Light Path), from `TRIP.destination` and `TRIP.region`; the icon only when the trip has no `img/icon/`                                                                                            |
| The sky over each view (live weather, snow globe, snow piles), its pause                   | `TRIP.sky` in a look that has a sky (Snow Light Path's own is live weather); the weather from the forecast (`forecast_spots`, `forecastSpot`), light snow on a day without one; still, with no pause, when less motion is asked for      |
| The sky behind the page and the sunrise at its end                                         | the look (Snow Light Path draws one) with `TRIP.sky: 'off'`; it follows the scroll where the browser can, and holds a still night with less motion asked for                                                                             |
| The planner's preview panel (sky, weather, snow, theme, clock)                             | building with `--preview` (`pnpm build --trip … --preview`): a separate `<fileName>-preview.html` to compare looks on, never for publishing; its choices are never saved or synced                                                       |
| Walking times at the group's pace (seniors' by default, or Google's own)                   | `TRIP.walkPace`: left out, every walking time is 40 % longer than Google's for seniors; `1` shows Google's own times for a group of fit adults; up to `2` for a slower group                                                             |
| The day's activity mark, its picture, and the icon's                                       | `DAYS[i].motif` (one of the names in `trip-format.md`); the picture when the look has drawn that mark, moving when the look moves it (never with less motion asked for); the icon shows the one on the most days, when the look draws it |
| The offline transit planner, station pins                                                  | the city's metro data (`mrt.json`, from the data refresh)                                                                                                                                                                                |
| Fixed times, flight-tied times                                                             | `fixed: true`, `rel` on a stop                                                                                                                                                                                                           |
| A day that splits                                                                          | `DAYS[i].split`                                                                                                                                                                                                                          |
| Optional plans, and their chips at stops                                                   | `OPTIONAL` (and `near`)                                                                                                                                                                                                                  |
| Shop lists                                                                                 | `SHOPLISTS`                                                                                                                                                                                                                              |
| The wishlist, and its suggestions                                                          | `wish-a.json` / `wish-b.json`, and `freeEvening` / `freeFrom` on a day                                                                                                                                                                   |
| The shop box                                                                               | `shops: true` on a stop, and `shops.json`                                                                                                                                                                                                |
| Shared checklist groups                                                                    | `shared: true` on a `CHECKLIST` group, with group sync                                                                                                                                                                                   |
| A hotel per night                                                                          | `DAYS[i].hotel`                                                                                                                                                                                                                          |
| Photos, the home-screen icon                                                               | `img/` with `img/credits.json`, and `img/icon/` (by hand, `pipeline/README.md`)                                                                                                                                                          |
| Copy link and share links pointing at the live page                                        | the `SHARE_URL` environment variable at build                                                                                                                                                                                            |
