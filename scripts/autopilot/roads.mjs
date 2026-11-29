// Road closures on a drive, from Japan's national road information (道路情報提供システム, road-info-prvs.mlit.go.jp),
// read by the hourly run on a day that drives, without an agent (ADR-20261129-autopilot). Two parts of its page:
// - the list of closures per regional bureau, rendered on the server:
//     roadinfo/pc/pcTukokiseiList_<bureau>_1.html   (81 is Hokkaido; the national, prefectural and winter closures)
//   each row: its id, the kind (通行止, 車線規制…), the road ("国道5号", "道道1号 小樽定山渓線"), where it starts and ends,
//   the dates, the cause; a seasonal winter closure carries the icon_stop_winter mark;
// - where each one is: JSON per map square, under a folder the page names afresh every few minutes:
//     roadinfo/pc/pcTukokisei_<bureau>_1.html → "backup/<time>/<key>/" → TukoKisei/<mesh>.json, TokiTuko/<mesh>.json
//   rows of { same_tukokisei_info_id, iconData: { point: [lng, lat] } }.
// Each hourly run looks only at the drives setting off in the next 2 hours (drivesDue, from the plan's times).
// A closure is on a drive when it is a new full closure (通行止, begun in the last few days) in force that day, on a road number the drive's own route
// names (geo.json's `roads` and `via`), inside the drive's map squares, and between its two ends near the line joining them.
// Expressways run by the expressway companies (NEXCO) aren't in this list.

export const ROAD_BASE = 'https://www.road-info-prvs.mlit.go.jp/roadinfo/';
export const listUrl = (bureau) => `${ROAD_BASE}pc/pcTukokiseiList_${bureau}_1.html`;
export const mapUrl = (bureau) => `${ROAD_BASE}pc/pcTukokisei_${bureau}_1.html`;

