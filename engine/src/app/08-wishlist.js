/* ───────── wishlist ───────── */
const TRIP_DATES = DAYS.filter((d) => d.id !== ROLE.flight).map((d) => d.date);
const WISH_ICON = {
	food: 'food',
	snack: 'food',
	dessert: 'coffee',
	drink: 'coffee',
	shop: 'bag',
	market: 'bag',
	souvenir: 'bag',
	sight: 'pin',
	temple: 'flag',
	nature: 'sun',
	hotspring: 'sun',
};
const wName = (w) => withNative(lang === 'en' ? w.name_en || w.name_trad : w.name_zh || w.name_trad, w.name_trad);
const wBest = (w) => w.branches[Math.min(Math.max(+w.best || 0, 0), w.branches.length - 1)];
const wQuery = (br, w) => br.maps_query || br.address_trad || w.name_trad;
const fitLabel = (f) =>
	dayById[f.day] ? `Day ${dayById[f.day].n}` : f.day === 'any-evening' ? Z('任何晚上', 'Any evening') : Z('要专程', 'Special trip');
const closedNote = (br, onlyDate) => {
	if (br.paused)
		return `<p class="warn">${icon('alert')}${Z(`Google 显示暂停营业（${checkedOn('short')}查），出发前再确认`, `Google: temporarily closed (${checkedOn('short')}); recheck before trip`)}</p>`;
	const c = (br.closed_dates || []).filter((d) => TRIP_DATES.includes(d) && (!onlyDate || d === onlyDate));
	return c.length ? `<p class="warn">${icon('alert')}${Z('这天休息', 'Closed')}: ${c.map((d) => esc(dateLabel(d))).join(Z('、', ', '))}</p>` : '';
};
function wishCard(w) {
	const br = wBest(w);
	const q = wQuery(br, w);
	const others = w.branches.filter((b) => b !== br);
	const rating = w.rating
		? `<span class="rating${/google/i.test(w.rating_source || '') ? ' rating-q' : ''}">${icon('star', 'star')}<b>${esc(w.rating)}</b>${w.reviews ? ` · ${num(w.reviews)} ${Z('则评论', 'reviews')}` : ''}<span class="xsmall" title="${esc(w.rating_source || '')}"> · ${esc(srcShort(w.rating_source))}</span></span>`
		: '';
	const status =
		w.status === 'closed'
			? `<p class="warn">${icon('alert')}${Z('查到已停业或搬迁，去之前确认', 'Reported closed/moved; check first')}</p>`
			: w.status === 'unclear' || w.confidence === 'unverified'
				? `<p class="xsmall">${icon('info')} ${Z('资料未能完全确认', 'Not fully verified')}</p>`
				: '';
	return `<article class="hang wishcard" id="wish-${esc(w.id)}">
      <div class="hang-h"><span class="kind-ic">${icon(WISH_ICON[w.kind] || 'pin')}</span><div><p class="hang-name"${altX(wName(w), w.name_zh, w.name_en, w.name_trad, w.list_name)}>${mustB(w)}${esc(wName(w))}</p><p class="hang-meta">${escText(lang === 'en' ? w.order_en || '' : w.order_zh || '')}${(lang === 'en' ? w.price_en : w.price_zh) ? ` · ${escText(lang === 'en' ? w.price_en : w.price_zh)}` : ''}</p>${rating}</div></div>
      <div class="pills fits">${(w.fits || []).map((f) => `<span class="fit" ${dayById[f.day] ? `style="${colorVars(dayById[f.day].c)}"` : ''}><b>${esc(fitLabel(f))}</b> ${escText(lang === 'en' ? f.en : f.zh)}</span>`).join('')}</div>
      ${status}
      ${br.address_trad ? `<p class="addr">${icon('pin')}<span>${esc(br.label_zh && others.length ? `${lang === 'en' ? br.label_en || br.label_zh : br.label_zh}：` : '')}${escText(br.address_trad)}${lang === 'en' && br.address_en ? `<br><span class="xsmall">${escText(br.address_en)}</span>` : ''}</span></p>` : ''}
      ${(lang === 'en' ? br.mrt_en : br.mrt_zh) ? `<p class="xsmall">${icon('train')} ${escText(lang === 'en' ? br.mrt_en : br.mrt_zh)}</p>` : mrtLine(br.mrt)}
      ${(lang === 'en' ? br.hours_en : br.hours_zh) ? `<p class="xsmall">${icon('clock')} ${escText(lang === 'en' ? br.hours_en : br.hours_zh)}${br.hours_check ? ` <b class="hchk">${Z('与 Google 不同，以 Google 为准', 'Google differs; trust Google')}</b>` : ''}</p>` : ''}
      ${rrLine(br.gpid, br.lat, br.lng)}
      ${closedNote(br)}
      ${gBox(br.gpid)}
      <div class="links-row">${nativeChip(w.name_trad, w.name_roma)}${gBtn(br.gpid, `w:${w.id}:${w.branches.indexOf(br)}`)}${extI(gmSearch(q, br.gpid), Z('地图', 'Map'), 'pin')}${extI(gmDir(q, 'transit', undefined, br.gpid), Z('路线', 'Directions'), 'route')}${w.site ? extI(w.site, Z('官网', 'Website'), 'ext') : ''}${addBtn(wName(w), br.lat, br.lng, br.gpid, q, br.address_trad)}</div>
      ${(lang === 'en' ? w.note_en : w.note_zh) ? `<p class="note wnote">${icon('info')}<span>${escText(lang === 'en' ? w.note_en : w.note_zh)}</span></p>` : ''}
      ${foldHTML(`wbr-${w.id}`, 'list', ['其他分店', 'Other branches'], others.length, `<ul class="blist">${others.map((b) => `<li><p class="small"><strong>${esc(lang === 'en' ? b.label_en || b.label_zh || '' : b.label_zh || '')}</strong> ${escText(b.address_trad || '')}</p>${(lang === 'en' ? b.mrt_en : b.mrt_zh) ? `<p class="xsmall">${escText(lang === 'en' ? b.mrt_en : b.mrt_zh)}${(lang === 'en' ? b.hours_en : b.hours_zh) ? ` · ${escText(lang === 'en' ? b.hours_en : b.hours_zh)}` : ''}</p>` : ''}${closedNote(b)}<div class="links-row">${ext(gmSearch(wQuery(b, w)), Z('地图', 'Map'), 'pin')}${ext(gmDir(wQuery(b, w), 'transit'), Z('路线', 'Directions'), 'route')}</div></li>`).join('')}</ul>`, { tag: 'h4', cls: 'sfold branches' })}
    </article>`;
}
function wishForDay(d) {
	const items = WISH.filter(
		(w) => w.status !== 'closed' && (w.fits || []).some((f) => f.day === d.id || (f.day === 'any-evening' && d.freeEvening)),
	).sort((a, b) => (b.must ? 1 : 0) - (a.must ? 1 : 0));
	if (!items.length) return '';
	return `<div class="block">${blockH('star', ['顺路还可以去（想去清单）', 'Also nearby (wishlist)'])}<ul class="wish-rows">${items
		.map((w) => {
			const br = wBest(w);
			const q = wQuery(br, w);
			const f = (w.fits || []).find((x) => x.day === d.id) || (w.fits || [])[0];
			return `<li class="wish-row"><div><a class="wr-name" href="#wish-${esc(w.id)}"${altX(wName(w), w.name_zh, w.name_en, w.name_trad, w.list_name)}>${mustB(w)}${esc(wName(w))}</a>${(lang === 'en' ? w.order_en : w.order_zh) ? `<span class="wr-order"> · ${escText(lang === 'en' ? w.order_en : w.order_zh)}</span>` : ''}${f ? `<p class="xsmall">${escText(lang === 'en' ? f.en : f.zh)}</p>` : ''}${closedNote(br, d.date)}</div><div class="links-row">${ext(gmSearch(q), Z('地图', 'Map'), 'pin')}${ext(gmDir(q, 'transit'), Z('路线', 'Directions'), 'route')}</div></li>`;
		})
		.join('')}</ul></div>`;
}
/* lazy lists: a closed <details data-lazy> (or a part's sheet, a <dialog data-lazy>: 06-render-blocks.js) is filled the
   first time it opens, or when search / a jump needs what's inside */
