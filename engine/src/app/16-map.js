/* ───────── map ───────── */
const FIRST_VIEW = (TRIP.mapViews && TRIP.mapViews[0] && TRIP.mapViews[0].id) || 'all'; // the map opens on the trip's first area
let map = null;
let mapPins = [];
let mapDay = 'all';
let mapCat = 'all';
let mapNear = false;
let meLL = null; // map: every pin, day scope, category, sort by distance, where the phone is
/* a day picked on the map frames that day's area (ADR-20261128-map-trip-area), the same on both maps: its stops (the
   plan's, less the ones skipped, and the ones this phone added), never the hotel (it's near every day's end) nor the
   wishlist and food around them, so one far pin can't pull the camera out. Room for the map's own buttons and the
   list pane (panePad), and street zoom at most (a day at one place doesn't zoom in to its doorstep) */
const DAY_FIT = { pad: 56, maxZoom: 15.5 };
function dayFitPts(id) {
	const d = dayById[id];
	if (!d) return [];
	const pts = (all) =>
		d.schedule
			.filter((it) => (all || !it._skip) && !(it.place && isHotel(it.place)))
			.map((it) => (it.place ? placeLL(it.place) : it.lat != null ? { lat: +it.lat, lng: +it.lng } : null))
			.filter(Boolean);
	const mine = mineAll()
		.filter((x) => x.day === id && x.lat != null && x.lng != null)
		.map((x) => ({ lat: +x.lat, lng: +x.lng }));
	const own = pts(false);
	return [...(own.length ? own : pts(true)), ...mine];
}
/* the phone far outside the trip's area (core/fit.mjs: the places' box and a margin): the map stays on the trip and says
   so in one quiet line over it, and the locate button says it rather than flying across the world. How far, rounded as
   a straight line deserves */
const meAwayKm = () => (meLL && GEO ? Fit.roundKm(Fit.toBox(meLL, GEO.bbox) || 0) : 0);
const farLine = () => Z(`你在约 ${num(meAwayKm())} 公里外 · 地图显示行程范围`, `You’re about ${num(meAwayKm())} km away · the map shows the trip`);
function mapFarSync() {
	const wrap = $('.map-wrap');
	if (!wrap) return;
	let el = wrap.querySelector('.map-far');
	const on = !!meLL && farAway() && wrap.classList.contains('is-live');
	if (!on) {
		if (el) el.remove();
		return;
	}
	if (!el) {
		el = document.createElement('p');
		el.className = 'map-far';
		el.setAttribute('role', 'status');
		wrap.append(el);
	}
	el.innerHTML = `${icon('pin')}<span>${esc(farLine())}</span>`;
}
/** where the camera goes once the map's filter changes, on both maps: a day picked, that day's own stops (its pins
 *  shown, if it has none of its own); a kind alone, its pins; nothing picked, the trip's first area */
function mapAim(shownPts) {
	if (mapDay !== 'all') {
		const pts = dayFitPts(mapDay);
		return { pts: pts.length ? pts : shownPts };
	}
	if (mapCat !== 'all') return { pts: shownPts };
	return { view: FIRST_VIEW };
}
/** the locate button while the phone is far: no flight across the world; the line says why, once more. A toast only
 *  where the line isn't on the map (the two said the same, both read out: re-audit M4) */
function mapFarSay() {
	mapFarSync();
	const el = $('.map-wrap .map-far');
	if (el) {
		el.classList.remove('is-said');
		void el.offsetWidth;
		el.classList.add('is-said');
	} else toast(farLine());
}
/* the map's list of every place, by day (ADR-20261128-progressive-disclosure): each day a fold, one line until it's
   opened, with the same day open as in Days (today; before the trip the first day; after it none); the hotel and the
   optional places last */
