/* ───────── what changed since the data was written (ADR-20261129-autopilot) ─────────
   The autopilot's notices (window.NOTICES, from notices.json): one short line under a stop or a food option on its date,
   and the whole notice, its source and the day it was read once the stop or the option is opened. A place's hours that
   day show where hours show, marked as that day's; a closed day keeps the shut state the build folded into closed_dates
   (engine/notices.mjs) and gains its reason. Only the owner's word closes a place or changes its hours (Notice.role);
   anything else is a line, softer while unconfirmed. JMA's warnings (window.WARNINGS) are a banner by today's weather,
   and the pages the group opens themselves (window.WX_LINKS) are links on the day's weather, a stop and a drive.
   Nothing here loads anything: offline the page says what it was built with, and a link waits for a network. */
// what the page was built with, and what the scheduled refresh sent since through group sync (26-sync.js keeps those
// in store 'live'): the newer check wins, per record (Notice.withLive, ADR-20261129-live-trip-data)
const BUILT_LIVE = {
	forecast: window.FORECAST || null,
	warnings: window.WARNINGS && typeof window.WARNINGS === 'object' ? window.WARNINGS : null,
	notices: Array.isArray(window.NOTICES) ? window.NOTICES : [],
};
let LIVE_VIEW = Notice.withLive(BUILT_LIVE, store.get('live', {}) || {});
let NOTICES = LIVE_VIEW.notices;
let WARNINGS = LIVE_VIEW.warnings;
// the closed days a notice put on a place (the build's, window.NOTICE_FOLDS, then the page's own), each with where it
// went ('food' options, the 'geo' map place): only these come off again when the notice is cleared, never a day the
// data itself says the place is shut, even where the place is both
const foldKey = (p, d) => `${p}\u0000${d}`;
let noticeFolds = new Map(
	(Array.isArray(window.NOTICE_FOLDS) ? window.NOTICE_FOLDS : []).map(([p, d, where]) => [
		foldKey(p, d),
		new Set(Array.isArray(where) ? where : ['food', 'geo']),
	]),
);
function foldClosed(notices) {
	const spots = (place, where) => [
		...(where.has('food') ? (EXTRA.food || []).filter((f) => f.name_trad === place) : []),
		...(where.has('geo') && GEO && GEO.places && GEO.places[place] ? [GEO.places[place]] : []),
	];
	const ALL = new Set(['food', 'geo']);
	const want = new Map(Notice.closedPairs(notices).map(([p, d]) => [foldKey(p, d), [p, d]]));
	for (const [k, where] of noticeFolds) {
		if (want.has(k)) continue;
		const [p, d] = k.split('\u0000');
		for (const o of spots(p, where)) o.closed_dates = (o.closed_dates || []).filter((x) => x !== d);
	}
	const now = new Map();
	for (const [k, [p, d]] of want) {
		if (noticeFolds.has(k)) {
			now.set(k, noticeFolds.get(k));
			continue;
		}
		const where = new Set();
		for (const w of ALL)
			for (const o of spots(p, new Set([w])))
				if (!(o.closed_dates || []).includes(d)) {
					o.closed_dates = [...(o.closed_dates || []), d].sort();
					where.add(w);
				}
		if (where.size) now.set(k, where);
	}
	noticeFolds = now;
}
foldClosed(NOTICES);
/** lay the live records over the built copy again, once group sync brought some: the forecast, the warnings, the
 *  notices and the closed days they make; the caller redraws */
function liveApply() {
	LIVE_VIEW = Notice.withLive(BUILT_LIVE, store.get('live', {}) || {});
	NOTICES = LIVE_VIEW.notices;
	WARNINGS = LIVE_VIEW.warnings;
	FC = LIVE_VIEW.forecast;
	foldClosed(NOTICES);
}
const WX_LINKS = window.WX_LINKS && typeof window.WX_LINKS === 'object' ? window.WX_LINKS : {};

/** the notices for a place (a PLACES key, or a food option's name_trad) on a date, or on every date with none */
const ntcAt = (place, date = null) => (place && NOTICES.length ? Notice.forPlace(NOTICES, place, date) : []);
/** a notice's mark: a clock for that day's hours, else an i; the shut state keeps its own alert */
const ntcIcon = (n) => icon(Notice.role(n) === 'closed' ? 'alert' : Notice.role(n) === 'hours' ? 'clock' : 'info');
/** "That day 10:00–15:00": a place's hours from a notice, marked as that day's only */
const ntcHours = (n) => `${Z('当天营业', 'That day')} <b>${keepRanges(esc(L(n.hours)))}</b>`;