const LAZY = new Map();
const LAZY_ID = new Map();
const LAZY_IN = new Map(); // an id in a lazy list that sits in a sheet not filled yet → the sheet's key
let lazyN = 0;
const lazyKey = (fn, ids = []) => {
	const k = `lz${++lazyN}`;
	LAZY.set(k, fn);
	ids.forEach((id) => LAZY_ID.set(id, k));
	return k;
};
function lazyFill(d) {
	const k = d && d.dataset.lazy;
	if (!k) return;
	const fn = LAZY.get(k);
	delete d.dataset.lazy;
	if (!fn) return;
	const sheet = d.matches('dialog');
	const body = (!sheet && d.querySelector('[data-lazy-body]')) || d;
	body.insertAdjacentHTML('beforeend', fn());
	LAZY.delete(k);
	if (sheet) rateSet(rate); // what it holds was drawn at the last full draw: its figures follow the rate since, and the lucky draw adds up
}
// everything at once (search reads all of it); a filled sheet can hold lists of its own, so until none is left
function lazyAll() {
	for (let i = 0, els; i < 4 && (els = $$('[data-lazy]')).length; i++) els.forEach(lazyFill);
}
// what holds an id: its list, inside a sheet that may itself wait to be filled
const lazyFor = (id) => {
	for (let i = 0; i < 3 && !document.getElementById(id); i++) {
		const k = LAZY_ID.get(id);
		const el = (k && $(`[data-lazy="${k}"]`)) || (LAZY_IN.has(id) && $(`[data-lazy="${LAZY_IN.get(id)}"]`));
		if (!el) break;
		lazyFill(el);
	}
	return document.getElementById(id);
};
window.RJ_FILL = lazyAll; // for the tests' page-wide audits: the same as a search does
document.addEventListener(
	'toggle',
	(e) => {
		const d = e.target;
		if (d instanceof HTMLDetailsElement && d.open && d.dataset.lazy) lazyFill(d);
	},
	true,
);
/* the wishlist (audit batch 2): one grouped card of folds, a fold a day the places fit on, its summary the day's row
   as in Days (its mark, its short date · Day N, its short name), its count and a chevron; inside, a place a line in the
   place row Optional and the shop lists use (its kind on a tile, its name, a flag when it's closed, ›; re-audit 2 L11),
   each opening its card in the place sheet. A group with no day (any
   evening, its own trip, other) takes an icon for the mark. The rows are built when their fold first opens (lazy), and
   an address naming a place (#wish-…) opens its fold and lands on its row */
const wishRow = (w) => {
	const br = wBest(w);
	const shut = w.status === 'closed' || br.paused;
	const tag = shut ? `<span class="fr-x">${w.status === 'closed' ? Z('停业？', 'Closed?') : Z('暂停营业', 'Paused')}</span>` : '';
	return `<a class="food-row ln-row wl-row" id="wish-${esc(w.id)}" href="#wish-${esc(w.id)}">${lnIcon(WISH_ICON[w.kind] || 'pin')}<span class="fr-main"><span class="fr-name wl-n"${altX(wName(w), w.name_zh, w.name_en, w.name_trad, w.list_name)}>${mustB(w)}${esc(wName(w))}</span></span>${tag}${icon('chev', 'fr-chev')}</a>`;
};
function wGroup(g, items) {
	const d = dayById[g.k];
	const mark = d ? dayMark(d) : rlTile(g.ic || 'star');
	// a day's head as Days says it on a phone; where the rail lists the days (a desktop), as the rail does, its date
	// alone (re-audit 2 L5)
	const head = d
		? `<b>${dateTag(d.date, d.dow, false)}<span class="wl-dn"> · Day ${d.n}</span></b><small>${esc(dayShort(d))}</small>`
		: `<b>${esc(g.h)}</b>`;
	const key = lazyKey(
		() => items.map(wishRow).join(''),
		items.map((w) => `wish-${w.id}`),
	);
	return `<details class="dd wl-g" data-wl="${esc(g.k)}" data-lazy="${key}"${d ? ` style="${colorVars(d.c)}"` : ''}><summary class="rl dd-h">${mark}<span class="rl-t">${head}</span><span class="fold-n">${items.length}</span>${icon('chev', 'chev rl-ch dd-ch')}</summary><div class="dd-body" data-lazy-body></div></details>`;
}
/* the group's own places (ADR-20261128-group-wishlist): "大家加的" at the top of the wishlist, in the same row form; each
   row says who added it (with group sync) and the day it's on once it became a stop. A row opens its card in the place
   sheet: where it is and its hours when it came from a place with a location, Map and Directions, Add to plan (the add
   sheet, as any ＋; a name typed in looks itself up in the add sheet's search first), and Remove for whoever may */
