/* ───────── search ───────── */
const T2S =
	'臺台車车館馆灣湾機机場场門门園园運运鐵铁買买賣卖錢钱點点雲云麵面魚鱼廳厅風风傘伞東东們们這这個个時时間间樓楼觀观燈灯佈布紀纪宮宫戲戏碼码頭头橋桥張张遊游費费預预錶表單单計计務务藥药妝妆貨货區区華华號号線线紅红藍蓝綠绿黃黄簡简體体發发開开關关見见說说話话從从來来過过還还進进後后會会對对帶带氣气溫温陽阳騎骑飲饮麼么價价劃划雙双實实驗验們们動动國国際际線线場场餐餐飯饭夜夜滬沪漁渔戶户豐丰嚴严選选內内隊队車车裡里號号衛卫億亿葉叶畫画廣广條条飛飞歲岁';
const t2s = new Map();
for (let i = 0; i < T2S.length; i += 2) t2s.set(T2S[i], T2S[i + 1]);
const norm = (s) =>
	s
		.normalize('NFKC')
		.toLowerCase()
		.replace(/[一-鿿]/g, (c) => t2s.get(c) || c);
const searchState = { q: '', hits: [], idx: -1 };
// a stop's name and its must-do note are their own hits: they sit in the stop's one-line summary, not in a paragraph;
// a place's name and its line in a row or a chip, a checklist item's words and a budget line's name likewise
const CAND =
	'h2,h3,p,li,dt,dd,th,td,figcaption,.tag,.chip,.method-name,.bar-lab,.route,.wr-name,.wr-order,.stop-name,.stop-do,.eat-chip,.fr-name,.fr-dish,.idea-n,.idea-m,.check-text,.bd-rn';
// controls inside a find: their words are actions (Map, Directions, Show driver, a near-me pill, a link's label), not
// what the thing says (step 4 re-audit H1: "driver" listed every stop). A place's own chip (.pinbtn, .eat-chip) is content
const S_CTRL = 'button:not(.pinbtn, .eat-chip, .tag, .chip), .ibtn, .near-pill, .mlink';
const textOf = (el) => {
	if (el.matches('figcaption')) return el.firstChild ? el.firstChild.textContent : '';
	if (!el.querySelector(S_CTRL)) return el.textContent;
	let s = '';
	const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	for (let n = w.nextNode(); n; n = w.nextNode()) {
		const c = n.parentElement.closest(S_CTRL);
		if (!c || c === el || !el.contains(c)) s += n.data;
	}
	return s;
};
const hay = (el) => norm(textOf(el) + ' ' + (el.dataset.alt || ''));
// shown, or would be once its view is on screen, its sheet open or its list unfolded: nothing on the way up to there hides it
const shown = (el) => {
	if (el.getClientRects().length) return true;
	for (let a = el; a && a.id !== 'app'; a = a.parentElement) {
		if (a.matches('#app > [data-sec], dialog.bsheet, details:not([open]) > :not(summary)')) return true;
		if (a.hidden || getComputedStyle(a).display === 'none') return false;
	}
	return false;
};
/* One result a thing (Kenneth, step 4 batch 9): a find belongs to what it's about — a stop, a place's row or chip, a
   checklist item, a way to the airport, a budget line, a pin, the hotel — else the sheet or the fold it sits in, else
   its view. A stop's own sheet ("Nearby & more") is the stop's. A place listed in several spots (a day's food, a stop's
   chips, the map's list) is one thing, by its name */
const S_ROW = 'li.stop[id], li.skip-row[id], .food-row, .eat-chip, li.wish-row, li.idea, li.ck, .method, .bd-row, .pinbtn, .hotel-card';
const S_PLACE = '.food-row, .eat-chip, li.wish-row, li.idea, .pinbtn';
const S_NAME = '.stop-name, .skip-line, .fr-name, .wr-name, .idea-n, .check-text, .method-name, .bd-rn, .hc-name, .bsheet-h, .fold-h';
// words that aren't the name: a flag, a count, a sheet's subtitle, words for screen readers only
const S_NOT = `.flag-slot, .flag, .sr-only, .must-b, .mine-tag, .split-who, .eat-r, .fold-n, .part-pick, small, .chev, ${S_CTRL}`;
function searchTarget(el) {
	for (let a = el; a && a.id !== 'app'; a = a.parentElement) {
		if (a.matches(S_ROW)) return a;
		if (a.matches('dialog.ssheet')) continue; // a stop's own sheet: the stop
		if (a.matches('dialog.bsheet, details.fold, #app > [data-sec]')) return a;
	}
	return el;
}
/** an element's words as one line: a space where a block or a small subtitle ends and the next begins (a sheet's
 *  heading and its date read "…hotel Day 3", not "…hotelDay 3"), none inside a sentence's bold */
