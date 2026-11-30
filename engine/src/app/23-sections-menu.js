/* ───────── 目录 and More: one tap to now/next, any day, any section, and the settings ─────────
   A desktop's Sections button opens the whole menu (mode 'all'). On a phone and a tablet the bottom bar's More opens the
   planning sections and the settings (mode 'more'), and Today and Days hold the rest (ADR-20261124-bottom-app-bar). */
const TOC_ICON = {
	eat: 'food',
	map: 'map',
	airport: 'plane',
	entry: 'passport',
	optional: 'flag',
	wish: 'star',
	budget: 'money',
	weather: 'umbrella',
	checklist: 'check',
	rules: 'list',
};
/* More (a phone's) and the Sections menu (a desktop's) list everything the trip has, glance first
   (ADR-20261124-bottom-app-bar, amended 2026-11-28). Near me as tiles that act (food, toilets, refill, drinks, a seat),
   each only when the trip has places of that kind; the bookings and info as Today's own tiles, the same ones in the same
   order, with tonight's hotel among them, each going where Today's goes (a view, or the very sheet Today opens); the
   rest of the plan as a grouped list (each part only when the trip has it); with group sync, what was recently removed
   or skipped; then the settings. Nothing is drawn twice: a part that's a tile isn't a row too */
const NEAR_TILES = [
	{ k: '', ic: 'food', t: ['吃的', 'Food'], a: ['找我附近吃的（用我的位置）', 'Find food near me (uses my location)'], has: () => true },
	{ k: 'wc', ic: 'wc', t: ['厕所', 'Toilets'], a: ['附近厕所（用我的位置）', 'Toilets near me (uses my location)'], has: () => true },
	{
		k: 'refill',
		ic: 'drop',
		t: ['装水', 'Refill'],
		a: ['附近装水（用我的位置）', 'Refill nearby (uses my location)'],
		has: () => REFILL.spots.length > 0,
	},
	{
		k: 'drink',
		ic: 'boba',
		t: ['饮料', 'Drinks'],
		a: ['附近饮料（用我的位置）', 'Drinks near me (uses my location)'],
		has: () => DRINKS.some((x) => !isRest(x)),
	},
	{
		k: 'rest',
		ic: 'coffee',
		t: ['歇脚', 'Sit down'],
		a: ['附近坐下歇脚（用我的位置）', 'A seat near me (uses my location)'],
		has: () => DRINKS.some(isRest),
	},
];
/** the near-me kinds as tiles, each opening near me on its kind (More's sheet, the Food & drinks view) */
function nearTilesHTML(id) {
	const ts = NEAR_TILES.filter((x) => x.has());
	return `<p class="gl-h toc-near-h" id="${id}">${icon('pin')}${Z('附近 · 用我的位置', 'Near me · uses my location')}</p><div class="parts tiles toc-near-row${ts.length === 5 ? ' five' : ''}" role="group" aria-labelledby="${id}">${ts
		.map(
			(x) =>
				`<button type="button" class="part tile near-t near-${x.k || 'food'}" data-near${x.k ? `="${x.k}"` : ''} aria-label="${esc(L(x.a))}"><span class="tile-ic" aria-hidden="true">${icon(x.ic)}</span><span class="tile-l" aria-hidden="true">${esc(L(x.t))}</span></button>`,
		)
		.join('')}</div>`;
}
function tocNear() {
	return nearTilesHTML('toc-near-h');
}
/** Today's tiles (topParts), each a way to where Today's goes: a view, or the sheet Today opens, by its address, so Back
 *  closes it; tonight's hotel (Today's card) joins them after Entry. The view on screen keeps its tile lit, as a row is */
function tocBookings(cur) {
	const ps = topParts().map((p) => ({ ...p, href: p.href || `#top-p-${p.key}` }));
	const hp = hotelNow();
	if (PLACES[hp]) {
		const at = ps.findIndex((p) => p.key === 'entry');
		ps.splice(at < 0 ? ps.length : at + 1, 0, {
			key: 'hotel',
			icon: 'bed',
			h: ['今晚酒店', "Tonight's hotel"],
			t: ['酒店', 'Hotel'],
			href: '#hotel-card',
		});
	}
	return `<p class="gl-h" id="toc-book-h">${Z('预订和资料', 'Bookings and info')}</p><div class="parts tiles toc-tiles" role="group" aria-labelledby="toc-book-h">${ps.map((p) => partBtn('top', p).replace('<a class="part tile go"', `<a class="part tile go"${cur(p.href.slice(1))}`)).join('')}</div>`;
}
// the parts that are tiles above: not rows again
const TOC_TILED = ['airport', 'entry', 'checklist', 'budget'];
/** the rest of the plan, each part only when the trip has it: the sections, then the parts that live inside one (shop
 *  lists in Optional, cash and cards in the Budget, the trip's facts on Today) */