const gwishWho = (w) => (SYNC && w.by ? w.by : '');
function gwishRow(w) {
	const st = gwishStop(w);
	const d = st && dayById[st.day];
	const side = [gwishWho(w) && esc(gwishWho(w)), d && `Day ${d.n}`].filter(Boolean).join(' · ');
	return `<a class="food-row ln-row wl-row" id="gwish-${esc(w.id)}" href="#gwish-${esc(w.id)}">${lnIcon(WISH_ICON[w.kind] || 'star')}<span class="fr-main"><span class="fr-name wl-n">${esc(w.name)}</span></span>${side ? `<span class="wl-by">${side}</span>` : ''}${icon('chev', 'fr-chev')}</a>`;
}
// newest first: the place someone just added is the one the group looks for (re-audit 2 L1)
const gwishNewest = (list) => [...list].sort((a, b) => (b.at || 0) - (a.at || 0) || (a.id < b.id ? 1 : -1));
function gwishGroup(list) {
	return `<details class="dd wl-g wl-ours" data-wl="ours"><summary class="rl dd-h">${rlTile('users')}<span class="rl-t"><b>${Z('大家加的', 'Added by the group')}</b></span><span class="fold-n">${list.length}</span>${icon('chev', 'chev rl-ch dd-ch')}</summary><div class="dd-body">${gwishNewest(list).map(gwishRow).join('')}</div></details>`;
}
function gwishCard(w) {
	const st = gwishStop(w);
	const d = st && dayById[st.day];
	const who = gwishWho(w);
	const when = w.at ? syncAgo(w.at) : '';
	// who added it and when; with no name (no group sync), what happened and when (Kenneth, 2026-11-28)
	const meta = [who ? Z(`${who}加的`, `Added by ${who}`) : Z('加到想去清单', 'Added to the wishlist'), when].filter(Boolean).join(' · ');
	const here = w.lat != null && w.lng != null;
	const add = here
		? addBtn(w.name, w.lat, w.lng, w.gpid, w.q, w.addr)
		: `<button type="button" class="mlink add-btn" data-gwish-find="${esc(w.id)}">${icon('plus')}${Z('加入行程', 'Add to plan')}</button>`;
	const del = canEditWish(w) ? `<button type="button" class="mlink" data-gwish-del="${esc(w.id)}">${icon('x')}${Z('移除', 'Remove')}</button>` : '';
	return `<article class="hang wishcard gwish" id="gwish-${esc(w.id)}">
      <div class="hang-h"><span class="kind-ic">${icon(WISH_ICON[w.kind] || 'star')}</span><div><p class="hang-name">${esc(w.name)}</p><p class="hang-meta">${esc(meta)}</p>${infoRating(gwishInfo(w))}</div></div>
      ${d ? `<p class="xsmall">${icon('calendar')} ${esc(Z(`已在 Day ${d.n} · ${st.t}`, `On Day ${d.n} · ${st.t}`))}</p>` : ''}
      ${w.addr ? `<p class="addr">${icon('pin')}<span>${escText(w.addr)}</span></p>` : ''}
      ${gwishHours(w, d)}
      <div class="links-row">${ext(gmSearch(w.q || w.name, w.gpid), Z('地图', 'Map'), 'pin')}${here ? ext(gmDir(w.q || w.name, 'transit', undefined, w.gpid), Z('路线', 'Directions'), 'route') : ''}${add}${del}</div>
    </article>`;
}
/** a group place's hours: on the day it's on (else today on the trip), closed that day said as a warning, then the whole
 *  week behind a fold when it has Google's seven lines; with no day, the whole of what it has */
function gwishHours(w, d) {
	if (!w.hours && !w.week) return '';
	const info = gwishInfo(w);
	const date = (d && d.date) || infoDate();
	if (!date) return hoursLine(info, null);
	const lines = String(w.hours || '').split('\n');
	return `${hoursLine(info, date)}${lines.length > 1 ? weekFold(lines) : ''}`;
}
/** the sheet for a place typed in by name: its name, who it's from (with group sync), Add */
function gwishNewSheet() {
	return `<div class="gwish-new"><h3 class="spots-h">${icon('star')}${Z('加一个想去的地方', 'Add a place to the wishlist')}</h3>
      <label class="gwish-l">${Z('地方的名字', 'The place’s name')}<input type="text" data-gwish-name maxlength="80" autocomplete="off" enterkeyhint="done"></label>
      ${SYNC ? syncAddNote() : `<p class="xsmall muted">${Z('只存在这台设备。', 'Saved on this device.')}</p>`}
      <div class="links-row add-act"><button type="button" class="go-btn" data-gwish-save>${icon('check')}${Z('加入', 'Add')}</button></div></div>`;
}
// how to order at a Taiwan tea stand (the menu words that matter)
// how to order a drink there (Pack.drinkGuide: [[term, text], …] rows), if the country's pack has one
const drinkHowTo = () =>
	Pack.drinkGuide
		? foldHTML(
				'drink-guide',
				'boba',
				['怎么点饮料', 'How to order a drink'],
				Pack.drinkGuide.length,
				`<dl class="kv">${Pack.drinkGuide.map(([k, v]) => `<div><dt>${esc(L(k))}</dt><dd class="wrap">${escText(L(v))}</dd></div>`).join('')}</dl>`,
				{ tag: 'h3' },
			)
		: '';
function secEat() {
	return `<section class="sec" id="eat" data-sec="eat">
      <h2 class="sec-title">${icon('food')}${Z('吃喝', 'Food & drinks')}</h2>
      ${onceHTML('eat', Z('按一下，按你的位置列出附近今天有开的早餐、午餐、晚餐、宵夜、小吃。', 'One tap: nearest places open today (breakfast, lunch, dinner, late-night, snacks) by your location.'))}
      <div class="eat-near">${nearTilesHTML('eat-near-h')}</div>
      ${drinkHowTo()}
      ${foodBlock(['bk-hotel'], ['酒店附近早餐（每天都可以）', 'Breakfast near the hotel (any day)'])}
      ${foodBlock(['sup-hotel'], ['酒店附近宵夜', 'Late-night food near the hotel'])}
    </section>`;
}
function secWish() {
	// drawn on every trip: Add a place is its first row, so the group can start a list the planner didn't (re-audit 2 M1)
	const ours = gwishAll();
	const buckets = [
		...DAYS.filter((d) => d.id !== ROLE.flight).map((d) => ({ k: d.id })),
		// the dot stays with the words before it: a narrow column breaks after it, never leaving it to start a line
		{ k: 'any-evening', h: Z('酒店附近\u00a0· 任何晚上', 'Near the hotel\u00a0· any evening'), ic: 'moon' },
		{ k: 'special', h: Z('要专程去', 'Needs its own trip'), ic: 'route' },
	];
	const placed = new Set();
	const groups = buckets
		.map((b) => {
			const items = WISH.filter(
				(w) =>
					!placed.has(w.id) &&
					(w.fits || [])[0] &&
					(w.fits[0].day === b.k || (b.k === 'special' && !dayById[w.fits[0].day] && w.fits[0].day !== 'any-evening')),
			);
			items.forEach((w) => placed.add(w.id));
			return items.length ? wGroup(b, items) : '';
		})
		.join('');
	const rest = WISH.filter((w) => !placed.has(w.id));
	return `<section class="sec" id="wish" data-sec="wish">
      <h2 class="sec-title">${icon('star')}${Z('想去清单', 'Wishlist')}</h2>
      <div class="gl wl-groups"><button type="button" class="rl rl-act wl-add" data-gwish-new>${rlTile('plus')}<span class="rl-t"><b>${Z('加一个想去的地方', 'Add a place')}</b></span></button>${ours.length ? gwishGroup(ours) : ''}${groups}${rest.length ? wGroup({ k: 'other', h: Z('其他', 'Other'), ic: 'pin' }, rest) : ''}</div>
      ${WISH.length ? onceHTML('wish', `${icon('info')}<span>${Z(`全部可选，主行程优先，顺路有空才去。规划的地点：地址、营业时间查于${checkedOn('ymd')}，可能变；出发前看 Google 地图。`, `All optional: the main plan comes first. The planned places' addresses and hours were checked ${checkedOn('long')}; confirm on Google Maps first.`)}</span>`, 'xsmall muted sec-foot') : ''}
    </section>`;
}

