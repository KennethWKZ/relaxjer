// tenki.jp's 2-week forecast page (`…/10days.html`) → the page's forecast.json shape, per spot and date
// (ADR-20261129-autopilot). The page is rendered on the server: one <dd class="forecast10days-actab"> per day.
// Kept to plain string parsing so a changed layout shows up as "no days found", and the run falls back to Open-Meteo.

const strip = (s) =>
	s
		.replace(/<[^>]+>/g, ' ')
		.replace(/&#8451;|℃/g, '')
		.replace(/&#13212;/g, 'mm')
		.replace(/\s+/g, ' ')
		.trim();

/** a forecast's words (晴, 曇, 雨, 雪 and their mixes) as the WMO weather code the page already draws */
export function telopCode(telop) {
	const t = telop || '';
	const first = t.split(/のち|時々|一時|後/)[0];
	const has = (re) => re.test(t);
	if (has(/暴風雪|大雪/)) return 75;
	if (has(/雪/) && has(/雨/)) return 68;
	if (has(/雷/)) return 95;
	if (/雪/.test(first)) return 73;
	if (/雨/.test(first)) return 63;
	if (has(/雪/)) return 71;
	if (has(/雨/)) return 61;
	if (/晴/.test(first)) return has(/曇/) ? 2 : 0;
	if (/曇/.test(first)) return 3;
	return null;
}

/** sum of the numbers in a run of <span>s (the 6-hour blocks), ignoring past blocks shown as --- */
const sumBlocks = (html) => (html.match(/<span>-?\d+(?:\.\d+)?/g) || []).reduce((a, m) => a + parseFloat(m.slice(6)), 0);
const maxBlocks = (html) => Math.max(0, ...(html.match(/(\d+(?:\.\d+)?)\s*m\/s/g) || []).map((m) => parseFloat(m)));

/**
 * The days on one page: { 'YYYY-MM-DD': { tmax, tmin, rain, mm, snow, wind, code, telop } }. `year` is the year of the
 * first day shown; a page that runs into January rolls the year over.
 */
export function parseTenki10(html, year) {
	const out = {};
	const parts = html.split('<dd class="forecast10days-actab">').slice(1);
	let y = year;
	let lastMonth = 0;
	for (const raw of parts) {
		const part = raw.split('<dd class="forecast10days-actab">')[0];
		const md = part.match(/class="days">\s*(\d{1,2})月(\d{1,2})日/);
		if (!md) continue;
		const month = Number(md[1]);
		if (month < lastMonth) y += 1;
		lastMonth = month;
		const date = `${y}-${String(month).padStart(2, '0')}-${String(md[2]).padStart(2, '0')}`;
		const telop = (part.match(/class="forecast-telop">([^<]*)</) || [])[1] || '';
		const num = (re) => {
			const m = part.match(re);
			return m ? Number(strip(m[1]).replace(/[^\d.-]/g, '')) : null;
		};
		const snowHtml = (part.match(/class="snow_fall-item">([\s\S]*?)<\/dd>/) || [])[1] || '';
		const windHtml = (part.match(/class="wind-item">([\s\S]*?)<\/dd>/) || [])[1] || '';
		out[date] = {
			tmax: num(/class="high-temp">([^<]*)</),
			tmin: num(/class="low-temp">([^<]*)</),
			rain: num(/class="prob-precip">([^<]*)</),
			mm: num(/class="precip">([^<]*)</),
			snow: snowHtml ? sumBlocks(snowHtml) : null,
			wind: windHtml ? maxBlocks(windHtml) || null : null,
			code: telopCode(telop),
			telop,
		};
	}
	return out;
}

/** a parsed day that can be trusted: dates and temperatures in a believable range, a known weather */
export function saneDay(d) {
	return (
		d &&
		Number.isFinite(d.tmax) &&
		Number.isFinite(d.tmin) &&
		d.tmax >= -40 &&
		d.tmax <= 45 &&
		d.tmin >= -45 &&
		d.tmin <= d.tmax &&
		(d.rain == null || (d.rain >= 0 && d.rain <= 100)) &&
		d.code != null
	);
}

/**
 * Merge tenki.jp days into the forecast.json the build reads, only for trip dates, only days that pass saneDay.
 * `checked` is the trip-local date and `at` the ISO time of the read (the page says how old the forecast is).
 * Returns the new forecast and how many spot-days came from tenki.jp.
 */
export function mergeForecast(prev, bySpot, tripDates, checked, at = null) {
	const fc = {
		checked: prev?.checked ?? null,
		...(prev?.at ? { at: prev.at } : {}),
		days: structuredClone(prev?.days || {}),
		source: prev?.source || 'open-meteo',
	};
	let n = 0;
	for (const [spot, days] of Object.entries(bySpot)) {
		for (const [date, d] of Object.entries(days)) {
			if (!tripDates.includes(date) || !saneDay(d)) continue;
			const keep = { ...d, src: 'tenki' };
			delete keep.telop;
			fc.days[date] = { ...(fc.days[date] || {}), [spot]: keep };
			n++;
		}
	}
	if (n) {
		fc.source = 'tenki.jp';
		fc.checked = checked;
		if (at) fc.at = at;
	}
	return { forecast: fc, n };
}
