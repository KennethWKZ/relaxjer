/* ───────── render: small parts ───────── */
const lanternMark = (c) =>
	`<svg class="lantern-mark" viewBox="0 0 34 40" aria-hidden="true" style="${colorVars(c)}"><rect x="13" y="1" width="8" height="4" rx="1.5" fill="currentColor" opacity=".3"/><path class="paper" d="M4 6Q17 2 30 6L26.5 34Q17 37.5 7.5 34Z"/><path class="rib" d="M5.5 13Q17 9.5 28.5 13M6.7 26Q17 29.5 27.3 26M17 4.5V35.5"/><ellipse class="flame" cx="17" cy="33" rx="3" ry="1.6" opacity=".9"/></svg>`;
// the week list's mark for a day: the default world's sky lantern, or in a destination world (Pack.theme) the day's
// activity mark (DAYS[i].motif, else a plain candle) on its colour
const dayMark = (d) => (Pack.theme ? `<span class="day-mark">${Motif.svg(d.motif) || Motif.candle}</span>` : lanternMark(d.c));
// the day's activity mark and its name, on the day's panel; nothing for a day without one
/** a world's picture for a day's activity, or for the overview ('hero'); decorative, so hidden from screen readers. Its
 *  moving parts (ADR-20261121-world-motion) lie over it at their own boxes; the world's stylesheet moves them while the
 *  picture is in view (observeArt) and never under reduced motion, so at rest the picture is the whole drawing. */
const worldArt = (name, cls) => {
	if (!Object.hasOwn(WORLD_ART, name)) return '';
	const lazy = cls === 'day-art' ? ' loading="lazy"' : '';
	const actors = (Object.hasOwn(WORLD_ACTORS, name) ? WORLD_ACTORS[name] : [])
		.map(
			(a) =>
				`<img class="art-actor" data-actor="${esc(`${name}-${a.part}`)}" src="${a.src}" alt="" decoding="async"${lazy} style="left:${a.box[0]}%;top:${a.box[1]}%;width:${a.box[2]}%;height:${a.box[3]}%">`,
		)
		.join('');
	return `<div class="${cls}" data-art="${esc(name)}" aria-hidden="true"><img src="${WORLD_ART[name]}" alt="" decoding="async"${lazy}>${actors}</div>`;
};
const motifTag = (d) => (Motif.svg(d.motif) ? `<span class="l-motif">${Motif.svg(d.motif)}${esc(L(Motif.MARKS[d.motif].name))}</span>` : '');
const seal = () => `<span class="seal"><b aria-hidden="true">定</b>${Z('固定时间', 'Fixed time')}</span>`;
const list = (items, cls = 'list') => `<ul class="${cls}">${items.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul>`;
const totalBox = (amt, per, min, max, extra = '') =>
	`<div class="total"><span class="amt">${keepRangesIn(cvHtml(esc(amt), min == null))}</span><span class="per">${fmt(per)}</span>${min != null ? `<span class="rm" data-rm="${min},${max}">${rmText(min, max)}</span>` : ''}${extra}</div>`;
function figure(id) {
	const c = credit[id];
	if (!c) return '';
	return `<figure class="ph"><img src="${imgSrc(id)}" data-img="${imgKey(id)}" alt="${esc(lang === 'en' ? c.subject_en : c.subject_zh)}" width="960" height="640" loading="lazy" decoding="async"><figcaption>${esc(lang === 'en' ? c.subject_en : c.subject_zh)}<span class="cr">${esc(Z('照片', 'Photo'))}: ${esc(c.author)} · <a href="${esc(c.source_url)}" target="_blank" rel="noopener">${esc(c.license)}</a></span></figcaption></figure>`;
}
const thumb = (id) =>
	credit[id]
		? `<img class="stop-thumb" src="${imgSrc(id, true)}" data-img="${imgKey(id, true)}" alt="" width="56" height="56" loading="lazy" decoding="async">`
		: '';
const blockH = (ic, h, extra = '') => `<h3 class="block-h">${ic ? icon(ic) : ''}${fmt(h)}${extra}</h3>`;

/* a ticket or booking: what it is, the steps, price and hours, where to book. On its own (a way's, the transit card's, a
   plan's, a day's only one) it is the content, under its name; one of several in a day's sheet (scope: the day's id) is
   a fold with the count of its steps (step 4 re-audit M1: no grey box) */
function ticketBlock(id, scope = '') {
	const t = (EXTRA.tickets || []).find((x) => x.id === id);
	if (!t) return '';
	const steps = lang === 'en' ? t.steps_en : t.steps_zh;
	const rows = [
		[Z('价格', 'Price'), lang === 'en' ? t.price_en : t.price_zh],
		[Z('时间', 'Hours'), lang === 'en' ? t.hours_en : t.hours_zh],
	].filter((r) => r[1]);
	const body = `${(lang === 'en' ? t.summary_en : t.summary_zh) ? `<p class="small muted">${escText(lang === 'en' ? t.summary_en : t.summary_zh)}</p>` : ''}
      ${steps && steps.length ? `<ol class="list">${steps.map((s) => `<li>${escText(s)}</li>`).join('')}</ol>` : ''}
      ${rows.length ? `<dl class="kv">${rows.map((r) => `<div><dt>${esc(r[0])}</dt><dd class="wrap">${escText(r[1])}</dd></div>`).join('')}</dl>` : ''}
      <div class="links-row">${t.url ? ext(t.url, Z('官方购票 / 资讯', 'Official booking / info'), 'ticket') : ''}${t.confidence && t.confidence !== 'verified' ? `<span class="xsmall">${Z('部分资讯待确认', 'Some details unconfirmed')}</span>` : ''}</div>`;
	const title = [t.title_zh, t.title_en || t.title_zh];
	if (scope)
		return foldHTML(`tkt-${scope}-${t.id}`, 'ticket', title, (steps && steps.length) || rows.length || 1, body, { tag: 'h4', cls: 'sfold tkt' });
	return `<div class="tkt stack"><p class="tkt-h">${icon('ticket')}<span>${escText(L(title))}</span></p>${body}</div>`;
}

/* meal stops in a day's route → that meal's researched options (open that day) + wishlist food that suits the meal and is close by or planned that day */
const MEAL_NAMES = {
	breakfast: ['早餐', 'Breakfast'],
	lunch: ['午餐', 'Lunch'],
	dinner: ['晚餐', 'Dinner'],
	supper: ['宵夜', 'Late-night'],
	snack: ['小吃甜品', 'Snacks & sweets'],
	drink: ['饮料', 'Drinks'],
	rest: ['歇脚', 'Sit down'], // one name with the More tile that opens it (re-audit 2 L8)
	wc: ['厕所', 'Toilets'],
	refill: ['装水', 'Refill'], // near me only, on a trip with refill data (24-near-me.js)
};
const DRINKS = window.DRINKS || []; // cat "drink" = grab-and-go stand; cat "rest" = sit down (teahouse, dessert, café)
const isRest = (x) => x.cat === 'rest';
const TOILETS = window.TOILETS || { wc: [], near: {}, gp: {}, borrow: {} }; // scripts/gtoilets.py
// free water refill points (pipeline/steps/refill.py: OpenStreetMap and the trip's own refill-*.json files;
// ADR-20261128-water-refill). Which are near a stop, shut for winter or open now is worked out here (core/refill.mjs)
const REFILL = { checked: null, spots: [], ...(window.REFILL || {}) };
const MRT = window.MRT || null; // scripts/mrt.py: stations + lines (Google positions and ride times, stop order from OpenStreetMap)
const YB = window.YB || []; // scripts/gtransit.py: YouBike stations near our places (live counts fetched on tap)
const BUS = window.BUS || []; // scripts/gtransit.py: bus stops near our places (Google)
const rrOf = (gpid) => (gpid && TOILETS.gp[gpid]) || [null, null]; // [has restroom, wheelchair restroom]: 1 / 0 / null
const wcName = (w) => (lang === 'en' ? w.n_en || w.n_trad : w.n_zh || w.n_trad);
const nearestWc = (lat, lng) => {
	let best = null;
	for (const w of TOILETS.wc) {
		const k = km({ lat, lng }, w);
		if (!best || k < best.k) best = { w, k };
	}
	return best;
};
// one line for a card: does the place have its own toilet; if not, the nearest public one
function rrLine(gpid, lat, lng) {
	const [r, a] = rrOf(gpid);
	const nw = lat && lng ? nearestWc(+lat, +lng) : null;
	const nwT = nw && nw.k < 0.5 ? Z(`最近公厕 ${distLabel(nw.k)}`, `public toilet ${distLabel(nw.k)}`) : '';
	const t =
		r === 1
			? Z('店内有厕所', 'Has a toilet') + (a === 1 ? Z('（有无障碍）', ' (accessible)') : '')
			: r === 0
				? Z('店内没有厕所', 'No toilet here') + (nwT ? ' · ' + nwT : '')
				: nwT;
	return t ? `<p class="xsmall wc-line">${icon('wc')} ${esc(t)}</p>` : '';
}
const REST_KIND = { tea: ['茶馆', 'Teahouse'], dessert: ['甜品', 'Dessert'], cafe: ['咖啡', 'Café'], bar: ['酒吧', 'Bar'] };
// which timeline stops are meals, and which researched food slots (extra.json) suit them: each day's `mealAt`
// in the trip data, [[stop-name pattern, [[meal, [slot, …]], …]], …]
const MEAL_AT = Object.fromEntries(DAYS.filter((d) => d.mealAt).map((d) => [d.id, d.mealAt]));
const HOTEL_AREA = new Set(['bk-hotel', 'sup-hotel', ...(TRIP.hotelSlots || [])]); // food slots that mean "near the hotel"
const WISH_FOOD = new Set(['food', 'snack', 'dessert', 'drink', 'market']);
const SLOT_MEALS = (slot) =>
	/^bk-/.test(slot)
		? ['breakfast']
		: /^sup-/.test(slot)
			? ['supper']
			: /dessert/.test(slot)
				? ['snack']
				: /lunch/.test(slot)
					? ['lunch']
					: /dinner|-hotel$/.test(slot)
						? ['dinner']
						: /meals/.test(slot)
							? ['lunch', 'dinner']
							: ['lunch', 'dinner']; // only when a food entry lists no meals of its own
