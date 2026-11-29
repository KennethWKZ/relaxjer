---
id: ADR-20261129-autopilot
date: 2026-11-29
title: 'A Live Trip Refreshes and Republishes Itself on a Schedule, with an Agent for Judgement and a Script for the Publish'
domain: hosting
status: amended
decision: 'During a trip, launchd runs scripts/autopilot: an agent writes only notices.json, then the script checks, publishes and rolls back unattended.'
tags: [tooling, trip-data, engine]
---

# A Live Trip Refreshes and Republishes Itself on a Schedule, with an Agent for Judgement and a Script for the Publish

## Summary

While a trip runs, nobody in the group has time to watch a phone or approve a publish. So a trip can opt in to the
autopilot: launchd on the planner's home laptop runs `scripts/autopilot/run.mjs` twice a day for a full refresh and
hourly for the weather. The full run starts a headless agent (`ccs claude --browser -p`) that reads official pages
(tenki.jp, an attraction's status, a shop's own notice) through the planner's signed-in Chrome and writes what it finds
to one file, `trips/<slug>/notices.json`. After the agent exits, the script checks that nothing else changed, runs the
contract, builds, publishes with `publish-trip.mjs`, proves the live copy and puts the previous copy back if that proof
fails. The planner hears only about failures, by a push. Decided by Kenneth on 2026-11-29, in a design review of 30
questions, for the first trip that needs it.

This makes an exception to two rules for that one job, and only for it: "the planner approves every publish" (the
publishing rule in `.claude/rules/publish.md` and the `publish-htmlapp` skill) and "an agent never refreshes drive
traffic" ([ADR-20261001-resync-cost-guard](ADR-20261001-resync-cost-guard.md), amended the same day). Every Claude Code
session still asks the planner before it publishes.

## Context

- **No one is free to approve.** The group is outside all day; the planner said so plainly, and asked that nothing wait
  for a yes.
- **What changes during a trip:** the weather (a build-time file, so only a republish updates it), whether a ropeway runs
  in the wind, a shop's New Year days, a road closed by snow. The group's own edits already reach every phone through
  group sync and need no publish.
- **Judgement is needed for some of it.** Reading a shop's notice is not a fixed parse; an agent does it well and a script
  can't. A script does the fixed parts (weather numbers, a status block, tests, the publish) the same way every time.
- **The runner:** a laptop that stays at home, plugged in, logged in and awake, with Chrome open. launchd survives a
  crash or a restart of anything else; a long-lived chat session doesn't, and Claude Code's own cron tools are off on the
  planner's Mac.
- **Sources:** tenki.jp's pages render on the server and parse cleanly (checked 2026-11-29). Its terms forbid automated
  fetching and reposting, and so do the road-information sites'. The planner decided that for a private, password-gated
  page for the group's own use he accepts that, as he did for Google's caching terms. Open-Meteo (JMA model) and JMA's
  own feeds stay as the fallback and for warnings.

## Decision

- **Opt-in per trip.** `trips/<slug>/autopilot.json` (gitignored with the trip) names the dates it runs, the weather
  pages per forecast spot, and the status pages to read. Without it, the autopilot does nothing.
- **Runs (trip-local time, from the trip's `tz`):** a full run at 05:30 and 18:00; an hourly weather and status run from
  07:00 to 21:00; outside the trip's dates, nothing. A run that finds no network retries and stays quiet. The hourly
  run also reads, by script, JR Hokkaido's own service status on a day with a JR stop and Japan's national road
  information for each drive setting off in the next 2 hours, by the plan's times (`jr` and `roads` in
  `autopilot.json`), each a notice on the place it's about; a drive already on its way keeps its line for the day. A
  road closure counts only when it began in the last 3 days and sits on a road the drive takes, between its two ends:
  the route's own path isn't stored, so a long-standing closure on a road a drive uses only in part can't be told apart
  and is left to the agent. The first full run of each day publishes even with nothing else new, so the forecast's
  "checked" time on the page tells the group when the refresh stopped.
- **The agent writes data, never publishes.** `ccs claude --browser -p` with a fixed prompt, a turn and budget limit, no
  prompts (`--permission-mode dontAsk`), and only reading tools: Read, Glob, Grep, web search, WebFetch and
  context-mode's index and search (`scripts/autopilot/agent.mjs`), and the
  ccs-browser tools that open, navigate, read text and elements, screenshot and close its own page (no click, typing or
  eval). It may write only `trips/<slug>/notices.json`. After it exits the script compares every other trip file with a
  snapshot, restores any that changed and alerts.
- **The agent runs lean.** This repo's settings only (`--setting-sources project`), no slash commands, and only ccs's
  browser and web-search MCP servers (`--strict-mcp-config`). With the planner's whole setup loaded, a trial run spent
  its budget on context and stopped after two pages; lean, the same run read about a dozen places. The planner's other
  servers (issue tracker, notes) never reach an unattended run.
