/* ───────── Find food near me: nearest options open today for a meal, measured from the phone (location never leaves it) ───────── */
const mealNow = () => {
	const m = tpNow().mins;
	return m < 300 ? 'supper' : m < 630 ? 'breakfast' : m < 900 ? 'lunch' : m < 1230 ? 'dinner' : 'supper';
};
let near = { meal: null, from: null, label: '', gps: false, note: '' };
const NEAR_ALL = ['全部', 'All']; // every place to eat or drink, open now (ADR-20261128-near-me-all)
/** a tab picked: All, or a meal, is remembered on this phone, so the next Find food near me opens on All again, or on
 *  the meal for the hour (store 'nearTab') */
function nearPick(meal) {
	near.meal = meal;
	if (meal === 'all' || ['breakfast', 'lunch', 'dinner', 'supper', 'snack'].includes(meal)) store.set('nearTab', meal === 'all' ? 'all' : 'meal');
}
function nearItems(from, meal, date) {
	if (meal === 'all') {
		// the food slots and wishlist food of every meal, and the drinks and rest spots, each once; one shut right now by
		// its hours counts as closed (an hours line Opening can't read stays in)
		const now = tpNow();
		const wd = Time.weekdayIndex(now.date);
		const seen = new Set();
		return ['breakfast', 'lunch', 'dinner', 'supper', 'snack', 'drink', 'rest']
			.flatMap((m) => nearItems(from, m, date))
			.filter((x) => !seen.has(x.href || x.q) && seen.add(x.href || x.q))
			.map((x) => ({ ...x, closed: x.closed || Opening.openAt(Opening.weekOf(x.week || x.hoursEn), wd, now.mins) === false }))
			.sort((a, b) => a.k - b.k);
	}
	if (meal === 'refill') {
		// free water refill (refill.json): an outdoor tap shut for winter today counts as closed, and is left out
		const wd = date ? Time.weekdayIndex(date) + 1 : null;
		const now = tpNow().mins;
		return REFILL.spots
			.map((x) => {
				const rs = wd ? Refill.dayRanges(x.hours, wd) : null;
				const open = wd ? Refill.openAt(x.hours, wd, now) : null;
				const hrs = rs ? (rs.length ? rs.map((r) => r.join('–')).join(', ') : Z('今天休息', 'closed today')) : x.hours_note || '';
				const state = open == null ? '' : open ? Z('现在开着', 'open now') : Z('现在没开', 'closed now');
				return {
					wish: false,
					name: refillName(x),
					meta: [refillKind(x), ...refillWater(x)].join(' · '),
					lat: x.lat,
					lng: x.lng,
					meals: ['refill'],
					closed: !!date && Refill.shutFor(x, date, REFILL_RULE),
					hours: [hrs, state].filter(Boolean).join(' · '),
					rating: null,
					q: `${x.lat},${x.lng}`,
					href: '',
				};
			})
			.map((x) => ({ ...x, k: km(from, x) }))
			.sort((a, b) => a.k - b.k);
	}
	if (meal === 'wc') {
		// public toilets + planned places with their own + shops that lend theirs
		const seen = new Set();
		const out = [];
		const add = (gpid, x) => {
			if (gpid && seen.has(gpid)) return;
			if (gpid) seen.add(gpid);
			out.push({ wish: false, meals: ['wc'], closed: false, rating: null, href: '', ...x });
		};
		TOILETS.wc.forEach((w) =>
			add(w.gpid, { name: wcName(w), meta: Z('公厕', 'Public toilet'), lat: w.lat, lng: w.lng, q: `${w.n_trad} ${w.lat},${w.lng}` }),
		);
		Object.entries(GEO.places || {}).forEach(([k, g]) => {
			if (PLACES[k] && g.lat && rrOf(g.gpid)[0] === 1)
				add(g.gpid, { name: L(PLACES[k].name), meta: Z('场内有厕所', 'Toilets inside'), lat: g.lat, lng: g.lng, q: PLACES[k].maps });
		});
		Object.values(TOILETS.borrow)
			.flat()
			.forEach((b) =>
				add(b.gpid, {
					name: lang === 'en' ? b.n_trad : b.n_zh,
					meta: Z('店家可借用（先买点东西）', 'Shop toilet: buy something first'),
					lat: b.lat,
					lng: b.lng,
					q: `${b.n_trad} ${b.lat},${b.lng}`,
				}),
			);
		return out.map((x) => ({ ...x, k: km(from, x) })).sort((a, b) => a.k - b.k);
	}
	if (meal === 'drink' || meal === 'rest') {
		const rest = meal === 'rest';
		const dr = DRINKS.filter((x) => isRest(x) === rest).map((x) => ({
			wish: false,
			name: `${drinkName(x)}`,
			meta: lang === 'en' ? x.tip_en : x.tip_zh,
			lat: x.lat,
			lng: x.lng,
			meals: [meal],
			closed: !!date && (x.closed_dates || []).includes(date),
			hours: lang === 'en' ? x.hours_en : x.hours_zh,
			week: x.week,
			rating: x.rating,
			q: `${x.name_trad} ${x.address_trad || ''}`,
			href: `#${x.id}`,
		}));
		const wd = WISH.filter((w) => w.status !== 'closed' && w.kind === (rest ? 'dessert' : 'drink'))
			.map((w) => {
				const br = wBest(w);
				return br && br.lat
					? {
							wish: true,
							name: wName(w),
							meta: lang === 'en' ? w.order_en : w.order_zh,
							lat: +br.lat,
							lng: +br.lng,
							meals: [meal],
							closed: !!date && (br.closed_dates || []).includes(date),
							hours: lang === 'en' ? br.hours_en : br.hours_zh,
							hoursEn: br.hours_en,
							q: wQuery(br, w),
							href: `#wish-${w.id}`,
						}
					: null;
			})
			.filter(Boolean);
		return [...dr, ...wd].map((x) => ({ ...x, k: km(from, x) })).sort((a, b) => a.k - b.k);
	}
	const food = (EXTRA.food || [])
		.filter((f) => f.lat && f.lng)
		.map((f) => ({
			wish: false,
			name: lang === 'en' ? f.name_en || f.name_trad : f.name_zh || f.name_trad,
			meta: lang === 'en' ? f.dish_en : f.dish_zh,
			lat: +f.lat,
			lng: +f.lng,
			meals: mealsOf(f),
			closed: !!f.paused || (!!date && (f.closed_dates || []).includes(date)),
			hours: lang === 'en' ? f.hours_en : f.hours_zh,
			hoursEn: f.hours_en,
			rating: f.rating,
			href: '#' + foodId(f),
			q: f.maps_query || f.address_trad,
		}));
	const wish = WISH.filter((w) => w.status !== 'closed' && WISH_FOOD.has(w.kind))
		.map((w) => {
			const br = wBest(w);
			return br && br.lat
				? {
						wish: true,
						name: wName(w),
						meta: lang === 'en' ? w.order_en : w.order_zh,
						lat: +br.lat,
						lng: +br.lng,
						meals: w.meals || ['snack'],
						closed: !!date && (br.closed_dates || []).includes(date),
						hours: lang === 'en' ? br.hours_en : br.hours_zh,
						hoursEn: br.hours_en,
						rating: w.rating,
						href: '#wish-' + w.id,
						q: wQuery(br, w),
					}
				: null;
		})
		.filter(Boolean);
	return [...food, ...wish]
		.filter((x) => x.meals.includes(meal))
		.map((x) => ({ ...x, k: km(from, x) }))
		.sort((a, b) => a.k - b.k);
}
/* the near-me sheet (audit batch 7): the five kinds as tiles (Food, Toilets, Refill, Drinks, Sit down, as More offers
   them), the meals as a row of choices under Food that wraps, never scrolls sideways; then a place a line (its name, how
   far and the walk, ›), each opening its card where it has one, else its directions. Nothing past 2.5 km is listed:
   "none within 2.5 km" says so instead (re-audit 2 L14: far places read as near) */