/** how many places the map's list holds, for its fold's count, without drawing it */
function mapListCount() {
	if (!GEO) return 0;
	return buildPins().filter((p) => p.type !== 'mrt' && !p.drink && !p.wc && !p.refill && (!p.days.length || p.days.some((d) => d !== ROLE.flight)))
		.length;
}
function mapListHTML() {
	if (!GEO) return '';
	const pins = buildPins();
	const now = tpNow();
	const td = DAYS.find((d) => d.date === now.date);
	const openId = td ? td.id : dnum(now.date) < dnum(TRIP.start) ? DAYS[0].id : '';
	const byDay = DAYS.filter((d) => d.id !== ROLE.flight).map((d) => ({
		d,
		items: pins.filter((p) => p.days.includes(d.id) && p.type !== 'mrt' && !p.drink && !p.wc && !p.refill),
	}));
	const other = pins.filter((p) => !p.days.length && p.type !== 'mrt' && !p.drink && !p.wc && !p.refill);
	// a place the group skips that day reads struck through, its pin quieter (ADR-20261128-skip-planned-stops)
	const btn = (p, day) =>
		(p.skipDays || []).includes(day)
			? `<button type="button" class="tag pinbtn is-skipped" data-pick="${p.pid}" data-q="${esc(p.q || p.name)}">${esc(p.name)}<span class="sr-only"> ${Z('（已跳过）', '(skipped)')}</span></button>`
			: `<button type="button" class="tag pinbtn" data-pick="${p.pid}" data-q="${esc(p.q || p.name)}">${esc(p.name)}</button>`;
	const fold = (id, h, items, open, style = '') =>
		`<details class="ml-day" data-ml="${id}"${open ? ' open' : ''}${style}><summary class="ml-h">${h}<span class="fold-n">${items.length}</span>${icon('chev', 'chev')}</summary><div class="pills">${items.map((p) => btn(p, id)).join('')}</div></details>`;
	return (
		byDay
			.map(({ d, items }) =>
				items.length
					? fold(
							d.id,
							`<span class="ml-sw" aria-hidden="true"></span><b>${esc(dateLabel(d.date, d.dow))}${daySeal(d)}</b><small>Day ${d.n} · ${esc(dayShort(d))}</small>${dayWx(d)}`,
							items,
							d.id === openId,
							` style="${colorVars(d.c)}"`,
						)
					: '',
			)
			.join('') + (other.length ? fold('other', `<b>${Z('酒店与备选', 'Hotel & optional')}</b>`, other, false) : '')
	);
}

/* ── the map's list pane (ADR-20261124-map-first-search) ──
   The search results and the place finder lie over the map, never above it, so a search never pushes the map away. On
   a narrow stage the pane is a sheet at the map's foot with three heights (peek, half, full): its head follows a finger
   (springTo, 20-views.js), and its two chevron buttons do the same by tap or keyboard. On a wide stage (the container
   query in style.css) it's a panel down the map's left. The camera aims past it, so a picked place lands in the part of
   the map the pane leaves open. */
const PANE_STOPS = ['peek', 'half', 'full'];
let paneStop = 'half'; // the sheet's height while it's open; it opens again at the same one
let paneH = 0; // the height it's at, or heading for
let paneAnim = 0; // a new move cancels the one in flight
let paneDrag = null;
const paneSeen = new WeakSet();
const paneEls = () => ({ st: $('#mapstage'), box: $('#mapbox'), pane: $('#mappane') });
const paneOn = () => {
	const p = $('#mappane');
	return !!p && !p.hidden;
};
// a side panel when the stage is wide: style.css says so on the box (--pane-side), even while the pane is closed
const paneSide = (box = $('#mapbox')) => !!box && getComputedStyle(box).getPropertyValue('--pane-side').trim() === '1';
/** the sheet's heights in px, from the map's own height: a peek shows its head and the first line, half leaves more
 *  than half the map open (and, for the finder, reaches down to its links, Directions among them: the map draws no
 *  line, so that's the way there; for a short list, all of it, so "Nothing found" shows its Google search row whole;
 *  measured, so a photo or a bigger text size still fits, while 140 px of map stay open), full covers all but a strip */
