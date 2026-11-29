// scripts/autopilot (ADR-20261129-autopilot): the schedule in the trip's time zone, the readers of tenki.jp, status
// pages and JMA's warnings, the agent's limits (kinds, sources, owner's word, files it may touch), "worth a publish",
// and the launchd plists. Synthetic pages and places only: no network, no real trip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addDays, dueRun, inWindow, localParts } from '../../scripts/autopilot/clock.mjs';
import { mergeForecast, parseTenki10, saneDay, telopCode } from '../../scripts/autopilot/tenki.mjs';
import { readStatus, statusNotice, textByClass } from '../../scripts/autopilot/status.mjs';
import { activeWarnings, warningsKey } from '../../scripts/autopilot/warnings.mjs';
import { mergeNotices, noticesKey, validNotices } from '../../scripts/autopilot/notices.mjs';
import { forecastReasons, publishReasons } from '../../scripts/autopilot/change.mjs';
import { agentArgs, allowedTools, buildPrompt, checkList, mcpConfig, restore, SHOT_CMD, tripHashes } from '../../scripts/autopilot/agent.mjs';
import { decodeShot, isSavedShot, saveShot } from '../../scripts/autopilot/shot.mjs';
import { checkTripConfig } from '../../scripts/autopilot/config.mjs';
import { pushText } from '../../scripts/autopilot/notify.mjs';
import { googleSpend, parseArgs, run } from '../../scripts/autopilot/run.mjs';
import { isLaunchdRun, JOB_ENV, jobs, plist } from '../../scripts/autopilot/launchd.mjs';
import { applyNotices } from '../../engine/notices.mjs';
import { areaUrl, jrNotice, jrStops, overview, troubledLines } from '../../scripts/autopilot/jr.mjs';
import * as Roads from '../../scripts/autopilot/roads.mjs';

const cfg = { tz: 'Asia/Tokyo', window: { from: '2030-02-01', to: '2030-02-05' } };
const at = (local) => new Date(`${local}+09:00`);

test('autopilot clock: runs are picked in the trip’s time zone, once per slot, and only inside the window', () => {
	assert.deepEqual(
		localParts(new Date('2030-02-01T20:30:00Z'), 'Asia/Tokyo'),
		{ date: '2030-02-02', hour: 5, minute: 30 },
		'UTC evening is the next morning in Tokyo',
	);
	assert.equal(addDays('2030-02-28', 1), '2030-03-01');
	assert.equal(inWindow('2030-02-05', cfg.window), true);
	assert.equal(inWindow('2030-02-06', cfg.window), false);
	assert.equal(dueRun(at('2030-01-31T05:30'), cfg).mode, null, 'before the trip');
	assert.deepEqual(dueRun(at('2030-02-02T05:31'), cfg), { mode: 'full', slot: '2030-02-02 05:30', date: '2030-02-02' });
	assert.equal(dueRun(at('2030-02-02T07:10'), cfg, { full: ['2030-02-02 05:30'] }).mode, 'hourly', 'the morning slot done: the hourly run');
	assert.equal(
		dueRun(at('2030-02-02T07:40'), cfg, { full: ['2030-02-02 05:30'], hourly: ['2030-02-02 07'] }).mode,
		null,
		'the same hour twice does nothing',
	);
	assert.equal(dueRun(at('2030-02-02T07:40'), cfg, {}).mode, 'full', 'a laptop that woke late still catches the morning run');
	assert.equal(dueRun(at('2030-02-02T23:00'), cfg, { full: ['2030-02-02 05:30', '2030-02-02 18:00'] }).mode, null, 'no hourly run at night');
});

// the shape of tenki.jp's 2-week page, with made-up values
const day = (md, telop, hi, lo, prob, mm, snow, wind) => `<dd class="forecast10days-actab"> <div class="days">${md}(<span>日</span>)</div>
 <div class="forecast"><span class="forecast-telop">${telop}</span></div>
 <div class="temp"><span class="high-temp">${hi}&#8451;</span><span class="low-temp">${lo}&#8451;</span></div>
 <div class="prob-precip">${prob}%</div> <div class="precip">${mm}mm</div>
 <dd class="snow_fall-item"> <span class="past">---</span> ${snow.map((s) => `<span><span>${s}cm</span></span>`).join(' ')} </dd>
 <dd class="wind-item"> ${wind.map((w) => `<span><span>${w}m/s</span></span>`).join(' ')} </dd>`;
const PAGE = `<dl class="forecast10days-list">${day('12月31日', '雪のち曇', -1, -6, 60, 3, [2, 3], [4, 9])}${day('1月1日', '晴時々曇', 2, -4, 10, 0, [0], [3])}${day('1月2日', '???', 99, -99, 10, 0, [0], [3])}</dl>`;

