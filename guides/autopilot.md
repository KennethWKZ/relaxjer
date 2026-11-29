# The autopilot: a live trip that refreshes itself

While the trip runs, nobody has time to approve a publish. The autopilot keeps the page current on its own, from a
laptop left at home: Japan's weather from tenki.jp, official warnings, whether an attraction runs today, and closures
an agent finds on the places' own pages. On a trip with group sync (a write token), what changed reaches the phones as
live updates within seconds and the page is never republished. Without it, or with device approval, it publishes only
when something worth an Update changed, proves the live copy, and puts the previous copy back if that proof fails. You
hear from it only when something went wrong.

Why it works this way: [ADR-20261129-autopilot](../memory-bank/standards/decisions/ADR-20261129-autopilot.md).

## What runs, and when (the trip's own time)

| When                     | What                                                                                                                                                                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 05:30 and 18:00          | the full run: the data refresh (drive traffic at 05:30 only), tenki.jp, warnings, status pages, then an agent checks the next 3 days' places, then publish                                                                                                                                     |
| every hour, 07:00–21:00  | tenki.jp, warnings and status pages; on a day with a JR stop, JR's own service status; new road closures on the way for a drive setting off in the next 2 hours; publishes only on a real change (rain or snow appearing, 3 °C or more, strong wind or deep snow, a new warning, a new notice) |
| every 30 minutes         | the watchdog: a push if no full run has succeeded by 08:00                                                                                                                                                                                                                                     |
| outside the trip's dates | nothing                                                                                                                                                                                                                                                                                        |

The agent only writes `trips/<slug>/notices.json`: a place closed on a day, its hours that day, or a short notice. It
never moves a stop or swaps a restaurant, and it never publishes. The script checks its work, puts back anything else it
touched, and does the publish itself.

What the group sees on the page (a notice's line on its stop, "Unconfirmed" for a report the place didn't make, the
warnings banner by today's weather, Full forecast and Road conditions) is in
[Your trip page, part by part](trip-page.md#notices-and-warnings).

## Before you leave (once)

1. **The trip's settings:** `trips/<slug>/autopilot.json` (dates, run times, tenki.jp pages per forecast spot, JMA
   areas, status pages, the links the page offers). Every key is described at the top of `scripts/autopilot/config.mjs`.
   For Hokkaido, `"jr": { "areas": ["1", "2"] }` reads JR Hokkaido's service status (1 the Sapporo area, 2 central
   Hokkaido, 3 the south, 4 the north, 5 the east) and puts a line on each JR stop that day when a line has
   cancellations or delays of 30 minutes or more; `"roads": { "bureau": "81" }` reads Japan's national road information
   and, for each drive setting off in the next 2 hours (by the plan's times), puts a line on its destination when a full
   closure that began in the last 3 days sits on a road the drive takes, between its two ends; the line stays for the
   rest of that day. Closures in force for longer (a winter pass, months of works) were there when the plan
   was made; the twice-daily agent reads the road page for those. Expressways run by NEXCO aren't in that list.
2. **Push alerts:** install the ntfy app on your phone and subscribe to a long random topic name. Put it in
   `~/.config/relaxjer/autopilot.json` as `{ "ntfy": { "topic": "<your topic>" } }`. Messages never carry trip details.
3. **The agent's sign-in:** run `claude setup-token` in a terminal and store the token it prints in the Keychain:
   `security add-generic-password -s relaxjer-autopilot-claude -a <slug> -w` (it asks for the token, so it never lands
   in your shell history). Without it, the agent uses your normal login, which can expire mid-trip.
4. **The publish key without a dialog (only without group sync):** a trip with group sync and a write token never
   publishes on its own, so skip this step and the key keeps its dialog. Otherwise an unattended publish can't answer
   the Keychain's dialog, so the `relaxjer-publish` item must trust `security` (`-T /usr/bin/security`, as in the
   `publish-htmlapp` skill). Any program on this laptop can then read it, so the laptop stays at home, locked, with
   FileVault on.
5. **Chrome, signed in:** start `ccs claude --browser` in a terminal. It opens the managed Chrome; sign in to tenki.jp and
   any other site the agent should read as you. Leave Chrome open for the whole trip (the job restarts it if it closes).
6. **The laptop:** plugged in, set never to sleep, stay logged in (no logout or restart during the trip). Check that the
   login keychain doesn't lock on sleep or after a time (Keychain Access → Settings for the login keychain).
7. **Try it:** `pnpm autopilot --trip trips/<slug> --mode full --dry-run` refreshes the weather (never
   paying Google), starts the agent in Chrome, writes the trip's notices, warnings and forecast files and builds, but
   doesn't publish. On a trip with group sync it lists each live record it would send to the phones, one line each (its
   id and a short value), and sends none. Read its log in
   `trips/<slug>/.autopilot/logs/`.
8. **Install it:** `pnpm autopilot:launchd --trip trips/<slug>` writes the two launchd jobs and prints the commands that
   install them. Run those yourself; they keep running until removed.

## When a push comes

| Push says                     | What happened                                                                                | What to do                                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the trip failed its contract  | the data no longer passes its checks; nothing was published                                  | in Heeler: "autopilot: the contract failed, read trips/<slug>/.autopilot/logs and fix it"                                                                                    |
| the build failed              | the page didn't build; nothing was published                                                 | the same, with "the build failed"                                                                                                                                            |
| live updates failed           | two runs in a row couldn't reach the group sync database; the phones show what they last got | usually the network or Firebase; it retries every run. If it repeats, in Heeler: "autopilot: live updates fail, read the logs" (`pnpm sync live` shows what the phones have) |
| publish failed                | the host or the network refused; the live page is unchanged                                  | usually passes on the next run; if it repeats, ask an agent in Heeler                                                                                                        |
| publish failed its live check | the new page didn't prove itself, and the previous one was put back                          | ask an agent in Heeler to read the log; it fixes and republishes through `pnpm publish:trip` with your yes                                                                   |
| agent broke its limits        | the agent changed a file it may not touch; it was put back                                   | nothing urgent; ask an agent to read the log when you have a minute                                                                                                          |
| no successful morning run yet | the 05:30 run didn't finish by 08:00 (laptop asleep, offline, Chrome)                        | in Heeler: "autopilot: why did this morning's run fail?"                                                                                                                     |

## Stop it, or after the trip

`launchctl bootout gui/$(id -u)/local.relaxjer.autopilot.<slug>` and the same for
`local.relaxjer.autopilot-watchdog.<slug>`, then delete their plists from `~/Library/LaunchAgents/`. Outside the
trip's dates the jobs already do nothing; removing them is tidier.