const mealsOf = (f) => (f.meals && f.meals.length ? f.meals : SLOT_MEALS(f.slot || ''));
const km = Fit.distKm; // straight-line km between two { lat, lng } (engine/src/core/fit.mjs)
// a taxi door to door, in minutes: the road runs about 1.3× the straight line at about 22 km/h in the city, plus about
// 10 min to hail one and get in. One model everywhere: the add sheet, an added stop, the late check and the planner
// once gave the same leg as 19 and 13 min
const taxiMin = (k) => ((k * 1.3) / 22) * 60 + 10;
const placeLL = (pid) => {
	const g = GEO && GEO.places && GEO.places[pid];
	return g && g.lat ? { lat: +g.lat, lng: +g.lng } : null;
};
const foodId = (f) => `food-${slug(f.slot + '-' + (f.name_en || f.name_trad))}`;
const distLabel = (k) => (k < 0.1 ? Z('就在旁边', 'next door') : k < 1 ? `${Math.round((k * 1000) / 50) * 50} m` : `${k.toFixed(1)} km`);
const star = (r) => (r ? ` <span class="eat-r">★${esc(r)}</span>` : '');
const more = (n) =>
	n > 3
		? `<button type="button" class="eat-chip eat-more" data-more-chips aria-label="${Z(`再显示${n - 3}家`, `Show ${n - 3} more`)}">+${n - 3}</button>`
		: '';
function mealGroup(d, it, meal, slots) {
	const spec = slots.map((x) => x.split(':'));
	const all = (EXTRA.food || []).filter((f) => spec.some(([sl, only]) => f.slot === sl && (!only || mealsOf(f).includes(only))));
	const opts = all.filter((f) => !f.paused && !(f.closed_dates || []).includes(d.date)).sort(Rating.byScore()); // Tabelog and Google on one scale (core/rating.mjs)
	const hidden = all.length - opts.length;
	const pts = opts.filter((f) => f.lat && f.lng);
	const c = pts.length
		? { lat: pts.reduce((a, f) => a + +f.lat, 0) / pts.length, lng: pts.reduce((a, f) => a + +f.lng, 0) / pts.length }
		: spec.some(([sl]) => HOTEL_AREA.has(sl))
			? placeLL(hotelOf(d.id))
			: it.place
				? placeLL(it.place)
				: null;
	const where = spec.some(([sl]) => HOTEL_AREA.has(sl)) ? Z('（酒店附近）', ' (near the hotel)') : '';
	const fName = (f) => withNative(lang === 'en' ? f.name_en || f.name_trad : f.name_zh || f.name_trad, f.name_trad);
	// what the autopilot learned about an option that day (06-notices.js): a mark on its chip and one line under the row,
	// which opens its card (the whole notice is there); a closed one's reason too, though its chip is gone
	const ntc = (f) => ntcAt(f.name_trad, d.date);
	const ntcRows = all
		.map((f) => {
			const shut = !opts.includes(f);
			const n = ntc(f).find((x) => (Notice.role(x) === 'closed') === shut);
			return n ? `<a class="eat-ntc" href="#${foodId(f)}">${ntcLine(n, { name: fName(f) })}</a>` : '';
		})
		.join('');
	const html =
		opts.length || hidden
			? `<p class="eat-h">${icon('food')}${esc(L(MEAL_NAMES[meal]))}${where}${opts.length > 1 ? Z(' · 按评分', ' · by rating') : ''}${hidden ? `<span class="eat-r"> · ${Z(`${hidden}家今天休息`, `${hidden} closed today`)}</span>` : ''}</p>
      ${opts.length ? `<div class="eat-row">${opts.map((f) => `<a class="eat-chip${ntc(f).length ? ' has-ntc' : ''}" href="#${foodId(f)}">${ntc(f).length ? icon('info', 'eat-ntc-ic') : ''}${esc(fName(f))}${star(f.rating)}</a>`).join('')}${more(opts.length)}</div>` : ''}${ntcRows ? `<div class="eat-ntcs">${ntcRows}</div>` : ''}`
			: '';
	return { html, c, ntc: ntcRows };
}
/** a meal stop's options with a notice that day, as their lines (each opens its card): in the opened stop too, since the
 *  chips themselves wait in its sheet ("cash only today" is worth knowing before that) */
function mealNtcHTML(d, it) {
	const hit = (MEAL_AT[d.id] || []).find(([re]) => re.test(Array.isArray(it.what) ? it.what[0] : String(it.what || '')));
	if (!hit || !NOTICES.length) return '';
	const rows = hit[1].map(([meal, slots]) => mealGroup(d, it, meal, slots).ntc).join('');
	return rows ? `<div class="eat-ntcs stop-eat-ntc">${rows}</div>` : '';
}
// wishlist food that suits any of this stop's meals: one list, distances from one point
/** a far wishlist chip's way there (Reach, ADR-20261128-near-me-all): the distance under 1.2 km, as before; past it the
 *  metro from the stop's station to the place's, a drive on a day that goes by car, else "far" with the distance */