const FOOD_MEALS = ['all', 'breakfast', 'lunch', 'dinner', 'supper', 'snack'];
const nearKind = (meal) => (FOOD_MEALS.includes(meal) ? 'food' : meal);
const NEAR_R = 2.5;
function nearRow(x, origin) {
	const walk = x.k < 3 ? ` · ${Z('走约', '~')}${Math.max(1, Math.round(walkMin(near.from, x)))}${Z('分钟', ' min')}` : '';
	const tag = x.wish ? `<span class="near-tag">${Z('想去', 'Wish')}</span>` : '';
	const sub = !x.href && x.meta ? `<span class="near-sub">${escText(x.meta)}</span>` : '';
	const body = `<span class="near-n"><span class="near-nm">${tag}${esc(x.name)}</span>${sub}</span><span class="near-d">${distLabel(x.k)}${walk}</span>`;
	// a place with a card opens it over the sheet; one without (a toilet, a tap) goes straight to the way there
	return x.href
		? `<li><a class="near-row1" href="${x.href}">${body}${icon('chev-r', 'near-ch')}</a></li>`
		: `<li><a class="near-row1" href="${esc(gmDir(x.q, x.k < 1.5 ? 'walking' : 'transit', origin))}" target="_blank" rel="noopener" aria-label="${esc(`${x.name}: ${Z('路线', 'Directions')}`)}">${body}${icon('route', 'near-ch')}</a></li>`;
}
function renderNear() {
	const box = $('#near-in');
	if (!box) return;
	const now = tpNow();
	const date = TRIP_DATES.includes(now.date) ? now.date : null;
	const meal = near.meal || (store.get('nearTab', '') === 'all' ? 'all' : mealNow());
	const kind = nearKind(meal);
	const kinds = NEAR_TILES.filter((x) => x.has());
	const tiles = `<div class="parts tiles near-kinds${kinds.length === 5 ? ' five' : ''}" role="group" aria-label="${Z('找什么', 'What to find')}">${kinds
		.map((x) => {
			const k = x.k || 'food';
			const on = k === kind;
			return `<button type="button" class="part tile near-t near-${k}${on ? ' is-on' : ''}" data-near-kind="${k}" aria-pressed="${on}"><span class="tile-ic" aria-hidden="true">${icon(x.ic)}</span><span class="tile-l">${esc(L(x.t))}</span></button>`;
		})
		.join('')}</div>`;
	const meals =
		kind === 'food'
			? `<div class="near-meals" role="group" aria-label="${Z('哪一餐', 'Which meal')}">${FOOD_MEALS.map(
					(m) =>
						`<button type="button" class="seg-btn" data-near-meal="${m}" aria-pressed="${m === meal}">${m === meal ? icon('check') : ''}${esc(L(m === 'all' ? NEAR_ALL : MEAL_NAMES[m]))}</button>`,
				).join('')}</div>`
			: '';
	let body = `<p class="small muted">${esc(near.note || Z('正在取得你的位置…', 'Finding where you are…'))}</p>`;
	if (near.from) {
		const all = nearItems(near.from, meal, date);
		const open = all.filter((x) => !x.closed);
		const hidden = all.length - open.length;
		const list = open.filter((x) => x.k <= NEAR_R).slice(0, 12);
		const origin = near.gps ? `${near.from.lat},${near.from.lng}` : undefined;
		const what = L(kind === 'food' ? (meal === 'all' ? ['吃的喝的', 'places to eat or drink'] : MEAL_NAMES[meal]) : MEAL_NAMES[kind]);
		body = list.length
			? `<ul class="near-list1">${list.map((x) => nearRow(x, origin)).join('')}</ul>`
			: `<p class="near-none">${icon('pin')}<span>${esc(Z(`${NEAR_R} 公里内没有${what}`, `No ${what.toLowerCase()} within ${NEAR_R} km`))}</span></p>`;
		body += `${hidden ? `<p class="xsmall near-hidden">${meal === 'refill' ? Z(`冬天关闭 ${hidden} 个户外饮水台，已经不列出来。`, `${hidden} outdoor taps closed for winter and left out.`) : meal === 'all' ? Z(`现在没开 ${hidden} 家，已经不列出来。`, `${hidden} closed now and left out.`) : Z(`今天有 ${hidden} 家休息，已经不列出来。`, `${hidden} closed today and left out.`)}</p>` : ''}${meal === 'refill' ? refillCredits(list) : ''}`;
	}
	const starts = [...new Set([...HOTELS, ...DAYS.flatMap((d) => d.schedule.map((it) => it.place).filter(Boolean))])].filter(
		(pid) => placeLL(pid) && PLACES[pid],
	);
	box.innerHTML = `<div class="toc-head"><h2 id="near-h">${meal === 'all' ? Z('附近现在开着的', 'Open near me now') : meal === 'refill' ? Z('附近装水', 'Refill near me') : meal === 'wc' ? Z('附近厕所', 'Toilets near me') : meal === 'drink' ? Z('附近饮料', 'Drinks near me') : meal === 'rest' ? Z('附近歇脚', 'Sit down near me') : Z('附近吃什么', 'Food near me')}</h2><button type="button" class="icon-btn" data-close aria-label="${Z('关闭', 'Close')}">${icon('x')}</button></div>
      ${tiles}${meals}
      ${near.from ? (near.far !== false && near.far != null ? `<p class="near-far">${icon('pin')}<span>${esc(nearFarLine())}</span></p>` : `<p class="small">${icon('pin')} ${Z('起点：', 'From: ')}${esc(near.label)}</p>`) : ''}
      ${body}
      ${foldHTML('near-from', 'pin', ['换一个起点', 'Start from somewhere else'], starts.length + 1, `<div class="pills">${`<button type="button" class="tag pinbtn" data-near-gps>${Z('我的位置', 'My location')}</button>`}${starts.map((pid) => `<button type="button" class="tag pinbtn" data-near-from="${pid}">${esc(L(PLACES[pid].name))}</button>`).join('')}</div>`, { tag: 'h4', cls: 'sfold' })}
      ${onceHTML('near', Z('位置只在本机算距离，不上传。距离为直线，步行时间为估计。', 'Location used on this device only for distance; never uploaded. Straight-line distances; walking times estimated.'), 'xsmall')}`;
	if ($('#near').open) onceSeen(box); // drawn again while open (another kind, another start): on screen now
	nearTabInView();
}
/** the picked tab in sight: Refill and Toilets sit past the meals, beyond a phone's width. Again once the sheet has its
 *  size (a sheet opened from More is still closing the other one: re-audit M7) */
