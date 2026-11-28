/* ───────── Back button ─────────
     Sheets, dialogs and the full-screen map each take one history step, so the phone's Back gesture closes them
     instead of leaving the page. A jump to another section takes one too: Back (or the 返回 button, for chat-app
     browsers that hide Back) returns to where you were.
     Closing one steps back through history, and after a jump the browser's own scroll restoration for that step put the
     reader back at the jumped-to heading. So an overlay remembers where the reader was, and that place comes back once
     the step back has settled (keepPlace), whichever way it closed. */
const overlays = [];
let backPending = 0;
let dropN = 0;
let dropY = null;
const afterBack = [];
function keepPlace(y) {
	if (y == null) return;
	pinN++; // ends any landing hold from the jump before
	window.scrollTo({ top: y, behavior: 'instant' });
}
function openOverlay(close) {
	const o = { close, y: window.scrollY };
	overlays.push(o);
	// keepPlace restores this step: the browser must not. On a slow phone its own restore came ~0.8 s after ours and won,
	// with an offset it saved mid-scroll. The mode is kept per history step, and the new step takes it from this one.
	history.scrollRestoration = 'manual';
	history.pushState({ tpOverlay: 1 }, '');
	syncBackPill();
	return o;
}
function dropOverlay(o) {
	// it closed by itself (✕, Esc, tap outside): remove its history step; several in one go become one step back
	const i = overlays.indexOf(o);
	if (i < 0) return;
	overlays.splice(i, 1);
	if (!dropN) dropY = o.y; // several closing at once: the first one's place
	if (!dropN++)
		queueMicrotask(() => {
			const n = dropN;
			dropN = 0;
			backPending++;
			history.go(-n);
		});
}
function whenSettled(fn) {
	if (backPending || dropN) afterBack.push(fn);
	else fn();
}
window.addEventListener('popstate', () => {
	if (backPending) {
		backPending--;
		if (!backPending) {
			const q = afterBack.splice(0);
			const y = dropY;
			dropY = null;
			setTimeout(() => {
				keepPlace(y);
				q.forEach((f) => f());
				syncBackPill();
			}, 30);
		}
		return;
	}
	const o = overlays.pop();
	if (o) {
		o.close();
		syncBackPill();
		setTimeout(() => keepPlace(o.y), 30);
		return;
	}
	viewPop(); // back to the view and the place you were (20-views.js), no long scroll
});
function syncBackPill() {
	const b = $('#backPill');
	if (b) b.dataset.show = history.state && history.state.tpJump && !overlays.length ? '1' : '0';
}
function openDialog(d, shown) {
	if (!d || d.open) return;
	whenSettled(() => {
		if (d.open) return;
		d.showModal();
		onceSeen(d);
		if (shown) requestAnimationFrame(shown); // what needs the sheet's own size (a tab scrolled into sight)
		const o = openOverlay(() => {
			if (d.open) d.close();
		});
		d._ov = o;
		// Esc: the close event comes later, that's fine; a step inside the dialog (the add sheet's preview) goes with it
		d.addEventListener(
			'close',
			() => {
				dropSubs(d);
				dropOverlay(o);
			},
			{ once: true },
		);
	});
}
// the history steps a dialog took for views inside it (d._subs): they leave with the dialog, in the same step back
const dropSubs = (d) => (d._subs || []).splice(0).forEach(dropOverlay);
// our own closes drop the history step right away: the close event is async, and a jump right after must come after it
function closeDialog(d) {
	if (!d) return;
	if (d.open) d.close();
	dropSubs(d);
	if (d._ov) {
		dropOverlay(d._ov);
		d._ov = null;
	}
}
// a jump to another part of the page: remember where we were, so Back comes back here
// a smooth scroll across sections that are not drawn yet (content-visibility) can stop short of the target:
// when it ends, snap to the target unless the person has started scrolling themselves
// after an instant jump, sections above the target still draw at their real height (content-visibility). Chromium's
// scroll anchoring keeps the target in place; WebKit says it supports overflow-anchor but doesn't hold it, so a tab jump
// landed hundreds of px off. Re-land for a moment, unless the reader touches the page first or another jump / Back
// (each bumps pinN) takes over.
function holdLanding(el, block) {
	let took = false;
	const mine = () => {
		took = true;
	};
	const IN = ['touchstart', 'wheel', 'keydown', 'pointerdown'];
	IN.forEach((ev) => addEventListener(ev, mine, { passive: true }));
	const t0 = el.getBoundingClientRect().top;
	const n = pinN;
	[50, 150, 350, 700, 1200].forEach((ms, i, all) =>
		setTimeout(() => {
			if (!took && pinN === n && el.isConnected && Math.abs(el.getBoundingClientRect().top - t0) > 2)
				el.scrollIntoView({ block, behavior: 'instant' });
			if (i === all.length - 1) IN.forEach((ev) => removeEventListener(ev, mine));
		}, ms),
	);
}
function scrollToEl(el, block, smooth) {
	pinN++; // a jump we make ourselves ends any "keep my place" hold from a redraw
	if (!smooth) {
		el.scrollIntoView({ block, behavior: 'instant' });
		holdLanding(el, block);
		return;
	}
	let took = false;
	const mine = () => {
		took = true;
	};
	const IN = ['touchstart', 'wheel', 'keydown'];
	const done = () => {
		clearTimeout(tm);
		removeEventListener('scrollend', done);
		IN.forEach((ev) => removeEventListener(ev, mine));
		if (!took) el.scrollIntoView({ block, behavior: 'instant' });
	};
	IN.forEach((ev) => addEventListener(ev, mine, { passive: true }));
	addEventListener('scrollend', done);
	const tm = setTimeout(done, 1200);
	el.scrollIntoView({ block, behavior: 'smooth' });
}
const noMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function goTo(el, block = 'start', after, instant) {
	// a whole view (the bottom bar, the week list, the rail, a day's previous / next): that view, as its own step (20-views.js)
	if (el.matches('#app > [data-sec]')) {
		goView(el.id);
		return;
	}
	const y0 = window.scrollY;
	if (mapFullOn) mapFull(false);
	whenSettled(() => {
		let p = el.closest('details');
		while (p) {
			p.open = true;
			p = p.parentElement && p.parentElement.closest('details');
		}
		// a place inside a view: its view first, then the place (in its sheet, if it lives in one)
		const v = viewOf(el) || curView;
		viewLeave(y0);
		const st = { tpJump: 1, view: v, vid: ++vseq };
		history.pushState(st, '', el.id ? '#' + el.id : location.href);
		curVid = st.vid;
		const moved = v !== curView;
		if (moved) showView(v, 0);
		syncBackPill();
		const sheet = el.closest('dialog.bsheet');
		if (sheet) {
			partOpen(sheet, sheet === el ? null : el);
			return;
		}
		const far = instant || moved || Math.abs(el.getBoundingClientRect().top) > innerHeight * 3;
		scrollToEl(el, block, !far && !noMotion());
		if (after) after();
	});
}
// a place: show its card in a sheet over the page instead of jumping away from what you were reading
function sheetShow(html) {
	const d = $('#placeSheet');
	if (d && d.open) {
		dropSubs(d); // a new view in the sheet: the one before it (and its Back step) is gone
		d.querySelector('.psheet-body').innerHTML = html;
		d.scrollTop = 0;
	} else openSheet(html);
}
function openSheet(html, listId) {
	const d = $('#placeSheet');
	if (!d) return;
	dropSubs(d);
	d.innerHTML = `<div class="psheet-top"><span class="psheet-grip" aria-hidden="true"></span><button type="button" class="icon-btn" data-close aria-label="${Z('关闭', 'Close')}">${icon('x')}</button></div>
      <div class="psheet-body">${html}${listId && (document.getElementById(listId) || LAZY_ID.has(listId)) ? `<a class="mlink psheet-go" href="#${esc(listId)}" data-go>${icon('list')}${Z('在清单里看', 'Show in the list')}</a>` : ''}</div>`;
	d.querySelectorAll('.psheet-body [id]').forEach((x) => x.removeAttribute('id'));
	d.scrollTop = 0;
	openDialog(d);
}
function openPinSheet(p) {
	const box = document.createElement('div');
	showCard(p, box);
	openSheet(box.innerHTML, p.food ? foodId(p.food) : p.wish ? `wish-${p.wish.id}` : p.gwish ? `gwish-${p.gwish.id}` : '');
}