test('autopilot tenki.jp: days, the year rolling into January, snow and wind from the 6-hour blocks, and a broken day refused', () => {
	const d = parseTenki10(PAGE, 2029);
	assert.deepEqual(Object.keys(d), ['2029-12-31', '2030-01-01', '2030-01-02']);
	assert.deepEqual(d['2029-12-31'], { tmax: -1, tmin: -6, rain: 60, mm: 3, snow: 5, wind: 9, code: 73, telop: '雪のち曇' });
	assert.equal(d['2030-01-01'].code, 2, 'sunny with clouds');
	assert.equal(saneDay(d['2030-01-02']), false, 'an impossible temperature and an unknown weather are not trusted');
	assert.equal(telopCode('曇のち雨'), 61);
	assert.equal(telopCode('大雪'), 75);
	assert.deepEqual(parseTenki10('<html>a new layout</html>', 2030), {}, 'a changed page gives no days, never a guess');
	const prev = { checked: '2029-12-30', days: { '2029-12-31': { sapporo: { tmax: 0, tmin: -3, code: 3 } } }, source: 'open-meteo' };
	const { forecast, n } = mergeForecast(prev, { otaru: d }, ['2029-12-31', '2030-01-02'], '2029-12-31');
	assert.equal(n, 1, 'only trip dates, only sane days');
	assert.equal(forecast.source, 'tenki.jp');
	assert.equal(forecast.days['2029-12-31'].sapporo.tmax, 0, 'another spot stays as it was');
	assert.equal(forecast.days['2029-12-31'].otaru.src, 'tenki');
	assert.equal(forecast.days['2029-12-31'].otaru.telop, undefined);
	assert.equal(prev.days['2029-12-31'].otaru, undefined, 'the previous forecast is not changed in place');
	assert.equal(
		mergeForecast(prev, { otaru: d }, ['2029-12-31'], '2029-12-31', '2029-12-30T20:30:00.000Z').forecast.at,
		'2029-12-30T20:30:00.000Z',
		'the read time, for the page',
	);
	assert.equal(mergeForecast({ ...prev, at: 'x' }, {}, ['2029-12-31'], '2029-12-31', 'y').forecast.at, 'x', 'nothing read: the old time stays');
});

test('autopilot status pages: a status block by its class, today’s hours, and a page that changed shape', () => {
	const html = '<ul><li class="x-status__label is-red">運休中</li><li class="x-status__hours">強風の為、一時運休</li></ul>';
	assert.equal(textByClass(html, 'x-status__label'), '運休中');
	const src = { place: 'hill', url: 'https://example.org/', kind: 'class', label: 'x-status__label', detail: 'x-status__hours' };
	const st = readStatus(html, src);
	assert.deepEqual(st, { state: 'closed', label: '運休中', detail: '強風の為、一時運休' });
	const n = statusNotice(src, st, '2030-02-02', '2030-02-02');
	assert.equal(n.kind, 'closed');
	assert.equal(n.owner, true);
	assert.equal(n.id, 'status:hill:2030-02-02');
	assert.equal(readStatus('<p>new site</p>', src), null);
	assert.equal(
		statusNotice(src, readStatus('<li class="x-status__label">営業中</li>', src), '2030-02-02', '2030-02-02'),
		null,
		'open as usual says nothing',
	);
	const hours = readStatus('<time datetime="2030-02-02T10:30">10:30</time>〜<time datetime="2030-02-02T15:30">15:30</time>', { kind: 'hours-time' });
	assert.deepEqual(hours, { state: 'hours', hours: '10:30–15:30' });
	assert.equal(statusNotice({ place: 'zoo', url: 'https://example.org', usualHours: '10:30–15:30' }, hours, '2030-02-02', '2030-02-02'), null);
	assert.equal(
		statusNotice({ place: 'zoo', url: 'https://example.org', usualHours: '09:30–17:00' }, hours, '2030-02-02', '2030-02-02').kind,
		'hours',
	);
});

