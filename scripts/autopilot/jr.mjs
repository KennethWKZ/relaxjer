// JR Hokkaido's own service status (列車運行情報), read by the hourly run on a day with a JR stop, without an agent
// (ADR-20261129-autopilot). The status page draws itself from JSON files beside it, one per area:
//   https://www3.jrhokkaido.co.jp/webunkou/json/area/area_0<N>.json  (and area_0<N>_en.json in English)
//   { time, today: { areaStatus, senkuStatus: { <line key>: 0 | 1 | … }, gaikyo: [{ honbun }] }, tomorrow: { … } }
// 0 is "no cancellations or delays", 1 "cancellations, delays of 30 minutes or more, or a suspension"; anything else is
// outside service hours. A trip's autopilot.json opts in: "jr": { "areas": ["1", "2"] } (1 Sapporo area, 2 central
// Hokkaido, 3 south, 4 north, 5 east). A stop is on JR when its icon is a train or its words name JR or an express.

export const JR_BASE = 'https://www3.jrhokkaido.co.jp/webunkou/';
export const areaUrl = (area, en = false) => `${JR_BASE}json/area/area_${String(area).padStart(2, '0')}${en ? '_en' : ''}.json`;
export const areaPage = (area) =>
	`${JR_BASE}${{ 1: 'area_spo', 2: 'area_doo', 3: 'area_donan', 4: 'area_dohoku', 5: 'area_doto' }[String(area)] || 'index'}.html`;

// each area's line keys as JR's own page names them (webunkou/js/common_area_senku.js, read 2026-11-29), in Chinese
// and English (json/master/senku_name_master.json); a key missing here is named by the key itself
const LINES = {
	1: {
		express: ['特急列车', 'Limited express'],
		airport: ['快速Airport', 'Rapid Airport'],
		hakochise: ['函馆・千岁线', 'Hakodate/Chitose Line'],
		gakuen: ['学园都市线', 'Gakuen-Toshi Line'],
	},
	2: {
		express: ['特急列车', 'Limited express'],
		airport: ['快速Airport', 'Rapid Airport'],
		hakochise: ['函馆・千岁线', 'Hakodate/Chitose Line'],
		gakuen: ['学园都市线', 'Gakuen-Toshi Line'],
		muroran: ['室兰线', 'Muroran Line'],
		hidaka: ['日高线', 'Hidaka Line'],
	},
	3: { express: ['特急列车', 'Limited express'], hakodateLiner: ['函馆Liner', 'Hakodate Liner'], hakodate: ['函馆线', 'Hakodate Line'] },
	4: {
		express: ['特急列车', 'Limited express'],
		soya: ['宗谷线', 'Soya Line'],
		sekihoku: ['石北线', 'Sekihoku Line'],
		furano: ['富良野线', 'Furano Line'],
	},
	5: {
		express: ['特急列车', 'Limited express'],
		sekisho: ['石胜线', 'Sekisho Line'],
		nemuro: ['根室线', 'Nemuro Line'],
		hanasaki: ['花咲线', 'Hanasaki Line'],
		senmo: ['钏网线', 'Senmo Line'],
	},
};

/** the stops on a day that ride JR: [{ place, t }] (a stop with no place can't carry a notice) */
export function jrStops(day) {
	const words = (it) => [].concat(it.what || []).join(' ');
	return (day?.schedule || [])
		.filter((it) => it.place && (it.icon === 'train' || /\bJR\b|特急|limited express/i.test(words(it))))
		.map((it) => ({ place: it.place, t: it.t || '' }));
}

/**
 * one area's lines in trouble on a day ('today' or 'tomorrow'): [{ key, zh, en }], [] when every line runs, or null
 * when the file isn't the shape the page reads (never a guess)
 */
export function troubledLines(json, area, which = 'today') {
	const day = json && json[which];
	if (!day || typeof day.senkuStatus !== 'object' || !day.senkuStatus) return null;
	const names = LINES[String(area)] || {};
	return Object.entries(day.senkuStatus)
		.filter(([key, v]) => v === 1 && (names[key] || !Object.keys(names).length))
		.map(([key]) => ({ key, zh: (names[key] || [key])[0], en: (names[key] || [key, key])[1] }));
}

/** JR's own words on the day, in English when it has them: '' when it says only that nothing is wrong */
export function overview(json, which = 'today') {
	const g = (json?.[which]?.gaikyo || []).map((x) => String(x.honbun || '').trim()).filter(Boolean);
	const said = g.filter((s) => !/遅れに関する情報はありません|No information for delays/i.test(s)).join(' ');
	return said.length > 160 ? `${said.slice(0, 157)}…` : said;
}

/** a JR stop's notice for today: lines in trouble across the trip's areas, or null when every line runs */
export function jrNotice({ place, date, checked, lines, area, said = '' }) {
	if (!lines?.length) return null;
	const zh = [...new Set(lines.map((l) => l.zh))].join('、');
	const en = [...new Set(lines.map((l) => l.en))].join(', ');
	return {
		id: `jr:${place}:${date}`,
		date,
		place,
		kind: 'notice',
		text: [
			`JR 北海道：${zh} 今天有停运或 30 分钟以上的延误，出发前看官方运行信息`,
			`JR Hokkaido: cancellations or delays of 30 min or more today on the ${en}.${said ? ` ${said}` : ' Check its service status before going.'}`,
		],
		source: areaPage(area),
		owner: true,
		checked,
		by: 'status',
	};
}