function tocPlan(cur, withMap) {
	const sec = (n) => railRow(n.id, rlTile(TOC_ICON[n.id] || 'arrow'), esc(L(n.label)), [], cur(n.id));
	const rows = NAV.filter((n) => !n.day && n.id !== 'top' && (withMap || n.id !== 'map') && !TOC_TILED.includes(n.id) && navDrawn(n.id)).map(sec);
	// a shop list lives in Optional, under its heading: one list goes straight there, several open a short list of them
	const lists = SHOPLISTS_.filter((l) => l.shops.length);
	const shopsRow =
		lists.length === 1
			? railRow(lists[0].id, rlTile(lists[0].icon || 'bag'), esc(L(lists[0].h)), [esc(nItems(lists[0].shops.length, '家店', 'shop', 'shops'))])
			: lists.length
				? `<button type="button" class="rl rl-go" data-toc-shops>${rlTile('bag')}<span class="rl-t"><b>${Z('购物清单', 'Shop lists')}</b><small>${esc(lists.map((l) => L(l.h)).join(Z('、', ', ')))}</small></span>${icon('chev-r', 'rl-ch')}</button>`
				: '';
	const cash = MONEY && MONEY.cash ? railRow('budget-p-cash', rlTile('card'), esc(Z('现金和卡', 'Cash & cards')), []) : '';
	const facts = FACTS.some((f) => !f.place) ? railRow('fold-facts', rlTile('info'), esc(Z('旅行资料', 'Trip facts')), []) : '';
	// Today's other fold, the backup ideas (re-audit M8)
	const backups = BACKUPS.length ? railRow('fold-backups', rlTile('clock'), esc(Z('机动备选', 'Backups if we have time')), []) : '';
	// after Optional: the shop lists that live in it
	const at = rows.findIndex((r) => r.includes('href="#optional"'));
	rows.splice(at < 0 ? rows.length : at + 1, 0, shopsRow);
	return [...rows, cash, facts, backups].filter(Boolean).join('');
}
/** with group sync, the stops recently removed or skipped (kept on this phone): a row into the Group sync sheet, where
 *  they wait with Put back */