test('autopilot JMA warnings: the newest report’s active codes per area, unknown codes kept plain', () => {
	const reports = [
		{ reportDatetime: '2030-02-01T05:00:00+09:00', warning: { class20Items: [{ areaCode: 'A', kinds: [{ code: '06', status: '発表' }] }] } },
		{
			reportDatetime: '2030-02-02T05:00:00+09:00',
			warning: {
				class20Items: [
					{
						areaCode: 'A',
						kinds: [
							{ code: '12', status: '継続' },
							{ code: '06', status: '解除' },
						],
					},
					{ areaCode: 'B', kinds: [{ status: '発表警報・注意報はなし' }] },
					{ areaCode: 'C', kinds: [{ code: '99', status: '発表' }] },
				],
			},
		},
	];
	const w = activeWarnings(reports, ['A', 'B', 'C']);
	assert.deepEqual(
		w.areas.A.map((k) => k.code),
		['12'],
	);
	assert.equal(w.areas.A[0].en, 'Heavy snow advisory');
	assert.deepEqual(w.areas.B, []);
	assert.equal(w.areas.C[0].en, 'Weather warning or advisory', 'an unknown code is never given a guessed name');
	assert.equal(warningsKey(w), 'A:12|B:|C:99');
	assert.equal(activeWarnings({ old: 'shape' }, ['A']), null);
});

const tripDates = ['2030-02-01', '2030-02-02'];
const placeKeys = new Set(['hill', 'Ramen Shop']);
const good = {
	date: '2030-02-02',
	place: 'hill',
	kind: 'notice',
	text: ['缆车可能停', 'Ropeway may stop'],
	source: 'https://example.org',
	owner: false,
	checked: '2030-02-01',
	by: 'agent',
};

test('autopilot notices: the agent’s limits are enforced, not trusted', () => {
	const { kept, dropped } = validNotices(
		[
			good,
			{ ...good, kind: 'closed', owner: false },
			{ ...good, kind: 'closed', owner: true, place: 'Ramen Shop' },
			{ ...good, kind: 'move-stop' },
			{ ...good, place: 'somewhere else' },
			{ ...good, date: '2030-03-01' },
			{ ...good, source: '' },
			{ ...good, text: ['only one'] },
			{ ...good, kind: 'hours', owner: true },
		],
		{ placeKeys, tripDates },
	);
	assert.equal(kept.length, 2);
	assert.equal(kept[0].id, 'agent:hill:2030-02-02:notice', 'an id is made when missing');
	assert.deepEqual(
		dropped.map((d) => d.why.split(' ')[0]),
		['closed', 'kind', 'place', 'date', 'no', 'text', 'hours'],
	);
	const s = { ...good, id: 'status:hill:2030-02-02', by: 'status', kind: 'closed', owner: true };
	assert.equal(mergeNotices([{ ...s, text: ['旧', 'old'] }], [s]).length, 1, 'a status notice replaces the same day’s');
	assert.equal(noticesKey([{ ...good, checked: 'x' }]), noticesKey([{ ...good, checked: 'y' }]), 'a new checked date alone is no change');
});

test('autopilot: only a meaningful change is worth a publish', () => {
	const f = (o) => ({ days: { '2030-02-02': { s: { tmax: 0, tmin: -5, rain: 10, code: 1, snow: 0, wind: 3, ...o } } } });
	assert.deepEqual(forecastReasons(f(), f({ tmax: 2 }), ['2030-02-02']), [], 'two degrees is drift');
	assert.equal(forecastReasons(f(), f({ tmax: 3 }), ['2030-02-02']).length, 1);
	assert.match(forecastReasons(f(), f({ code: 73, rain: 70 }), ['2030-02-02'])[0], /rain or snow now expected/);
	assert.match(forecastReasons(f(), f({ wind: 12 }), ['2030-02-02'])[0], /wind/);
	assert.match(forecastReasons(f({ snow: 2 }), f({ snow: 15 }), ['2030-02-02'])[0], /snow/);
	assert.match(forecastReasons({ days: {} }, f(), ['2030-02-02'])[0], /first forecast/);
	const prev = { noticesKey: 'a', warningsKey: '', forecast: f() };
	assert.deepEqual(publishReasons(prev, { noticesKey: 'a', warningsKey: '', forecast: f() }, ['2030-02-02']), []);
	assert.deepEqual(publishReasons(prev, { noticesKey: 'b', warningsKey: 'A:06', forecast: f() }, ['2030-02-02']), [
		'notices changed',
		'official warnings changed',
	]);
	const g = (checked) => ({ ...f(), checked });
	assert.deepEqual(
		publishReasons({ ...prev, forecast: g('2030-02-01') }, { noticesKey: 'a', warningsKey: '', forecast: g('2030-02-02') }, ['2030-02-02']),
		["today's forecast"],
		'a new day publishes once, so "checked yesterday" on the page means the refresh stopped',
	);
	assert.deepEqual(
		publishReasons({ ...prev, forecast: g('2030-02-02') }, { noticesKey: 'a', warningsKey: '', forecast: g('2030-02-02') }, ['2030-02-02']),
		[],
	);
});