/** the one line a stop's row or a meal's chips show for a notice: its mark and its words, cut to one line (the whole
 *  notice is a tap away). Unconfirmed reads softer, and says so in words, not only in its colour */
function ntcLine(n, { name = '', more = 0, kind = false } = {}) {
	const soft = !Notice.confirmed(n);
	const r = Notice.role(n);
	const words = r === 'hours' ? `${ntcHours(n)} · ${escText(L(n.text))}` : escText(L(n.text));
	// a closed option's chip is gone from the day: its line says so first, in words. `kind`: every line leads with its
	// kind (a strip away from the day, ntcTap), so a cut line still says closed, hours or a notice
	const tag = soft
		? Z('未确认', 'Unconfirmed')
		: r === 'closed'
			? Z('休息', 'Closed')
			: !kind
				? ''
				: r === 'hours'
					? Z('营业时间有变', 'Hours changed')
					: Z('通知', 'Notice');
	return `<span class="ntc-l${soft ? ' is-soft' : ''}${r === 'closed' ? ' is-shut' : ''}">${ntcIcon(n)}<span class="ntc-lt">${name ? `<b>${esc(name)}</b> ` : ''}${tag ? `<span class="ntc-tag">${tag}</span> ` : ''}${words}</span>${more ? `<span class="ntc-more">+${more}</span>` : ''}</span>`;
}

/** a notice on a stop's row as one mark at the row's end, before its chevron, the way an app badges a row: a red alert for a closed day,
 *  a clock for that day's hours, an info mark for anything else; one nobody confirmed is grey in a dashed ring (its
 *  shape says it, not only its colour). Its words are a tap away in the opened stop, and read out in full */
function ntcBadge(n, { more = 0 } = {}) {
	const soft = !Notice.confirmed(n);
	const r = Notice.role(n);
	const tag = soft
		? Z('未确认', 'Unconfirmed')
		: r === 'closed'
			? Z('休息', 'Closed')
			: r === 'hours'
				? Z('营业时间有变', 'Hours changed')
				: Z('通知', 'Notice');
	const said = `${tag}: ${r === 'hours' && n.hours ? `${Z('当天营业', 'That day')} ${L(n.hours)} · ` : ''}${L(n.text)}`;
	return `<span class="stop-ntc ntc-b${soft ? ' is-soft' : ''}${r === 'closed' ? ' is-shut' : ''}${r === 'hours' ? ' is-hours' : ''}" title="${esc(said)}">${ntcIcon(n)}<span class="sr-only">${esc(said)}</span>${more ? `<span class="ntc-more">+${more}</span>` : ''}</span>`;
}

/** the whole notice, inside an opened stop or a food option's card: its words, that day's hours, whose word it is and
 *  when it was read, and its source to open. `dated` names the date (a card that isn't one day's); `hours: false`
 *  where the card's own hours line already says them */
function ntcCard(n, { dated = false, hours = true, id = '' } = {}) {
	const soft = !Notice.confirmed(n);
	const r = Notice.role(n);
	const src = Notice.safeHref(n.source);
	const read = /^\d{4}-\d{2}-\d{2}$/.test(n.checked || '')
		? Z(`${Time.shortDate(n.checked, 'zh')} 查`, `checked ${Time.shortDate(n.checked, 'en')}`)
		: '';
	const who = soft ? Z('未经官方确认', 'Not confirmed by the place') : Z('店家或官方公布', 'From the place or its official page');
	return `<div class="ntc${soft ? ' is-soft' : ''}${r === 'closed' ? ' is-shut' : ''}"${id ? ` id="${esc(id)}"` : ''} data-ntc="${esc(n.id || '')}">
      <p class="ntc-t">${ntcIcon(n)}<span>${dated ? `<b class="ntc-d">${esc(dateLabel(n.date))}</b> ` : ''}${escText(L(n.text))}</span></p>
      ${r === 'hours' && hours ? `<p class="ntc-h">${icon('clock')}<span>${ntcHours(n)}</span></p>` : ''}
      <p class="ntc-m"><span>${who}</span>${read ? `<span>${esc(read)}</span>` : ''}</p>
      ${src ? `<div class="links-row">${ext(src, Z(`来源：${Notice.host(src)}`, `Source: ${Notice.host(src)}`))}</div>` : ''}
    </div>`;
}