const tocGone = () => {
	const n = SYNC ? syncGoneCount() : 0;
	return n
		? `<div class="gl"><button type="button" class="rl rl-go" data-sync-gone-open>${rlTile('undo')}<span class="rl-t"><b>${Z('最近删掉或跳过的', 'Recently removed or skipped')}</b></span><span class="rl-v">${n}</span>${icon('chev-r', 'rl-ch')}</button></div>`
		: '';
};
/** the trip's shop lists, a row each, for More's Shop lists row (several lists) */
function tocShopsSheet() {
	const lists = SHOPLISTS_.filter((l) => l.shops.length);
	openSheet(
		`<h3 class="spots-h">${icon('bag')}${Z('购物清单', 'Shop lists')}</h3><div class="gl">${lists.map((l) => railRow(l.id, rlTile(l.icon || 'bag'), esc(L(l.h)), [esc(nItems(l.shops.length, '家店', 'shop', 'shops'))])).join('')}</div>`,
	);
}
function renderToc(mode = 'all') {
	const box = $('#toc-in');
	if (!box) return;
	box.parentElement.dataset.mode = mode;
	const close = `<button type="button" class="icon-btn" data-close aria-label="${Z('关闭', 'Close')}">${icon('x')}</button>`;
	// the part of the trip on screen keeps its row lit, as the rail does
	const cur = (id) => (id === active ? ' aria-current="page"' : '');
	const plan = (withMap) =>
		`<p class="gl-h" id="toc-plan-h">${Z('行程资料', 'Trip info')}</p><div class="gl" role="group" aria-labelledby="toc-plan-h">${tocPlan(cur, withMap)}</div>`;
	if (mode === 'more') {
		// the map has its own place in the bar; Today and Days theirs
		box.innerHTML = `<div class="toc-head"><h2 id="toc-h">${Z('更多', 'More')}</h2>${close}</div>
      ${tocNear()}
      ${tocBookings(cur)}
      ${plan(false)}
      ${tocGone()}
      ${tocSettings()}`;
		return;
	}
	const now = tpNow();
	const today = DAYS.find((d) => d.date === now.date);
	let lead;
	if (today) {
		const nn = nowNext(today, now.mins);
		// Now and Next lead with the day's knots, as on its string: filled for the current stop, a ring for the next
		const row = (k, x, kind) =>
			x
				? `<a class="toc-now ${kind}" href="#${today.id}-s${x.i}" style="${colorVars(today.c)}"><span class="toc-k">${k}</span><span>${esc(L(x.it.t || ''))} · ${esc(L(x.it.what).replace(/\*\*/g, ''))}</span></a>`
				: '';
		lead =
			row(Z('现在', 'Now'), nn.cur, 'is-now') + row(Z('下一站', 'Next'), nn.next, 'is-next') ||
			`<a class="toc-now is-today" href="#${today.id}" style="${colorVars(today.c)}"><span class="toc-k">${Z('今天', 'Today')}</span><span>Day ${today.n} · ${esc(L(today.title))}</span></a>`;
	} else {
		const left = dnum(TRIP.start) - dnum(now.date);
		lead = `<a class="toc-now" href="#top"><span class="toc-k">${left > 0 ? Z(`${left} 天`, `${left} d`) : Z('结束', 'Done')}</span><span>${left > 0 ? Z('还没出发 · 出发前要做的事在「今天」', 'Before the trip · to-dos are in Today') : Z('旅程已结束 · 回到「今天」', 'Trip over · back to Today')}</span></a>`;
	}
	// the rail's order, Today and each day, then the same parts as More (the map among the rows: a desktop has no bar)
	const days = DAYS.map((d) => dayRow(d, now.date, 'data-toc-day', `${dateTag(d.date, d.dow, false)} · Day ${d.n}`, cur(d.id))).join('');
	box.innerHTML = `<div class="toc-head"><h2 id="toc-h">${Z('目录', 'Sections')}</h2>${close}</div>
      ${lead}
      ${tocNear()}
      <div class="gl">${railRow('top', rlTile('today'), esc(Z('今天', 'Today')), [esc(topSub(now.date))], cur('top'))}</div>
      <p class="gl-h" id="toc-days-h">${Z('每天行程', 'Each day')}</p><div class="gl" role="group" aria-labelledby="toc-days-h">${days}</div>
      ${tocBookings(cur)}
      ${plan(true)}
      ${tocGone()}
      ${tocSettings()}`;
}
/* the settings, the same rows in the desktop's menu and the phone's More: the choices and Group sync, then amounts and
   rate, then the page's own actions (location while it's off, install, and the reset last, since it takes away): where
   a repeated hint lives once it's put away. A card only when it has a row */
const tocSettings = () => {
	const acts = `${geoRow()}${homeRow()}${resetRow()}`;
	return `<p class="gl-h" id="toc-set-h">${Z('设置', 'Settings')}</p><div class="gl toc-set" role="group" aria-labelledby="toc-set-h">${themeRow()}${skyRow()}${mapsRow()}${myMapsRow()}${syncRow()}</div>
      ${curRow()}${acts ? `<div class="gl toc-acts">${acts}</div>` : ''}`;
};
/* Days (the bottom bar; ADR-20261128-progressive-disclosure): every day as one line (its mark, short date, Day number
   and title, a chevron that turns), and one of them open. The open one is the day on screen, else today; before the trip
   the first day, after it none. An open day lists its stops, one line each, each a way to that stop, and a row that opens
   the whole day. A tap on another day opens it in place. A list that scrolls down, never sideways */