- **What a notice may say (the agent's limits):** a place `closed` on a date, its `hours` corrected, or a short `notice`
  line. Never a moved, added or removed stop, a swapped restaurant, a new time or a booking. Each notice carries its
  source and the date it was read. Only the business's own site, its official social account or the tourist board may
  close a place or change its hours; anything else is a notice marked unconfirmed.
- **The script publishes.** Contract (`TRIP_DIR=… pnpm test`), the build with the trip's keys and sync file, then
  `publish-trip.mjs`, which proves the live copy on iPhone and Android. If that proof fails, the script republishes the
  rollback copy `publish-trip.mjs` saved and alerts.
- **Only a meaningful change publishes.** A new or changed notice, a new official warning, an attraction's status, or a
  forecast that crosses a line (rain or snow appearing, a day's high or low moving 3 °C or more, wind or snow past a
  threshold). Each publish shows the group an Update bar, so small drift waits for the next full run.
- **Costs:** Google stays under the pipeline's 200-call stop and a daily US$2 cap; drive traffic is refreshed only in the
  05:30 run. The agent runs on the planner's plan, with a budget per run; a usage limit skips the agent and the rest of
  the run still goes ahead.
- **Alerts:** a push through ntfy (topic in `~/.config/relaxjer/autopilot.json`) on failure, rollback, a missing Chrome,
  or no successful full run by 08:00. Never a trip detail in the message. The planner fixes things from his phone
  through Heeler, and that publish goes through the normal door and his yes.
- **Only launchd runs it for real.** The script itself refuses any run but a `--dry-run` unless it is the trip's
  launchd job: the plist sets `RELAXJER_AUTOPILOT_JOB` to the job's label, launchd is its parent, and Claude Code's
  `CLAUDECODE` isn't set (`launchd.mjs` `isLaunchdRun`). That holds however the command is spelt, from a terminal, a
  session or a wrapper file, so the scheduled job is the only way around the planner's yes. A command-line guard
  alone can't: quoting, globs and variables spell a path a thousand ways. `.claude/hooks/guard-publish.mjs` stays as a
  second layer: it denies a session a run that isn't a plain dry run, any wrapper (`bash -c`, `eval`, a pipe or heredoc
  into a shell) naming the autopilot, and any command that sets the marker or clears `CLAUDECODE`. A session that
  worked hard at disguising both could still get past them; that would be an agent acting against its rules, not a
  slip. A dry run never pays Google (it refreshes the weather only), so a session can't use it to refresh drive
  traffic.
- **Never public.** The page stays behind its password; tenki.jp and road data never go into the repo, the landing page
  or anything published elsewhere.

## Alternatives

| Option                                               | Why not                                                                                                          |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A long-lived chat session that schedules itself      | Cron tools are off; a restart, compaction or usage limit ends the chain silently; the publish ask would block it |
| The agent publishes                                  | Removes the ask for every session; a confused run could put a broken page on the phones                          |
| A script only, no agent                              | Can't read a shop's notice or a page that changed shape                                                          |
| An agent every hour                                  | About 200 runs a trip on the planner's plan, minutes each, for weather a script reads in seconds                 |
| Planner approves each publish (prepared, then a yes) | The planner isn't free to answer during the day                                                                  |
| A cloud runner                                       | The keys and the real trip would have to live in the cloud                                                       |
| Open-Meteo only                                      | The planner wants Japan's own forecast; Open-Meteo stays as the fallback                                         |

## Consequences

- **Security:** the agent works in the planner's real Chrome profile, unattended, so it gets only reading tools and its
  own tab. The publish key must be readable without a Keychain dialog (the item trusts `/usr/bin/security`), which any
  program on the laptop could then read; the laptop stays at home, locked, with FileVault. The agent's token
  (`claude setup-token`) lives in the Keychain, not in a file. Remaining risk: the agent reads untrusted pages, can
  read the trip's data and can open any address, so a page with planted instructions could get trip details sent to
  another site. The file snapshot and restore protect the files, not what leaves the laptop; the prompt treats page
  text as data. Accepted for a private trip, and the first thing to tighten (an allow-list of hosts) if it grows.
- **Operational:** Chrome must be listening on port 9222 when the agent starts, or ccs gives it no browser tools; the
  script checks first and restarts Chrome. A page that changes shape breaks its parser; the script then falls back
  (Open-Meteo for the weather) and says which source it used. Each run's log is in `trips/<slug>/.autopilot/`, for any
  agent the planner asks to fix it.
- **Cost:** at most US$2 a day of Google and two agent runs a day on the planner's plan.
- **Legal:** the planner accepts the terms risk of tenki.jp and the road sites for a private page. A block of the
  laptop's address is the practical risk; the fallback keeps the weather going.

## Read when

You're touching `scripts/autopilot/`, `guard-publish.mjs`, `notices.json` or how the page shows notices and warnings,
or setting up a trip to run on its own.

## Amendment 2026-11-29

On a trip with group sync the autopilot no longer publishes: it sends the forecast, warnings and notices as sync
records, and the publish, its proof, the rollback, the thresholds as a reason to publish and the dialog-free publish key
apply only to a trip without sync ([ADR-20261129-live-trip-data](ADR-20261129-live-trip-data.md)). Everything else here
stands: the schedule, the agent and its limits, the snapshot and restore, the alerts and the guard.

## Amendment 2026-11-30

The agent gets one shell command: `node scripts/autopilot/shot.mjs <file>` (the permission
`Bash(node scripts/autopilot/shot.mjs:*)`). A screenshot too big to come back inline (a New Year calendar that is a
PDF or an image, Retina size) is saved by Claude Code as base64 text, and the agent had no way to turn it into a
picture: the first full trial skipped a restaurant chain's calendar for that. The script reads only a file Claude Code
saved that way (its name and its `tool-results` folder), writes only into `.cache/shots/` (ignored by git, outside every
trip folder), sends nothing anywhere, and prints the picture's path for the agent to Read. Every other command is still
denied. The prompt also sends Tabelog and other pages behind a Cloudflare check through the planner's Chrome, which
passes the check where a plain fetch is refused; Tabelog stays an aggregator (`owner: false`).