test('autopilot agent: reading tools only, notices.json the one file it may write, and every other change put back', () => {
	const tools = allowedTools('demo');
	assert.ok(tools.includes('Write(trips/demo/notices.json)'));
	assert.ok(
		!tools.some((t) => /browser_(click|type|eval|set_file_input|drag|press_key)/.test(t)),
		'no clicking, typing or eval in the planner’s Chrome',
	);
	assert.ok(!tools.includes('Bash') && !tools.includes('Edit') && !tools.includes('Write'));
	assert.deepEqual(
		tools.filter((t) => t.startsWith('Bash')),
		[SHOT_CMD],
		'one shell command: a saved screenshot decoded into a picture',
	);
	assert.equal(SHOT_CMD, 'Bash(node scripts/autopilot/shot.mjs:*)');
	const args = agentArgs({ slug: 'demo', prompt: 'P' });
	assert.deepEqual(args.slice(0, 4), ['claude', '--browser', '-p', 'P']);
	assert.ok(args.includes('dontAsk'), 'nothing waits for a person');
	assert.ok(!args.includes('--strict-mcp-config'), 'no MCP file, no strict MCP');
	const lean = agentArgs({ slug: 'demo', prompt: 'P', mcpFile: '/w/agent-mcp.json' });
	assert.deepEqual(lean.slice(lean.indexOf('--setting-sources'), lean.indexOf('--setting-sources') + 6), [
		'--setting-sources',
		'project',
		'--disable-slash-commands',
		'--strict-mcp-config',
		'--mcp-config',
		'/w/agent-mcp.json',
	]);
	assert.deepEqual(
		mcpConfig({ mcpServers: { 'ccs-browser': { command: 'node' }, linear: { url: 'x' }, 'ccs-websearch': { command: 'node' } } }),
		{
			mcpServers: { 'ccs-browser': { command: 'node' }, 'ccs-websearch': { command: 'node' } },
		},
		'only the browser and web search reach the agent: no tracker, no notes, no other account',
	);
	assert.equal(buildPrompt('{{slug}} {{today}}\n{{list}}', { slug: 'demo', today: '2030-02-02', list: '- x' }), 'demo 2030-02-02\n- x');
	const trip = {
		DAYS: [
			{ date: '2030-02-01', schedule: [{ place: 'hill' }], foodSlots: ['d1-lunch'] },
			{
				date: '2030-02-02',
				schedule: [{ place: 'hill' }, { place: 'nowhere' }],
				foodSlots: ['d2-dinner:supper'],
				route: [
					['hotel', 'hill', 'driving'],
					['hill', 'hotel', 'walking'],
				],
			},
		],
		PLACES: { hill: { name: ['山', 'Hill'], site: 'https://example.org/hill' } },
	};
	const extra = {
		food: [
			{ slot: 'd2-dinner', name_trad: 'Ramen Shop', hours_en: '11–20', source_url: 'https://example.org/r' },
			{ slot: 'd2-dinner', name_trad: 'Shut', closed_dates: ['2030-02-02'] },
		],
	};
	const { dates, text } = checkList(trip, extra, '2030-02-02', 3, { roads: 'https://example.org/roads' });
	assert.match(text, /drive hotel → Hill: check road closures on the way \(https:\/\/example\.org\/roads\); a closure goes on place hill/);
	assert.doesNotMatch(text, /drive Hill → hotel/, 'a walk is not a drive');
	assert.deepEqual(dates, ['2030-02-02']);
	assert.match(text, /place hill: 山 \/ Hill · https:\/\/example\.org\/hill/);
	assert.match(text, /food Ramen Shop/);
	assert.doesNotMatch(text, /Shut|nowhere/, 'a place already closed that day, or unknown, is not asked about');

	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ap-'));
	const backup = path.join(dir, '..', `${path.basename(dir)}-backup`);
	fs.writeFileSync(path.join(dir, 'data.js'), 'const A = 1;');
	fs.writeFileSync(path.join(dir, 'notices.json'), '{}');
	fs.mkdirSync(path.join(dir, 'img'));
	fs.writeFileSync(path.join(dir, 'img', 'a.txt'), 'a');
	const before = tripHashes(dir, backup);
	assert.deepEqual(Object.keys(before).sort(), ['data.js', path.join('img', 'a.txt')], 'notices.json is the agent’s; it is not snapshotted');
	fs.writeFileSync(path.join(dir, 'data.js'), 'const A = 2;');
	fs.writeFileSync(path.join(dir, 'notices.json'), '{"notices":[]}');
	fs.writeFileSync(path.join(dir, 'new.js'), 'x');
	fs.rmSync(path.join(dir, 'img', 'a.txt'));
	assert.deepEqual(restore(dir, backup, before).sort(), ['data.js', path.join('img', 'a.txt'), 'new.js']);
	assert.equal(fs.readFileSync(path.join(dir, 'data.js'), 'utf8'), 'const A = 1;');
	assert.equal(fs.readFileSync(path.join(dir, 'notices.json'), 'utf8'), '{"notices":[]}', 'what it may write stays');
	assert.equal(fs.existsSync(path.join(dir, 'new.js')), false);
	fs.rmSync(dir, { recursive: true });
	fs.rmSync(backup, { recursive: true });
});