function renderDays() {
	const box = $('#days-in');
	if (!box) return;
	const now = tpNow();
	const td = DAYS.find((d) => d.date === now.date);
	const openId = dayById[curView] ? curView : td ? td.id : dnum(now.date) < dnum(TRIP.start) ? DAYS[0].id : '';
	const rows = DAYS.map((d) => dayFold(d, now.date, d.id === openId)).join('');
	box.innerHTML = `<div class="toc-head"><h2 id="days-h">${Z('日程', 'Days')}</h2><button type="button" class="icon-btn" data-close aria-label="${Z('关闭', 'Close')}">${icon('x')}</button></div>
      <div class="gl days-list">${rows}</div>`;
	const cur = $(`[data-day="${curView}"]`, box);
	if (cur) cur.setAttribute('aria-current', 'page');
}
/** a day in the Days list: a fold whose summary is the day's row, and inside it the day's stops and a way into the day */
function dayFold(d, today, open) {
	const stops = d.schedule
		.map((it, i) => {
			// a notice on the place that day (06-notices.js): its strip right under the stop, once a place, which opens the
			// whole notice in a sheet, so it reads from here without opening the day (a button can't sit inside the row's link)
			const s = stopNtc(d, i);
			const nt = s && s.own ? s : null;
			return `<a class="dd-stop${it.fixed ? ' is-fixed' : ''}${it._skip ? ' is-skipped' : ''}" href="#${d.id}-s${i}"><span class="dd-t">${esc(it.step ? String(it.step) : tStart(L(it.t || '')))}</span><span class="dd-k" aria-hidden="true">${it._skip ? icon('skip') : it.fixed ? '<i class="dd-seal"></i>' : icon(stopIcon(d, it))}</span><span class="dd-n">${escText(stopName(it))}${it._skip ? `<span class="skip-tag"> ${Z('已跳过', 'Skipped')}</span>` : ''}</span></a>${nt ? ntcTap(d, i, nt, 'dd-ntc') : ''}`;
		})
		.join('');
	return `<details class="dd" data-dd="${d.id}" style="${colorVars(d.c)}"${open ? ' open' : ''}><summary class="rl dd-h" data-day="${d.id}">${dayMark(d)}<span class="rl-t"><b>${dateTag(d.date, d.dow, false)} · Day ${d.n}${daySeal(d)}${today === d.date ? ` <span class="flag">${Z('今天', 'Today')}</span>` : ''}</b><small>${esc(dayShort(d))}</small></span>${dayWx(
		d,
	)}${icon('chev', 'rl-ch dd-ch')}</summary><div class="dd-body">${stops}<a class="rl dd-go" href="#${d.id}">${icon('arrow')}<span>${Z(`打开 Day ${d.n}`, `Open Day ${d.n}`)}</span>${icon('chev-r', 'rl-ch')}</a></div></details>`;
}
// on phones the header has no room for a labelled theme switch, so it lives here with its name (style.css hides it where
// the header has one)
const themeRow = () =>
	pickRow(
		'toc-theme',
		'data-theme-cycle',
		themePref === 'light' ? 'sun' : themePref === 'dark' ? 'moon' : 'auto',
		Z('主题', 'Theme'),
		themeName(themePref),
	);
// the sky's Pause (WCAG 2.2.2): below 1024 px it lives here, two taps from any view through the bar's More, which no
// view hides; a desktop keeps it in the header. Not drawn without a sky, and gone under reduced motion, where nothing
// moves (style.css). Pressed means paused, as the header's (24-sky.js skyBtnSync keeps both in step)
const skyRow = () =>
	skyOn()
		? actRow(
				'toc-sky',
				`data-sky-toggle aria-pressed="${skyPaused()}"`,
				skyPaused() ? 'play' : 'pause',
				skyPaused() ? Z('继续下雪', 'Let it snow') : Z('暂停下雪', 'Pause the snow'),
			)
		: '';
// which app the Map and Directions links open: Google Maps or Apple Maps, kept on this phone
const mapsRow = () => pickRow('toc-maps', 'data-maps-cycle', 'pin', Z('打开地图用', 'Open maps in'), mapsName(mapsApp));
// every pin in the phone's Google Maps app, through My Maps: once, a minute's steps, so it sits with the settings
const myMapsRow = () =>
	window.KML_B64
		? `<button type="button" class="rl rl-go toc-mymaps" data-mymaps>${rlTile('map')}<span class="rl-t"><b>${Z('全部地点放进 Google 地图 App', 'All pins in the Google Maps app')}</b><small>${Z('用 My Maps，一次，约1分钟', 'with My Maps, once, about a minute')}</small></span>${icon('chev-r', 'rl-ch')}</button>`
		: '';