function searchWords(el, skip = `.sr-only, ${S_CTRL}`) {
	let s = '';
	let box = null;
	const boxOf = (n) => {
		for (let a = n.parentElement; a && a !== el; a = a.parentElement) {
			const cs = getComputedStyle(a);
			// a block, a subtitle, or a word set apart by a margin (a cost after an option's name)
			if (a.matches('small, br') || cs.display !== 'inline' || parseFloat(cs.marginLeft) > 0) return a;
		}
		return el;
	};
	const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	for (let n = w.nextNode(); n; n = w.nextNode()) {
		const c = skip && n.parentElement.closest(skip);
		if (c && c !== el && el.contains(c)) continue;
		const bx = boxOf(n);
		if (box && bx !== box && s && !/\s$/.test(s) && !/^\s/.test(n.data)) s += ' ';
		s += n.data;
		box = bx;
	}
	return s.replace(/\s+/g, ' ').trim();
}
function searchName(t) {
	const sec = t.matches('#app > [data-sec]') && t.id;
	if (sec) {
		// a day: its title (found in its title, it needs no sentence); another view: its name
		const d = dayById[sec];
		const v = NAV.find((n) => n.id === sec);
		return d ? { el: t.querySelector('.l-title'), text: L(d.title) } : { el: null, text: v ? L(v.label) : '' };
	}
	const el = t.matches('.pinbtn, .eat-chip') ? t : t.querySelector(S_NAME);
	return { el, text: el ? searchWords(el, S_NOT) : '' };
}
/** where a thing is: its day's number and short name, else its view and the sheet or fold it sits in */
function searchWhere(t) {
	const sec = t.closest('#app > [data-sec]');
	const d = sec && dayById[sec.id];
	// a day found as itself: its number and short name, unless the name shown is that short name (step 4 re-audit L2)
	if (d) return { d, text: t === sec && norm(dayShort(d)) === norm(L(d.title)) ? `Day ${d.n}` : `Day ${d.n} · ${dayShort(d)}` };
	if (t === sec) return { text: '' };
	const v = sec && NAV.find((n) => n.id === sec.id);
	const box = t.parentElement && t.parentElement.closest('dialog.bsheet, details.fold');
	const bt = box && sec && sec.contains(box) ? searchName(box).text : '';
	return { text: [v ? L(v.label) : '', bt].filter(Boolean).join(' · ') };
}
// a CJK character takes about two Latin letters' width: the snippet's budget counts so
const sWide = (c) => /[⺀-鿿가-힯＀-￯]/.test(c);
const sUnits = (s) => [...s].reduce((n, c) => n + (sWide(c) ? 2 : 1), 0);
/** the sentence the words were found in, about 60 letters around them, "…" where it's cut, the find marked */
function searchSnippet(line, at, len) {
	let a = 0;
	let b = line.length;
	for (const m of line.matchAll(/[。！？!?；;]|\.\s|\s·\s/g)) {
		if (m.index + m[0].length <= at) a = m.index + m[0].length;
		else if (m.index >= at + len) {
			b = m.index + (/[。！？!?]|\./.test(m[0][0]) ? 1 : 0);
			break;
		}
	}
	while (a < at && line[a] === ' ') a++;
	// up to ~18 letters before the find, the rest of ~60 after it; a Latin cut moves to the next space
	let s = at;
	for (let u = 0; s > a && u + (sWide(line[s - 1]) ? 2 : 1) <= 18; s--) u += sWide(line[s - 1]) ? 2 : 1;
	if (s > a && !sWide(line[s])) {
		const sp = line.indexOf(' ', s);
		if (sp > -1 && sp < at) s = sp + 1;
	}
	let e = at + len;
	for (let u = sUnits(line.slice(s, e)); e < b && u + (sWide(line[e]) ? 2 : 1) <= 60; e++) u += sWide(line[e]) ? 2 : 1;
	if (e < b && !sWide(line[e - 1])) {
		const sp = line.lastIndexOf(' ', e);
		if (sp > at + len) e = sp;
	}
	return `${s > a ? '…' : ''}${esc(line.slice(s, at))}<mark>${esc(line.slice(at, at + len))}</mark>${esc(line.slice(at + len, e).trimEnd())}${e < b ? '…' : ''}`;
}
/** a find's words with the query marked, when they hold it */
function searchMark(text, q) {
	const at = norm(text).indexOf(q);
	return at < 0 ? esc(text) : `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, at + q.length))}</mark>${esc(text.slice(at + q.length))}`;
}
// a note says the most; a label (a fare's name, a bar's) next; a heading, a route or a title least (Kenneth: a note
// beats the route title)
const sScore = (el) =>
	el.matches('h2,h3,.route,.l-title,.rl-p,.bsheet-h,.wr-name,.fold-h *')
		? 1
		: el.matches('dt,th,.tag,.chip,.bar-lab,.method-name,figcaption')
			? 2
			: 3;