test('autopilot shot: a screenshot saved as text becomes a picture in .cache/shots, and nothing else is read', () => {
	// a 3×5 PNG's first bytes (signature, then the IHDR chunk with its width and height) are all the decoder reads
	const png = Buffer.alloc(33);
	Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
	png.writeUInt32BE(13, 8);
	png.write('IHDR', 12, 'latin1');
	png.writeUInt32BE(3, 16);
	png.writeUInt32BE(5, 20);
	const b64 = (b) => Buffer.concat([b, Buffer.alloc(90)]).toString('base64'); // a real picture runs on past its header
	const shot = decodeShot(`[{"type":"image","mimeType":"image/png","data":"${b64(png)}"}]`);
	assert.equal(shot.ext, 'png');
	assert.deepEqual([shot.width, shot.height], [3, 5]);
	// a JPEG: its size from the first start-of-frame segment (after an APP0 segment)
	const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20]);
	assert.deepEqual((({ ext, width, height }) => ({ ext, width, height }))(decodeShot(b64(jpg))), { ext: 'jpg', width: 800, height: 600 });
	assert.equal(decodeShot('no picture here'), null);

	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rj-shot-'));
	const results = path.join(tmp, 'tool-results');
	fs.mkdirSync(results);
	const saved = path.join(results, 'mcp-ccs-browser-browser_take_screenshot-1795973991831-jcrybl.txt');
	fs.writeFileSync(saved, `[{"type":"image","data":"${b64(png)}"}]`);
	const out = path.join(tmp, 'shots');
	assert.ok(isSavedShot(saved));
	assert.match(saveShot(saved, { dir: out }), /mcp-ccs-browser-browser_take_screenshot-1795973991831-jcrybl\.png \(3×5\)$/);
	assert.ok(fs.existsSync(path.join(out, 'mcp-ccs-browser-browser_take_screenshot-1795973991831-jcrybl.png')));
	// only Claude Code's saved screenshots: not a trip file, not a key, not one outside a tool-results folder
	for (const f of ['trips/demo/data.js', path.join(tmp, 'mcp-ccs-browser-browser_take_screenshot-1.txt'), path.join(results, 'notes.txt')])
		assert.throws(() => saveShot(f, { dir: out }), /not a screenshot/, f);
	fs.writeFileSync(path.join(results, 'mcp-ccs-browser-browser_take_screenshot-2.txt'), 'text only');
	assert.throws(() => saveShot(path.join(results, 'mcp-ccs-browser-browser_take_screenshot-2.txt'), { dir: out }), /no PNG or JPEG/);
	fs.rmSync(tmp, { recursive: true, force: true });
});

test('autopilot run: arguments, the Google spend read from a refresh, the trip’s settings checked, a push with no trip detail', () => {
	assert.deepEqual(parseArgs(['--trip', 'trips/demo']), { trip: 'trips/demo', mode: 'auto', dry: false, noAgent: false, now: null });
	assert.equal(parseArgs(['--trip', 'trips/demo', '--mode', 'full', '--dry-run']).dry, true);
	assert.throws(() => parseArgs(['--mode', 'full']), /usage/);
	assert.throws(() => parseArgs(['--trip', 'x', '--mode', 'publish']), /usage/);
	assert.equal(googleSpend('new Google calls: 37, about US$0.83 at list price, before the free monthly amounts'), 0.83);
	assert.equal(googleSpend('new Google calls: 0: everything came from the cache'), 0);
	assert.deepEqual(checkTripConfig({ ...cfg, forecastPages: { a: 'https://tenki.jp/forecast/1/2/3/4/10days.html' } }), []);
	assert.equal(checkTripConfig({ window: { from: '2030-02-05', to: '2030-02-01' }, forecastPages: { a: 'https://example.org' } }).length, 3);
	assert.equal(pushText('publish failed', 'The live page is unchanged.'), 'RelaxJer autopilot: publish failed. The live page is unchanged.');
});