/* the phone keyboard over an open sheet: on an iPhone and on Android (Chrome 108 on, by default) the keyboard covers
   the page instead of shrinking it, so a sheet pinned to the bottom sat behind it, with the field being typed in. While it's up, the sheet sits on top of it in what's left, and that field stays in view. */
const VV = window.visualViewport;
function keyboardInset(e) {
	const root = document.documentElement;
	const kb = VV ? Math.max(0, Math.round(root.clientHeight - VV.height - VV.offsetTop)) : 0;
	// less than this is the browser's own bars sliding, not a keyboard
	const up = kb > 80 && !!document.querySelector('dialog.sheet[open]');
	root.classList.toggle('kb-up', up);
	root.style.setProperty('--kb', `${up ? kb : 0}px`);
	root.style.setProperty('--vvh', `${Math.round(VV ? VV.height : root.clientHeight)}px`);
	const f = document.activeElement;
	if (up && (!e || e.type === 'resize') && f && f.matches('input, textarea, select') && f.closest('dialog[open]'))
		f.scrollIntoView({ block: 'nearest' });
}
if (VV) {
	VV.addEventListener('resize', keyboardInset);
	VV.addEventListener('scroll', keyboardInset);
	// moving to another field while the keyboard stays up: bring that one into view too
	document.addEventListener('focusin', (e) => {
		if (document.documentElement.classList.contains('kb-up') && e.target.closest('dialog[open]')) requestAnimationFrame(() => keyboardInset());
	});
}