/** a stop's notices that day, for a line away from the day (the Now card, the Days list): the strongest one (a closed day,
 *  then that day's hours, then a notice; the place's own word before a report), how many more, and the card that holds
 *  them all in the opened stop. A place's notices live in its first stop that day (07-sections.js), so the line opens
 *  that one; `own` says whether this stop is it. null when the stop has none */
const NTC_RANK = { closed: 0, hours: 1 };
const ntcCardId = (d, i) => `${d.id}-s${i}-ntc`;
function stopNtc(d, i) {
	const it = d && d.schedule[i];
	if (!it || !it.place || it._skip) return null;
	const list = ntcAt(it.place, d.date);
	if (!list.length) return null;
	const rank = (n) => (NTC_RANK[Notice.role(n)] ?? 2) + (Notice.confirmed(n) ? 0 : 3);
	const all = [...list].sort((a, b) => rank(a) - rank(b));
	const at = d.schedule.findIndex((s) => s.place === it.place && !s._skip);
	return { n: all[0], all, more: all.length - 1, href: `#${ntcCardId(d, at)}`, own: at === i };
}

/** a stop's notice away from its day (the Now card, the Days list): one line on a tinted strip, led by its kind in bold,
 *  that opens the whole of it in a sheet over the page (ntcSheetHTML). `fresh`: it came in live since the page last drew
 *  it, so it rings once (style.css, none with reduced motion) */
function ntcTap(d, i, s, cls, { fresh = false } = {}) {
	const soft = !Notice.confirmed(s.n);
	const shut = Notice.role(s.n) === 'closed';
	return `<button type="button" class="${cls} ntc-strip${soft ? ' is-soft' : ''}${shut ? ' is-shut' : ''}${fresh ? ' is-new' : ''}" data-ntc-sheet="${d.id}:${i}" aria-haspopup="dialog">${ntcLine(s.n, { more: s.more, kind: true })}</button>`;
}

/** the sheet a strip opens: the stop it's about and when, every notice on its place that day in full (whose word, when
 *  read, its source), and a way to the stop itself; '' when there's nothing to say any more */
function ntcSheetHTML(dayId, i) {
	const d = dayById[dayId];
	const s = d && stopNtc(d, i);
	if (!s) return '';
	const it = d.schedule[i];
	const when = it.t ? ` · ${esc(tStart(L(it.t)))}` : '';
	return `<div class="ntc-sheet"><h3 class="ntc-sh-h">${escText(stopName(it))}<small>Day ${d.n} · ${esc(dateLabel(d.date, d.dow))}${when}</small></h3>
      ${s.all.map((n) => ntcCard(n)).join('')}
      <div class="links-row"><a class="go-btn" href="${s.href}" data-go>${icon('arrow')}${Z('打开这一站', 'Open this stop')}</a></div></div>`;
}

/* the 今天 tab's dot: a notice about a stop today that this phone hasn't read. Read is this phone's own (store
   'ntcRead', never synced: one person reading it doesn't read it for the others); opening the stop, or the notice's
   sheet, reads it. The newest 200 ids are kept */
const ntcRead = new Set(store.get('ntcRead', []));
/** today's notices about the places today's stops go to (a meal option's notice shows under its meal instead) */
function ntcToday() {
	const now = tpNow();
	const d = DAYS.find((x) => x.date === now.date);
	if (!d || !NOTICES.length) return [];
	const places = new Set(d.schedule.filter((s) => s.place && !s._skip).map((s) => s.place));
	return NOTICES.filter((n) => n.date === now.date && places.has(n.place));
}
function ntcMarkRead(list) {
	let changed = false;
	for (const n of list || [])
		if (n && n.id && !ntcRead.has(n.id)) {
			ntcRead.add(n.id);
			changed = true;
		}
	if (!changed) return;
	store.set('ntcRead', [...ntcRead].slice(-200));
	barNtc();
}
/** the dot on the 今天 tab and on the rail's Today (04-render-nav.js draws them hidden): shown while today has a notice
 *  this phone hasn't read */