test('autopilot launchd: two jobs, full paths, herdr’s ccs wrapper, and the planner installs them', () => {
	const js = jobs({ slug: 'demo', trip: 'trips/demo', node: '/n/node', home: '/h', root: '/r' });
	assert.deepEqual(
		js.map((j) => [j.label, j.interval, j.args.at(-1)]),
		[
			['local.relaxjer.autopilot.demo', 900, 'auto'],
			['local.relaxjer.autopilot-watchdog.demo', 1800, 'watchdog'],
		],
	);
	assert.equal(js[0].env.RELAXJER_CCS, '/h/.herdr-shims/ccs');
	assert.ok(js[0].env.PATH.startsWith('/h/.herdr-shims:'));
	const x = plist(js[0]);
	assert.match(x, /<string>\/n\/node<\/string>/);
	assert.match(x, /<key>StartInterval<\/key>\s*<integer>900<\/integer>/);
	assert.doesNotMatch(x, /--dry-run/);
	assert.deepEqual(
		js.map((j) => j.env[JOB_ENV]),
		['local.relaxjer.autopilot.demo', 'local.relaxjer.autopilot-watchdog.demo'],
		'each plist carries its own job’s marker',
	);
	assert.match(x, /<key>RELAXJER_AUTOPILOT_JOB<\/key>\s*<string>local\.relaxjer\.autopilot\.demo<\/string>/);
});

test('autopilot: only the trip’s launchd job runs for real; anything else must be a dry run', async () => {
	const job = { [JOB_ENV]: 'local.relaxjer.autopilot.demo' };
	assert.equal(isLaunchdRun({ env: job, ppid: 1, slug: 'demo' }), true);
	assert.equal(isLaunchdRun({ env: { [JOB_ENV]: 'local.relaxjer.autopilot-watchdog.demo' }, ppid: 1, slug: 'demo' }), true);
	assert.equal(isLaunchdRun({ env: job, ppid: 4242, slug: 'demo' }), false, 'not started by launchd itself');
	assert.equal(isLaunchdRun({ env: { ...job, CLAUDECODE: '1' }, ppid: 1, slug: 'demo' }), false, 'inside Claude Code');
	assert.equal(isLaunchdRun({ env: job, ppid: 1, slug: 'other' }), false, 'another trip’s job');
	assert.equal(isLaunchdRun({ env: {}, ppid: 1, slug: 'demo' }), false, 'no marker');
	// this test runs under node --test, never launchd: a real run refuses before it reads or writes anything
	await assert.rejects(run(['--trip', 'trips/demo-does-not-exist'], { log: () => {} }), /only the launchd job runs .* for real/);
});

test('autopilot at build time: a closed notice on the owner’s word folds into closed_dates; others only ship', () => {
	const extra = { food: [{ name_trad: 'Ramen Shop', closed_dates: ['2030-02-03'] }] };
	const geo = { places: { hill: {} } };
	const added = applyNotices(
		[
			{ kind: 'closed', owner: true, place: 'Ramen Shop', date: '2030-02-02' },
			{ kind: 'closed', owner: true, place: 'Ramen Shop', date: '2030-02-03' },
			{ kind: 'closed', owner: true, place: 'hill', date: '2030-02-02' },
			{ kind: 'closed', owner: false, place: 'hill', date: '2030-02-01' },
			{ kind: 'notice', owner: true, place: 'hill', date: '2030-02-01' },
		],
		extra,
		geo,
	);
	assert.deepEqual(
		added,
		[
			['Ramen Shop', '2030-02-02', ['food']],
			['hill', '2030-02-02', ['geo']],
		],
		'only what a notice added, and where: the 3rd was in the data already, so a cleared notice never reopens it',
	);
	assert.deepEqual(extra.food[0].closed_dates, ['2030-02-02', '2030-02-03']);
	assert.deepEqual(geo.places.hill.closed_dates, ['2030-02-02']);
});

