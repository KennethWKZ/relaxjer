// The launchd jobs for a trip's autopilot (ADR-20261129-autopilot): one every 15 minutes (`--mode auto` picks the
// run that's due) and a watchdog every 30. This writes the two plists into trips/<slug>/.autopilot/launchd/ and prints
// the commands that install them; it never installs anything itself (a job that keeps running is the planner's call).
//   node scripts/autopilot/launchd.mjs --trip trips/<slug>
// launchd doesn't read the shell's setup, so every program is named by its full path, and ccs goes through herdr's
// wrapper, which starts the managed Chrome for a --browser run and closes only a Chrome it started.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** the variable each plist sets to its own job's label: run.mjs publishes only for a run that carries it */
export const JOB_ENV = 'RELAXJER_AUTOPILOT_JOB';
export const jobLabels = (slug) => [`local.relaxjer.autopilot.${slug}`, `local.relaxjer.autopilot-watchdog.${slug}`];

/**
 * whether this process is the trip's launchd job, the only one that may run for real (ADR-20261129-autopilot): its
 * plist's marker names this trip's job, launchd itself started it (parent pid 1), and it isn't inside a Claude Code
 * session (CLAUDECODE, which Claude Code sets for every command it runs). Any other run must be a --dry-run.
 */
export function isLaunchdRun({ env, ppid, slug }) {
	return !env.CLAUDECODE && ppid === 1 && jobLabels(slug).includes(env[JOB_ENV]);
}

/** one LaunchAgent plist */
export function plist({ label, args, interval, env, cwd, log }) {
	const arr = args.map((a) => `\t\t<string>${esc(a)}</string>`).join('\n');
	const envs = Object.entries(env)
		.map(([k, v]) => `\t\t<key>${esc(k)}</key>\n\t\t<string>${esc(v)}</string>`)
		.join('\n');
	return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>${esc(label)}</string>
	<key>ProgramArguments</key>
	<array>
${arr}
	</array>
	<key>WorkingDirectory</key>
	<string>${esc(cwd)}</string>
	<key>EnvironmentVariables</key>
	<dict>
${envs}
	</dict>
	<key>StartInterval</key>
	<integer>${interval}</integer>
	<key>RunAtLoad</key>
	<true/>
	<key>ProcessType</key>
	<string>Background</string>
	<key>StandardOutPath</key>
	<string>${esc(log)}</string>
	<key>StandardErrorPath</key>
	<string>${esc(log)}</string>
</dict>
</plist>
`;
}

export function jobs({ slug, trip, node, home, root = ROOT }) {
	const env = {
		PATH: [
			`${home}/.herdr-shims`,
			`${home}/.local/share/node-cli/bin`,
			`${home}/.proto/shims`,
			`${home}/.proto/bin`,
			`${home}/.local/bin`,
			'/opt/homebrew/bin',
			'/usr/bin',
			'/bin',
			'/usr/sbin',
			'/sbin',
		].join(':'),
		HOME: home,
		RELAXJER_CCS: `${home}/.herdr-shims/ccs`,
		LANG: 'en_US.UTF-8',
	};
	const logDir = path.join(root, trip, '.autopilot', 'logs');
	const run = path.join(root, 'scripts', 'autopilot', 'run.mjs');
	const [main, watchdog] = jobLabels(slug);
	return [
		{
			label: main,
			args: [node, run, '--trip', trip, '--mode', 'auto'],
			interval: 900,
			env: { ...env, [JOB_ENV]: main },
			cwd: root,
			log: path.join(logDir, 'launchd.log'),
		},
		{
			label: watchdog,
			args: [node, run, '--trip', trip, '--mode', 'watchdog'],
			interval: 1800,
			env: { ...env, [JOB_ENV]: watchdog },
			cwd: root,
			log: path.join(logDir, 'launchd-watchdog.log'),
		},
	];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
	const i = process.argv.indexOf('--trip');
	const trip = i > 0 ? process.argv[i + 1] : null;
	if (!trip) {
		console.error('usage: node scripts/autopilot/launchd.mjs --trip trips/<slug>');
		process.exit(1);
	}
	const slug = path.basename(path.resolve(trip));
	if (!fs.existsSync(path.join(ROOT, trip, 'autopilot.json'))) {
		console.error(`${trip}/autopilot.json is missing: the autopilot has nothing to do without it`);
		process.exit(1);
	}
	const out = path.join(ROOT, trip, '.autopilot', 'launchd');
	fs.mkdirSync(out, { recursive: true });
	fs.mkdirSync(path.join(ROOT, trip, '.autopilot', 'logs'), { recursive: true });
	const home = os.homedir();
	const files = jobs({ slug, trip, node: process.execPath, home }).map((j) => {
		const f = path.join(out, `${j.label}.plist`);
		fs.writeFileSync(f, plist(j));
		return { f, label: j.label };
	});
	console.log(`wrote ${files.map((x) => x.f).join('\n      ')}\n\nTo install (the planner's go; it runs until removed):`);
	for (const { f, label } of files)
		console.log(`  cp '${f}' ~/Library/LaunchAgents/ && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/${label}.plist`);
	console.log('To remove after the trip:');
	for (const { label } of files) console.log(`  launchctl bootout gui/$(id -u)/${label} && rm ~/Library/LaunchAgents/${label}.plist`);
}