function barNtc() {
	const dots = $$('#tabbar .tb-dot, #rail .tb-dot');
	if (!dots.length) return;
	const unread = ntcToday().some((n) => !ntcRead.has(n.id));
	dots.forEach((d) => (d.hidden = !unread));
}
// a stop opened, however it opened (its row, a link that lands in it, Open this stop): its place's notices that day are read
document.addEventListener(
	'toggle',
	(e) => {
		const x = e.target;
		if (!x.matches || !x.matches('details.stop-x') || !x.open) return;
		const sid = x.dataset.stop || '';
		const k = sid.lastIndexOf('-s');
		const d = k > 0 ? dayById[sid.slice(0, k)] : null;
		const it = d && d.schedule[+sid.slice(k + 2)];
		if (it && it.place) ntcMarkRead(ntcAt(it.place, d.date));
	},
	true,
);

/** a closed day's reason, beside the shut line (07-skip.js): the owner's notice for that place and date, or '' */
function ntcShutWhy(place, date) {
	const n = ntcAt(place, date).find((x) => Notice.role(x) === 'closed');
	return n ? `<span class="ntc-why"><span class="ntc-sep"> · </span>${escText(L(n.text))}</span>` : '';
}

/* ── official warnings, by today's weather ── */
const WARN_SRC = Pack.warnSource || null;
/** when the warnings were checked, on the trip's clock ({ date, mins }), or null when the file doesn't say */
function warnChecked() {
	const t = WARNINGS && WARNINGS.checked ? new Date(WARNINGS.checked) : null;
	return t && !Number.isNaN(+t) ? Time.nowIn(TZ, t) : null;
}
/**
 * today's official warnings at a day's forecast spot, as a banner by its weather (Notice.warningsFor: today only,
 * while the check is under a day old). One line: the strongest first, who issued them and when they were checked;
 * the strongest sets its emphasis (an emergency strongest of all). A tap opens each one, its own name in the
 * destination's language, and the issuer's page. Nothing at all with none in force
 */
function warnHTML(d) {
	if (!WARNINGS || !d) return '';
	const checked = warnChecked();
	const w = Notice.warningsFor(WARNINGS, FC_SPOT[d.id] || TRIP.forecastSpot, { day: d.date, now: tpNow(), checked });
	if (!w) return '';
	const nm = (x) => Z(x.zh || x.en, x.en || x.zh);
	const by = WARN_SRC ? L(WARN_SRC.short) : Z('官方', 'Official');
	const at = hm(checked.mins);
	const href = WARN_SRC && Notice.safeHref(WARN_SRC.url);
	const lg = nativeLang();
	const rows = w.list
		.map(
			(x) =>
				`<li class="lv-${x.level}">${icon('alert')}<span><b>${esc(nm(x))}</b>${x.ja && lg ? ` <span class="wx-warn-ja" lang="${esc(lg)}">${esc(x.ja)}</span>` : ''}</span></li>`,
		)
		.join('');
	const issuer = WARN_SRC
		? `${esc(L(WARN_SRC.name))}${WARN_SRC.native ? ` <span${lg ? ` lang="${esc(lg)}"` : ''}>${esc(WARN_SRC.native)}</span>` : ''}`
		: Z('官方气象警报', 'Official weather warnings');
	const more = w.list.length - 1;
	// closed, the summary is the glance (the strongest, how many more, who and when); opened, the body names each one and
	// says who issued them and when, so the summary only counts them (it never says what the body leads with)
	return `<details class="wx-warn lv-${w.level}" data-warn="${esc(w.level)}">
      <summary class="wx-warn-sum">${icon('alert', 'wx-warn-ic')}<span class="wx-warn-t"><b>${esc(nm(w.list[0]))}</b>${more ? `<span class="wx-warn-n">${Z(` 等 ${w.list.length} 项`, ` +${more}`)}<span class="sr-only">${Z('', ' more')}</span></span>` : ''}</span><span class="wx-warn-o"><b>${Z(`${w.list.length} 项正在生效`, w.list.length > 1 ? `${w.list.length} in force now` : 'In force now')}</b></span><span class="wx-warn-by">${esc(by)} · ${esc(at)}</span>${icon('chev', 'chev')}</summary>
      <div class="wx-warn-body">
        <ul class="wx-warn-list">${rows}</ul>
        <p class="xsmall">${issuer} · ${esc(Z(`${at} 查`, `checked ${at}`))}</p>
        <p class="xsmall muted">${Z('警报解除后，下次更新页面才会消失。', 'A warning lifted since stays here until the page next updates.')}</p>
        ${href ? `<div class="links-row">${ext(href, Z(`${L(WARN_SRC.short)}的警报页`, `${L(WARN_SRC.short)} warnings page`))}</div>` : ''}
      </div>
    </details>`;
}

