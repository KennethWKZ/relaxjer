// The map keeps to the trip (ADR-20261128-map-trip-area). A day picked frames that day's own stops (not the hotel, not
// the wishlist or food around them), at street zoom at most and clear of the pane; a phone far outside the trip's area
// never pulls the camera out to it: the map says how far away it is, the locate button stays put, and near me counts
// from where the plan has the group. And the page's own zoom: on the home screen the page doesn't pinch-zoom; in a tab
// it does, but never from the map; a page zoomed anyway gets a "Back to normal size" pill wherever it could trap.
// Any trip; the live map is the stand-in (tests/support/maplibre-stub.mjs).
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { MAP, show } from '../support/page.mjs';
import { mapStyleRoute, stubMapLibre, stubPhoneAt } from '../support/maplibre-stub.mjs';
import { hotelsByDay } from '../../engine/src/core/plan.mjs';
import { boxOf, outsideArea } from '../../engine/src/core/fit.mjs';
/* global DAYS, TRIP, GEO */

/** a day's stops as the map frames them: its schedule's places and points, never a hotel */
async function dayBoxes(page) {
	const d = await page.evaluate(() => ({ days: DAYS, hotel: TRIP.hotel, places: GEO.places || {} }));
	const hotels = new Set(Object.values(hotelsByDay(d.days, d.hotel)));
	return Object.fromEntries(
		d.days.map((day) => {
			const pts = day.schedule
				.filter((it) => !(it.place && hotels.has(it.place)))
				.map((it) => (it.place ? d.places[it.place] : it.lat != null ? it : null))
				.filter((p) => p && p.lat != null && p.lng != null)
				.map((p) => ({ lat: +p.lat, lng: +p.lng }));
			return [day.id, boxOf(pts)];
		}),
	);
}
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
const camBox = (cam) => [cam.bounds[0][0], cam.bounds[0][1], cam.bounds[1][0], cam.bounds[1][1]];

async function liveMap(page) {
	await page.addInitScript(stubMapLibre);
	await page.addInitScript(stubPhoneAt);
	await mapStyleRoute(page);
	await openTrip(page);
	await show(page, MAP.stage);
	await expect(page.locator('.map-wrap.is-live'), 'the stand-in map is up').toBeAttached();
}
async function pickDay(page, id) {
	await page.locator(MAP.filters).click();
	await page.locator(MAP.day(id)).click();
	await expect(page.locator(MAP.filtersSheet)).toBeHidden();
}

test("a day picked frames that day's own stops, at street zoom at most, clear of the map's buttons", async ({ page }) => {
	await liveMap(page);
	const boxes = await dayBoxes(page);
	const ids = Object.keys(boxes).filter((id) => boxes[id]);
	test.skip(!ids.length, 'no day of this trip has a place on the map');
	for (const id of ids.slice(0, 3)) {
		await pickDay(page, id);
		const cam = await page.evaluate(() => window.__ml.moves.at(-1));
		expect(cam.kind, `${id}: the camera fits`).toBe('fit');
		expect(near(camBox(cam), boxes[id]), `${id}: its own stops' box, nothing wider`).toBe(true);
		expect(cam.maxZoom, 'street zoom at most').toBeLessThanOrEqual(15.5);
		for (const side of ['top', 'right', 'bottom', 'left']) expect(cam.padding[side], `room on the ${side}`).toBeGreaterThanOrEqual(56);
	}
	// every day again: the trip's own first area
	await page.locator(MAP.filters).click();
	await page.locator(MAP.day('all')).click();
	const cam = await page.evaluate(() => window.__ml.moves.at(-1));
	expect(cam.kind).toBe('fit');
	const bbox = await page.evaluate(() => (TRIP.mapViews && TRIP.mapViews[0] ? TRIP.mapViews[0].bbox : GEO.bbox));
	expect(near(camBox(cam), bbox), 'All days: the trip’s first area').toBe(true);
});

