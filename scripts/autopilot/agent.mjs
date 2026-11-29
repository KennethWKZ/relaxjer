// The full run's agent: `ccs claude --browser -p` reads official pages through the planner's signed-in Chrome and
// writes notices.json, nothing else (ADR-20261129-autopilot). The script around it snapshots every other trip file
// and puts back anything the agent changed, so its limits hold even if the prompt is ignored.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// reading tools only: no click, type, upload, download or eval in the planner's Chrome
export const BROWSER_TOOLS = [
	'browser_open_page',
	'browser_navigate',
	'browser_wait_for',
	'browser_get_visible_text',
	'browser_get_url_and_title',
	'browser_query',
	'browser_get_dom_snapshot',
	'browser_take_screenshot',
	'browser_close_page',
].map((t) => `mcp__ccs-browser__${t}`);
export const WEB_TOOLS = [
	'mcp__ccs-websearch__WebSearch',
	'mcp__plugin_context-mode_context-mode__ctx_index',
	'mcp__plugin_context-mode_context-mode__ctx_search',
	'WebSearch',
	'WebFetch',
];

/** the agent's one shell command: a screenshot saved as text, decoded into a picture it can Read (shot.mjs) */
export const SHOT_CMD = 'Bash(node scripts/autopilot/shot.mjs:*)';

/** the tools the agent may use without asking; everything else is denied (--permission-mode dontAsk) */
export function allowedTools(slug) {
	const notices = `trips/${slug}/notices.json`;
	return ['Read', 'Glob', 'Grep', `Edit(${notices})`, `Write(${notices})`, SHOT_CMD, ...WEB_TOOLS, ...BROWSER_TOOLS];
}

/**
 * The agent's MCP servers: only ccs's browser and web search, copied from the planner's user config (~/.claude.json,
 * where ccs registers them). Loading the planner's whole setup (global CLAUDE.md, rules, every MCP server) cost about
 * six times as much per turn, and the first trial run stopped after two pages to save budget.
 */
export function mcpConfig(claudeJson) {
	const all = (claudeJson && claudeJson.mcpServers) || {};
	const keep = Object.fromEntries(['ccs-browser', 'ccs-websearch'].filter((k) => all[k]).map((k) => [k, all[k]]));
	return { mcpServers: keep };
}

/** the command line for one agent run */
export function agentArgs({ slug, prompt, mcpFile = null, maxTurns = 80, budgetUsd = 6 }) {
	return [
		'claude',
		'--browser',
		'-p',
		prompt,
		// lean: this repo's settings and hooks only, no slash commands, only the MCP servers above
		'--setting-sources',
		'project',
		'--disable-slash-commands',
		...(mcpFile ? ['--strict-mcp-config', '--mcp-config', mcpFile] : []),
		'--output-format',
		'json',
		'--max-turns',
		String(maxTurns),
		'--max-budget-usd',
		String(budgetUsd),
		'--permission-mode',
		'dontAsk',
		'--allowedTools',
		allowedTools(slug).join(','),
	];
}

/**
 * What the agent checks: the stops and food options of the next `days` trip days, each with the page to read.
 * Plain lines, so the prompt stays readable; nothing here leaves the laptop except through the agent's own fetches.
 */
export function checkList(trip, extra, fromDate, days, links = {}) {
	const dates = trip.DAYS.map((d) => d.date)
		.filter((d) => d >= fromDate)
		.slice(0, days);
	const lines = [];
	for (const day of trip.DAYS.filter((d) => dates.includes(d.date))) {
		lines.push(`## ${day.date}`);
		const seen = new Set();
		for (const s of day.schedule || []) {
			const key = s.place;
			if (!key || seen.has(key) || !trip.PLACES[key]) continue;
			seen.add(key);
			const p = trip.PLACES[key];
			const site = p.site || p.url || '';
			lines.push(`- place ${key}: ${Array.isArray(p.name) ? p.name.join(' / ') : p.name || key}${site ? ` · ${site}` : ''}`);
		}
		const name = (k) => {
			const p = trip.PLACES[k];
			return p ? (Array.isArray(p.name) ? p.name[1] || p.name[0] : p.name || k) : k;
		};
		const drives = (day.route || []).filter((r) => Array.isArray(r) && r[2] === 'driving');
		for (const [a, b] of drives)
			lines.push(
				`- drive ${name(a)} → ${name(b)}: check road closures on the way${links.roads ? ` (${links.roads})` : ''}; a closure goes on place ${b}`,
			);
		const slots = new Set((day.foodSlots || []).map((x) => String(x).split(':')[0]));
		for (const f of (extra.food || []).filter((f) => slots.has(f.slot))) {
			if ((f.closed_dates || []).includes(day.date)) continue;
			lines.push(`- food ${f.name_trad}: hours ${f.hours_en || '?'} · ${f.site || f.source_url || ''}`);
		}
	}
	return { dates, text: lines.join('\n') };
}

/** the agent's prompt: the template with the trip's slug, today and the list filled in */
export function buildPrompt(template, { slug, today, list }) {
	return template.replaceAll('{{slug}}', slug).replaceAll('{{today}}', today).replaceAll('{{list}}', list);
}

const SKIP = new Set(['notices.json', '.autopilot', '.cache', 'dist', 'share']);

/** the trip files the agent must not touch, as relative path → sha256; `copyTo` also keeps a copy to put back */
export function tripHashes(tripDir, copyTo = null) {
	const out = {};
	const walk = (rel) => {
		for (const name of fs.readdirSync(path.join(tripDir, rel))) {
			if (!rel && SKIP.has(name)) continue;
			const r = path.join(rel, name);
			const abs = path.join(tripDir, r);
			const st = fs.statSync(abs);
			if (st.isDirectory()) walk(r);
			else if (st.size < 20_000_000) {
				const buf = fs.readFileSync(abs);
				out[r] = crypto.createHash('sha256').update(buf).digest('hex');
				if (copyTo) {
					fs.mkdirSync(path.dirname(path.join(copyTo, r)), { recursive: true });
					fs.writeFileSync(path.join(copyTo, r), buf);
				}
			}
		}
	};
	walk('');
	return out;
}

/** put back what the agent changed or removed, delete what it added; returns the paths it touched */
export function restore(tripDir, backupDir, before) {
	const after = tripHashes(tripDir);
	const touched = [];
	for (const [r, h] of Object.entries(before)) {
		if (after[r] !== h) {
			fs.mkdirSync(path.dirname(path.join(tripDir, r)), { recursive: true });
			fs.copyFileSync(path.join(backupDir, r), path.join(tripDir, r));
			touched.push(r);
		}
	}
	for (const r of Object.keys(after)) {
		if (!(r in before)) {
			fs.rmSync(path.join(tripDir, r));
			touched.push(r);
		}
	}
	return touched;
}