function paneStops() {
	const { box, pane } = paneEls();
	const H = box ? box.clientHeight : 0;
	const head = pane ? pane.querySelector('.pane-head').offsetHeight : 52;
	const top = Math.max(head, H - 12);
	const peek = Math.min(top, head + 64);
	const find = pane && pane.querySelector('#mapfind:not([hidden])');
	const links = find && find.querySelector('.links-row');
	const res = !find && pane && pane.querySelector('#mapres:not([hidden])');
	const list = res ? Math.ceil(res.getBoundingClientRect().top - pane.getBoundingClientRect().top + res.scrollHeight + 10) : 0;
	const need = links
		? Math.ceil(links.getBoundingClientRect().bottom - pane.getBoundingClientRect().top + find.scrollTop + 10)
		: list <= H - 140
			? list // a long list keeps the usual half: it scrolls
			: 0;
	return { peek, half: Math.min(top, Math.max(peek + 52, Math.round(H * 0.42), Math.min(need, H - 140))), full: top };
}
/** how much of the map the pane covers: the sheet's height at its foot, or the panel's width down its left */
function paneCover() {
	const { box, pane } = paneEls();
	if (!box || !pane || pane.hidden) return { left: 0, bottom: 0 };
	if (paneSide(box)) return { left: Math.round(pane.getBoundingClientRect().right - box.getBoundingClientRect().left), bottom: 0 };
	return { left: 0, bottom: Math.round(paneH) };
}
/** the camera's aim past the pane, in px from the map's middle (MapLibre's easeTo offset; Google pans the other way) */
function paneAim() {
	const c = paneCover();
	return { x: Math.round(c.left / 2), y: -Math.round(c.bottom / 2) };
}
/** how much of the map's foot sits under the bottom bar (or below the screen): a map taller than what's left above the
 *  bar hides its last stops there (re-audit M9) */
function barCover() {
	const box = $('#mapbox');
	const bar = $('#tabbar');
	if (!box) return 0;
	const b = box.getBoundingClientRect();
	const seen = bar && bar.getClientRects().length ? Math.min(innerHeight, bar.getBoundingClientRect().top) : innerHeight;
	return Math.max(0, Math.round(b.bottom - seen));
}
/** fitting pins or an area: room around them, and for the pane and the bottom bar while the map keeps enough to show them */
function panePad(base) {
	const c = paneCover();
	const box = $('#mapbox');
	const W = box ? box.clientWidth : 0;
	const H = box ? box.clientHeight : 0;
	const under = Math.max(c.bottom, barCover());
	return {
		top: base,
		right: base,
		bottom: base + (H - under > 2 * base + 120 ? under : 0),
		left: base + (W - c.left > 2 * base + 160 ? c.left : 0),
	};
}
/** framing a picked place with where the group is (both ends): room around them for the place's name, more on the
 *  right, clear of the map's own buttons; less on a small map, but always the pane's cover, so both land in the part of
 *  the map the pane leaves open */
function framePad() {
	const c = paneCover();
	const box = $('#mapbox');
	const W = (box ? box.clientWidth : 0) - c.left;
	const H = (box ? box.clientHeight : 0) - c.bottom;
	const v = Math.max(16, Math.min(72, Math.round((H - 134) / 2)));
	const h = Math.max(16, Math.min(64, Math.round((W - 172) / 2)));
	return {
		top: v,
		right: h + Math.min(32, Math.max(0, W - 2 * h - 172)), // the map's own buttons run down its right side
		bottom: v + c.bottom,
		left: h + c.left,
	};
}
function paneHeight(h) {
	const { box, pane } = paneEls();
	if (!pane || !box) return;
	pane.style.height = `${Math.round(h)}px`;
	box.style.setProperty('--pane-cover', `${Math.round(h)}px`); // the map's own controls and its message move up with it
}
function paneBtns() {
	const { box, pane } = paneEls();
	if (!pane) return;
	const side = paneSide(box);
	pane.dataset.stop = side ? 'side' : paneStop;
	const i = PANE_STOPS.indexOf(paneStop);
	const up = pane.querySelector('[data-pane="up"]');
	const dn = pane.querySelector('[data-pane="down"]');
	if (up) up.disabled = side || i === PANE_STOPS.length - 1;
	if (dn) dn.disabled = side || i === 0;
}
/** move the sheet to one of its heights: a spring from where it is (the finger's speed carried over), or at once
 *  under reduced motion, while closed, or on a wide stage, where the panel has no heights */