/* Day-to-day spend (re-audit H2; audit batch 5; step 2 re-audit H2): each day's own costs (its budget block: food,
   rides, tickets; the flights and the hotel are the dashboard's), in the budget view's one currency, for the whole
   group, said once over the list. A row: the day (its mark, Day N and its date), one figure, and a bar from zero against
   the biggest day's. A day the plan prices is solid to the least it costs; a day it only estimates (`est`) is hatched;
   either runs on as a dashed outline to the most. Today is drawn hollow, a day gone by is quieter, and the key names
   only the marks the list uses. A tap goes to the day's own costs. Drawn again when the rate changes */
function budDaysHTML() {
	const conv = (v) => (budHome() ? v / rate : v);
	const rows = DAYS.map((d) => ({ d, b: d.blocks.find((x) => x.type === 'budget') })).filter((r) => r.b);
	if (!rows.length) return '';
	const today = tpNow().date;
	const top = Math.max(1, ...rows.map((r) => conv(r.b.max)));
	const used = { plan: false, est: false, range: false, now: false };
	const items = rows
		.map(({ d, b }) => {
			const lo = conv(b.min);
			const hi = conv(b.max);
			const now = d.date === today;
			const past = d.date < today;
			used[b.est ? 'est' : 'plan'] = true;
			if (hi > lo) used.range = true;
			if (now) used.now = true;
			const sum = budAmt(lo, hi, budHome() || b.est);
			const bar = `<span class="bd-bar bk-bar${now ? ' is-now' : ''}" role="img" aria-label="${esc(`Day ${d.n}: ${plainText(sum)}${b.est ? Z('（估计）', ' (estimate)') : ''}`)}"><span class="bd-seg ${b.est ? 'is-todo' : 'is-paid'}" style="width:${budW(lo, top)}"></span><span class="bd-seg is-range" style="width:${budW(hi - lo, top)}"></span></span>`;
			// today says so in words where its date goes (a flag beside the date ran into the figure), and its bar is hollow
			const when = now ? `<small class="bk-now">${Z('今天', 'Today')}</small>` : `<small>${dateTag(d.date, d.dow, false)}</small>`;
			return `<li${past ? ' class="is-past"' : ''}><a class="bk bk-day" href="#${d.id}-budget" style="${colorVars(d.c)}"><span class="bk-ic">${dayMark(d)}</span><span class="bk-n">Day ${d.n} ${when}</span><span class="bk-v"><span class="bd-fig">${keepRanges(sum)}</span></span>${bar}</a></li>`;
		})
		.join('');
	const key = [
		used.plan && `<span class="bd-kk"><span class="bd-sw is-paid"></span>${Z('行程估价', 'Planned')}</span>`,
		used.est && `<span class="bd-kk"><span class="bd-sw is-todo"></span>${Z('粗估', 'Rough estimate')}</span>`,
		used.range && `<span class="bd-kk"><span class="bd-sw is-range"></span>${Z('可能更多', 'Could be more')}</span>`,
		used.now && `<span class="bd-kk"><span class="bd-sw is-now"></span>${Z('今天', 'Today')}</span>`,
	].filter(Boolean);
	return `<p class="bd-days-h">${Z(`全组 ${PAX} 人 · 每天的吃、交通、门票（机票、住宿不在内）`, `For all ${PAX} · each day's food, rides and tickets (not the flights or the hotel)`)}</p><ol class="bd-kinds bd-days">${items}</ol><p class="bd-key" aria-hidden="true">${key.join('')}</p>`;
}
/* the budget's notes: how to split it, the shared pot, what it leaves out. The pot's line goes when the suggestion already
   names its figure (audit batch 12: "Shared pot ¥150,000" twice); the count is what the fold holds */
function budNotes(B) {
	const said = (a, b) => {
		const x = numsIn(L(a));
		const y = numsIn(L(b));
		return !!x && !!y && x[0] === y[0] && x[1] === y[1];
	};
	const lines = [
		B.suggest && `<p class="note">${fmt(B.suggest, false)}</p>`,
		B.split && `<p class="callout">${icon('users')}<span>${fmt(B.split, false)}</span></p>`,
		B.poolText && !(B.suggest && said(B.suggest, B.poolText)) && `<p class="callout">${icon('info')}<span>${fmt(B.poolText, false)}</span></p>`,
		(B.excludes || []).length && `<p class="note">${Z('不包括', 'Not included')}: ${B.excludes.map(L).map(esc).join(Z('、', ', '))}</p>`,
	].filter(Boolean);
	// a part of the budget, under its h2 (re-audit 2 L10)
	return foldHTML('budget-notes', 'info', ['怎么分、不包括什么', 'Splitting it, and what it leaves out'], lines.length, lines.join(''), {
		tag: 'h3',
	});
}
/** the shared cash, in the notes the group will carry: the trip's currency first, then about how much that is at home,
 *  on both lines whichever currency the phone reads (re-audit 2 L6; ADR-20261128-budget-paid-insurance, amended) */
function cashLines() {
	const [lo, hi] = numsIn(MONEY.cash.amt) || [0, 0];
	const can = Money.canSwitch(CUR) && hi;
	// the home value stays whole (≈ and its figure on one line), under the big figure and after each person's
	const home = (a, b) => `<span class="cash-home">≈\u00a0${cvSpan(a, b)}</span>`;
	return `<div class="cash-lines"><p class="wear-main" style="margin-top:6px">${esc(MONEY.cash.amt)}${can ? `<br>${home(lo, hi)}` : ''}</p><p class="xsmall">${Z('每人约', 'Each ≈')} <b>${eachTrip(lo, hi)}</b>${can ? ` · ${home(each(lo), each(hi))}` : ''}</p></div>`;
}
/** a budget row's note, or a card's line, in the view's one currency (re-audit H2 rule): fmt turns the trip's figures into the home
 *  currency when the phone reads it; when it reads the trip's, a figure the planner wrote in the home currency ("RM 770.49
 *  each") shows about that much in the trip's, the planner's own figure after it, quieter, as the row's "In the plan" does */
function budNote(note) {
	if (budHome() || !Money.canSwitch(CUR) || !(rate > 0)) return fmt(note);
	// each home figure out of the way first (as a placeholder fmt leaves alone), then the text through fmt, then the figures back
	const figs = [];
	const text = Money.mapAmounts(L(note), CUR.home, (a) => {
		figs.push(`${budAmt(a.lo * rate, a.hi * rate, true)}<span class="cv-o"> (${esc(a.text)})</span>`);
		return `\uE000${figs.length - 1}\uE000`;
	});
	return fmt(text).replace(/\uE000(\d+)\uE000/g, (m, n) => figs[+n]);
}
/** the cards, one line each (2026-11-29): an item { t, d } is the card and what it's for, its fees and rules (d) one tap
 *  away; a plain [zh, en] item is a line that opens nothing (a rule for every card). A list of plain items only keeps
 *  the old bullet list */
