// Where a place fits the trip: the map's place finder. Pure; distances in km, times in minutes after midnight. Wrapped as
// `Fit` inside the page script. The rule (ADR-20261122-place-finder-best-day):
//  - each day's nearest stop to the place, by straight line; hotel rows and stops already behind the group today are
//    left out (the hotel is near every day's end, and a stop that's over is no anchor);
//  - the best day is one still ahead, not closed for the place and not already holding it: the one in the nearest
//    distance band (a short walk, a short ride, a ride, far), and within a band one with room after that stop (free
//    time, or ROOM_MIN minutes before the next timed stop on a day that isn't crowded), then the nearer;
//  - far: even the best day's stop is beyond the last band.

/** km between two { lat, lng }: the page's own straight-line measure (05-render-small-parts.js `km`) */
export function distKm(a, b) {
	const r = Math.PI / 180;
	const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
	const y = (b.lat - a.lat) * r;
	return 6371 * Math.hypot(x, y);
}

/** the distance bands, in km: a short walk (the wishlist chips' 700 m), a short ride, a ride; past the last is far */
export const BANDS = [0.7, 3, 8];

/** which band a distance falls in: 0 … BANDS.length (far) */
export const band = (k) => {
	const i = BANDS.findIndex((b) => k <= b);
	return i < 0 ? BANDS.length : i;
};

/** minutes free after a stop that counts as room for one more */
export const ROOM_MIN = 90;

/** where a day's room runs out when nothing timed comes after the stop: the evening */
export const DAY_END = 21 * 60;

/**
 * Minutes free after a stop (start s, end e; no end counts an hour) until the next timed start after it that day, else
 * until DAY_END. starts: every timed start on the day, on one clock. null when the stop has no time.
 */
export function freeAfter(s, e, starts) {
	if (s == null) return null;
	const end = e != null ? e : s + 60;
	const next = starts.filter((x) => x != null && x > s).sort((a, b) => a - b)[0];
	return Math.max(0, (next != null ? next : DAY_END) - end);
}

/**
 * How a place sits against each day of the trip.
 * place: { lat, lng }. days: [{ id, closed, planned, over, crowded, stops: [{ lat, lng, hotel, past, room, free, … }] }]
 * (closed: the place is shut that day; planned: the day already holds it; over: the day is behind the group; room:
 * freeAfter's minutes; free: the stop opens the day's free time). Any other fields ride along on the stop.
 * Returns { rows, best, far }: rows, one per day with a stop to measure from, nearest first, each
 * { id, stop, km, roomy, closed, planned, over, ok }; best, the row to suggest (null when no day can take it); far, true
 * when even the best is beyond the last band.
 */
export function fitDays(place, days) {
	const rows = [];
	for (const d of days) {
		let near = null;
		for (const s of d.stops || []) {
			if (s.lat == null || s.lng == null || s.hotel || s.past) continue;
			const k = distKm(place, s);
			if (!near || k < near.km) near = { stop: s, km: k };
		}
		if (!near) continue;
		const roomy = !d.crowded && (!!near.stop.free || (near.stop.room ?? 0) >= ROOM_MIN);
		const ok = !d.closed && !d.planned && !d.over;
		rows.push({ id: d.id, stop: near.stop, km: near.km, roomy, closed: !!d.closed, planned: !!d.planned, over: !!d.over, ok });
	}
	rows.sort((a, b) => a.km - b.km);
	const best = rows.filter((r) => r.ok).sort((a, b) => band(a.km) - band(b.km) || b.roomy - a.roomy || a.km - b.km)[0] || null;
	return { rows, best, far: !!best && band(best.km) === BANDS.length };
}

/* The trip's area on the map (ADR-20261128-map-trip-area): the box around every place the trip has (GEO.bbox, [west,
   south, east, north]) grown by a margin. A point outside it is far: the phone still at home, a stopover, anywhere the
   trip never goes. Far, the map keeps to the trip's area and says how far away the phone is, its locate button stays
   put, and near me counts from where the plan has the group. */
const okBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v)) && b[2] >= b[0] && b[3] >= b[1];
const okLL = (p) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** the margin around the box, in km: a quarter of its diagonal, never under AREA_MIN (a day out of town, the airport
 *  past the city's edge) nor over AREA_MAX (a road trip's box is wide enough already) */
export const AREA_MIN = 25;
export const AREA_MAX = 80;
export function areaMargin(bbox) {
	if (!okBox(bbox)) return AREA_MIN;
	const diag = distKm({ lat: bbox[1], lng: bbox[0] }, { lat: bbox[3], lng: bbox[2] });
	return Math.min(AREA_MAX, Math.max(AREA_MIN, diag / 4));
}

/** km from a point to the box: 0 inside it, else to its nearest edge or corner; null without a box or a position */
export function toBox(ll, bbox) {
	if (!okBox(bbox) || !okLL(ll)) return null;
	const lat = Math.min(Math.max(ll.lat, bbox[1]), bbox[3]);
	const lng = Math.min(Math.max(ll.lng, bbox[0]), bbox[2]);
	return distKm(ll, { lat, lng });
}

/** is the point outside the trip's area (the box and its margin)? null when the trip has no box or the point no
 *  position: the caller keeps its own rule then */
export function outsideArea(ll, bbox) {
	const k = toBox(ll, bbox);
	return k == null ? null : k > areaMargin(bbox);
}

/** a long distance as the page says it: to two figures from 1,000 km ("5,300"), to the ten below, the km below 100;
 *  never more exact than a straight line deserves */
export function roundKm(k) {
	if (!(k > 0)) return 0;
	if (k < 100) return Math.round(k);
	if (k < 1000) return Math.round(k / 10) * 10;
	const step = 10 ** (Math.floor(Math.log10(k)) - 1);
	return Math.round(k / step) * step;
}

/** the box around some points, [west, south, east, north], or null without any */
export function boxOf(points) {
	const ps = (points || []).filter(okLL);
	if (!ps.length) return null;
	const lats = ps.map((p) => p.lat);
	const lngs = ps.map((p) => p.lng);
	return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}