/* ── pages the group opens themselves (autopilot.json `links`) ── */
/** a WX_LINKS page by its key (a forecast spot, a PLACES key, or 'roads'), or '' */
const wxHref = (key) => (key && Object.prototype.hasOwnProperty.call(WX_LINKS, key) ? Notice.safeHref(WX_LINKS[key]) : '');
/** the day's own forecast page (its spot's), for the link on its weather */
const dayWxHref = (d) => (d ? wxHref(FC_SPOT[d.id] || TRIP.forecastSpot) : '');
/** a day that drives somewhere: the road-information page goes with the drive's details */
const roadsHref = (d) => (d && (LEGS[d.id] || []).some((l) => l[2] === 'driving') ? wxHref('roads') : '');
/** the road-information link, as the drive's details draw an outside page */
const roadsLink = (href) => (href ? `<div class="links-row ntc-roads">${ext(href, Z('路况和封路', 'Road conditions'), 'car')}</div>` : '');

/* ── the forecast's snow and wind ── */
/** a day's snow and wind where they're worth a word (Notice.wxExtras: from 1 cm and 8 m/s), each a fact of class `cls` */
function wxExtrasHTML(f, cls) {
	const x = Notice.wxExtras(f);
	return [
		x.snow != null ? `<span class="${cls} wx-snow">${icon('snow')}<span>${Z(`降雪 ${x.snow} cm`, `snow ${x.snow} cm`)}</span></span>` : '',
		x.wind != null ? `<span class="${cls} wx-wind">${icon('wind')}<span>${Z(`风 ${x.wind} m/s`, `wind ${x.wind} m/s`)}</span></span>` : '',
	].join('');
}
/* ── how old the forecast is ── */
/** when the forecast was checked, on the trip's clock ({ date, mins }): its `at` time, else only its `checked` date */
function fcChecked() {
	const fc = FC;
	if (!fc) return null;
	const t = fc.at ? new Date(fc.at) : null;
	if (t && !Number.isNaN(+t)) return Time.nowIn(TZ, t);
	return /^\d{4}-\d{2}-\d{2}$/.test(fc.checked || '') ? { date: fc.checked, mins: null } : null;
}
/**
 * the forecast's age on the weather line, as the warnings say theirs: "checked 05:30" on the day of the check,
 * "checked yesterday", then the date (Notice.forecastAge), so a page the refresh stopped updating says so
 */
function wxAgeHTML(cls = 'wx-note') {
	const a = Notice.forecastAge(fcChecked(), tpNow());
	if (!a) return '';
	const said =
		a.when === 'today'
			? a.mins == null
				? Z('今天查', 'checked today')
				: Z(`${hm(a.mins)} 查`, `checked ${hm(a.mins)}`)
			: a.when === 'yesterday'
				? Z('昨天查', 'checked yesterday')
				: Z(`${Time.shortDate(a.date, 'zh')} 查`, `checked ${Time.shortDate(a.date, 'en')}`);
	return `<span class="${cls} wx-age${a.when === 'today' ? '' : ' wx-age-old'}" data-fc-age="${a.when}">${cls === 'lf' ? `${icon('clock')}<span>${esc(said)}</span>` : esc(said)}</span>`;
}
/** the link on a day's weather to its forecast page: an outside page, named by its host so it credits who it opens */
const wxGoHTML = (href, cls = 'wx-go') =>
	href
		? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${icon('ext')}<span class="wx-go-t">${Z('详细预报', 'Full forecast')}</span><small>${esc(Notice.host(href))}</small></a>`
		: '';