function wishHint(d, it, x) {
	if (x.k == null) return Z('今天顺路', 'on today’s route');
	const st = (pk) => (pk && GEO && GEO.places && GEO.places[pk] ? GEO.places[pk].mrt : null);
	// the stop's own place, else (a meal row with none) the last place the day reached before it
	const at = it && (it.place || [...d.schedule.slice(0, d.schedule.indexOf(it))].reverse().find((s) => s.place)?.place);
	const legs = LEGS[d.id] || [];
	const driving = legs.some((l) => l[2] === 'driving') && !legs.some((l) => l[2] === 'transit');
	const from = st(at);
	const to = x.br.mrt;
	const rideKm = from && to && from.lat != null && to.lat != null ? km(from, to) : null;
	const r = Reach.reach({ km: x.k, walkMin: walkMinM(x.k * 1000), driveMin: taxiMin(x.k), driving, from, to, rideKm, walkOf: walkMinM });
	if (r.mode === 'walk') return distLabel(x.k);
	if (r.mode === 'drive') return Z(`车程 · 约 ${r.min} 分钟`, `Drive · ≈ ${r.min} min`);
	if (r.mode === 'far') return Z(`远 · ${distLabel(x.k)}`, `Far · ${distLabel(x.k)}`);
	const ride = r.mode === 'train' ? ['火车', 'train'] : METRO;
	return Z(`${ride[0]} · 约 ${r.min} 分钟`, `${Cap(ride[1])} · ≈ ${r.min} min`);
}
function stopWish(d, c, meals, it) {
	const wl = WISH.filter((w) => w.status !== 'closed' && WISH_FOOD.has(w.kind) && (w.meals || []).some((m) => meals.includes(m)))
		.map((w) => {
			const br = wBest(w);
			const k = c && br && br.lat ? km(c, { lat: +br.lat, lng: +br.lng }) : null;
			return { w, br, k, onDay: Wish.fitsStop(w.fits, d.id, meals) }; // a fits entry may name its meal (core/wish.mjs)
		})
		.filter((x) => x.br && !(x.br.closed_dates || []).includes(d.date) && ((x.k != null && x.k <= 1.2) || x.onDay))
		.sort((a, b) => (a.k == null ? 99 : a.k) - (b.k == null ? 99 : b.k))
		.slice(0, 8);
	return wl.length
		? `<p class="eat-h">${icon('star')}${Z('想吃清单', 'Wishlist')}</p><div class="eat-row">${wl.map((x) => `<a class="eat-chip is-wish" href="#wish-${esc(x.w.id)}">${esc(wName(x.w))} <span class="eat-r">${esc(wishHint(d, it, x))}</span></a>`).join('')}${more(wl.length)}</div>`
		: '';
}
const NEAR_KINDS = new Set(['shop', 'market', 'souvenir', 'sight', 'temple', 'nature', 'hotspring']);
const mustB = (w) => (w.must ? `<b class="must-b">${Z('必去', 'Must')}</b>` : '');
function nearWish(d, it) {
	// wishlist shops and sights an easy walk from this stop
	if (!it.place || isHotel(it.place)) return '';
	const at = placeLL(it.place);
	if (!at) return '';
	const rows = WISH.filter((w) => w.status !== 'closed' && NEAR_KINDS.has(w.kind))
		.map((w) => {
			let best = null;
			w.branches.forEach((br) => {
				if (br.lat == null || (br.closed_dates || []).includes(d.date)) return;
				const k = km(at, { lat: +br.lat, lng: +br.lng });
				if (!best || k < best.k) best = { k };
			});
			return best && best.k > 0.05 && best.k <= 0.7 ? { w, k: best.k } : null; // > 50 m: not the stop itself
		})
		.filter(Boolean)
		.sort((a, b) => (b.w.must ? 1 : 0) - (a.w.must ? 1 : 0) || a.k - b.k)
		.slice(0, 3);
	// the group's own places with a location (ADR-20261128-group-wishlist), the same walk; never food, which meal chips give
	const ours = gwishAll()
		.filter((w) => w.lat != null && !WISH_FOOD.has(w.kind) && !infoHours(gwishInfo(w), d.date).closed)
		.map((w) => ({ w, k: km(at, { lat: +w.lat, lng: +w.lng }) }))
		.filter((x) => x.k > 0.05 && x.k <= 0.7)
		.sort((a, b) => a.k - b.k)
		.slice(0, Math.max(0, 4 - rows.length));
	return rows.length || ours.length
		? `<div class="stop-near"><span class="sn-h">${icon('star')}${Z('附近想去', 'Nearby')}</span>${rows.map((x) => `<a class="eat-chip is-wish${x.w.must ? ' must' : ''}" href="#wish-${esc(x.w.id)}">${mustB(x.w)}${esc(wName(x.w))} <span class="eat-r">${distLabel(x.k)}</span></a>`).join('')}${ours.map((x) => `<a class="eat-chip is-wish is-ours" href="#gwish-${esc(x.w.id)}">${esc(x.w.name)} <span class="eat-r">${distLabel(x.k)}</span></a>`).join('')}</div>`
		: '';
}
// optional plans the trip suggests at this stop (OPTIONAL[].near): a tap opens the card over the day. They sit inside
// the opened stop (ADR-20261128-progressive-disclosure), so their row starts open; a tap folds it, remembered per stop
// for this page view only (optsOpen), never stored
const optsOpen = new Map();
function nearOpts(d, it, sid) {
	if (!it.place) return '';
	const at = placeLL(it.place);
	const shut = (pid) => (((GEO && GEO.places && GEO.places[pid]) || {}).closed_dates || []).includes(d.date);
	const rows = OPTIONAL.filter((o) => (o.near || []).some((n) => n.day === d.id && n.place === it.place) && !shut(o.place)).map((o) => {
		const to = placeLL(o.place);
		return { o, k: at && to ? km(at, to) : null };
	});
	if (!rows.length) return '';
	const open = optsOpen.has(sid) ? optsOpen.get(sid) : true;
	const n = rows.length;
	return `<div class="stop-near stop-opts"><button type="button" class="sn-tog" data-opts="${sid}" aria-expanded="${open}" aria-controls="${sid}-opts">${icon('list')}<span class="sn-h">${Z(`附近可选 ${n}`, `${n} nearby option${n > 1 ? 's' : ''}`)}</span>${icon('chev', 'chev')}</button><div class="sn-list" id="${sid}-opts"${open ? '' : ' hidden'}>${rows.map((x) => `<a class="eat-chip is-opt" href="#${esc(x.o.id)}">${esc(L(x.o.short || x.o.name))}${x.k != null ? ` <span class="eat-r">${distLabel(x.k)}</span>` : ''}</a>`).join('')}</div></div>`;
}
/** opens or closes a stop's nearby options (the toggle's own tap) */
function optsToggle(b) {
	const open = b.getAttribute('aria-expanded') !== 'true';
	optsOpen.set(b.dataset.opts, open);
	b.setAttribute('aria-expanded', String(open));
	const list = document.getElementById(b.getAttribute('aria-controls'));
	if (list) list.hidden = !open;
}
/* a stop is one line until it's opened (ADR-20261128-progressive-disclosure, which replaced the detail fold of
   ADR-20261127-stop-detail-fold): a native details, so the page's search finds its note and opens it. What the reader
   opened is kept per stop for this page view (stopOpen), so a language switch or a push-back redraw keeps it; a reload
   reopens what was open, as for every fold (spotSave) */
const stopOpen = new Map();
const stopIsOpen = (sid) => !!stopOpen.get(sid);
// the reader's own tap: on the row's summary (Enter and Space click it too), or on its time or its mark on the string,
// so the whole row is the target (affordances rule 4)
document.addEventListener('click', (e) => {
	const s = e.target.closest('details.stop-x > summary');
	if (s) {
		stopOpen.set(s.parentElement.dataset.stop, !s.parentElement.open);
		return;
	}
	const side = !e.target.closest('button, a') && e.target.closest('.stop > .stop-t, .stop > .stop-knot');
	const x = side && side.parentElement.querySelector('details.stop-x');
	if (x) {
		x.open = !x.open;
		stopOpen.set(x.dataset.stop, x.open);
	}
});
/* what's near a stop, as one row of pills: drinks and rest spots (drinks.json), toilets (toilets.json) and water refill
   (refill.json). Each pill shows on its own data alone: a trip with toilets but no drinks keeps its toilet pill (the
   guard on drinks once hid them all on a trip without a drinks step) */
function nearDrinks(d, it) {
	if (!it.place) return '';
	if (isHotel(it.place)) return ''; // the hotel has its own food section; a pickup stop is no time for a drink list
	const n = (rest) => (DRINKS.length ? spotsNear(it.place, rest, d.date).length : 0);
	const dr = n(false),
		rs = n(true);
	const wcB = wcPill(it.place);
	const rfB = refillPill(it.place, d.date, parseT(it.t || '').s);
	if (!dr && !rs && !wcB && !rfB) return '';
	const btn = (rest, c) =>
		c
			? `<button type="button" class="near-pill${rest ? ' is-rest' : ''}" data-spots="${esc(it.place)}|${rest ? 'rest' : 'drink'}|${d.date}">${icon(rest ? 'coffee' : 'boba')}<span>${rest ? Z('歇脚', 'Sit down') : Z('饮料', 'Drinks')}</span><b>${c}</b></button>`
			: '';
	return `<div class="stop-drink">${btn(false, dr)}${btn(true, rs)}${wcB}${rfB}</div>`;
}
// 厕所 button: "场内" when the place has its own, else the nearest public toilet, else "可借" (a café or shop with one)
/* my own stops: added from any card or a Google search; kept on this phone, shareable by link */
let MINE = {};
const mineAll = () => {
	const l = store.get('mine', []);
	return Array.isArray(l) ? l.filter((x) => x && x.id && x.day && x.lat != null) : [];
};
function mineSet(list) {
	store.set('mine', list);
	MINE = Object.fromEntries(list.map((x) => [x.id, x]));
}
MINE = Object.fromEntries(mineAll().map((x) => [x.id, x]));
/* the group's own wishlist (ADR-20261128-group-wishlist): places anyone added from a ＋ or by typing a name. With group
   sync they reach every phone (records `wish:<id>`); without it they stay on this phone */
const gwishAll = () => {
	const l = store.get('gwish', []);
	return Array.isArray(l) ? l.filter((w) => w && w.id && w.name) : [];
};
const gwishSet = (list) => store.set('gwish', list);
/** the added stop a group wish already is, if any (the same Google place, or the same name): "on Day 3" */
const gwishStop = (w) => mineAll().find((x) => (w.gpid && x.gpid === w.gpid) || x.name === w.name) || null;
// a group place's hours in the shape infoHours reads: its words (a line, or Google's seven) and the week they say
const gwishInfo = (w) => ({
	ref: '',
	n: w.name,
	hours: w.hours || '',
	week: w.week || null,
	closed: [],
	gpid: w.gpid || null,
	rating: w.rating || null,
	reviews: w.reviews || null,
	rsrc: w.rsrc || '',
});
/** with group sync, who put a stop in the plan: the name this phone gives in the Group sync sheet (shown on the row),
    and the phone itself (who may change it, ADR-20261002-sync-planners) */
function addedBy() {
	const m = SYNC ? syncMeta() : null;
	return m ? { ...(m.name ? { by: m.name } : {}), ...(m.dev ? { dev: m.dev } : {}) } : {};
}
const placeTitle = (pk) => (PLACES[pk] ? L(PLACES[pk].name) : MINE[pk] ? MINE[pk].name : pk);
const gpidOfPk = (pk) => ((GEO.places || {})[pk] || {}).gpid || (MINE[pk] || {}).gpid || null;
const nearOf = (x, pk) => {
	if (x.near && x.near[pk] != null) return x.near[pk];
	const m = MINE[pk];
	if (!m) return null;
	const d = km(m, x) * 1000;
	return d <= 500 ? Math.round(d) : null;
};
const wcNear = (pk) =>
	TOILETS.near[pk] ||
	(MINE[pk]
		? TOILETS.wc
				.map((w, i) => [i, Math.round(km(MINE[pk], w) * 1000)])
				.filter(([, m]) => m <= 500)
				.sort((a, b) => a[1] - b[1])
				.slice(0, 4)
		: []);