function cardRows(items) {
	if (!items || !items.length) return '';
	if (!items.some((x) => x && !Array.isArray(x) && x.t)) return list(items);
	const row = (x) => {
		const t = Array.isArray(x) ? x : x.t;
		const head = `<span class="bd-rl"><span class="bd-rn">${budNote(t)}</span></span>`;
		return !Array.isArray(x) && x.d
			? `<details class="bd-row card-row"><summary>${head}${icon('chev', 'chev')}</summary><div class="bd-more"><p class="bd-m">${icon('info')}<span>${budNote(x.d)}</span></p></div></details>`
			: `<div class="bd-row card-row"><div class="bd-rh">${head}</div></div>`;
	};
	return `<div class="bd-rows card-rows">${items.map(row).join('')}</div>`;
}
/** money paid in the trip's own notes (a transit card topped up at the machine) reads in them first, its home value
 *  after it, whichever currency the page reads (step 3 re-audit L4; the shared cash too, cashLines) */
function tripCash(x) {
	const h = esc(L(x)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
	if (!Money.canSwitch(CUR)) return h;
	return Money.mapAmounts(h, CUR.sym, (a) => (a.hi ? `${a.text}<span class="cash-home"> (≈\u00a0${cvSpan(a.lo, a.hi)})</span>` : a.text), CUR.home);
}
/** what the bars' three marks mean, each mark with its word, never split from it */
const budKey = () =>
	`<p class="bd-key" aria-hidden="true"><span class="bd-kk"><span class="bd-sw is-paid"></span>${Z('已付', 'Paid')}</span><span class="bd-kk"><span class="bd-sw is-todo"></span>${Z('还要付（估）', 'Still to pay (est.)')}</span><span class="bd-kk"><span class="bd-sw is-range"></span>${Z('可能更多', 'Could be more')}</span></p>`;

/* the budget as what's been paid and what's still to come (ADR-20261128-budget-paid-insurance): a row can be paid (its
   date, where, a booking number), in the home currency (flights booked at home) or the trip's, in parts (a deposit now,
   the balance on the day), or still without a price (tbd: listed, never counted). The glance is one big number, what
   the group has paid in the home currency (converted figures marked ≈), and one line for what's still to come. A trip
   without a home currency keeps its own; a budget with no payment yet keeps its estimate total */
/* the budget view reads in one currency, the one this phone reads (the header's switch, re-audit H2): the home
   currency, or the trip's. Every figure on it is in that one; a row written in the other is converted and marked ≈, its
   own figure one tap away */
const budHome = () => Money.canSwitch(CUR) && homeFirst;
const budOpts = () => ({ rate, home: Money.canSwitch(CUR) ? CUR.home : null, inTrip: !budHome() });
const budTally = () => Money.budgetTally(BUDGET.rows, budOpts());
/** a row written in the home currency */
const budIsHome = (cur) => cur === 'home' || (Money.canSwitch(CUR) && cur === CUR.home);
/** a row written in the view's own currency (shown as written, exact) */
const budInView = (cur) => budIsHome(cur) === budHome();
/** a sum in the view's currency: "≈ RM 1,230–1,560", "NT$12,000–18,000" */
function budAmt(min, max = min, approx = false) {
	const r = (v) => num(approx ? Money.roundHome(v) : v);
	const body = `${r(min)}${Math.round(max) > Math.round(min) ? `–${r(max)}` : ''}`;
	// ≈ and the figure stay on one line (a no-break space): a headline that broke after ≈ left it alone on its line
	return budHome() ? `${approx ? '≈\u00a0' : ''}${esc(CUR.home)}\u00a0${body}` : `${approx ? '≈\u00a0' : ''}${esc(CUR.sym)}${body}`;
}
/** each person's share of a sum in the view's currency, always "about", rounded as a converted figure is */
const budEach = (min, max = min) => budAmt(min / PAX, max / PAX, true);
/** a row for part of the group (a lesson for four of six): the headline is then an average, and says so (re-audit M3) */
const budForPart = () => BUDGET.rows.some((r) => Money.forPart(Array.isArray(r) ? r[0] : r && r.label, PAX));
const budVia = (v) => (v == null ? '' : Array.isArray(v) ? L(v) : String(v));
function budName(it) {
	const n = fmt(it.row.label);
	if (!it.part) return n;
	const pl = it.part.label ? L(it.part.label) : it.part.paid ? Z('订金', 'deposit') : Z('尾款', 'balance');
	return `${n}<span class="bd-part"> · ${esc(pl)}</span>`;
}
/* the budget as a small dashboard (ADR-20261128-budget-paid-insurance, amended): one headline, each person's share of
   the whole trip in the home currency; one bar for the group's whole, paid solid and still to pay hatched as an estimate,
   its uncertain end dashed; the two halves as folds under it, each one line (its word, its sum, its count) with its rows
   inside, one line a row and the rest (where, when, the booking number, the other currency, each person's share) on a
   tap; then the kinds as ranked bars. Each number shows once on the screen: no footer repeats a sum. A row without a
   price is listed, never counted and never drawn as a zero; a range never reads as exact */
const budRange = (T) => [T.paid + T.todo[0], T.paid + T.todo[1]];
// a share of the bar's whole as a CSS width; a sliver that's there stays visible
const budW = (v, top) => (v > 0 && top > 0 ? `${Math.max(0.8, (v / top) * 100).toFixed(1)}%` : '0%');
/** the group's whole as one bar: paid, then still to pay at its least (hatched), then up to its most (dashed outline) */
function budBar(paid, todo, top, label, cls = 'bd-bar') {
	return `<span class="${cls}" role="img" aria-label="${esc(label)}"><span class="bd-seg is-paid" style="width:${budW(paid, top)}"></span><span class="bd-seg is-todo" style="width:${budW(todo[0], top)}"></span><span class="bd-seg is-range" style="width:${budW(todo[1] - todo[0], top)}"></span></span>`;
}
/** a row's figure on its line, in the dashboard's one currency (the home currency, a converted one marked ≈), so the
 *  rows add up to the sum over them by eye; without a home currency, the trip's */
function budFig(it, min, max) {
	if (budInView(it.cur)) return budAmt(min, max);
	const h = Array.isArray(it.h) ? it.h : [it.h, it.h];
	return budAmt(h[0], h[1], true);
}
/** the plan's own figure behind a converted row, in the currency it was written in, for its opened line */
const budPlanFig = (it, min, max) =>
	budIsHome(it.cur)
		? esc(`${CUR.home} ${num(min)}${max > min ? `–${num(max)}` : ''}`)
		: !it.part && it.row.text
			? esc(plainText(it.row.text))
			: esc(tripText(min, max));
/** one row in a fold: its name and its figure on one line; what's behind it on a tap (a row with nothing behind it
 *  stays a plain line, with no chevron) */
function budRowHTML(it, kind) {
	const via = budVia(it.part ? it.part.via : it.row.via);
	const min = kind === 'paid' ? it.amt : it.min;
	const max = kind === 'paid' ? it.amt : it.max;
	const more = [];
	// the row's note (2026-11-29): what used to crowd its name (the plan, how it was worked out), first when it opens, so
	// the name stays the thing alone
	if (it.row.note) more.push(`<p class="bd-m">${icon('info')}<span>${budNote(it.row.note)}</span></p>`);
	if (kind === 'tbd') {
		if (via) more.push(`<p class="bd-m">${icon('card')}<span>${esc(via)}</span></p>`);
	} else {
		const when = kind === 'paid' && it.paid ? esc(dateLabel(it.paid)) : '';
		if (via || when)
			more.push(`<p class="bd-m">${icon(kind === 'paid' ? 'check' : 'card')}<span>${[via && esc(via), when].filter(Boolean).join(' · ')}</span></p>`);
		const ref = it.part ? it.part.ref : it.row.ref;
		if (ref) more.push(`<p class="bd-m">${icon('ticket')}<span>${Z('订单号', 'Booking no.')} <b>${esc(ref)}</b></span></p>`);
		// the figure behind the row's line: the plan's own, in the currency it was written in. No share each here: a row
		// can be for part of the group (a lesson for four of six), and only the whole is split by everyone (the headline)
		if (!budInView(it.cur))
			more.push(
				`<p class="bd-m">${icon('list')}<span>${Z('行程写的', 'In the plan')} <span class="cv-o">${budPlanFig(it, min, max)}</span></span></p>`,
			);
		if (it.row.anchor === 'airport' && BUDGET.airportNote)
			more.push(`<p class="bd-m"><a href="#airport">${icon('train')}<span>${escText(L(BUDGET.airportNote))}</span></a></p>`);
	}
	const fig =
		kind === 'tbd' ? `<span class="bd-tbd">${Z('价钱待定', 'Price TBD')}</span>` : `<span class="bd-fig">${keepRanges(budFig(it, min, max))}</span>`;
	const name = kind === 'tbd' ? fmt(it.row.label) : budName(it);
	// the name and its figure on one line while they fit; a name too long for both lets the figure go under it, rather
	// than squeezing itself into three lines (step 2 re-audit M3)
	const head = `<span class="bd-rl"><span class="bd-rn">${name}</span>${fig}</span>`;
	return more.length
		? `<details class="bd-row"><summary>${head}${icon('chev', 'chev')}</summary><div class="bd-more">${more.join('')}</div></details>`
		: `<div class="bd-row"><div class="bd-rh">${head}</div></div>`;
}
/** a half of the bar as a fold: its swatch, its word with its count beside it (a count after a sum read as one number,
 *  re-audit), its sum, a chevron; its rows inside */
function budFold(k, word, sum, rows, open) {
	return `<details class="bd-fold" data-fold="${k}"${open ? ' open' : ''}><summary><span class="bd-sw is-${k === 'paid' ? 'paid' : 'todo'}" aria-hidden="true"></span><span class="bd-k">${word}<span class="fold-n">${rows.length}</span></span><span class="bd-v">${sum}</span>${icon('chev', 'chev')}</summary><div class="bd-rows">${rows.join('')}</div></details>`;
}
/** the dashboard's first widget: each person's share, the group's whole as a bar, and its two halves; open: the folds
 *  open now (a new rate draws it again and keeps them open) */
function budDashHTML(open = []) {
	const T = budTally();
	const [lo, hi] = budRange(T);
	const approx = T.paidApprox || T.todoApprox;
	const tbd = T.tbdItems.length;
	const tbdNote = tbd ? ` · <span class="bd-nw">${Z(`不含 ${tbd} 项待定`, `not counting ${tbd} with no price yet`)}</span>` : '';
	const counted = T.paidItems.length + T.todoItems.length;
	// the whole split by everyone: each person's share, or, when a row is for part of the group, an average (re-audit M3)
	const lab = budForPart() ? Z('平均每人', 'Average each') : Z('每人', 'Each person');
	const head = counted
		? `<p class="bd-lab">${lab}</p><p class="bd-big">${keepRanges(budEach(lo, hi))}</p><p class="bd-all">${Z(`${GROUP[0]}合计`, `In all, ${GROUP[1]}`)} <b>${budAmt(lo, hi, approx)}</b>${tbdNote}</p>`
		: `<p class="bd-lab">${lab}</p><p class="bd-big is-tbd">${Z('价钱待定', 'Price TBD')}</p>`;
	const paidSum = budAmt(T.paid, T.paid, T.paidApprox);
	const todoSum = budAmt(T.todo[0], T.todo[1], T.todoApprox);
	const whole = budAmt(lo, hi, approx);
	const label = Z(
		`已付 ${plainText(paidSum)}，还要付 ${plainText(todoSum)}，合计 ${plainText(whole)}`,
		`Paid ${plainText(paidSum)}, still to pay ${plainText(todoSum)}, of ${plainText(whole)} in all`,
	);
	const bar = counted && hi > 0 ? budBar(T.paid, T.todo, hi, label) : '';
	const paidRows = T.paidItems.map((it) => budRowHTML(it, 'paid'));
	const todoRows = [...T.todoItems.map((it) => budRowHTML(it, 'todo')), ...T.tbdItems.map((it) => budRowHTML(it, 'tbd'))];
	const folds = [
		paidRows.length && budFold('paid', Z('已付', 'Paid'), paidSum, paidRows, open.includes('paid')),
		todoRows.length &&
			budFold('todo', Z('还要付', 'To pay'), T.todoItems.length ? todoSum : Z('价钱待定', 'Price TBD'), todoRows, open.includes('todo')),
	]
		.filter(Boolean)
		.join('');
	return `<div class="bd" id="budget-dash">${head}${bar}<div class="bd-folds">${folds}</div></div>`;
}
/* the second widget: the kinds, biggest first, each its icon, its name, its sum (a range where any of it is an
   estimate) and a bar against the biggest kind's, drawn as the whole is (paid, still to pay, its uncertain end). A kind
   with only a price not known yet says so, with no bar. The kinds add up to the whole (Money.budgetByKind sums the very
   items Money.budgetTally does) */
function budKindsHTML() {
	const K = Money.budgetByKind(BUDGET.rows, budOpts());
	if (!K.length) return '';
	const top = Math.max(1, ...K.map((k) => k.paid + k.todo[1]));
	const rows = K.map((k) => {
		const [ic, name] = BUD_KIND[k.cat] || BUD_KIND.other;
		const all = [k.paid + k.todo[0], k.paid + k.todo[1]];
		const has = all[1] > 0;
		const sum = has ? budAmt(all[0], all[1], k.paidApprox || k.todoApprox) : '';
		const tbd = k.tbd ? `<span class="bd-tbd">${has ? `+${k.tbd} ${Z('待定', 'TBD')}` : Z('价钱待定', 'Price TBD')}</span>` : '';
		const bar = has ? budBar(k.paid, k.todo, top, `${L(name)}: ${plainText(sum)}`, 'bd-bar bk-bar') : '';
		return `<li class="bk" data-kind="${k.cat}" data-share="${k.share.toFixed(4)}"><span class="bk-ic" aria-hidden="true">${icon(ic)}</span><span class="bk-n">${esc(L(name))}</span><span class="bk-v">${sum ? `<span class="bd-fig">${keepRanges(sum)}</span>` : ''}${tbd}</span>${bar}</li>`;
	}).join('');
	return `<p class="bd-h" id="bk-h">${icon('bars')}<span>${Z('按类别', 'By kind')}</span></p><ol class="bd-kinds" aria-labelledby="bk-h">${rows}</ol>${budKey()}`;
}
/** a new rate: the widgets and By day drawn again in the view's currency, the folds that were open kept open */
function budRedraw() {
	const d = $('#budget-dash');
	if (d) d.outerHTML = budDashHTML($$('#budget-dash details.bd-fold[open]').map((x) => x.dataset.fold));
	const k = $('#budget-kinds');
	if (k) k.innerHTML = budKindsHTML();
	const days = $('#budget-bars');
	if (days) days.innerHTML = budDaysHTML();
}

function secBudget() {
	const B = BUDGET;
	return `<section class="sec" id="budget" data-sec="budget">
      <h2 class="sec-title">${icon('money')}${Z(`${GROUP[0]}预算`, `Budget ${GROUP[1]}`)}</h2>
      ${budDashHTML()}
      <div class="bd bd-kw" id="budget-kinds">${budKindsHTML()}</div>
      ${partsHTML(
				'budget',
				[
					{
						key: 'days',
						icon: 'chart',
						// named for what it counts: each day's own spend, not the whole budget by day (step 2 re-audit H2)
						t: ['每天花费', 'Day-to-day spend'],
						h: ['每天花费', 'Day-to-day spend'],
						sum: sumB(nItems(DAYS.filter((d) => d.blocks.some((b) => b.type === 'budget')).length, '天', 'day', 'days')),
						body: `<div id="budget-bars">${budDaysHTML()}</div>`,
					},
					{
						key: 'cash',
						icon: 'card',
						t: ['现金和卡', 'Cash & cards'],
						h: ['现金和卡', 'Cash & cards'], // the sheet is named as its tile
						sum: `${Z('共同现金', 'Shared cash')} ${cvHtml(esc(MONEY.cash.amt), false)}`,
						body: `<div class="tiers">
        <div class="tier"><p class="tier-h">${icon('money')}${Z('共同现金', 'Shared cash')}</p>${cashLines()}${list(MONEY.cash.uses)}</div>
        <div class="tier"><p class="tier-h">${icon('card')}${Z('卡', 'Cards')}</p>${cardRows(MONEY.card)}</div>
        ${Pack.transitCard && MONEY.transitCard ? `<div class="tier"><p class="tier-h">${icon('train')}${esc(L(Pack.transitCard))}</p><p class="cash-lines" style="margin-top:6px">${tripCash(MONEY.transitCard)}</p><div class="links-row"><a class="mlink" href="#transit-card">${icon('arrow')}${Z('买卡与加值', 'Buying & topping up')}</a></div></div>` : ''}
      </div>`,
					},
				].filter(Boolean),
				['细节', 'Details'],
			)}
      <div class="fx"><label for="rate">${Z('汇率', 'Rate')}: 1 ${esc(CUR.home)} =</label><input id="rate" data-rate type="number" inputmode="decimal" step="any" min="0" value="${rate}"><span>${esc(CUR.sym)}</span><span class="xsmall">${esc(L(CUR.rateNote))}</span></div>
    ${budNotes(B)}
    </section>`;
}

// where each day's forecast chip comes from and what it says, in words a phone shows (the chip's tooltip never shows
// on a phone): the source, when it was checked, the days it covers, and how to read the icon next to the %
function fcLine() {
	const days = FC && FC.days ? Object.keys(FC.days).sort() : [];
	if (!FC || !FC.checked || !days.length) return '';
	const span = days.length > 1 ? `${dateLabel(days[0])}–${dateLabel(days[days.length - 1])}` : dateLabel(days[0]);
	// who it comes from (Notice.sources): the autopilot's laid-over source first, and Open-Meteo, whose licence (CC BY
	// 4.0) asks for its credit wherever its data shows (ADR-20261129-autopilot)
	const srcs = Notice.sources(FC);
	const by =
		srcs.length > 1
			? Z(`${srcs[0]}（没有的日子用 ${srcs.slice(1).join('、')}）`, `${srcs[0]}, and ${srcs.slice(1).join(', ')} where it has no day`)
			: srcs[0] || 'Open-Meteo';
	const om =
		!srcs.length || srcs.includes('Open-Meteo')
			? Z('Open-Meteo 的数据：Open-Meteo.com，CC BY 4.0。', 'Open-Meteo’s data: Open-Meteo.com, CC BY 4.0.')
			: '';
	return `<p class="small muted" data-fc-checked="${esc(FC.checked)}" data-fc-src="${esc(srcs.join(' '))}">${icon('info')} ${esc(Z(`每天卡片上的预报：${by}，${dateLabel(FC.checked)} 查，涵盖 ${span}。百分比是当天任何时候下雨的机会，图标是当天最差的天气（哪怕只有一阵）。${om}`, `The forecast on each day: ${by}, checked ${dateLabel(FC.checked)}, for ${span}. The % is the chance of rain at any time that day; the icon is the worst weather expected, even briefly.${om ? ` ${om}` : ''}`))}</p>`;
}
/* each day's forecast as a chart (audit batch 5): a row a day, its low and high either side of a bar on one shared
   scale of degrees, and its chance of rain with the day's worst weather as an icon. A day still outside the forecast
   says so in words ("预报还没出"); with none yet at all, one line says when it comes */
function fcChart() {
	const rows = DAYS.filter((d) => d.id !== ROLE.flight).map((d) => ({ d, f: fcOf(d) }));
	const have = rows.filter((r) => r.f);
	if (!have.length)
		return `<p class="small muted fc-none">${icon('cloud')} ${Z('每天的预报还没出：出发前 16 天内才有。', 'No forecast yet: each day’s comes within 16 days of it.')}</p>`;
	const lo = Math.floor(Math.min(...have.map((r) => r.f.tmin)) / 5) * 5;
	const span = Math.max(5, Math.ceil(Math.max(...have.map((r) => r.f.tmax)) / 5) * 5 - lo);
	const x = (t) => ((t - lo) / span) * 100;
	const today = tpNow().date;
	const row = ({ d, f }) => {
		// today says so where its date goes, as in Day-to-day spend (step 3 re-audit M3)
		const now = d.date === today;
		const lab = `<span class="bar-lab">Day ${d.n}${now ? `<small class="fc-now">${Z('今天', 'Today')}</small>` : `<small>${dateTag(d.date, d.dow, false)}</small>`}</span>`;
		if (!f) return `<div class="fc-row is-none">${lab}<span class="fc-none-t">${Z('预报还没出', 'No forecast yet')}</span></div>`;
		const w = Sky.wordFor(f.code, false);
		const ex = Notice.wxExtras(f); // its snow and wind, in words for a screen reader
		const said = `Day ${d.n}${now ? Z('（今天）', ' (today)') : ''}: ${L(w.name)}, ${Sky.tempRange(f.tmin, f.tmax, Z('至', 'to'))}${f.rain != null ? `, ${Z('降水', 'rain')} ${f.rain}%` : ''}${ex.snow != null ? Z(`，降雪 ${ex.snow} cm`, `, snow ${ex.snow} cm`) : ''}${ex.wind != null ? Z(`，风 ${ex.wind} m/s`, `, wind ${ex.wind} m/s`) : ''}`;
		return `<div class="fc-row${now ? ' is-today' : ''}" role="img" aria-label="${esc(said)}">${lab}<span class="fc-t">${Sky.deg(f.tmin)}°</span><div class="bar-track"><div class="bar-grid"></div><div class="bar-range" style="left:${x(f.tmin).toFixed(1)}%;width:${Math.max(x(f.tmax) - x(f.tmin), 2).toFixed(1)}%;--c:var(--ink-2)"></div></div><span class="fc-t">${Sky.deg(f.tmax)}°</span><span class="fc-rain">${icon(fcIcon(f.code))}${f.rain != null ? `${f.rain}%` : ''}</span></div>`;
	};
	return `<h3 class="sub">${icon('cloud')}${Z('每天的预报', 'Each day’s forecast')}</h3><div class="fc-rows">${rows.map(row).join('')}</div>`;
}
function secWeather() {
	const W = WEATHER;
	return `<section class="sec" id="weather" data-sec="weather">
      <h2 class="sec-title">${icon('cloud')}${Z('天气和穿着', 'Weather & what to wear')}</h2>
      <p class="sec-lede">${fmt(W.lede)}</p>
      ${fcChart()}
      ${fcLine()}
      <h3 class="sub">${icon('calendar')}${Z('什么时候看天气', 'When to check')}</h3>
      <dl class="kv">${W.when.map((w) => `<div><dt>${fmt(w.t)}</dt><dd class="wrap">${fmt(w.v)}</dd></div>`).join('')}</dl>
      <div class="links-row">${(W.sites || []).map((k) => siteLink(k)).join('')}</div>
      <h3 class="sub">${icon('list')}${Z('每天检查', 'Check each day')}</h3>
      <div class="pills">${W.items.map((x) => `<span class="tag">${fmt(x)}</span>`).join('')}</div>
      <h3 class="sub">${icon('shirt')}${Z('怎么穿', 'Outfits')}</h3>
      <div class="stack">${W.outfits
				.filter((o) => dayById[o.day])
				.map(
					(o) =>
						`<a class="wear outfit" href="#${o.day}" style="${colorVars(dayById[o.day].c)}"><span class="sw" aria-hidden="true"></span><span><span class="xsmall">${fmt(o.h)}</span><span class="wear-main" style="display:block">${fmt(o.main)}</span><span class="note" style="display:block">${fmt(o.note)}</span></span>${icon('chev-r', 'outfit-ch')}</a>`,
				)
				.join('')}</div>
    </section>`;
}

function secChecklist() {
	const groups = [ENTRY_CHECKS, ...CHECKLIST];
	// one line an item, its note on a tap (checkList, 06-render-blocks.js); where the ticks are kept is a quiet line at the
	// foot, beside clearing them, not a sentence over the list
	const where = SHARED_GROUPS.length
		? Z('标「全组」的清单，勾选每个人都看得到；其他的只存在这台手机。', 'Ticks in Shared lists show on everyone’s phone; the rest stay on this one.')
		: Z('勾选只存在这台手机，每个人各自勾。', 'Ticks stay on this phone; each person ticks their own.');
	return `<section class="sec" id="checklist" data-sec="checklist">
      <h2 class="sec-title">${icon('check')}${Z('出发前清单', 'Before we go')}</h2>
      <div class="progress"><span id="prog-text"></span><div class="progress-track"><div class="progress-fill" id="prog-fill"></div></div></div>
      ${groups.map((g) => `<h3 class="sub">${fmt(g.h)}${SHARED_GROUPS.includes(g.id) ? `<span class="sync-tag">${icon('users')}${Z('全组', 'Shared')}</span>` : ''}</h3>${checkList(g.items.map((it) => ({ ...it, id: `${g.id}-${it.id}` })))}`).join('')}
      <p class="xsmall muted ck-where">${icon('info')}<span>${where}</span></p>
      <div class="links-row" style="margin-top:6px"><button type="button" class="mlink" id="reset-ask">${icon('x')}${SHARED_GROUPS.length ? Z('清除我自己的勾选（全组的保留）', 'Clear my own ticks (shared lists stay)') : Z('清除全部勾选', 'Clear all ticks')}</button><span id="reset-confirm" hidden><button type="button" class="mlink danger" id="reset-yes">${Z('确定清除', 'Yes, clear')}</button><button type="button" class="mlink" id="reset-no">${Z('取消', 'Cancel')}</button></span></div>
    </section>`;
}

function secRules() {
	const P = PRIORITIES;
	return `<section class="sec" id="rules" data-sec="rules">
      <h2 class="sec-title">${icon('flag')}${Z('优先级', 'Priorities')}</h2>
      <div class="tiers" style="margin-top:14px">
        <div class="tier"><p class="tier-h">${Z('必做', 'Must do')}</p><ol>${P.must.map((x) => `<li>${fmt(x)}</li>`).join('')}</ol></div>
        <div class="tier"><p class="tier-h">${Z('应该去', 'Should do')}</p>${list(P.should, '')}</div>
        <div class="tier"><p class="tier-h">${Z('看心情', 'If we feel like it')}</p>${list(P.mood, '')}</div>
      </div>
      <div class="principle"><p class="wish" lang="zh-Hans">${esc(PRINCIPLE.wish)}</p>${PRINCIPLE.p.map((p) => `<p>${fmt(p)}</p>`).join('')}</div>
      ${foldHTML('credits', 'image', ['照片来源', 'Photo credits'], CREDITS.length, `<ul class="credits">${CREDITS.map((c) => `<li>${esc(lang === 'en' ? c.subject_en : c.subject_zh)}: ${esc(c.author)}, <a href="${esc(c.source_url)}" target="_blank" rel="noopener">${esc(c.commons_title || 'Wikimedia Commons')}</a>, <a href="${esc(c.license_url || c.source_url)}" target="_blank" rel="noopener">${esc(c.license)}</a></li>`).join('')}</ul>`, { tag: 'h3' })}
    </section>`;
}