/* full-screen map: a fixed layer, not the Fullscreen API (iPhone Safari has none for page elements) */
let mapFullOn = false;
let mapFullFrom = null;
let mapFullO = null;
function mapFull(on, after) {
	const st = $('#mapstage');
	if (on && (backPending || dropN)) {
		whenSettled(() => mapFull(true, after));
		return;
	}
	if (!st || on === mapFullOn) {
		if (after) whenSettled(after);
		return;
	}
	mapFullOn = on;
	st.classList.toggle('is-full', on);
	document.documentElement.classList.toggle('map-full-on', on);
	if (gmap) gmap.setOptions({ gestureHandling: gmGestures() });
	if (map && map.refit) map.refit();
	zoomSync();
	if (on) {
		mapFullFrom = document.activeElement;
		mapFullO = openOverlay(() => mapFull(false));
		$('.map-exit').focus({ preventScroll: true });
		if (after) after();
		return;
	}
	if (mapFullO) {
		dropOverlay(mapFullO);
		mapFullO = null;
	} // closed by Back: already off the stack
	whenSettled(() => {
		if (after) after();
		else if (mapFullFrom && mapFullFrom.isConnected) mapFullFrom.focus({ preventScroll: true });
		mapFullFrom = null;
	});
}
/* ───────── the page's own zoom (ADR-20261128-map-trip-area) ─────────
   The page could be pinch-zoomed anywhere (html is `manipulation`: no double-tap zoom, pinch kept for reading), and
   getting back was the trap: double-tap zoom is off, an app on the home screen has no browser bar or reload, and what
   fills the screen takes a pinch for itself (the map zooms the map, a sheet's head drags the sheet). So:
   - on the home screen (standalone) the page itself doesn't pinch-zoom (style.css, html.is-app and the display-mode
     query: `pan-x pan-y`); the phone's text size still scales every word, the map keeps its own zoom, and the coupon
     viewer turns page zoom back on while it's open (zoom-ok), then puts the page back to 1× as it closes;
   - in a browser tab pinch-zoom stays, except from the map's box and the full-screen map (style.css), whose pinches are
     the map's; on an iPhone, Safari starts a page zoom from `gesturestart`, which a pinch on the map no longer reaches;
   - a page that got zoomed anyway always gets back: while the map, a sheet or the coupon viewer is on screen a "Back to
     normal size" pill stands in the zoomed view (the viewport's maximum scale set to 1 for a moment, then back), and the
     map lets go of two fingers, so a pinch out zooms the page out instead of the map */