function paneTo(stop, opts = {}) {
	const { box, pane } = paneEls();
	if (!pane || !box) return;
	paneStop = stop;
	paneBtns();
	const n = ++paneAnim;
	if (paneSide(box)) {
		paneH = 0;
		pane.style.height = '';
		box.style.setProperty('--pane-cover', '0px');
		return;
	}
	const s = paneStops();
	const to = s[stop];
	const from = pane.offsetHeight || to;
	paneH = to;
	if (opts.instant || pane.hidden || noMotion() || Math.abs(from - to) < 1) {
		paneHeight(to);
		return;
	}
	// a hard flick carries over, but only so far: the sheet settles with a small give, never past the map's top
	const v = Math.max(-2400, Math.min(2400, opts.v || 0));
	const keep = (h) => Math.max(s.peek - 16, Math.min(s.full + 8, h));
	springTo(from, to, v, { response: 0.32, damping: v ? 0.86 : 1 }, (h) => n === paneAnim && paneHeight(keep(h)));
}
/** the whole map in view under the header, for a pane that just opened (Back puts the page back where it was) */
function stageInView() {
	const { st, box } = paneEls();
	if (mapFullOn || !st || !box) return;
	const r = box.getBoundingClientRect();
	// the screen's foot above an app bar: the bar's own top. (--chrome-bottom is a calc(), and a custom property reads back
	// as its unresolved text, so it gave 0 and the check never saw the bar)
	const tb = $('#tabbar');
	const foot = tb && tb.getClientRects().length ? Math.min(innerHeight, tb.getBoundingClientRect().top) : innerHeight;
	if (r.top >= barH - 1 && r.bottom <= foot + 1) return;
	scrollToEl(st, 'start', false);
}
/** the map's search let go of its field: once the phone's keyboard has gone (it moves the page while it's up, and the
 *  page comes back lower, the sheet's foot behind the bottom bar), line the map up again and set the sheet to a height
 *  that shows what it holds. With no keyboard (a desktop) nothing moves, and this lands at once */