function runSearch(raw) {
	searchState.q = raw;
	const x = $('#searchClear');
	if (x) x.hidden = !raw; // the field's ✕: only while there's something to clear
	const q = norm(raw.trim());
	const res = $('#results');
	const inner = $('#results-inner');
	const count = $('#search-count');
	if (CSS.highlights) {
		CSS.highlights.delete('tp-hit');
		CSS.highlights.delete('tp-hit-now');
	}
	if (!q) {
		searchState.hits = [];
		count.textContent = '';
		res.dataset.state = 'closed';
		inner.innerHTML = '';
		return;
	}
	lazyAll(); // closed lists are built on first open; search needs their text
	const els = $$(CAND, $('#app')).filter(
		// not the day's route list or the list of days: their places and names are the days' own, found as themselves
		(el) => !el.closest('.credits, .rl-p, ol.week, .eat-more') && hay(el).includes(q) && !$$(CAND, el).some((c) => hay(c).includes(q)) && shown(el),
	);
	const todayId = (DAYS.find((d) => d.date === tpNow().date) || {}).id;
	const rank = (k) =>
		k === todayId
			? -1
			: dayById[k]
				? DAYS.indexOf(dayById[k])
				: 100 +
					Math.max(
						0,
						NAV.findIndex((n) => n.id === k),
					);
	// the finds by the thing they're about, in page order; a thing found on today's day first, then by day, then by view
	const things = new Map();
	const keyOf = new WeakMap();
	let seq = 0;
	const targets = els.map(searchTarget);
	// a place the page has as a stop or the hotel card is that result: the map list's chip for it folds into it, as "+N
	// more" (step 4 re-audit M2: Sample Inn and Beitou were found twice). The hotel card first, then the first stop there
	const home = new Map();
	targets.forEach((t) => {
		const pl = t.dataset.place;
		if (pl && !home.has(pl)) home.set(pl, t.id ? `#${t.id}` : `pl:${pl}`);
	});
	els.forEach((el, i) => {
		const t = targets[i];
		let k = keyOf.get(t);
		if (!k) {
			const pick = t.matches('.pinbtn[data-pick]') && t.dataset.pick;
			k = pick && home.has(pick) ? home.get(pick) : t.matches(S_PLACE) ? `p:${norm(searchName(t).text)}` : t.id ? `#${t.id}` : `t${++seq}`;
			keyOf.set(t, k);
		}
		const sec = t.closest('#app > [data-sec]');
		const r = rank(sec ? sec.id : '_');
		const g = things.get(k);
		if (!g) things.set(k, { t, r, i, finds: [el] });
		else {
			g.finds.push(el);
			if (r < g.r) Object.assign(g, { t, r }); // a place listed on several days: where it's found first
		}
	});
	const ordered = [...things.values()].sort((a, b) => a.r - b.r || a.i - b.i);
	const rows = ordered.map((g) => {
		const name = searchName(g.t);
		const nameN = norm(name.text);
		// a find that is the thing's name (its row's name, its sheet's heading) needs no sentence under it
		const alt = name.el && name.el.dataset.alt ? norm(name.el.dataset.alt) : '';
		const nameHas = (!!nameN && nameN.includes(q)) || alt.includes(q);
		const isName = (el) => {
			if (name.el && (el === name.el || name.el.contains(el))) return true;
			// a row holding the name is found by it only when the name holds the words (step 4 re-audit H1)
			if (name.el && el.contains(name.el) && nameHas) return true;
			if (!el.matches('.bsheet-h, summary, summary *')) return false;
			const line = norm(searchWords(el));
			return !!nameN && line.startsWith(nameN) && line.indexOf(q) < nameN.length;
		};
		const seen = new Set();
		let best = null;
		let named = false;
		g.finds.forEach((el) => {
			if (isName(el)) {
				named = true;
				seen.add('#name');
				return;
			}
			const line = searchWords(el);
			const k = norm(line);
			if (seen.has(k)) return;
			seen.add(k);
			const sc = sScore(el) + (g.t.contains(el) ? 0 : -0.5);
			if (!best || sc > best.sc) best = { el, line, sc };
		});
		// the name holds the words in the other language only (a place found by its Chinese name in English): the other
		// name is the sentence that shows why
		const altHit = named && !nameN.includes(q) && name.el && name.el.dataset.alt && norm(name.el.dataset.alt).includes(q) ? name.el.dataset.alt : '';
		let snip = '';
		if (!named && best) {
			const at = norm(best.line).indexOf(q);
			snip = at > -1 ? searchSnippet(best.line, at, q.length) : '';
			const alt = best.el.dataset.alt || '';
			if (!snip && norm(alt).includes(q)) snip = searchSnippet(alt, norm(alt).indexOf(q), q.length);
		} else if (altHit) snip = searchSnippet(altHit, norm(altHit).indexOf(q), q.length);
		const jump = named ? g.finds.find(isName) : best ? best.el : g.finds[0];
		return { g, name, where: searchWhere(g.t), snip, more: seen.size - 1, jump };
	});
	searchState.hits = rows.map((r) => r.jump);
	searchState.idx = -1;
	const ranges = [];
	if (window.Highlight && CSS.highlights) {
		els.forEach((el) => {
			const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
			for (let n = w.nextNode(); n; n = w.nextNode()) {
				const t = norm(n.data);
				let i = t.indexOf(q);
				while (i > -1) {
					const r = new Range();
					r.setStart(n, i);
					r.setEnd(n, Math.min(i + q.length, n.data.length));
					ranges.push(r);
					i = t.indexOf(q, i + q.length);
				}
			}
		});
		CSS.highlights.set('tp-hit', new Highlight(...ranges));
	}
	count.textContent = `${rows.length}`;
	// a result: the thing's name · where it is, then the sentence the words were found in (none when they're its name),
	// and how many more places in it hold them. Two lines at most, the whole row one tap
	inner.innerHTML = rows.length
		? rows
				.slice(0, 80)
				.map(({ name, where, snip, more }, i) => {
					const d = where.d;
					const nm = name.text || Z('这里', 'Here');
					const l2 =
						snip || more
							? `<span class="result-l2">${snip ? `<span class="result-text">${snip}</span>` : ''}${more ? `<span class="result-more">${Z(`+${more} 处`, `+${more} more`)}</span>` : ''}</span>`
							: '';
					return `<button type="button" class="result" data-hit="${i}" style="${d ? colorVars(d.c) : ''}"><span class="result-dot${d ? ' is-day' : ''}" aria-hidden="true"></span><span class="result-l1"><b class="result-name">${searchMark(nm, q)}</b>${where.text ? `<span class="result-where">· ${esc(where.text)}</span>` : ''}</span>${l2}</button>`;
				})
				.join('') +
			(rows.length > 80
				? `<p class="results-empty">${Z(`还有 ${rows.length - 80} 个结果，请输入更精确的字。`, `${rows.length - 80} more; try a more specific word.`)}</p>`
				: '')
		: `<p class="results-empty">${Z('没有找到。试试别的字，或切换到 EN 用英文搜索。', 'Nothing found. Try another word or switch to 中 for Chinese.')}</p>`;
	res.dataset.state = 'open';
}
function jumpTo(i) {
	const el = searchState.hits[i];
	if (!el) return;
	searchState.idx = i;
	let p = el.closest('details');
	while (p) {
		p.open = true;
		p = p.parentElement && p.parentElement.closest('details');
	}
	$('#results').dataset.state = 'closed';
	// the hit's view first (20-views.js); the search keeps one history step however many hits it visits, so Back
	// returns to the view and the place the search started from
	const v = viewOf(el) || curView;
	if (!(history.state && history.state.tpSearch)) {
		viewLeave(searchState.y0 != null ? searchState.y0 : window.scrollY);
		curVid = ++vseq;
		history.pushState({ tpJump: 1, tpSearch: 1, view: v, vid: curVid }, '');
		syncBackPill();
	} else history.replaceState(Object.assign({}, history.state, { view: v }), '');
	const moved = v !== curView;
	if (moved) showView(v, 0);
	const sheet = el.closest('dialog.bsheet');
	if (sheet) partOpen(sheet, el);
	// under the bar, like every other jump: landed mid-screen, the top of the screen still belonged to the section before
	else {
		scrollToEl(el, 'start', !moved && Math.abs(el.getBoundingClientRect().top) <= innerHeight * 3 && !noMotion());
		flash(el);
	}
	if (window.Highlight && CSS.highlights) {
		const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		const q = norm(searchState.q.trim());
		const rs = [];
		for (let n = w.nextNode(); n; n = w.nextNode()) {
			const k = norm(n.data).indexOf(q);
			if (k > -1) {
				const r = new Range();
				r.setStart(n, k);
				r.setEnd(n, Math.min(k + q.length, n.data.length));
				rs.push(r);
			}
		}
		CSS.highlights.set('tp-hit-now', new Highlight(...rs));
	}
	$('#search-count').textContent = `${i + 1}/${searchState.hits.length}`;
}
function landed(el) {
	el.classList.remove('landed');
	void el.offsetWidth;
	el.classList.add('landed');
	setTimeout(() => el.classList.remove('landed'), 2400);
}
function flash(el) {
	el.classList.remove('flash', 'fade');
	void el.offsetWidth;
	el.classList.add('flash');
	setTimeout(() => el.classList.add('fade'), 60);
	setTimeout(() => el.classList.remove('flash', 'fade'), 1300);
}
function openSearch() {
	// where the reader is before the search row and its results change the header: a jump's Back returns here (the
	// browser's scroll anchoring moves scrollY while the results show)
	searchState.y0 = window.scrollY;
	$('#bar-main').hidden = true;
	$('#search-row').hidden = false;
	$('#q').focus();
	measureBar();
	fabSync();
	if (searchState.q) runSearch(searchState.q);
}
/* while the results show, the page under them holds still, also with the keyboard up (Kenneth, 2026-11-29): an
   iPhone pans the screen under an open keyboard however the page is held (html overflow hidden, style.css), so a swipe
   outside the results, or one that would carry past their top or bottom, is stopped here. Inside them they scroll as
   ever; a pinch (two fingers) is left alone */