const pageZoomed = () => !!VV && VV.scale > 1.05;
// the Google map's gestures: none while the page is zoomed (a pinch is the page's), else one finger scrolls the page
// over the map in the view and every gesture is the map's in full screen
const gmGestures = () => (pageZoomed() ? 'none' : mapFullOn ? 'greedy' : 'cooperative');
if (isStandalone()) document.documentElement.classList.add('is-app');
// the pill couldn't do it itself (a browser that keeps its zoom when the page's maximum scale drops): it says how instead
let zoomHow = false;
function zoomReset() {
	const m = document.querySelector('meta[name="viewport"]');
	if (!m) return;
	const was = m.getAttribute('content');
	m.setAttribute('content', `${was.replace(/,\s*(?:minimum|maximum)-scale=[^,]*/g, '')}, minimum-scale=1, maximum-scale=1`);
	setTimeout(() => {
		m.setAttribute('content', was);
		zoomHow = pageZoomed();
		zoomSync();
	}, 400);
}
/** the map lets go of a pinch and a drag while the page is zoomed (they zoom and move the page), and takes them back
 *  at 1× */
function mapZoomSync() {
	const z = pageZoomed();
	if (gmap) gmap.setOptions({ gestureHandling: gmGestures() });
	try {
		if (live && live.dragPan) {
			[live.touchZoomRotate, live.dragPan].forEach((h) => (z ? h.disable() : h.enable()));
			if (!z) live.touchZoomRotate.disableRotation();
		}
	} catch {
		/* the map is being rebuilt */
	}
}
function zoomSync(e) {
	const root = document.documentElement;
	const z = pageZoomed();
	if (!z) zoomHow = false;
	if (root.classList.contains('page-zoomed') !== z) {
		root.classList.toggle('page-zoomed', z);
		mapZoomSync();
	}
	// the pill: only where a zoomed page can trap the reader (the map, a sheet, the coupon viewer), standing at the top of
	// the zoomed view at its usual size, above any open sheet (a popover is in the top layer, over a modal dialog)
	const where = mapFullOn || curView === 'map' || !!document.querySelector('dialog[open]');
	let b = $('#zoomBack');
	if (!(z && where)) {
		if (b) {
			b.hidden = true;
			if (b.matches(':popover-open')) b.hidePopover();
		}
		return;
	}
	if (!b) {
		b = document.createElement('button');
		b.type = 'button';
		b.id = 'zoomBack';
		b.className = 'zoom-back';
		if ('popover' in b) b.popover = 'manual';
		document.body.append(b);
	}
	const words = zoomHow ? Z('两指捏合，缩回原来大小', 'Pinch two fingers together to zoom out') : Z('回到原来大小', 'Back to normal size');
	if (b.dataset.words !== words) {
		b.dataset.words = words;
		b.innerHTML = `${icon('minus')}<span>${words}</span>`;
	}
	b.hidden = false;
	// in the top layer, and above a sheet that opened since it was shown (a move of the view only places it again)
	const moved = e && (e.type === 'scroll' || e.type === 'resize');
	if (b.showPopover && (!moved || !b.matches(':popover-open'))) {
		if (b.matches(':popover-open')) b.hidePopover();
		b.showPopover();
	}
	b.style.transform = `translate(${Math.round(VV.offsetLeft + VV.width / 2)}px, ${Math.round(VV.offsetTop + 12)}px) scale(${1 / VV.scale}) translateX(-50%)`;
}
if (VV) {
	VV.addEventListener('resize', zoomSync);
	VV.addEventListener('scroll', zoomSync);
	// a sheet or a view that opened or closed while the page was zoomed: the pill follows
	document.addEventListener('click', () => requestAnimationFrame(zoomSync), true);
	document.addEventListener('close', () => requestAnimationFrame(zoomSync), true);
	document.addEventListener('click', (e) => {
		if (e.target.closest && e.target.closest('#zoomBack')) zoomReset();
	});
}
// an iPhone starts a page zoom from WebKit's own gesture events: one that begins on the map is the map's
document.addEventListener(
	'gesturestart',
	(e) => {
		if (!pageZoomed() && e.target.closest && e.target.closest('.map-box, .map-stage.is-full')) e.preventDefault();
	},
	{ passive: false },
);
// run fn once the live map exists; starts loading it now if it was waiting to be scrolled into view
let mapWait = [];
let liveIO = null;
function withMap(fn) {
	if (map) {
		fn();
		return;
	}
	mapWait.push(fn);
	if (liveIO) {
		liveIO.disconnect();
		liveIO = null;
		startLiveMap();
	}
}