test('autopilot JR: a day’s JR stops, the lines in trouble from the operator’s own status file, one notice per place', () => {
	const day = {
		schedule: [
			{ t: '08:40', what: ['JR 去海边', 'JR to the coast'], place: 'stnA' },
			{ t: '10:00', what: ['特急去北边', 'Limited express north'], place: 'stnB' },
			{ t: '12:00', what: ['午饭', 'Lunch'], place: 'cafe' },
			{ t: '13:00', what: ['回去', 'Back'], place: 'stnC', icon: 'train' },
			{ t: '14:00', what: ['JR 没地点', 'JR, no place'] },
		],
	};
	assert.deepEqual(
		jrStops(day).map((x) => x.place),
		['stnA', 'stnB', 'stnC'],
		'a stop with no place can’t carry a notice',
	);
	const file = (s) => ({ today: { senkuStatus: s, gaikyo: [{ honbun: '現在、遅れに関する情報はありません。' }] } });
	assert.deepEqual(troubledLines(file({ express: 0, airport: 0, muroran: 1 }), 1), [], 'a line outside the area: not this area’s');
	assert.deepEqual(
		troubledLines(file({ express: 0, airport: 1, hakochise: 2 }), 1).map((l) => l.en),
		['Rapid Airport'],
		'1 is trouble; 2 is outside service hours',
	);
	assert.equal(troubledLines({ today: {} }, 1), null, 'a changed file: null, never a guess');
	assert.equal(overview(file({})), '', '"no delays" says nothing');
	assert.equal(overview({ today: { gaikyo: [{ honbun: 'Heavy snow: some trains cancelled.' }] } }), 'Heavy snow: some trains cancelled.');
	assert.equal(areaUrl(2, true), 'https://www3.jrhokkaido.co.jp/webunkou/json/area/area_02_en.json');
	const lines = troubledLines(file({ airport: 1, express: 1 }), 1);
	const n = jrNotice({ place: 'stnA', date: '2030-02-02', checked: '2030-02-02', lines, area: 1, said: '' });
	assert.equal(n.kind, 'notice', 'a train in trouble never closes a place');
	assert.equal(n.owner, true);
	assert.equal(n.by, 'status');
	assert.match(n.text[1], /on the Rapid Airport, Limited express\. Check its service status/);
	assert.match(n.source, /area_spo\.html$/);
	assert.equal(jrNotice({ place: 'stnA', date: '2030-02-02', lines: [], area: 1 }), null, 'every line running: no notice');
});

test('autopilot roads: the closure list, where each one is, and only a full closure in force on the drive’s own roads', () => {
	const row = (id, kind, road, from, to, start, end, cause, icon = 'icon_stop.png') =>
		`<tr><td id="tukoKiseiDetail${id}" rowspan="2" class="smt_ud1 " onclick="x"><img src="./../img/icon/pcsp/${icon}"><br><div>${kind}</div><br></td>
<td rowspan="2" class="smt_ud2 " >${road}</td><td class="smt_ud3 ">始：${from} <span id="kaishi${id}" class="strFull strFull-kisei">${from}</span></td>
<td class="smt_ud5 ">${start}</td><td class="smt_ud5 ">${end}</td><td rowspan="2" class="smt_ud7 ">1.00<br />(km)</td>
<td rowspan="2" class="smt_ud8 ">${cause}</td></tr><tr><td class="smt_ud4 ">終：${to}</td><td class="smt_ud6 ">10:00</td><td class="smt_ud6 ">--:--:--</td></tr>`;
	const html = [
		row('a1', '通行止', '道道9001号 山越線', '峠の入口', '峠の出口', '2030/02/01', '--/--/--', '気象条件'),
		row('a2', '車線規制', '国道901号', '一丁目', '二丁目', '2030/01/01', '2030/03/01', '工事'),
		row('a3', '通行止', '国道902号', '北の端', '南の端', '2030/01/01', '2030/03/01', '気象条件', 'icon_stop_winter.png'),
		row('a7', '通行止', '国道902号', '橋', '橋', '2030/02/02', '--/--/--', '災害等'),
		row('a8', '通行止', '国道902号', '古い所', '古い所', '2030/01/20', '--/--/--', '気象条件'),
		row('a4', '通行止', '道道9001号 山越線', '遠い所', '更に遠い所', '2030/01/01', '2030/03/01', '災害等'),
		row('a5', '通行止', '道道9001号 山越線', '後の所', '後の所', '2030/02/10', '2030/03/01', '工事'),
		row('a6', '通行止', '道道9001号 山越線', '終点の先のゲート', '山頂', '2029/11/01', '2030/04/20', '気象条件', 'icon_stop_winter.png'),
	].join('');
	const list = Roads.parseClosureList(html);
	assert.equal(list.length, 8);
	assert.deepEqual(list[0], {
		id: 'a1',
		kind: '通行止',
		winter: false,
		road: '道道9001号 山越線',
		from: '峠の入口',
		to: '峠の出口',
		start: '2030-02-01',
		end: null,
		cause: '気象条件',
	});
	assert.equal(list[2].winter, true);
	assert.equal(Roads.jsonFolder('src="../backup/20300101120000/AbC123/x.js"'), 'backup/20300101120000/AbC123/');
	assert.equal(Roads.jsonFolder('<html>a new layout</html>'), null);
	assert.equal(Roads.meshOf(43.06, 141.35), '6441');
	assert.deepEqual(Roads.meshesFor({ lat: 43.06, lng: 141.35 }, { lat: 43.8, lng: 142.4 }), ['6441', '6442', '6541', '6542']);
	const a = { lat: 43.1, lng: 141.1 };
	const b = { lat: 43.1, lng: 141.5 };
	const pt = (id, lat, lng) => ({ same_tukokisei_info_id: id, iconData: { point: [String(lng), String(lat)] } });
	const points = Roads.pointsById([
		[
			pt('a1', 43.12, 141.3),
			pt('a2', 43.1, 141.3),
			pt('a3', 43.11, 141.2),
			pt('a5', 43.1, 141.25),
			pt('a6', 43.1, 141.56),
			pt('a7', 43.09, 141.4),
			pt('a8', 43.1, 141.35),
		],
		[pt('a4', 44.5, 141.3)],
	]);
	const leg = {
		via: '国道902号',
		roads: [
			[2, '道道9001号に入る'],
			[9, '国道901号に入る'],
		],
	};
	assert.deepEqual([...Roads.routeRoads(leg)].sort(), ['P9001', 'R901', 'R902']);
	assert.equal(Roads.closureRoad('道道9001号 山越線'), 'P9001');
	const found = Roads.closuresOnDrive({ closures: list, points, leg, a, b, date: '2030-02-02' });
	assert.deepEqual(
		found.map((c) => c.id),
		['a1', 'a7'],
		'not a lane closure (a2), a winter closure (a3), far off the line (a4), starting later (a5), past the end of the drive (a6) or begun before the last 3 days (a8)',
	);
	assert.deepEqual(
		Roads.closuresOnDrive({ closures: list, points, leg: { roads: [[1, '国道9号に入る']] }, a, b, date: '2030-02-02' }),
		[],
		'not its roads',
	);
	const n = Roads.roadNotice({ place: 'inn', date: '2030-02-02', checked: '2030-02-02', found, bureau: '81' });
	assert.equal(n.id, 'road:inn:2030-02-02');
	assert.equal(n.kind, 'notice');
	assert.match(n.text[0], /道道9001号 山越線 峠の入口 → 峠の出口 気象条件封路，另有 1 处/);
	assert.match(n.text[1], /is closed \(weather\), and 1 more/);
	assert.match(Roads.roadNotice({ place: 'inn', date: '2030-02-02', found: [list[2]], bureau: '81' }).text[1], /closed for the winter/);
	assert.match(n.source, /pcTukokisei_81_1\.html$/);
});

