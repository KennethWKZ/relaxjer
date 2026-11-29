// The autopilot's settings (ADR-20261129-autopilot).
// - trips/<slug>/autopilot.json (gitignored with the trip): what to read and when. Without it the autopilot does nothing.
//     { "tz": "Asia/Tokyo", "window": { "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" },
//       "full": ["05:30", "18:00"], "hourly": [7, 21], "agentDays": 3,
//       "forecastPages": { "<forecast spot>": "https://tenki.jp/forecast/…/10days.html" },
//       "jma": [ { "office": "016000", "areas": { "<forecast spot>": "<class20 area code>" } } ],
//       "status": [ { "place": "<PLACES key>", "url": "…", "kind": "class" | "hours-time", … } ],
//       "links": { "<forecast spot or place>": "<a page the group opens themselves>" },
//       "jr": { "areas": ["1"] },        (JR Hokkaido's service status on a day with a JR stop: jr.mjs)
//       "roads": { "bureau": "81" },     (national road closures on a drive setting off within 2 hours: roads.mjs; 81 is Hokkaido)
//       "thresholds": { "temp": 3, "snow": 10, "wind": 10 } }
// - ~/.config/relaxjer/autopilot.json (the planner's, outside the repo): { "ntfy": { "server": "https://ntfy.sh", "topic": "…" } }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const USER_CONFIG = path.join(os.homedir(), '.config', 'relaxjer', 'autopilot.json');

/** the trip's autopilot.json, checked; throws a plain message when a required part is missing */
export function readTripConfig(tripDir) {
	const file = path.join(tripDir, 'autopilot.json');
	if (!fs.existsSync(file)) return null;
	const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
	const problems = checkTripConfig(cfg);
	if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
	return cfg;
}

export function checkTripConfig(cfg) {
	const p = [];
	const date = /^\d{4}-\d{2}-\d{2}$/;
	if (!cfg || typeof cfg !== 'object') return ['not an object'];
	if (!cfg.tz) p.push('tz is required (the trip’s time zone, e.g. Asia/Tokyo)');
	if (!cfg.window || !date.test(cfg.window.from || '') || !date.test(cfg.window.to || '') || cfg.window.from > cfg.window.to)
		p.push('window needs from ≤ to as YYYY-MM-DD');
	for (const t of cfg.full || []) if (!/^\d{2}:\d{2}$/.test(t)) p.push(`full time ${t} isn't HH:MM`);
	if (cfg.hourly && !(Array.isArray(cfg.hourly) && cfg.hourly.length === 2 && cfg.hourly.every(Number.isInteger)))
		p.push('hourly is [fromHour, toHour]');
	for (const [k, u] of Object.entries(cfg.forecastPages || {}))
		if (!/^https:\/\/tenki\.jp\/.+10days\.html$/.test(u)) p.push(`forecastPages.${k} isn't a tenki.jp 10days.html page`);
	for (const o of [].concat(cfg.jma || []))
		if (!/^\d{6}$/.test(o.office || '') || !o.areas) p.push('each jma entry needs a 6-digit office and areas');
	for (const s of cfg.status || [])
		if (!s.place || !/^https?:\/\//.test(s.url || '') || !['class', 'hours-time'].includes(s.kind))
			p.push(`status entry ${s.place || '?'} needs place, url and kind class|hours-time`);
	if (cfg.jr && !(Array.isArray(cfg.jr.areas) && cfg.jr.areas.length && cfg.jr.areas.every((a) => /^[1-5]$/.test(String(a)))))
		p.push('jr.areas is a list of JR Hokkaido areas, 1 to 5');
	if (cfg.roads && !/^\d{2}$/.test(String(cfg.roads.bureau || ''))) p.push('roads.bureau is the road information bureau code (81 for Hokkaido)');
	return p;
}

/** the planner's own settings (the push topic); an empty object when there are none */
export function readUserConfig(file = USER_CONFIG) {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'));
	} catch {
		return {};
	}
}