const clean = (s) =>
	String(s || '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
const cell = (chunk, cls) => {
	const m = chunk.match(new RegExp(`<td[^>]*class="${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)</td>`));
	if (!m) return '';
	const full = m[1].match(/<span[^>]*class="strFull[^"]*"[^>]*>([\s\S]*?)<\/span>/);
	return clean(full ? full[1] : m[1]);
};

/** every closure row in the list page: [{ id, kind, winter, road, from, to, start, end, cause }] */
export function parseClosureList(html) {
	const out = [];
	const parts = String(html || '')
		.split(/<td id="tukoKiseiDetail/)
		.slice(1);
	for (const part of parts) {
		const id = (part.match(/^([0-9a-f]+)"/) || [])[1];
		if (!id) continue;
		const kind = clean((part.match(/<div>([^<]*)<\/div>/) || [])[1]);
		const winter = /icon_stop_winter/.test(part.slice(0, 400));
		const dates = [...part.matchAll(/class="smt_ud5[^"]*"[^>]*>([^<]*)</g)].map((m) => clean(m[1]));
		const date = (s) => (/^\d{4}\/\d{2}\/\d{2}$/.test(s) ? s.replaceAll('/', '-') : null);
		out.push({
			id,
			kind,
			winter,
			road: cell(part, 'smt_ud2'),
			from: cell(part, 'smt_ud3').replace(/^始：\s*/, ''),
			to: cell(part, 'smt_ud4').replace(/^終：\s*/, ''),
			start: date(dates[0] || ''),
			end: date(dates[1] || ''),
			cause: cell(part, 'smt_ud8'),
		});
	}
	return out;
}

/** the folder of this moment's JSON files, as the map page names it ("backup/<time>/<key>/"), or null */
export const jsonFolder = (html) => (String(html || '').match(/backup\/\d{8,14}\/[A-Za-z0-9]+\//) || [])[0] || null;

/** the first-order map square (1次メッシュ) a point is in: "6441" for Sapporo */
export const meshOf = (lat, lng) => `${Math.floor(lat * 1.5)}${Math.floor(lng - 100)}`;

/** the squares a drive's two ends span, with a margin of one square each way when they share one */
export function meshesFor(a, b) {
	const ys = [Math.floor(a.lat * 1.5), Math.floor(b.lat * 1.5)].sort((x, y) => x - y);
	const xs = [Math.floor(a.lng - 100), Math.floor(b.lng - 100)].sort((x, y) => x - y);
	const out = [];
	for (let y = ys[0]; y <= ys[1]; y++) for (let x = xs[0]; x <= xs[1]; x++) out.push(`${y}${x}`);
	return out;
}

/** where each closure is: { id: { lat, lng } } from the squares' JSON rows */
export function pointsById(rowsLists) {
	const out = {};
	for (const rows of rowsLists)
		for (const r of Array.isArray(rows) ? rows : []) {
			const p = r?.iconData?.point;
			const lng = Number(p?.[0]);
			const lat = Number(p?.[1]);
			if (r?.same_tukokisei_info_id && Number.isFinite(lat) && Number.isFinite(lng)) out[r.same_tukokisei_info_id] = { lat, lng };
		}
	return out;
}

/** the road numbers a route names: "R5" (国道5号), "P1" (a prefectural road: 道道, 県道, 府道, 都道 1号), and expressway names */
export function routeRoads(leg) {
	const words = [leg?.via || '', ...(leg?.roads || []).map((r) => (Array.isArray(r) ? r[1] : r))].join(' ');
	const out = new Set();
	for (const m of words.matchAll(/国道\s*(\d+)\s*号/g)) out.add(`R${m[1]}`);
	for (const m of words.matchAll(/[道県府都]道\s*(\d+)\s*号/g)) out.add(`P${m[1]}`);
	for (const m of words.matchAll(/([^\s/、]+自動車道)/g)) out.add(m[1]);
	return out;
}

/** a closure's road in the same terms as routeRoads */
export function closureRoad(name) {
	const s = String(name || '');
	const r = s.match(/国道\s*(\d+)\s*号/);
	if (r) return `R${r[1]}`;
	const p = s.match(/[道県府都]道\s*(\d+)\s*号/);
	if (p) return `P${p[1]}`;
	const e = s.match(/([^\s/、]+自動車道)/);
	return e ? e[1] : null;
}

/**
 * where a point sits against the straight line from a to b: `km` from the nearest point of the line, and `t`, how far
 * along it its foot falls (0 at a, 1 at b, below 0 behind a, above 1 past b)
 */
export function alongLine(p, a, b) {
	const k = 111.32;
	const cos = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
	const xy = (q) => [(q.lng - a.lng) * k * cos, (q.lat - a.lat) * k];
	const [px, py] = xy(p);
	const [bx, by] = xy(b);
	const len2 = bx * bx + by * by;
	const t = len2 ? (px * bx + py * by) / len2 : 0;
	const c = Math.max(0, Math.min(1, t));
	return { km: Math.hypot(px - c * bx, py - c * by), t };
}

/**
 * a closure that began more than this many days before the day was already in force when the plan and its routes were
 * made (a winter pass, works for months): the hourly check is for what's new since, a storm, an accident, a landslide
 */
export const NEW_DAYS = 3;

/**
 * the new full closures on one drive that day: a full closure (通行止), not a seasonal winter one, that began in the
 * last NEW_DAYS days and is in force on the date, on a road the drive names, and between its two ends near the line
 * joining them (without the route's own path a road the drive only uses for its last stretch can't be told apart; the
 * agent reads the road page for the rest twice a day)
 */
export function closuresOnDrive({ closures, points, leg, a, b, date, newDays = NEW_DAYS }) {
	const roads = routeRoads(leg);
	if (!roads.size || !a || !b) return [];
	const near = 5 + alongLine(b, a, a).km * 0.15;
	const since = new Date(Date.parse(`${date}T00:00:00Z`) - newDays * 864e5).toISOString().slice(0, 10);
	return closures.filter((c) => {
		if (!/^通行止/.test(c.kind) || c.winter) return false;
		if (!c.start || c.start > date || c.start < since) return false;
		if (c.end && c.end < date) return false;
		const road = closureRoad(c.road);
		if (!road || !roads.has(road)) return false;
		const p = points[c.id];
		if (!p) return false;
		const at = alongLine(p, a, b);
		return at.t >= 0 && at.t <= 1 && at.km <= near;
	});
}

/** a schedule time as 'HH:MM': a range's end ('~14:30–15:45' → '15:45'), or null (pipeline/lib/trip.py stop_clock) */
export function stopClock(t) {
	const s = Array.isArray(t) ? (t[0] ?? '') : String(t ?? '');
	const m = [...s.matchAll(/(\d{1,2}):(\d{2})/g)].at(-1);
	return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/**
 * when each of a day's route legs sets off, 'HH:MM', as the pipeline times it for Google (pipeline/lib/trip.py
 * leg_departures and leg_time): the leg's own time, else the time of the schedule stop just before the first later
 * stop at its destination, else 09:30 for the first leg, 20:30 for the last and 13:30 between
 */
export function legDepartures(day) {
	const sched = day?.schedule || [];
	const route = day?.route || [];
	let cur = -1;
	return route.map(([, to, , ...rest], i) => {
		const own = rest.find((x) => typeof x === 'string');
		const k = sched.findIndex((s, j) => j > cur && s?.place === to);
		const fromSched = k > 0 ? stopClock(sched[k - 1]?.t) : null;
		if (k >= 0) cur = k;
		return own || fromSched || (i === 0 ? '09:30' : i === route.length - 1 ? '20:30' : '13:30');
	});
}

/** how far ahead the hourly run looks at a drive: one setting off within this many minutes gets its road checked */
export const AHEAD_MIN = 120;

/**
 * which of a day's drives the run looks at now (`now` is minutes since the trip's midnight): `ahead`, the route indexes
 * of drives setting off within AHEAD_MIN minutes, checked afresh; `gone`, those already set off, whose notice from an
 * earlier run stays as it was for the rest of the day. A drive later than that waits for a later run. The times are the
 * plan's: a delay typed on a phone stays on the phones, so a drive pushed back gets an extra run or two of checks, and
 * one brought forward may get one fewer.
 */
export function drivesDue(day, now, ahead = AHEAD_MIN) {
	const at = legDepartures(day).map((s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3)));
	const out = { ahead: [], gone: [] };
	(day?.route || []).forEach((leg, i) => {
		if (leg[2] !== 'driving') return;
		if (at[i] < now) out.gone.push(i);
		else if (at[i] <= now + ahead) out.ahead.push(i);
	});
	return out;
}

const CAUSE_EN = [
	[/気象|雪|風|雨/, 'weather'],
	[/災害|土砂|崩/, 'a landslide or damage'],
	[/工事|補修|架橋|作業/, 'works'],
	[/事故/, 'an accident'],
];
const causeEn = (c) => (CAUSE_EN.find(([re]) => re.test(c || '')) || [null, ''])[1];

/** a drive's closures as one notice on its destination for today, or null */
export function roadNotice({ place, date, checked, found, bureau }) {
	if (!found?.length) return null;
	const c = found[0];
	const more = found.length - 1;
	const where = [c.from, c.to].filter(Boolean).join(' → ');
	const zhWhy = c.winter ? '冬季封路' : c.cause ? `${c.cause}封路` : '封路';
	const enWhy = c.winter ? 'closed for the winter' : `closed${causeEn(c.cause) ? ` (${causeEn(c.cause)})` : ''}`;
	return {
		id: `road:${place}:${date}`,
		date,
		place,
		kind: 'notice',
		text: [
			`去这里的路上：${c.road}${where ? ` ${where}` : ''} ${zhWhy}${more ? `，另有 ${more} 处` : ''}（国土交通省道路信息）`,
			`On the way here: ${c.road}${where ? `, ${where},` : ''} is ${enWhy}${more ? `, and ${more} more` : ''} (Japan's road information)`,
		],
		source: mapUrl(bureau),
		owner: true,
		checked,
		by: 'status',
	};
}