function wcPill(pk) {
	const [r] = rrOf(gpidOfPk(pk));
	const nw = wcNear(pk)[0];
	const bw = (TOILETS.borrow[pk] || [])[0];
	const badge = r === 1 ? Z('场内', 'on site') : nw && nw[1] <= 500 ? `${Math.round(nw[1] / 10) * 10}m` : bw ? Z('可借', 'borrow') : '';
	return badge
		? `<button type="button" class="near-pill is-wc" data-wc="${esc(pk)}">${icon('wc')}<span>${Z('厕所', 'Toilet')}</span><b>${badge}</b></button>`
		: '';
}
function wcSheet(pk) {
	const g = (GEO.places || {})[pk] || {};
	const [r, a] = rrOf(gpidOfPk(pk));
	const nm = placeTitle(pk);
	const walk = (m) => Z(`走路约${Math.max(1, Math.round(walkMinM(m)))}分钟`, `~${Math.max(1, Math.round(walkMinM(m)))} min walk`);
	const row = (n, meta, m, q, gpid) =>
		`<li class="spot"><div class="spot-main"><span class="spot-n">${esc(n)}</span><span class="spot-m">${meta ? `<span class="spot-k wc">${esc(meta)}</span>` : ''}${distLabel(m / 1000)} · ${walk(m)}</span></div><span class="spot-a">${extI(gmDir(q, 'walking', undefined, gpid), Z('走路去', 'Walk there'), 'route')}</span></li>`;
	const pub = wcNear(pk).map(([i, m]) => {
		const w = TOILETS.wc[i];
		return row(wcName(w), Z('公厕', 'Public'), m, `${w.n_trad} ${w.lat},${w.lng}`, w.gpid);
	});
	const TYPE = {
		cafe: ['咖啡馆', 'Café'],
		coffee_shop: ['咖啡馆', 'Café'],
		restaurant: ['餐厅', 'Restaurant'],
		fast_food_restaurant: ['快餐', 'Fast food'],
		shopping_mall: ['商场', 'Mall'],
		department_store: ['百货', 'Dept. store'],
		convenience_store: ['便利店', 'Conv. store'],
		book_store: ['书店', 'Bookshop'],
		tea_house: ['茶馆', 'Teahouse'],
	};
	const bor = (TOILETS.borrow[pk] || []).map((b) =>
		row(
			lang === 'en' ? b.n_trad : b.n_zh,
			L(TYPE[b.type] || (/restaurant$/.test(b.type || '') ? ['餐厅', 'Restaurant'] : ['店家', 'Shop'])),
			b.d,
			`${b.n_trad} ${b.lat},${b.lng}`,
			b.gpid,
		),
	);
	const mrt =
		g.mrt && g.mrt.walk
			? Z(
					`${METRO[0]}${g.mrt.zh}${/[站駅]$/.test(g.mrt.zh) ? '' : '站'}也有厕所（约${g.mrt.min}分钟）`,
					`${Cap(METRO[1])} ${g.mrt.en || g.mrt.zh} also has toilets (~${g.mrt.min} min)`,
				)
			: '';
	return `<h3 class="spots-h">${icon('wc')}${esc(Z(`${nm} · 厕所`, `Toilets · ${nm}`))}</h3>
      ${r === 1 ? `<p class="callout ok">${icon('check')}<span>${esc(Z(`${nm}里面有厕所`, `${nm} has its own toilets`))}${a === 1 ? esc(Z('，有无障碍厕所', ', incl. accessible')) : ''}</span></p>` : ''}
      ${pub.length ? `<p class="sub-h">${Z('公厕（按距离）', 'Public toilets, nearest first')}</p><ul class="spots">${pub.join('')}</ul>` : ''}
      ${bor.length ? `<p class="sub-h">${Z('可借用的店家（Google 标示有厕所；先买点东西再开口较好）', 'Shops with a toilet you can ask to use (buy something first)')}</p><ul class="spots">${bor.join('')}</ul>` : ''}
      <p class="xsmall muted" style="margin-top:10px">${mrt ? esc(mrt) + Z('；', '. ') : ''}${Pack.metroToiletTip ? Z(...Pack.metroToiletTip) : ''}</p>`;
}
/* water refill near a stop (refill.json; ADR-20261128-water-refill): a pill with the nearest open spot's distance, and a
   sheet with the nearest three within REFILL_REACH, each with its walk, a shop or a tap, its hours that day and whether
   it's open when the group is there. An outdoor tap shut for winter on that day is left out and counted */
const REFILL_KIND = { tap: ['饮水台', 'Tap'], shop: ['店家', 'Shop'], shelter: ['室内', 'Indoor'] };
const REFILL_NAME = { tap: ['饮水点', 'Water tap'], shop: ['可装水的店', 'Refill shop'], shelter: ['室内饮水点', 'Indoor water'] };
// a source's words for the water it gives, in the page's two languages; a word not listed shows as the source wrote it
const REFILL_WATER = {
	水道水: ['自来水', 'tap water'],
	tap: ['自来水', 'tap water'],
	冷水: ['冷水', 'cold'],
	cold: ['冷水', 'cold'],
	'cold/chilled': ['冷水', 'cold'],
	お湯: ['热水', 'hot'],
	hot: ['热水', 'hot'],
	温水: ['温水', 'warm'],
	浄水: ['过滤水', 'filtered'],
	filtered: ['过滤水', 'filtered'],
};
const REFILL_REACH = 600; // metres in a straight line: a few minutes on foot, at the group's pace
const REFILL_RULE = Pack.refillWinter || null; // the window outdoor taps close in a cold place (destinations/README.md)
const refillName = (x) => x.name || L(REFILL_NAME[x.kind] || REFILL_NAME.tap);
const refillKind = (x) => L(REFILL_KIND[x.kind] || REFILL_KIND.tap);
const refillWater = (x) => [...new Set((x.water || []).map((w) => L(REFILL_WATER[w] || REFILL_WATER[String(w).toLowerCase()] || [w, w])))];
const refillMemo = new Map(); // this page view only: place → its spots within 1 km
/** [[spot, metres], …] within 1 km of a place (a planned place's pin, or a stop the group added), nearest first */
function refillNear(pk) {
	if (refillMemo.has(pk)) return refillMemo.get(pk);
	const at = placeLL(pk) || (MINE[pk] ? { lat: +MINE[pk].lat, lng: +MINE[pk].lng } : null);
	const out = at
		? REFILL.spots
				.map((x) => [x, Math.round(km(at, x) * 1000)])
				.filter(([, m]) => m <= 1000)
				.sort((a, b) => a[1] - b[1])
		: [];
	refillMemo.set(pk, out);
	return out;
}
/** the date a refill list is for when no stop gives one (the map, near me): today on a trip day, else the trip's first */
const refillDay = () => (TRIP_DATES.includes(tpNow().date) ? tpNow().date : TRIP.start);
/** the sources' credits for these spots, OpenStreetMap's linked to its copyright page (ODbL asks for the credit) */
function refillCredits(spots) {
	// a merged spot's credit is "its source · © OpenStreetMap contributors": each part once, in the order they come
	const all = [...new Set(spots.flatMap((x) => String(x.credit || x.src || '').split(' · ')).filter(Boolean))];
	if (!all.length) return '';
	return `<p class="xsmall muted rf-credit">${Z('资料：', 'Data: ')}${all
		.map((c) =>
			/openstreetmap/i.test(c) ? `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(c)}</a>` : esc(c),
		)
		.join(
			' · ',
		)}${REFILL.checked ? Z(` · ${Time.shortDate(REFILL.checked, 'zh')} 核对`, ` · checked ${Time.shortDate(REFILL.checked, 'en')}`) : ''}</p>`;
}
function refillPill(pk, date, at) {
	if (!REFILL.spots.length) return '';
	const { list, shut } = Refill.listNear(refillNear(pk), date, REFILL_RULE, REFILL_REACH, 3);
	if (!list.length && !shut) return '';
	const badge = list.length ? `${Math.max(10, Math.round(list[0][1] / 10) * 10)}m` : icon('snow');
	const sr = list.length ? '' : ` aria-label="${Z(`装水：附近 ${shut} 个冬天关闭`, `Refill: ${shut} nearby closed for winter`)}"`;
	return `<button type="button" class="near-pill is-refill" data-refill="${esc(pk)}|${date || ''}|${at == null ? '' : at}"${sr}>${icon('drop')}<span>${Z('装水', 'Refill')}</span><b>${badge}</b></button>`;
}
/** a refill spot's hours on `date` and whether it's open at `m` minutes (now, when `isNow`), as one line, or '' */
function refillHours(x, date, m, isNow) {
	const wd = date ? Time.weekdayIndex(date) + 1 : null;
	const rs = wd ? Refill.dayRanges(x.hours, wd) : null;
	const open = wd && m != null ? Refill.openAt(x.hours, wd, m) : null;
	const when = isNow || m == null ? '' : ` ${hm(m)}`;
	const state =
		open == null
			? ''
			: `<span class="rf-open${open ? '' : ' is-shut'}">${open ? Z(`${when.trim() || '现在'}开着`, `Open${when || ' now'}`) : Z(`${when.trim() || '现在'}没开`, `Closed${when || ' now'}`)}</span>`;
	const hrs =
		rs == null
			? x.hours_note
				? escText(x.hours_note)
				: ''
			: rs.length
				? keepRanges(esc(`${Time.shortDate(date, lang)} ${rs.map((r) => r.join('–')).join(', ')}`))
				: Z('当天休息', 'closed that day');
	return hrs || state ? `<span class="spot-t">${icon('clock')} ${hrs}${hrs && state ? ' · ' : ''}${state}</span>` : '';
}
/** what water a spot gives and how to ask, one line each */
const refillMore = (x) => {
	const water = refillWater(x);
	return `${water.length ? `<span class="spot-t">${icon('drop')} ${esc(water.join(' · '))}</span>` : ''}${x.how ? `<span class="spot-t">${escText(x.how)}</span>` : ''}`;
};
const refillKindTag = (x) => `<span class="spot-k rf-k${x.kind === 'tap' ? '' : ' is-in'}">${esc(refillKind(x))}</span>`;
/** one refill spot as a row: its name, a shop or a tap, how far, its hours that day and whether it's open then */
function refillRow(x, dm, date, m, isNow) {
	const walk = Math.max(1, Math.round(walkMinM(dm)));
	return `<li class="spot rf-spot"><div class="spot-main"><span class="spot-n">${escText(refillName(x))}</span><span class="spot-m">${refillKindTag(x)}${distLabel(dm / 1000)} · ${Z(`走路约${walk}分钟`, `~${walk} min walk`)}</span>${refillHours(x, date, m, isNow)}${refillMore(x)}</div><span class="spot-a">${x.site ? extI(x.site, Z('资料', 'Info'), 'info') : ''}${extI(gmDir(`${x.lat},${x.lng}`, 'walking'), Z('走路去', 'Walk there'), 'route')}</span></li>`;
}
/** a refill spot's card on the map: today's hours on a trip day (else the first day's), and the way there */
function refillCard(x) {
	const date = refillDay();
	const now = tpNow();
	const isNow = date === now.date;
	return `<article class="hang rf-card"><p class="hang-name">${icon('drop')} ${escText(refillName(x))}</p><p class="spot-m">${refillKindTag(x)}${x.address ? escText(x.address) : Z('装水', 'Refill')}</p>${refillHours(x, date, isNow ? now.mins : null, isNow)}${refillMore(x)}<div class="links-row">${extI(gmSearch(`${x.lat},${x.lng}`), Z('地图', 'Map'), 'pin')}${extI(gmDir(`${x.lat},${x.lng}`, 'walking'), Z('路线', 'Directions'), 'route')}${x.site ? extI(x.site, Z('资料', 'Info'), 'info') : ''}</div>${refillCredits([x])}</article>`;
}
// a refill pin (17-map-maplibre.js pinSVG, the map's legend): a drop in its own fixed colour, the same in both themes
// (DESIGN.md, nearby icons), ringed in white so it reads on a light and a dark map
const REFILL_PIN =
	'<path d="M0-8.6C3.4-4.4 6.2-1.4 6.2 1.8a6.2 6.2 0 0 1-12.4 0C-6.2-1.4-3.4-4.4 0-8.6z" fill="#0a84c1" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M-2.7 2.3a2.9 2.9 0 0 0 2.5 2.7" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>';
