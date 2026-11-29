// JMA's warnings and advisories for the trip's areas → warnings.json, which the page shows as a banner
// (ADR-20261129-autopilot). Source: https://www.jma.go.jp/bosai/warning/data/r8/<office>.json, a list of reports;
// the newest report carries every area's current state. JMA moved to this address on 2026-05-29, and the old
// `…/data/warning/` address still answers with May's data, so never fall back to it.

// Codes as JMA used them before its 2026 reform. Not re-confirmed for the r8 data (2026-11-29): an unknown code
// shows as a plain "warning or advisory", with JMA's page as its link, never a guessed name.
const NAMES = {
	'02': ['暴风雪警报', '暴風雪警報', 'Blizzard warning', 'warning'],
	'03': ['大雨警报', '大雨警報', 'Heavy rain warning', 'warning'],
	'05': ['暴风警报', '暴風警報', 'Storm warning', 'warning'],
	'06': ['大雪警报', '大雪警報', 'Heavy snow warning', 'warning'],
	10: ['大雨注意报', '大雨注意報', 'Heavy rain advisory', 'advisory'],
	12: ['大雪注意报', '大雪注意報', 'Heavy snow advisory', 'advisory'],
	13: ['风雪注意报', '風雪注意報', 'Snowstorm advisory', 'advisory'],
	14: ['雷注意报', '雷注意報', 'Thunderstorm advisory', 'advisory'],
	15: ['强风注意报', '強風注意報', 'Strong wind advisory', 'advisory'],
	17: ['融雪注意报', '融雪注意報', 'Snowmelt advisory', 'advisory'],
	20: ['浓雾注意报', '濃霧注意報', 'Dense fog advisory', 'advisory'],
	22: ['雪崩注意报', 'なだれ注意報', 'Avalanche advisory', 'advisory'],
	23: ['低温注意报', '低温注意報', 'Low temperature advisory', 'advisory'],
	25: ['积冰注意报', '着氷注意報', 'Icing advisory', 'advisory'],
	26: ['积雪注意报', '着雪注意報', 'Snow accretion advisory', 'advisory'],
	32: ['暴风雪特别警报', '暴風雪特別警報', 'Blizzard emergency warning', 'emergency'],
	36: ['大雪特别警报', '大雪特別警報', 'Heavy snow emergency warning', 'emergency'],
};
const ACTIVE = new Set(['発表', '継続']);

/** the active warnings per area code: { '<class20 code>': [{ code, zh, ja, en, level }] } from one office's reports */
export function activeWarnings(reports, areaCodes) {
	if (!Array.isArray(reports) || !reports.length) return null;
	const newest = [...reports].sort((a, b) => String(b.reportDatetime).localeCompare(String(a.reportDatetime)))[0];
	const items = newest?.warning?.class20Items;
	if (!Array.isArray(items)) return null;
	const out = {};
	for (const code of areaCodes) {
		const it = items.find((x) => x.areaCode === code);
		if (!it) continue;
		out[code] = (it.kinds || [])
			.filter((k) => k.code && ACTIVE.has(k.status))
			.map((k) => {
				const n = NAMES[k.code] || NAMES[String(Number(k.code))];
				return n
					? { code: k.code, zh: n[0], ja: n[1], en: n[2], level: n[3] }
					: { code: k.code, zh: '气象警报或注意报', ja: '警報・注意報', en: 'Weather warning or advisory', level: 'advisory' };
			});
	}
	return { reported: newest.reportDatetime, areas: out };
}

/** a stable fingerprint of the warnings, for "did anything change?" */
export function warningsKey(w) {
	if (!w) return '';
	return Object.entries(w.areas || {})
		.map(
			([a, ks]) =>
				`${a}:${ks
					.map((k) => k.code)
					.sort()
					.join(',')}`,
		)
		.sort()
		.join('|');
}