// which currency the figures lead with (the header's currency button makes the same choice) and the rate (the budget's
// field is the same value): both kept on this phone, never synced. Only for a trip with a home currency of its own
const curRow = () => {
	if (!CUR_SWITCH) return '';
	const opt = (k, label, sub) => {
		const on = (k === 'home') === homeFirst;
		return `<button type="button" data-amounts="${k}" aria-pressed="${on}">${on ? icon('check') : ''}<b>${esc(label)}</b><span>${sub}</span></button>`;
	};
	// a card of its own in the settings: a choice and a field, so it holds its controls in place of rows
	return `<div class="toc-cur">
        <p class="gl-h" id="toc-cur-h">${Z('金额和汇率', 'Amounts and rate')}</p>
        <div class="gl toc-cur-in" role="group" aria-labelledby="toc-cur-h">
          <div class="seg toc-cur-seg" role="group" aria-label="${Z('金额显示用', 'Show amounts in')}">${opt('trip', CUR.sym, Z('当地货币', 'local'))}${opt('home', CUR.home, Z('本国货币', 'home'))}</div>
          <div class="fx toc-rate"><label for="toc-rate">${Z('汇率', 'Rate')}: 1 ${esc(CUR.home)} =</label><input id="toc-rate" data-rate type="number" inputmode="decimal" step="any" min="0" value="${rate}"><span>${esc(CUR.sym)}</span></div>
          <p class="xsmall muted">${Z(`行程的汇率：1 ${esc(CUR.home)} = ${esc(CUR.sym)}${CUR.rate}`, `The trip's rate: 1 ${esc(CUR.home)} = ${esc(CUR.sym)}${CUR.rate}`)}${CUR.rateNote ? ` · ${esc(L(CUR.rateNote))}` : ''}</p>
          <button type="button" class="mlink toc-rate-reset" data-rate-reset${store.get('rate') == null ? ' hidden' : ''}>${icon('sync')}${Z('改回行程的汇率', "Use the trip's rate")}</button>
        </div>
      </div>`;
};
/* the Sections button is a desktop's (ADR-20261124-bottom-app-bar; below 1024 px the bottom bar's Days and More take
   its place, style.css). It's always there, but steps aside over the map, while search is open, and wherever it would
   cover a day's Next button. The Back pill, there only for a moment after a jump, stays: each view's foot leaves room
   under the pager for both, so at the end of a day nothing covers it. A sheet (a modal dialog) covers both anyway */
const overlapsFab = (r, f) => !!r && r.top < f.bottom + 10 && r.bottom > f.top - 10 && r.right > f.left - 10 && r.left < f.right + 10;
const fabSync = () => {
	const fab = $('#tocBtn');
	if (!fab) return;
	const view = curView && document.getElementById(curView);
	const box = (sel) => {
		const e = view && view.querySelector(sel);
		return e && e.getClientRects().length ? e.getBoundingClientRect() : null;
	};
	// where the button sits at rest (it drops 14 px while hidden): bottom right, 52 px, above the home bar
	const f = fab.getBoundingClientRect();
	const rest = {
		top: f.top - (fab.dataset.show === '0' ? 14 : 0),
		bottom: f.bottom - (fab.dataset.show === '0' ? 14 : 0),
		left: f.left,
		right: f.right,
	};
	const mw = box('.map-wrap');
	const overMap = mapFullOn || (!!mw && mw.top < innerHeight - 16 && mw.bottom > innerHeight - 76);
	const pg = box('.pager .next');
	const on = !overMap && !overlapsFab(pg, rest) && $('#search-row').hidden;
	fab.dataset.show = on ? '1' : '0';
	fab.tabIndex = on ? 0 : -1;
	fab.setAttribute('aria-hidden', on ? 'false' : 'true');
};
addEventListener('resize', () => requestAnimationFrame(fabSync));
let fabRaf = 0;
addEventListener(
	'scroll',
	() => {
		cancelAnimationFrame(fabRaf);
		fabRaf = requestAnimationFrame(fabSync);
	},
	{ passive: true },
);
document.addEventListener('click', (e) => {
	if (e.target instanceof HTMLDialogElement && e.target.open) closeDialog(e.target);
});