function nearTabInView() {
	// the kinds and the meals wrap now: nothing sits past the sheet's width; the sheet opens at its top
	const d = $('#near');
	if (d) d.scrollTop = 0;
}
// far from the trip: where the distances count from, and how far away the phone is, one line (re-audit M7)
const nearFarLine = () =>
	near.far
		? Z(`从${near.label}算 · 你在约 ${num(near.far)} 公里外`, `From ${near.label} · you’re about ${num(near.far)} km away`)
		: Z(`从${near.label}算 · 你还不在行程范围内`, `From ${near.label} · you’re not near the trip yet`);
function nearFrom(pid, why) {
	near.from = placeLL(pid);
	near.gps = false;
	near.label = `${L(PLACES[pid].name)}${why ? `（${why}）` : ''}`;
	renderNear();
}
/** where the plan says the group is right now, as a place id, for distances without the phone's location: during the
 *  trip the nearest stop (in plan order) that has a known place, else the hotel. Food near me starts from it, and the map
 *  frames a place picked in its search with it (21-place-finder.js frameFrom) */
function nearAnchor() {
	const now = tpNow();
	const day = DAYS.find((d) => d.date === now.date);
	let k = hotelNow();
	if (day && GEO && GEO.places) {
		const { cur, next } = nowNext(day, now.mins);
		const i0 = (cur || next || { i: -1 }).i;
		const cand = day.schedule
			.map((it, i) => ({ it, i }))
			.filter((x) => x.it.place && GEO.places[x.it.place] && !x.it._skip)
			.sort((a, b) => Math.abs(a.i - i0) - Math.abs(b.i - i0) || a.i - b.i);
		if (i0 >= 0 && cand.length) k = cand[0].it.place;
	}
	return k;
}
// no GPS: start from where the plan says we are right now (during the trip), else the hotel
function nearFallback(why) {
	const k = nearAnchor();
	nearFrom(k, `${why}${isHotel(k) ? Z('，先用酒店', '; using the hotel') : Z('，按行程所在地', '; using where the plan has us')}`);
}
function nearLocate() {
	near.note = '';
	near.from = null;
	near.far = false;
	renderNear();
	if (!navigator.geolocation) {
		nearFallback(Z('这个浏览器不能定位', 'this browser cannot share location'));
		return;
	}
	const wait = setTimeout(() => {
		if (!near.from && $('#near').open) nearFallback(Z('定位太久（允许定位后会自动更新）', 'location slow (updates when it arrives)'));
	}, 12000);
	navigator.geolocation.getCurrentPosition(
		(pos) => {
			clearTimeout(wait);
			geoFix(pos.coords.accuracy);
			if (geoState !== 'granted') {
				geoState = 'granted';
				renderNow(); // the location card in the "now" box goes as soon as the answer is yes
			}
			const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
			// outside the trip's area (core/fit.mjs, ADR-20261128-map-trip-area): nothing is ranked by a distance of
			// thousands of km; it counts from where the plan has the group (before the trip, the first night's hotel) and
			// says how far away the phone is
			if (farFrom(here)) {
				near.far = GEO ? Fit.roundKm(Fit.toBox(here, GEO.bbox) || 0) : 0;
				nearFrom(nearAnchor());
				return;
			}
			near.from = here;
			meLL = here;
			near.gps = true;
			near.label = Z('你现在的位置', 'where you are now');
			renderNear();
		},
		(err) => {
			clearTimeout(wait);
			nearFallback(Z('没有定位权限', 'location is off'));
			if (err && err.code === 1 && geoState !== 'denied') {
				geoState = 'denied';
				renderNow();
			}
		},
		{ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
	);
}
function openNear(meal) {
	near = { meal: meal || null, from: null, label: '', gps: false, note: '' };
	openDialog($('#near'), nearTabInView);
	nearLocate();
}
