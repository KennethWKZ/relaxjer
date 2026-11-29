// The autopilot: a live trip refreshes and republishes itself on a schedule (ADR-20261129-autopilot).
//   node scripts/autopilot/run.mjs --trip trips/<slug> [--mode auto|full|hourly|watchdog] [--dry-run] [--no-agent] [--now <ISO>]
// launchd starts it every 15 minutes (scripts/autopilot/launchd.mjs); `auto` works out which run is due in the trip's
// own time zone. --dry-run reads and writes the trip's side files (a full one also starts the agent) and builds, but
// never pays Google (weather only), publishes or pushes; it's the
// only form that runs outside the launchd job (launchd.mjs isLaunchdRun; .claude/hooks/guard-publish.mjs adds a
// second check on a session's command line). The publish itself goes through
// scripts/publish-trip.mjs, which proves the live copy; if that fails, the copy it saved is put back with --page.
// A token trip with group sync never publishes: what changed goes to the phones as live records (live.mjs,
// ADR-20261129-live-trip-data), what was sent is kept in .autopilot/live.json, and a send that fails is tried again on
// the next run, with an alert after two in a row.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTrip } from '../../tests/support/trip-contract.mjs';
import { agentArgs, buildPrompt, checkList, mcpConfig, restore, tripHashes } from './agent.mjs';
import { publishReasons } from './change.mjs';
import { addDays, dueRun, localParts } from './clock.mjs';
import { readTripConfig, readUserConfig } from './config.mjs';
import { liveRecords, liveStep, liveSync } from './live.mjs';
import { isLaunchdRun } from './launchd.mjs';
import { mergeNotices, noticesKey, validNotices } from './notices.mjs';
import { push, pushText } from './notify.mjs';
import { areaUrl, jrNotice, jrStops, overview, troubledLines } from './jr.mjs';
import {
	AHEAD_MIN,
	closuresOnDrive,
	drivesDue,
	jsonFolder,
	listUrl,
	mapUrl,
	meshesFor,
	parseClosureList,
	pointsById,
	ROAD_BASE,
	roadNotice,
} from './roads.mjs';
import { readStatus, statusNotice } from './status.mjs';
import { mergeForecast, parseTenki10 } from './tenki.mjs';
import { activeWarnings, warningsKey } from './warnings.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOME = os.homedir();
const KEYS = path.join(HOME, '.config/relaxjer/google.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0 Safari/537.36';

export function parseArgs(argv) {
	const val = (f, d = null) => {
		const i = argv.indexOf(f);
		return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
	};
	const trip = val('--trip');
	const mode = val('--mode', 'auto');
	if (!trip || !['auto', 'full', 'hourly', 'watchdog'].includes(mode))
		throw new Error(
			'usage: node scripts/autopilot/run.mjs --trip trips/<slug> [--mode auto|full|hourly|watchdog] [--dry-run] [--no-agent] [--now <ISO>]',
		);
	return { trip, mode, dry: argv.includes('--dry-run'), noAgent: argv.includes('--no-agent'), now: val('--now') };
}

const readJSON = (f, d) => {
	try {
		return JSON.parse(fs.readFileSync(f, 'utf8'));
	} catch {
		return d;
	}
};
const writeJSON = (f, v) => fs.writeFileSync(f, `${JSON.stringify(v, null, 1)}\n`);

async function get(url, timeout = 30_000) {
	const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ja,en;q=0.8' }, signal: AbortSignal.timeout(timeout) });
	if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
	return r.text();
}

/** what a resync run says it spent: "new Google calls: N, about US$X at list price" (0 when all came from the cache) */
export function googleSpend(out) {
	const m = String(out).match(/new Google calls: [\d,]+, about US\$([\d.,]+)/);
	return m ? Number(m[1].replace(/,/g, '')) : 0;
}

/** a Keychain password, or null (never printed) */
function keychain(service, account) {
	if (process.platform !== 'darwin') return null;
	const r = spawnSync('security', ['find-generic-password', '-s', service, '-a', account, '-w'], { encoding: 'utf8', timeout: 10_000 });
	return r.status === 0 ? r.stdout.trim() || null : null;
}

/** one step's command, its output in the log; returns { ok, out } */
function sh(log, cmd, args, opts = {}) {
	log(`  $ ${[cmd, ...args].map((a) => (a.length > 120 ? `${a.slice(0, 60)}…` : a)).join(' ')}`);
	const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
	const out = `${r.stdout || ''}${r.stderr || ''}`;
	log(out.trim().split('\n').slice(-25).join('\n'));
	return { ok: r.status === 0, out, status: r.status };
}

export async function run(argv, { log = console.log } = {}) {
	const args = parseArgs(argv);
	const tripDir = path.resolve(ROOT, args.trip);
	const slug = path.basename(tripDir);
	// publishing unattended is launchd's alone: from anywhere else (a terminal, a Claude Code session, a wrapper) only a
	// dry run goes ahead, however the command was spelt (launchd.mjs isLaunchdRun)
	if (!args.dry && !isLaunchdRun({ env: process.env, ppid: process.ppid, slug }))
		throw new Error(`only the launchd job runs ${slug} for real; run it with --dry-run`);
	const cfg = readTripConfig(tripDir);
	if (!cfg) return log(`${slug}: no autopilot.json, nothing to do`);
	const user = readUserConfig();
	const work = path.join(tripDir, '.autopilot');
	fs.mkdirSync(work, { recursive: true });
	const statePath = path.join(work, 'state.json');
	const state = readJSON(statePath, { last: { full: [], hourly: [] } });
	const when = args.now ? new Date(args.now) : new Date();
	const local = localParts(when, cfg.tz);
	const alert = (stage, what) => push(user, 'RelaxJer autopilot', pushText(stage, what), { dry: args.dry, log });

	// one run at a time: a lock with the owner's pid, cleared when its owner is gone
	const lock = path.join(work, 'lock');
	const owner = Number(readJSON(lock, {}).pid);
	if (owner && owner !== process.pid) {
		try {
			process.kill(owner, 0);
			return log(`another run (pid ${owner}) is still going`);
		} catch {
			/* its owner died: take it */
		}
	}
	writeJSON(lock, { pid: process.pid, at: when.toISOString() });
	try {
		if (args.mode === 'watchdog') {
			const due = local.hour >= 8 && cfg.window && local.date >= cfg.window.from && local.date <= cfg.window.to;
			if (due && state.lastFullOk !== local.date && state.watchdogSent !== local.date) {
				await alert(
					'no successful morning run yet',
					'The live page is unchanged; open Heeler and ask an agent to read trips/<slug>/.autopilot/ logs.',
				);
				if (!args.dry) state.watchdogSent = local.date;
			}
			return;
		}
		const pick = args.mode === 'auto' ? dueRun(when, cfg, state.last) : { mode: args.mode, slot: `${local.date} manual`, date: local.date };
		if (!pick.mode) return log(pick.why);
		log(`${slug}: ${pick.mode} run for ${pick.slot}${args.dry ? ' (dry run)' : ''}`);
		const trip = loadTrip(tripDir);
		const extra = readJSON(path.join(tripDir, 'extra.json'), {});
		const tripDates = trip.DAYS.map((d) => d.date);
		const ahead = tripDates.filter((d) => d >= local.date);
		const problems = [];

		// 1. full runs: the Google-side refresh (cache first; drive traffic once a day, in the first full slot)
		if (pick.mode === 'full') {
			const firstSlot = (cfg.full || ['05:30'])[0];
			const cap = cfg.googleUsdPerDay ?? 2;
			state.spend = Object.fromEntries(Object.entries(state.spend || {}).filter(([d]) => d >= addDays(local.date, -7)));
			const spent = state.spend[local.date] || 0;
			const resyncArgs = ['--project', 'pipeline', 'pipeline/resync.py', '--trip', args.trip, '--write', '--no-build', '--no-links'];
			// a dry run never pays Google (a session may start one; ADR-20261001-resync-cost-guard): weather only
			if (args.dry) resyncArgs.push('--no-google');
			else if (spent >= cap) {
				resyncArgs.push('--no-google');
				problems.push(`Google cap reached today (≈US$${spent.toFixed(2)} of ${cap}): weather only`);
			} else if (pick.slot.endsWith(firstSlot)) resyncArgs.push('--fresh-drives');
			const r = sh(log, 'uv', ['run', ...resyncArgs]);
			state.spend[local.date] = spent + googleSpend(r.out);
			if (!r.ok) problems.push('refresh failed (Open-Meteo or Google)');
		}

		// 2. tenki.jp, on every run, over the Open-Meteo forecast the refresh wrote
		const fcPath = path.join(tripDir, 'forecast.json');
		const before = readJSON(fcPath, null);
		const bySpot = {};
		for (const [spot, url] of Object.entries(cfg.forecastPages || {})) {
			try {
				bySpot[spot] = parseTenki10(await get(url), Number(local.date.slice(0, 4)));
				if (!Object.keys(bySpot[spot]).length) problems.push(`tenki.jp ${spot}: no days found (its layout changed?)`);
			} catch (e) {
				problems.push(`tenki.jp ${spot}: ${e.message}`);
			}
			await new Promise((r) => setTimeout(r, 1500));
		}
		const { forecast, n } = mergeForecast(before, bySpot, tripDates, local.date, when.toISOString());
		log(`  tenki.jp: ${n} spot-days${n ? '' : ' (the forecast stays as it was)'}`);
		if (n) writeJSON(fcPath, forecast);

		// 3. JMA warnings, per forecast office
		let warnings = readJSON(path.join(tripDir, 'warnings.json'), null);
		const offices = [].concat(cfg.jma || []);
		if (offices.length) {
			const spots = {};
			let reported = null;
			let ok = true;
			for (const o of offices) {
				try {
					const w = activeWarnings(
						JSON.parse(await get(`https://www.jma.go.jp/bosai/warning/data/r8/${o.office}.json`)),
						Object.values(o.areas || {}),
					);
					if (!w) throw new Error('unexpected shape');
					for (const [spot, code] of Object.entries(o.areas || {})) spots[spot] = w.areas[code] || [];
					reported = [reported, w.reported].filter(Boolean).sort().at(-1);
				} catch (e) {
					ok = false;
					problems.push(`JMA warnings ${o.office}: ${e.message}`);
				}
			}
			if (ok) {
				warnings = { checked: when.toISOString(), reported, spots };
				writeJSON(path.join(tripDir, 'warnings.json'), warnings);
			}
		}

		// 4. attraction status pages (today only)
		const statusNotices = [];
		for (const src of tripDates.includes(local.date) ? cfg.status || [] : []) {
			try {
				const st = readStatus(await get(src.url), src);
				if (!st) problems.push(`status ${src.place}: page changed shape`);
				const nt = statusNotice(src, st, local.date, local.date);
				if (nt) statusNotices.push(nt);
			} catch (e) {
				problems.push(`status ${src.place}: ${e.message}`);
			}
		}

		// 4b. today's trains and roads, from the operators' own pages (jr.mjs, roads.mjs): JR on a day with a JR stop, road
		// closures on a drive setting off in the next 2 hours. Each finding is a notice on the place it's about, replaced every run
		const today = trip.DAYS.find((d) => d.date === local.date);
		const bom = (s) => JSON.parse(String(s).replace(/^\uFEFF/, ''));
		const onJr = today && cfg.jr ? jrStops(today) : [];
		if (onJr.length) {
			try {
				const lines = [];
				let area = null;
				let said = '';
				for (const a of [].concat(cfg.jr.areas || [])) {
					const ja = bom(await get(areaUrl(a)));
					const t = troubledLines(ja, a);
					if (!t) throw new Error(`area ${a}: the status file changed shape`);
					if (t.length && !area) {
						area = a;
						// its own words in English when it has them, else none (the Chinese line names the lines)
						said = await get(areaUrl(a, true))
							.then((s) => overview(bom(s)))
							.catch(() => '');
					}
					lines.push(...t);
				}
				log(`  JR: ${lines.length ? lines.map((l) => l.en).join(', ') : 'every line running'}`);
				for (const place of new Set(onJr.map((x) => x.place))) {
					const nt = jrNotice({ place, date: local.date, checked: local.date, lines, area, said });
					if (nt) statusNotices.push(nt);
				}
			} catch (e) {
				problems.push(`JR status: ${e.message}`);
			}
		}
		const geo = readJSON(path.join(tripDir, 'geo.json'), {});
		// only the drives setting off in the next 2 hours; one already on its way keeps the line an earlier run gave it
		const due = today && cfg.roads ? drivesDue(today, local.hour * 60 + local.minute) : { ahead: [], gone: [] };
		const timed = (i) => {
			const [from, to] = today.route[i];
			const l = geo.legs?.[`${today.id}:${i}`];
			return l && l.from === from && l.to === to && geo.places?.[from] && geo.places?.[to] ? l : null;
		};
		const drives = due.ahead.map(timed).filter(Boolean);
		const earlier = (i) => {
			const id = `road:${today.route[i][1]}:${local.date}`;
			return (readJSON(path.join(tripDir, 'notices.json'), { notices: [] }).notices || []).find((x) => x.id === id && x.by === 'status');
		};
		const keepEarlier = (list) => {
			for (const i of list) {
				const nt = earlier(i);
				if (nt && !statusNotices.some((x) => x.id === nt.id)) statusNotices.push(nt);
			}
		};
		keepEarlier(due.gone);
		if (today && cfg.roads)
			log(`  roads: ${drives.length} drive(s) setting off in the next ${AHEAD_MIN / 60} hours, ${due.gone.length} already gone`);
		if (drives.length) {
			try {
				const bureau = cfg.roads.bureau;
				const closures = parseClosureList(await get(listUrl(bureau)));
				const folder = jsonFolder(await get(mapUrl(bureau)));
				if (!folder) throw new Error('the map page changed shape');
				const meshes = new Set(drives.flatMap((l) => meshesFor(geo.places[l.from], geo.places[l.to])));
				const rows = [];
				for (const m of meshes)
					for (const kind of ['TukoKisei', 'TokiTuko']) {
						try {
							rows.push(bom(await get(`${ROAD_BASE}${folder}${kind}/${m}.json`)));
						} catch {
							/* a square with nothing in it has no file */
						}
					}
				const points = pointsById(rows);
				let n = 0;
				for (const l of drives) {
					const found = closuresOnDrive({ closures, points, leg: l, a: geo.places[l.from], b: geo.places[l.to], date: local.date });
					const nt = roadNotice({ place: l.to, date: local.date, checked: local.date, found, bureau });
					if (nt) {
						n++;
						statusNotices.push(nt);
					}
				}
				log(`  roads: ${closures.length} closures listed, ${n} on the ${drives.length} drive(s) ahead`);
			} catch (e) {
				problems.push(`road closures: ${e.message}`);
				keepEarlier(due.ahead); // the road page didn't answer: what an earlier run found stands
			}
		}

		// 5. full runs: the agent, which may write notices.json only
		const noticesPath = path.join(tripDir, 'notices.json');
		if (pick.mode === 'full' && !args.noAgent) {
			const backup = path.join(work, 'snapshot');
			fs.rmSync(backup, { recursive: true, force: true });
			const hashes = tripHashes(tripDir, backup);
			const { text } = checkList(trip, extra, local.date, cfg.agentDays || 3, cfg.links || {});
			const prompt = buildPrompt(fs.readFileSync(path.join(ROOT, 'scripts/autopilot/prompt.md'), 'utf8'), { slug, today: local.date, list: text });
			const ccs = process.env.RELAXJER_CCS || 'ccs';
			// the agent's own sign-in (`claude setup-token`), kept in the Keychain; without it ccs uses the normal login
			const token = keychain('relaxjer-autopilot-claude', slug);
			const mcpFile = path.join(work, 'agent-mcp.json');
			writeJSON(mcpFile, mcpConfig(readJSON(path.join(HOME, '.claude.json'), {})));
			const r = sh(log, ccs, agentArgs({ slug, prompt, mcpFile }), {
				timeout: 30 * 60_000,
				env: { ...process.env, ...(token ? { CLAUDE_CODE_OAUTH_TOKEN: token } : {}) },
			});
			const touched = restore(tripDir, backup, hashes);
			if (touched.length) {
				problems.push(`the agent changed files it may not touch (put back): ${touched.join(', ')}`);
				await alert(
					'agent broke its limits',
					`It changed ${touched.length} trip file(s); they were put back and nothing it wrote there was published.`,
				);
			}
			if (!r.ok) problems.push(`agent run failed (exit ${r.status}): ${/usage limit|rate limit/i.test(r.out) ? 'usage limit' : 'see the log'}`);
		}

		// 6. notices: the agent's, checked against its limits, plus today's status notices
		const placeKeys = new Set([...Object.keys(trip.PLACES), ...(extra.food || []).map((f) => f.name_trad)]);
		const raw = readJSON(noticesPath, { notices: [] });
		const { kept, dropped } = validNotices(
			(raw.notices || []).filter((x) => x.by !== 'status'),
			{ placeKeys, tripDates },
		);
		for (const d of dropped) problems.push(`notice dropped (${d.id || '?'}): ${d.why}`);
		const prevStatus = (raw.notices || []).filter((x) => x.by === 'status' && x.date !== local.date);
		const notices = mergeNotices([...kept, ...prevStatus.filter((x) => x.date >= local.date)], statusNotices).filter(
			(x) => x.date >= addDays(local.date, -1),
		);
		writeJSON(noticesPath, { updated: when.toISOString(), notices });

		// 7. a token trip with group sync: what changed goes to the phones as live records, and the page is never
		// republished (ADR-20261129-live-trip-data); a trip without sync, or with device approval, publishes below
		const live = liveSync(slug);
		if (!live.off) {
			const memPath = path.join(work, 'live.json');
			const records = liveRecords({
				forecast: readJSON(fcPath, null),
				warnings: readJSON(path.join(tripDir, 'warnings.json'), null),
				notices,
				onDrop: (rid) =>
					problems.push(
						`not sent live (its shape doesn't fit): ${rid.split(':')[0]} ${rid.includes(':') ? rid.slice(rid.indexOf(':') + 1) : ''}`.trim(),
					),
			});
			// u, each record's version, is the real time even when --now pins the trip's clock: the database refuses a
			// version that isn't newer than the last, or more than a day ahead
			const res = await liveStep({ sync: live, records, mem: readJSON(memPath, {}), dry: args.dry, log, alert, now: Date.now() });
			if (!res.ok) problems.push(`live updates not sent: ${res.why}`);
			if (problems.length) log(`  problems:\n    ${problems.join('\n    ')}`);
			if (!args.dry) {
				writeJSON(memPath, res.mem);
				state.last[pick.mode] = [...(state.last[pick.mode] || []), pick.slot].slice(-60);
				if (pick.mode === 'full' && res.ok) state.lastFullOk = local.date;
			}
			log(
				`  done: ${res.ok ? (res.n ? `${res.n} live record${res.n === 1 ? '' : 's'} ${args.dry ? 'ready' : 'sent'}` : 'nothing new') : 'live updates failed'}`,
			);
			return;
		}
		log(`  live: ${live.off}; the page is republished when it's worth it`);

		// 8. publish when it's worth it
		const next = {
			forecast: readJSON(fcPath, null),
			noticesKey: noticesKey(notices),
			warningsKey: warningsKey(warnings ? { areas: warnings.spots } : null),
		};
		const reasons = publishReasons(state.published, next, ahead, cfg.thresholds);
		log(`  reasons to publish: ${reasons.length ? reasons.join('; ') : 'none'}`);
		if (problems.length) log(`  problems:\n    ${problems.join('\n    ')}`);
		const worth = pick.mode === 'full' ? reasons.length > 0 || !state.published : reasons.length > 0;
		let published = false;
		if (worth) {
			const contract = sh(log, process.execPath, ['--test', 'tests/contract/demo-trip.test.mjs'], { env: { ...process.env, TRIP_DIR: tripDir } });
			if (!contract.ok) {
				await alert('the trip failed its contract', 'Nothing was published; the live page is unchanged.');
				throw new Error('contract failed');
			}
			const syncFile = path.join(HOME, '.config/relaxjer/sync', `${slug}.json`);
			const build = sh(log, process.execPath, [
				'engine/build.mjs',
				'--trip',
				args.trip,
				'--keys',
				fs.existsSync(KEYS) ? KEYS : 'none',
				...(fs.existsSync(syncFile) ? ['--sync', syncFile] : []),
			]);
			if (!build.ok) {
				await alert('the build failed', 'Nothing was published; the live page is unchanged.');
				throw new Error('build failed');
			}
			if (args.dry) {
				log('  dry run: built, not published');
			} else {
				const pub = sh(log, process.execPath, ['scripts/publish-trip.mjs', args.trip]);
				if (pub.ok) published = true;
				else {
					const back = (pub.out.match(/rollback: (\/\S+\.html)/) || [])[1];
					const changedLive = /updated:\s*true|check \d+: live/.test(pub.out);
					if (back && changedLive) {
						const undo = sh(log, process.execPath, ['scripts/publish-trip.mjs', args.trip, '--page', back]);
						await alert(
							'publish failed its live check',
							undo.ok ? 'The previous page was put back.' : 'Putting the previous page back ALSO failed: open Heeler now.',
						);
					} else await alert('publish failed', 'The live page is unchanged.');
					throw new Error('publish failed');
				}
			}
		}
		if (!args.dry) {
			state.last[pick.mode] = [...(state.last[pick.mode] || []), pick.slot].slice(-60);
			if (published || !state.published) state.published = { ...next, at: when.toISOString() };
			if (pick.mode === 'full') state.lastFullOk = local.date;
		}
		log(`  done: ${published ? 'published' : worth ? 'built' : 'nothing to publish'}`);
	} finally {
		if (!args.dry) writeJSON(statePath, state);
		fs.rmSync(lock, { force: true });
	}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
	const argv = process.argv.slice(2);
	let logFile = null;
	try {
		const { trip } = parseArgs(argv);
		const dir = path.resolve(ROOT, trip, '.autopilot', 'logs');
		fs.mkdirSync(dir, { recursive: true });
		logFile = path.join(dir, `${new Date().toISOString().slice(0, 10)}.log`);
	} catch {
		/* parseArgs prints the usage below */
	}
	const log = (s) => {
		const line = `[${new Date().toISOString()}] ${s}`;
		console.log(line);
		if (logFile) fs.appendFileSync(logFile, `${line}\n`);
	};
	run(argv, { log }).catch((e) => {
		log(`autopilot: ${e.message}`);
		process.exit(1);
	});
}