function refillSheet(pk, date, at) {
	const now = tpNow();
	const isNow = !!date && date === now.date;
	const m = isNow ? now.mins : at;
	const { list, shut, more } = Refill.listNear(refillNear(pk), date || null, REFILL_RULE, REFILL_REACH, 3);
	const nm = placeTitle(pk);
	return `<h3 class="spots-h">${icon('drop')}${esc(Z(`${nm} · 附近装水`, `Refill near ${nm}`))}</h3>
      ${onceHTML('refill', Z('可以免费装水的地方，按距离排。带上自己的水瓶。', 'Free places to fill a bottle, nearest first. Bring your own.'), 'xsmall muted')}
      ${shut ? `<p class="callout rf-winter">${icon('snow')}<span><b>${Z(`冬天关闭 ${shut} 个`, `${shut} closed for winter`)}</b>${Z('：户外的饮水台冬天关水，这里不列出。店家和室内的照常。', ': outdoor taps are turned off for the winter, so they’re left out. Shops and indoor taps stay open.')}</span></p>` : ''}
      ${list.length ? `<ul class="spots">${list.map(([x, dm]) => refillRow(x, dm, date, m, isNow)).join('')}</ul>` : `<p class="small">${Z(`${REFILL_REACH} 米内没有开着的装水点。`, `Nothing open within ${REFILL_REACH} m.`)}</p>`}
      ${more ? `<p class="xsmall">${Z(`${REFILL_REACH} 米内还有 ${more} 个：在地图上选「装水」看全部。`, `${more} more within ${REFILL_REACH} m: pick Refill on the map to see them all.`)}</p>` : ''}
      ${refillCredits(list.map(([x]) => x))}`;
}
/* rest stops along a long drive (drive-stops.json, ADR-20261128-drive-stops): reference only, "in case we need one".
   They fold under the row the group is in while it drives (Drives.legRows), closed until tapped: a service area or a
   parking area, a roadside station, a petrol station, in order along the way with how far in, its kind, and its hours
   that day. Nothing is planned or timed from them. On the day, while the drive is under way, the one ahead by the clock
   is marked Next (markToday, 10-now-next.js) */
const DRIVE_STOPS = { checked: null, legs: {}, ...(window.DRIVE_STOPS || {}) };
const DRIVE_KIND = {
	sa: ['服务区', 'Service area', 'food'],
	pa: ['停车区', 'Parking area', 'parking'],
	roadside: ['道之驿', 'Roadside station', 'bag'],
	fuel: ['加油站', 'Fuel', 'fuel'],
	store: ['便利店', 'Convenience store', 'coffee'],
};
/** a day's long drives by the row their stops show under: Map(row index → [{ li, leg, e, dep }]) */
function driveStopsAt(d) {
	const out = new Map();
	const legs = LEGS[d.id] && dayLegs(d); // as the group now goes: a skipped place's legs joined over (07-skip.js)
	if (!legs || !Object.keys(DRIVE_STOPS.legs).length) return out;
	const rows = Drives.legRows(
		d.schedule.map((it) => ({ place: it.place, t: it.t })),
		legs,
	);
	legs.forEach((leg, li) => {
		// the leg it was found for, joined the same way: a reordered day keeps no stops for another road
		const e = leg[2] === 'driving' && rows[li] && Plan.storedLeg(DRIVE_STOPS.legs, d.id, li, leg);
		if (!e || !Array.isArray(e.stops) || !e.stops.length) return;
		const at = rows[li].at;
		out.set(at, [...(out.get(at) || []), { li, leg, e, dep: rows[li].dep }]);
	});
	return out;
}
// a rest stop's minutes in, short enough to leave its km in sight in a phone's stop column: 1小时14分, 1h 14m (an
// unbreakable space)
const durShort = (m) => {
	const h = Math.floor(m / 60);
	const r = m % 60;
	return h ? Z(`${h}小时${r ? `${r}分` : ''}`, `${h}h${r ? `\u00a0${r}m` : ''}`) : Z(`${r}分钟`, `${r}\u00a0min`);
};
/** one rest stop as a compact row (step 3 re-audit M4: in a stop's text column on a phone a row ran to five lines): its
 *  kind's icon, its name on one line, then its kind, how long and how far in on one, then its hours that day, and the way
 *  there */
function driveStopRow(s) {
	const k = DRIVE_KIND[s.kind] || DRIVE_KIND.store;
	const km = s.km >= 100 ? Math.round(s.km) : s.km; // 133 km in, not 132.6: a phone's column keeps it whole
	const when = s.h24
		? `<span class="drv-24">${Z('24 小时', 'Open 24 h')}</span>`
		: s.shut
			? `<span class="spot-t drv-shut">${Z('当天休息', 'Closed that day')}</span>`
			: s.hours
				? `<span class="spot-t">${keepRanges(esc(Z(`当天 ${s.hours}`, `That day ${s.hours}`)))}</span>`
				: '';
	// the whole row is the way there (driving directions in the phone's maps app), its route mark at the end: no separate
	// button takes the column's width on a phone
	return `<li class="spot drv-stop" data-min="${+s.min}"><a class="drv-a" href="${esc(gmDir(`${s.lat},${s.lng}`, 'driving'))}" target="_blank" rel="noopener"><span class="drv-ic" aria-hidden="true">${icon(k[2])}</span><span class="spot-main"><span class="spot-n" title="${esc(s.name)}"><span class="drv-nm">${escText(s.name)}</span><span class="drv-flag"></span></span><span class="spot-m"><span class="drv-k">${Z(k[0], k[1])}</span><span class="drv-sep"> · </span>${esc(Z(`${durShort(s.min)} · ${km}\u00a0km`, `≈ ${durShort(s.min)} · ${km}\u00a0km in`))}</span>${when}</span><span class="drv-go">${icon('route')}<span class="sr-only">${Z('导航', 'Directions')}</span></span></a></li>`;
}
/** a row's long drives, each folded to "N stops on the way": what the fold lists, and when the drive sets off, so the
 *  page can mark the next one on the day */