let resTouchY = 0;
document.addEventListener(
	'touchstart',
	(e) => {
		if (e.touches.length === 1) resTouchY = e.touches[0].clientY;
	},
	{ passive: true },
);
document.addEventListener(
	'touchmove',
	(e) => {
		const res = $('#results');
		if (!res || res.dataset.state !== 'open' || e.touches.length !== 1) return;
		if (res.contains(e.target)) {
			const dy = e.touches[0].clientY - resTouchY;
			const atTop = res.scrollTop <= 0;
			const atEnd = res.scrollTop + res.clientHeight >= res.scrollHeight - 1;
			if (!((dy > 0 && atTop) || (dy < 0 && atEnd))) return;
		}
		e.preventDefault();
	},
	{ passive: false },
);
/** the field's ✕: the words, the count, the results and every highlight go, and the field keeps the focus for a new word */
function clearSearch() {
	const q = $('#q');
	q.value = '';
	runSearch('');
	q.focus();
}
/** Done (and Escape): the row closes and the page is plain again, no highlight left on it. The words stay in the field:
 *  opening search again finds them again (openSearch), and its ✕ clears them */
function closeSearch() {
	if (CSS.highlights) {
		CSS.highlights.delete('tp-hit');
		CSS.highlights.delete('tp-hit-now');
	}
	$('#search-row').hidden = true;
	$('#bar-main').hidden = false;
	$('#results').dataset.state = 'closed';
	measureBar();
	fabSync();
	$('#searchBtn').focus();
}