let stageKbT = 0;
function stageAfterKeyboard() {
	if (!paneOn()) return;
	clearTimeout(stageKbT);
	const stop = paneStop; // the height the sheet had as the field let go
	const settle = () => {
		if (VV) VV.removeEventListener('resize', wait);
		clearTimeout(stageKbT);
		requestAnimationFrame(() => {
			if (!paneOn() || finderAt || paneDrag) return; // a tapped result: the finder sets its own height and frames its place
			stageInView();
			// the same height, fitted to what the sheet now holds; one the person picked since (a chevron, a drag) stays
			if (paneStop === stop) paneTo(stop);
		});
	};
	// the keyboard slides down over a few frames, each a viewport resize: wait until they stop
	const wait = () => {
		clearTimeout(stageKbT);
		stageKbT = setTimeout(settle, 120);
	};
	if (VV) VV.addEventListener('resize', wait);
	stageKbT = setTimeout(settle, 450);
}
/** open or close the pane; it opens at its last height (never as a sliver), and keeps up with the map's size */
function paneShow(on) {
	const { box, pane } = paneEls();
	if (!pane || !box) return;
	if (on && !paneSeen.has(box)) {
		paneSeen.add(box);
		if (window.ResizeObserver) new ResizeObserver(() => paneOn() && paneTo(paneStop, { instant: true })).observe(box);
		// while the sheet follows a finger the page under it holds still: a touch's moves all go to where it started, so
		// the head alone listens (Safari before touch-action pans from a touchmove unless it's stopped)
		pane.querySelector('.pane-head').addEventListener(
			'touchmove',
			(e) => {
				if (paneDrag && e.cancelable) e.preventDefault();
			},
			{ passive: false },
		);
	}
	const was = !pane.hidden;
	pane.hidden = !on;
	box.classList.toggle('pane-open', on);
	if (!on) {
		paneAnim++;
		paneH = 0;
		box.style.setProperty('--pane-cover', '0px');
		return;
	}
	if (!was) {
		paneTo(paneStop === 'peek' ? 'half' : paneStop, { instant: true });
		stageInView();
	}
}
/** what the map shows, on its Filters button: the day's colour and name, or "All days", then the kind when one is picked */
const mapFiltDay = () => mapDay !== 'all' && dayById[mapDay];
const mapFiltLabel = (d = mapFiltDay()) => {
	const cat = mapCat !== 'all' && MAP_CATS.find(([k]) => k === mapCat);
	// the day as every day row writes it (Time.compactDate, as dateTag: "3/16 周一", "Mon 16 Mar")
	// with a kind picked, the day and the kind ("Day 3 · Food"): the date as well ran past a phone's width (audit batch 12)
	return `${d ? `Day ${d.n}${cat ? '' : ` · ${Time.compactDate(d.date, lang, d.dow)}`}` : Z('全部天', 'All days')}${cat ? ` · ${L(cat[1])}` : ''}`;
};
function mapFiltSync() {
	const b = $('[data-mapfilters]');
	const l = $('#mapfilt-l');
	const d = mapFiltDay();
	if (l) l.textContent = mapFiltLabel(d);
	if (!b) return;
	b.classList.toggle('dayf', !!d);
	b.dataset.on = d || mapCat !== 'all' ? '1' : '0';
	b.style.cssText = d ? colorVars(d.c) : '';
}
// the sheet's head follows a finger up and down; let go and it settles on the nearest height, the flick carried over
document.addEventListener('pointerdown', (e) => {
	const head = e.target.closest && e.target.closest('#mappane .pane-head');
	if (!head || e.button > 0 || paneDrag || e.target.closest('button, a') || paneSide()) return;
	const pane = $('#mappane');
	e.preventDefault(); // no text selection or page drag starts from the sheet's head
	paneAnim++;
	paneDrag = { id: e.pointerId, y0: e.clientY, h0: pane.offsetHeight, h: pane.offsetHeight, pts: [{ y: e.clientY, t: performance.now() }] };
	pane.classList.add('is-drag');
	try {
		head.setPointerCapture(e.pointerId);
	} catch {
		/* the pointer is already gone */
	}
});
document.addEventListener(
	'pointermove',
	(e) => {
		if (!paneDrag || e.pointerId !== paneDrag.id) return;
		const s = paneStops();
		const raw = paneDrag.h0 - (e.clientY - paneDrag.y0);
		// past the ends it gives a little, like a rubber band
		const h = raw > s.full ? Math.min(s.full + 8, s.full + (raw - s.full) * 0.25) : raw < s.peek ? s.peek - (s.peek - raw) * 0.25 : raw;
		paneDrag.h = h;
		paneH = h;
		paneHeight(h);
		const now = performance.now();
		paneDrag.pts.push({ y: e.clientY, t: now });
		while (paneDrag.pts.length > 2 && now - paneDrag.pts[0].t > 100) paneDrag.pts.shift();
	},
	{ passive: true },
);
const paneLetGo = (e) => {
	if (!paneDrag || e.pointerId !== paneDrag.id) return;
	const g = paneDrag;
	paneDrag = null;
	const pane = $('#mappane');
	if (pane) pane.classList.remove('is-drag');
	const a = g.pts[0];
	const b = g.pts[g.pts.length - 1];
	const v = b.t > a.t ? -((b.y - a.y) / (b.t - a.t)) * 1000 : 0; // px/s, upward (taller) positive
	const aim = g.h + ((v / 1000) * 0.99) / (1 - 0.99); // where the flick would carry it
	const s = paneStops();
	const stop = PANE_STOPS.reduce((best, k) => (Math.abs(s[k] - aim) < Math.abs(s[best] - aim) ? k : best), 'half');
	paneTo(stop, { v });
};
document.addEventListener('pointerup', paneLetGo);
document.addEventListener('pointercancel', paneLetGo);