test('autopilot roads: only the drives setting off in the next 2 hours, timed the way the pipeline times them', () => {
	const day = {
		schedule: [
			{ t: '08:00', what: ['早餐', 'Breakfast'], place: 'hotel' },
			{ t: '~09:00–09:40', what: ['开车', 'Drive'] },
			{ t: '10:00', what: ['山', 'Hill'], place: 'hill' },
			{ t: '13:00', what: ['湖', 'Lake'], place: 'lake' },
			{ t: '15:00', what: ['回酒店', 'Back'], place: 'hotel' },
		],
		route: [
			['hotel', 'hill', 'driving'],
			['hill', 'lake', 'walking'],
			['lake', 'hotel', 'driving', '16:30'],
			['hotel', 'inn', 'driving'],
		],
	};
	assert.equal(Roads.stopClock('~09:00–09:40'), '09:40');
	assert.equal(Roads.stopClock(['9:05', '9:05']), '09:05');
	assert.equal(Roads.stopClock('morning'), null);
	assert.deepEqual(Roads.legDepartures(day), ['09:40', '10:00', '16:30', '20:30'], 'the stop before, its own time, else the last leg’s 20:30');
	const at = (h, m = 0) => h * 60 + m;
	assert.deepEqual(Roads.drivesDue(day, at(7, 30)), { ahead: [], gone: [] }, 'more than 2 hours before the first drive');
	assert.deepEqual(Roads.drivesDue(day, at(7, 40)), { ahead: [0], gone: [] }, 'exactly 2 hours before');
	assert.deepEqual(Roads.drivesDue(day, at(9, 40)), { ahead: [0], gone: [] }, 'setting off now');
	assert.deepEqual(Roads.drivesDue(day, at(14, 45)), { ahead: [2], gone: [0] }, 'a walk is never a drive');
	assert.deepEqual(Roads.drivesDue(day, at(19)), { ahead: [3], gone: [0, 2] });
	assert.deepEqual(Roads.drivesDue({}, at(9)), { ahead: [], gone: [] });
	assert.equal(Roads.roadNotice({ place: 'inn', date: '2030-02-02', found: [] }), null);
	assert.deepEqual(
		checkTripConfig({ tz: 'Asia/Tokyo', window: { from: '2030-01-01', to: '2030-01-02' }, jr: { areas: ['9'] }, roads: { bureau: 'x' } }),
		['jr.areas is a list of JR Hokkaido areas, 1 to 5', 'roads.bureau is the road information bureau code (81 for Hokkaido)'],
	);
});