test('a phone far from the trip never pulls the map out: it says how far, and the locate button stays put', async ({ page }) => {
	await liveMap(page);
	const bbox = await page.evaluate(() => GEO.bbox);
	const home = { lat: 3.139, lng: 101.6869 }; // another country
	test.skip(!outsideArea(home, bbox), 'this trip is near that point');
	await page.evaluate((h) => (window.__here = h), home);
	const before = await page.evaluate(() => window.__ml.moves.length);
	await page.locator('#livemap .ml-loc').evaluate((b) => b.click());
	await expect(page.locator('#livemap .me-dot'), 'the phone is known').toBeAttached();
	// one quiet line over the map; no flight across the world
	const line = page.locator('.map-wrap .map-far');
	await expect(line).toBeVisible();
	await expect(line).toContainText(/You’re about [\d,]+ km away · the map shows the trip/);
	// the button asked again: the line says it once more, and no toast says it a second time (re-audit M4)
	await page.locator('#livemap .ml-loc').evaluate((b) => b.click());
	await expect(line).toHaveClass(/is-said/);
	await expect(page.locator('#toast')).not.toContainText('km away');
	const moves = await page.evaluate((n) => window.__ml.moves.slice(n), before);
	expect(
		moves.filter((m) => m.kind === 'ease' && Math.abs(m.center[1] - home.lat) < 1),
		'the camera never went to the phone',
	).toEqual([]);
	// a day picked still frames only that day, not the phone
	const boxes = await dayBoxes(page);
	const id = Object.keys(boxes).find((k) => boxes[k]);
	if (id) {
		await pickDay(page, id);
		const cam = await page.evaluate(() => window.__ml.moves.at(-1));
		expect(near(camBox(cam), boxes[id]), 'the day’s box, without the phone').toBe(true);
	}
	// back near the trip: the line goes
	const g = await page.evaluate(() => Object.values(GEO.places).find((p) => p.lat != null));
	await page.evaluate((h) => window.__moveTo(h), { lat: +g.lat, lng: +g.lng });
	await expect(line).toHaveCount(0);
});

test('far from the trip, near me counts from where the plan has the group, and says how far away the phone is', async ({ page }) => {
	await page.addInitScript(stubPhoneAt);
	await openTrip(page);
	const bbox = await page.evaluate(() => GEO.bbox);
	const home = { lat: 3.139, lng: 101.6869 };
	test.skip(!outsideArea(home, bbox), 'this trip is near that point');
	await page.evaluate((h) => (window.__here = h), home);
	await (await show(page, '#app button[data-near=""]')).click();
	const box = page.locator('#near');
	// one line: where it counts from, and how far away the phone is (re-audit M7)
	await expect(box.locator('.near-far')).toContainText(/From .+ · you’re about [\d,]+ km away/);
	// no distance in the thousands of km in the list
	const far = await box.locator('.near-dist').allInnerTexts();
	expect(
		far.filter((t) => /\d{1,3},\d{3}\s*km|\d{4,}\s*km/.test(t)),
		'distances from the plan’s place, not the phone',
	).toEqual([]);
});

test('on the home screen the page itself does not pinch-zoom; in a tab it does, except from the map', async ({ page, context }) => {
	await openTrip(page);
	const ta = (sel) => page.locator(sel).evaluate((e) => getComputedStyle(e).touchAction);
	expect(await ta('html'), 'a tab keeps pinch-zoom for reading').toBe('manipulation');
	await show(page, MAP.stage);
	expect(await ta(MAP.box), 'never from the map').toBe('pan-x pan-y');
	// installed (iPhone's navigator.standalone; Android's display-mode works the same through the media query)
	const app = await context.newPage();
	await app.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
	await openTrip(app);
	expect(await app.locator('html').evaluate((e) => getComputedStyle(e).touchAction), 'the app: no page pinch').toBe('pan-x pan-y');
	await app.close();
});

test('a page zoomed anyway gets "Back to normal size" over the map or a sheet, and loses it at 1×', async ({ page }) => {
	// the visual viewport's scale, set by the test: a pinch can't be made headless in every engine
	await page.addInitScript(() => {
		window.__vvScale = 1;
		if (window.VisualViewport) Object.defineProperty(VisualViewport.prototype, 'scale', { get: () => window.__vvScale, configurable: true });
	});
	await openTrip(page);
	const zoomTo = (s) =>
		page.evaluate((v) => {
			window.__vvScale = v;
			visualViewport.dispatchEvent(new Event('resize'));
		}, s);
	const pill = page.locator('#zoomBack');
	// zoomed on Today, reading: no pill (pinch-zoom for reading is the reader's own)
	await zoomTo(2);
	await expect(pill).toHaveCount(0);
	// a sheet open while zoomed: the pill, at the top of the zoomed view, at its usual size
	await page
		.locator('#tabbar')
		.isVisible()
		.then(async (bar) => (bar ? page.locator('#moreBtn').click() : page.locator('#tocBtn').click()));
	await expect(page.locator('#toc')).toBeVisible();
	await zoomTo(2);
	await expect(pill).toBeVisible();
	await expect(pill).toHaveText('Back to normal size');
	expect((await pill.boundingBox()).height).toBeGreaterThanOrEqual(20); // drawn at half size on a 2× page: 48 / 2
	// a tap asks the page back to 1× (the viewport's maximum scale, for a moment)
	await pill.evaluate((b) => b.click());
	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /maximum-scale=1/);
	await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute('content', /maximum-scale/);
	// still zoomed (here the scale is the test's): the pill says how to get back by hand
	await expect(pill).toHaveText('Pinch two fingers together to zoom out');
	await zoomTo(1);
	await expect(pill).toBeHidden();
	await expect(page.locator('html')).not.toHaveClass(/page-zoomed/);
});