function driveStopsFold(d, sid, list) {
	if (!list || !list.length) return '';
	const isDay = d.date === tpNow().date;
	return list
		.map(({ li, leg, e, dep }) => {
			const key = `${sid}-drv${li}`;
			const open = optsOpen.has(key) ? optsOpen.get(key) : false; // reference only: shut until asked for
			const n = e.stops.length;
			const all24 = e.stops.filter((s) => s.h24);
			const to = isHotel(leg[1]) ? Z('酒店', 'the hotel') : L(PLACES[leg[1]].name);
			const lat = e.stops[0].lat;
			const winter = Refill.inWindow(d.date, Pack.refillWinter || Refill.defaultWinter(lat));
			const head = `<p class="xsmall muted drv-lead">${esc(Z(`开车去${to}约 ${durText(e.min)}${e.km ? ` · ${e.km} km` : ''}（Google 的时间）`, `To ${to}: about ${durText(e.min)}${e.km ? `, ${e.km} km` : ''} (Google's time)`))}</p>`;
			const cold =
				winter && all24.length
					? `<p class="callout drv-winter">${icon('snow')}<span>${esc(Z(`冬天天黑得早，24 小时开的：${all24.map((s) => s.name).join('、')}`, `Dark early in winter. Open 24 h: ${all24.map((s) => s.name).join(', ')}`))}</span></p>`
					: '';
			const note = `<p class="xsmall muted">${Z('只是参考，不在行程里：想停就停。', 'For reference, not part of the plan: stop when you need to.')}${isDay && dep != null ? Z('「下一个」按出发后的时间估，不看定位；路上慢的话可能还没到。', ' “Next” is guessed from the time since setting off, not your location; on a slow road you may not be there yet.') : ''}</p>`;
			const credit = `<p class="xsmall muted">${Z('资料：', 'Data: ')}${esc(DRIVE_STOPS.src || 'Google Maps')}${DRIVE_STOPS.checked ? Z(` · ${Time.shortDate(DRIVE_STOPS.checked, 'zh')} 核对`, ` · checked ${Time.shortDate(DRIVE_STOPS.checked, 'en')}`) : ''}</p>`;
			const timed = isDay && dep != null ? ` data-drv-dep="${dep}" data-drv-len="${+e.min}"` : '';
			return `<div class="stop-near stop-dstops"${timed}><button type="button" class="sn-tog" data-opts="${key}" aria-expanded="${open}" aria-controls="${key}">${icon('car')}<span class="sn-h">${Z(`沿途休息 · ${n} 个`, `${n} stop${n > 1 ? 's' : ''} on the way`)}${all24.length ? `<small class="drv-24n"><span class="drv-sep"> · </span>${Z(`${all24.length} 个 24 小时`, `${all24.length} open 24 h`)}</small>` : ''}</span>${icon('chev', 'chev')}</button><div class="sn-list drv-list" id="${key}"${open ? '' : ' hidden'}>${head}${roadsLink(roadsHref(d))}${cold}<ol class="spots drv-stops">${e.stops.map(driveStopRow).join('')}</ol>${note}${credit}</div></div>`;
		})
		.join('');
}
// drink stands or sit-down spots within a short walk of a planned place, nearest first
const spotsNear = (pk, rest, date) =>
	DRINKS.filter((x) => isRest(x) === rest && nearOf(x, pk) != null && !(date && (x.closed_dates || []).includes(date))).sort(
		(a, b) => nearOf(a, pk) - nearOf(b, pk),
	);
// that trip day's opening hours (x.week is Mon…Sun from Google), else the whole week
const dayHours = (x, date) => {
	const all = lang === 'en' ? x.hours_en : x.hours_zh;
	if (!date || !x.week) return all;
	const h = x.week[Time.weekdayIndex(date)];
	return h === 'closed'
		? Z('当天休息', 'closed that day')
		: `${Time.shortDate(date, lang)} ${h === '24h' ? Z('24小时', '24 h') : h.replace(/,/g, ', ')}`;
};
function spotsSheet(pk, rest, date) {
	const rows = spotsNear(pk, rest, date);
	const row = (x) => {
		const q = `${x.name_trad} ${x.address_trad || ''}`;
		const hrs = dayHours(x, date);
		const tip = lang === 'en' ? x.tip_en : x.tip_zh;
		return `<li class="spot"><button type="button" class="spot-main" data-spot="${esc(x.id)}"><span class="spot-n">${esc(drinkName(x))}</span><span class="spot-m">${x.kind ? `<span class="spot-k">${esc(L(REST_KIND[x.kind]))}</span>` : ''}${distLabel(nearOf(x, pk) / 1000)} · ${Z(`走路约${Math.max(1, Math.round(walkMinM(nearOf(x, pk))))}分钟`, `~${Math.max(1, Math.round(walkMinM(nearOf(x, pk))))} min walk`)}${x.rating ? ` · ★${esc(x.rating)}` : ''}</span>${tip && !x.kind ? `<span class="spot-t">${x.brand ? Z('招牌：', 'Try: ') : ''}${esc(tip)}</span>` : ''}${hrs ? `<span class="spot-t">${icon('clock')} ${keepRanges(esc(hrs))}</span>` : ''}</button><span class="spot-a">${extI(gmDir(q, 'walking', undefined, x.gpid), Z('走路去', 'Walk there'), 'route')}</span></li>`;
	};
	const h = rest
		? Z(`${placeTitle(pk)}附近 · 歇脚`, `Sit down near ${placeTitle(pk)}`)
		: Z(`${placeTitle(pk)}附近 · 饮料`, `Drinks near ${placeTitle(pk)}`);
	const sub = rest
		? Z('茶馆、甜品、咖啡馆：有位子坐，吹冷气歇一下。按距离排。', 'Teahouses, desserts, cafés: seats and AC. Nearest first.')
		: Z('手摇饮和台湾经典饮料，边走边喝。按距离排。', 'Tea stands and Taiwan classics to sip on the go. Nearest first.');
	// what the list is: in full once, then a line; the day it's for stays in sight (it filters the list)
	return `<h3 class="spots-h">${icon(rest ? 'coffee' : 'boba')}${esc(h)}</h3>${onceHTML(rest ? 'rest' : 'drinks', sub, 'xsmall muted')}${date ? `<p class="xsmall muted">${Z(`只列${+date.slice(5, 7)}月${+date.slice(8)}日有开的。`, `Open on ${Time.shortDate(date, 'en')} only.`)}</p>` : ''}<ul class="spots">${rows.map(row).join('')}</ul>${rest ? '' : drinkHowTo()}`;
}
function mealEats(d, it) {
	const hit = (MEAL_AT[d.id] || []).find(([re]) => re.test(Array.isArray(it.what) ? it.what[0] : String(it.what || '')));
	if (!hit) return '';
	const groups = hit[1].map(([meal, slots]) => mealGroup(d, it, meal, slots));
	const ref = (groups.find((g) => g.c) || {}).c;
	const html = groups.map((g) => g.html).filter(Boolean);
	const wish = stopWish(
		d,
		ref,
		hit[1].map(([meal]) => meal),
		it,
	);
	if (!html.length && !wish) return '';
	return `<div class="stop-eat">${html.join('<hr class="eat-sep">')}${wish ? `${html.length ? '<hr class="eat-sep">' : ''}${wish}` : ''}</div>`;
}

const placeMemo = new Map(); // this page view only; ratings/photos are never stored
// Google's opening hours from a text search (gTextSearch asks for them), by Google id, this page view only: placeMemo
// keeps whole places from a details fetch, which a search result isn't (no rating, no photos)
const gHoursMemo = new Map();
// Google's hours, photos and reviews on a tap (only with the planner's key): by the place's Google id, or by its ref
// (21-place-finder.js), which can look the id up near its pin. Named Info, not Rating: on a phone, where the rest of
// the label folds away, "Rating" with a star read like "rate us"; and not Details, which is the finder's own action
const gBtn = (id, ref) =>
	GM && (id || ref)
		? `<button type="button" class="mlink gbtn" data-gplace="${esc(id || '')}"${ref ? ` data-gref="${esc(ref)}"` : ''}>${icon('info')}<span>${Z('资料', 'Info')}</span><span class="dlbl">${Z(' · 营业时间、照片、评价', ' · hours, photos, reviews')}</span></button>`
		: '';
const gBox = (id) => (GM && id ? '<div class="gplace" hidden></div>' : '');
async function loadPlace(id, box) {
	box.innerHTML = `<p class="xsmall">${Z('载入中…', 'Loading…')}</p>`;
	try {
		const { Place } = await gPlaces(); // Google's library, loaded once (21-place-finder.js)
		let pl = placeMemo.get(id);
		if (!pl) {
			pl = new Place({ id });
			await pl.fetchFields({ fields: ['rating', 'userRatingCount', 'photos', 'googleMapsURI', 'businessStatus', 'regularOpeningHours'] });
			if (!pl.googleMapsURI) throw new Error('empty');
			placeMemo.set(id, pl);
		}
		const photos = (pl.photos || []).slice(0, 2);
		const stars = `<p class="gstars">${pl.rating ? `<span class="rating">${icon('star', 'star')}<b>${esc(pl.rating.toFixed(1))}</b> · ${num(pl.userRatingCount || 0)} ${Z('则评论', 'reviews')}</span>` : Z('Google 上还没有评分', 'No Google rating yet')} <a class="gattr" href="${esc(pl.googleMapsURI || '#')}" target="_blank" rel="noopener">Google Maps</a></p>`;
		const shut =
			pl.businessStatus === 'CLOSED_PERMANENTLY'
				? Z('Google 显示已永久歇业，别去了', 'Google: permanently closed; skip')
				: pl.businessStatus === 'CLOSED_TEMPORARILY'
					? Z('Google 显示暂停营业，去之前先确认', 'Google: temporarily closed; check first')
					: '';
		// a quoted Google rating in the card is an older copy of the same number: the live one takes its place
		const card = box.closest('.hang');
		const quoted = card && card.querySelector('.rating-q');
		if (quoted) quoted.outerHTML = stars;
		const wd = (pl.regularOpeningHours && pl.regularOpeningHours.weekdayDescriptions) || [];
		const todayI = Time.weekdayIndex(tpNow().date); // today on the trip's own clock (Google lists Monday first)
		const hrs = wd.length
			? `<details class="ghours"><summary>${icon('clock')}${Z('Google 营业时间', 'Google opening hours')}${icon('chev', 'chev')}</summary><ul>${wd.map((x, i) => `<li${i === todayI ? ' class="today"' : ''}>${esc(x)}</li>`).join('')}</ul></details>`
			: '';
		box.innerHTML = `${shut ? `<p class="warn">${icon('alert')}${shut}</p>` : ''}${quoted ? '' : stars}${hrs}
        ${
					photos.length
						? `<div class="gphotos">${photos
								.map((ph) => {
									const a = (ph.authorAttributions || [])[0];
									return `<figure><a href="${esc(pl.googleMapsURI || '#')}" target="_blank" rel="noopener"><img src="${esc(ph.getURI({ maxHeight: 400 }))}" alt="" loading="lazy" width="240" height="180"></a><figcaption>${a ? `<a href="${esc(a.uri || '#')}" target="_blank" rel="noopener">${esc(a.displayName || '')}</a>` : ''}</figcaption></figure>`;
								})
								.join('')}</div>`
						: ''
				}`;
		return pl;
	} catch {
		box.innerHTML = `<p class="xsmall">${Z('暂时查不到 Google 资料（可能额度用完）。点「地图」看。', 'Google details unavailable (quota may be used up). Tap “Map”.')}</p>`;
		return null;
	}
}
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
// nearest MRT from Google, its walking time at the group's pace (GROUP_WALK)
const mrtText = (m) =>
	!m
		? ''
		: m.walk
			? Z(
					`${m.train ? '火车' : METRO[0]}${m.zh}，步行约${Math.round(m.min * GROUP_WALK)}分钟`,
					`${m.train ? 'Train' : Cap(METRO[1])} ${m.en || m.zh}, ~${Math.round(m.min * GROUP_WALK)} min walk`,
				)
			: Z(`最近${METRO[0]}${m.zh}（约${m.km}公里，要转车）`, `Nearest ${METRO[1]} ${m.en || m.zh} (~${m.km} km; take a bus or taxi)`);
const mrtLine = (m) => (m ? `<p class="xsmall">${icon('train')} ${escText(mrtText(m))}</p>` : '');
function foodRow(f, date = null) {
	const name = withNative(lang === 'en' ? f.name_en || f.name_trad : f.name_zh || f.name_trad, f.name_trad);
	const dish = lang === 'en' ? f.dish_en : f.dish_zh;
	const shut = (f.closed_dates || []).filter((d) => TRIP_DATES.includes(d));
	const tag = f.paused ? Z('暂停营业', 'paused') : shut.length ? `${shut.map(md).join(' ')} ${Z('休', 'closed')}` : '';
	// a notice on the day the list is for (06-notices.js), beyond the closed day its tag already says: its line, under the dish
	const n = date ? ntcAt(f.name_trad, date).find((x) => Notice.role(x) !== 'closed') : null;
	return `<li><a class="food-row" href="#${esc(foodId(f))}"><span class="fr-main"><span class="fr-name">${esc(name)}</span>${dish ? `<span class="fr-dish">${escText(dish)}</span>` : ''}${n ? `<span class="fr-ntc">${ntcLine(n)}</span>` : ''}</span>${tag ? `<span class="fr-x">${esc(tag)}</span>` : ''}${f.rating ? `<span class="fr-r">★${esc(f.rating)}</span>` : ''}${icon('chev', 'fr-chev')}</a></li>`;
}
// the card for a drink, food, wishlist or optional id, built from the data (the page shows compact rows, not every card)
const drinkName = (x) => (lang === 'en' ? x.name_en || x.name_zh : x.name_zh);
function drinkCard(x) {
	const q = `${x.name_trad} ${x.address_trad || ''}`;
	return `<article class="hang drink${isRest(x) ? ' is-rest' : ''}" id="${esc(x.id)}">
      <div class="hang-h"><span class="kind-ic">${icon(isRest(x) ? 'coffee' : 'boba')}</span><div><p class="hang-name">${esc(drinkName(x))}</p>${(lang === 'en' ? x.tip_en : x.tip_zh) ? `<p class="hang-meta">${x.brand ? Z('招牌：', 'Try: ') : ''}${escText(lang === 'en' ? x.tip_en : x.tip_zh)}</p>` : ''}${x.rating ? `<span class="rating">${icon('star', 'star')}<b>${esc(x.rating)}</b> · ${num(x.reviews || 0)} ${Z('则评论', 'reviews')}<span class="xsmall"> · Google · ${Z('查于', 'checked')} ${esc(dateLabel(x.checked))}</span></span>` : ''}</div></div>
      ${x.address_trad ? `<p class="addr">${icon('pin')}<span>${escText(x.address_trad)}</span></p>` : ''}
      ${(lang === 'en' ? x.hours_en : x.hours_zh) ? `<p class="xsmall">${icon('clock')} ${escText(lang === 'en' ? x.hours_en : x.hours_zh)}</p>` : ''}
      ${rrLine(x.gpid, x.lat, x.lng)}
      ${closedNote(x)}
      <div class="links-row">${nativeChip(x.name_trad, x.name_roma)}${gBtn(x.gpid, `d:${x.id}`)}${extI(gmSearch(q, x.gpid), Z('地图', 'Map'), 'pin')}${extI(gmDir(q, 'walking', undefined, x.gpid), Z('路线', 'Directions'), 'route')}${addBtn(drinkName(x), x.lat, x.lng, x.gpid, q, x.address_trad, `d:${x.id}`)}</div>
    </article>`;
}
function placeCardHTML(id) {
	if (id.startsWith('drink-')) {
		const x = DRINKS.find((y) => y.id === id);
		return x ? drinkCard(x) : '';
	}
	if (id.startsWith('food-')) {
		const f = (EXTRA.food || []).find((x) => foodId(x) === id);
		return f ? foodCard(f) : '';
	}
	if (id.startsWith('wish-')) {
		const w = WISH.find((x) => `wish-${x.id}` === id);
		return w ? wishCard(w) : '';
	}
	if (id.startsWith('gwish-')) {
		const w = gwishAll().find((x) => `gwish-${x.id}` === id);
		return w ? gwishCard(w) : '';
	}
	if (id.startsWith('shop-')) {
		// the shop as its list holds it (ALL_SHOPS's `list` is the list it's in, not the shop's own lines)
		const s = SHOPLISTS_.flatMap((l) => l.shops).find((x) => `shop-${x.place}` === id);
		return s ? shopCard(s) : '';
	}
	const o = OPTIONAL.find((x) => x.id === id);
	return o ? optCard(o) : '';
}
function foodBlock(slots, h, date = null) {
	const items = (EXTRA.food || []).filter((f) => slots.includes(f.slot));
	if (!items.length) return '';
	// what the list is goes before it, where "below" means what it says (audit batch 12)
	return `<div class="block">${blockH('food', h || ['去哪吃（参考）', 'Where to eat (suggestions)'])}<p class="note food-note">${Z('以下为推荐，非原计划；评分会变，出发前查Google地图。', 'Suggestions below, not in the original plan. Ratings change; check Google Maps first.')}</p><ul class="food-rows">${items.map((f) => foodRow(f, date)).join('')}</ul></div>`;
}
function foodCard(f) {
	const name = lang === 'en' ? f.name_en || f.name_trad : f.name_zh || f.name_trad;
	const rating = f.rating
		? `<span class="rating${/google/i.test(f.rating_source || '') ? ' rating-q' : ''}">${icon('star', 'star')}<b>${esc(f.rating)}</b>${f.reviews ? ` · ${num(f.reviews)} ${Z('则评论', 'reviews')}` : ''}<span class="xsmall" title="${esc(f.rating_source || '')}"> · ${esc(srcShort(f.rating_source))}${f.rating_checked ? ` · ${Z('查于', 'checked')} ${esc(dateLabel(f.rating_checked))}` : ''}</span></span>`
		: '';
	const q = f.maps_query || f.address_trad || name;
	const fNts = ntcAt(f.name_trad); // every notice on it, each with its date (06-notices.js)
	return `<article class="hang food" id="${esc(foodId(f))}">
      <div class="hang-h"><div><p class="hang-name"${altX(name, f.name_zh, f.name_en, f.name_trad)}>${esc(name)}</p><p class="hang-meta">${escText(lang === 'en' ? f.dish_en : f.dish_zh)}${(lang === 'en' ? f.price_hint_en : f.price_hint_zh) ? ` · ${escText(lang === 'en' ? f.price_hint_en : f.price_hint_zh)}` : ''}</p>${rating}</div></div>
      ${f.address_trad ? `<p class="addr">${icon('pin')}<span>${escText(f.address_trad)}${f.address_en && lang === 'en' ? `<br><span class="xsmall">${escText(f.address_en)}</span>` : ''}</span></p>` : ''}
      ${(lang === 'en' ? f.hours_en : f.hours_zh) ? `<p class="xsmall">${icon('clock')} ${escText(lang === 'en' ? f.hours_en : f.hours_zh)}${f.hours_check ? ` <b class="hchk">${Z('与 Google 不同，以 Google 为准', 'Google differs; trust Google')}</b>` : ''}</p>` : ''}
      ${fNts
				.filter((n) => Notice.role(n) === 'hours')
				.map(
					(n) =>
						`<p class="xsmall ntc-hl">${icon('clock')} <span><b>${esc(dateLabel(n.date))}</b> ${keepRanges(esc(L(n.hours)))} ${Z('（只限当天）', '(that day only)')}</span></p>`,
				)
				.join('')}
      ${mrtLine(f.mrt)}
      ${rrLine(f.gpid, f.lat, f.lng)}
      ${closedNote(f)}
      ${fNts.map((n) => ntcCard(n, { dated: true, hours: false })).join('')}
      ${(lang === 'en' ? f.note_en : f.note_zh) ? `<p class="note">${esc(lang === 'en' ? f.note_en : f.note_zh)}</p>` : ''}
      ${gBox(f.gpid)}
      <div class="links-row">${nativeChip(f.name_trad, f.name_roma)}${gBtn(f.gpid, `f:${(EXTRA.food || []).indexOf(f)}`)}${extI(gmSearch(q, f.gpid), Z('地图', 'Map'), 'pin')}${extI(gmDir(q, 'transit', undefined, f.gpid), Z('路线', 'Directions'), 'route')}${f.site ? extI(f.site, Z('官网', 'Website'), 'ext') : ''}${addBtn(name, f.lat, f.lng, f.gpid, q, f.address_trad, `f:${(EXTRA.food || []).indexOf(f)}`)}</div>
    </article>`;
}
const srcShort = (s = '') =>
	/^google maps$/i.test(s)
		? 'Google'
		: /google/i.test(s)
			? Z('Google评分（转引）', 'Google rating, quoted')
			: /trip\.com/i.test(s)
				? 'Trip.com'
				: /tripadvisor/i.test(s)
					? 'Tripadvisor'
					: /klook/i.test(s)
						? 'Klook'
						: /tabelog/i.test(s)
							? // Tabelog scores sit lower than Google's: 3.5 is already a very good restaurant
								Z('Tabelog（3.5以上就很好）', 'Tabelog (3.5+ is very good)')
							: Z('网络评分', 'web rating');
const slug = (s) =>
	String(s)
		.toLowerCase()
		.replace(/[^a-z0-9一-鿿]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 60);

/* day route legs: each day's `route` in the trip data, [from place, to place, travel mode] */
const LEGS = Object.fromEntries(DAYS.filter((d) => d.route && d.route.length).map((d) => [d.id, d.route]));
// Today's route lives in the day's header card: one button per leg, in order, so each only needs its destination
const RIDE = {
	SUBWAY: [METRO[0], Cap(METRO[1])],
	BUS: ['公车', 'bus'],
	HEAVY_RAIL: ['火车', 'train'],
	COMMUTER_TRAIN: ['火车', 'train'],
	RAIL: ['火车', 'train'],
	LIGHT_RAIL: ['轻轨', 'light rail'],
};
// a walking leg's Google minutes at the group's pace; a ride's stay as Google gives them
const legSub = (t, mode) => {
	if (!t) return '';
	const min = mode === 'walking' ? Math.round(t.min * GROUP_WALK) : t.min;
	const rides = (t.rides || []).map((r) =>
		r.kind === 'SUBWAY' || r.kind === 'LIGHT_RAIL'
			? Z(r.line, r.line_en || r.line)
			: Z((RIDE[r.kind] || ['车', 'ride'])[0], (RIDE[r.kind] || ['车', 'ride'])[1]),
	);
	return `<small class="l-leg-s">${Z(`约${min}分`, `~${min} min`)}${rides.length ? ` · ${esc(rides.join(' → '))}` : ''}</small>`;
};
// the day's route as one line of places with how you get between them (ADR-20261122-day-views: it was a button per
// leg); each stop's own sheet has its map and directions, and the whole route opens in the maps app below the line.
// `scope` is the day's id, or Plan.legScope(day, k) for a decide option's own route (ADR-20261127-decide-option-route)
function routeLine(scope, legs, nm, label = Z('今天的路线', "Today's route"), opt = false) {
	const LT = (GEO && GEO.legs) || {};
	const end = (pid) => (isHotel(pid) ? Z('酒店', 'hotel') : nm(pid));
	const items = legs
		.map((leg, li) => {
			const [a, b, m] = leg;
			const t = Plan.storedLeg(LT, scope, li, leg);
			const min = t ? (m === 'walking' ? Math.round(t.min * GROUP_WALK) : t.min) : null;
			const how = `${Z(MODES[m][0], MODES[m][1])}${min ? Z(` 约 ${min} 分钟`, `, ~${min} min`) : ''}`;
			return `${li ? '' : `<li class="rl-p">${esc(end(a))}</li>`}<li class="rl-m" aria-label="${esc(how)}">${icon(MODES[m][2])}${min ? `<small aria-hidden="true">${min}′</small>` : ''}</li><li class="rl-p">${esc(end(b))}</li>`;
		})
		.join('');
	// an option's line also names its legs' key prefix in geo.json
	const attrs = opt ? `class="route-line opt-route" data-legs="${esc(scope)}"` : 'class="route-line"';
	return `<ol ${attrs} aria-label="${esc(label)}">${items}</ol>`;
}
function routeCard(day) {
	const legs = LEGS[day.id] && dayLegs(day); // as the group now goes: a skipped place's legs joined over (07-skip.js)
	if (!legs || !legs.length) return '';
	const nm = (pid) => L(PLACES[pid].name);
	const rows = routeLine(day.id, legs, nm);
	const ids = [legs[0][0], ...legs.map((l) => l[1])];
	const chunks = []; // ≤3 waypoints per link on phones, so a long day is split; each part says where it starts and ends
	for (let i = 0; i < ids.length - 1; i += 4) chunks.push(ids.slice(i, Math.min(i + 5, ids.length)));
	const end = (pid) => (isHotel(pid) ? Z('酒店', 'hotel') : nm(pid));
	const multi = chunks
		.map(
			(c, i) =>
				`<a class="l-leg all" href="${esc(
					gmMulti(
						c.map((p) => PLACES[p].maps),
						'driving',
					),
				)}" target="_blank" rel="noopener">${icon('map')}<span class="l-leg-t">${chunks.length > 1 ? `${Z('全程路线', 'Whole route')} ${i + 1}/${chunks.length}<span class="l-leg-sub"> · ${esc(end(c[0]))} → ${esc(end(c[c.length - 1]))}</span>` : Z('全程路线', 'Whole route')}</span><span class="l-leg-m">${Z('开车', 'drive')}${mapsApp === 'apple' ? ' · Google' : ''}</span></a>`,
		)
		.join('');
	// a day that drives: the road-information page (closures, snow on the road), one tap out (06-notices.js)
	const roads = roadsHref(day);
	const road = roads
		? `<a class="l-leg l-roads" href="${esc(roads)}" target="_blank" rel="noopener">${icon('car')}<span class="l-leg-t">${Z('路况和封路', 'Road conditions')}</span><span class="l-leg-m">${esc(Notice.host(roads))}</span></a>`
		: '';
	return `<div class="l-route" id="${day.id}-route">${rows}<div class="l-legs">${multi}${road}</div></div>`;
}
