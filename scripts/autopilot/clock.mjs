// The autopilot's clock: every schedule is in the trip's own time zone (TRIP.tz), whatever the laptop's clock says
// (ADR-20261129-autopilot). Pure functions, so tier 0 can pin the time.

/** the trip-local date (YYYY-MM-DD) and hour/minute of an instant */
export function localParts(when, tz) {
	const f = new Intl.DateTimeFormat('en-CA', {
		timeZone: tz,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	});
	const p = Object.fromEntries(f.formatToParts(when).map((x) => [x.type, x.value]));
	return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

/** YYYY-MM-DD plus n days (calendar arithmetic, no time zone involved) */
export function addDays(date, n) {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/** is the trip-local date inside the autopilot's window ({ from, to }, both inclusive)? */
export function inWindow(date, window) {
	return !!window && date >= window.from && date <= window.to;
}

/**
 * Which run a launchd tick should do. Full runs at the configured times (default 05:30 and 18:00), taken in the
 * `grace` minutes after them; an hourly run on the hour inside [hourlyFrom, hourlyTo]. `last` holds the trip-local
 * dates+slots already done ({ full: ['2027-01-01 05:30'], hourly: ['2027-01-01 07'] }) so a second tick in the same
 * slot does nothing and a laptop that woke late still catches the slot it missed.
 */
export function dueRun(when, cfg, last = {}) {
	const tz = cfg.tz;
	const { date, hour, minute } = localParts(when, tz);
	if (!inWindow(date, cfg.window)) return { mode: null, why: `outside the trip window (${date})` };
	const now = hour * 60 + minute;
	const grace = cfg.grace ?? 180;
	for (const t of cfg.full || ['05:30', '18:00']) {
		const [h, m] = t.split(':').map(Number);
		const at = h * 60 + m;
		const slot = `${date} ${t}`;
		if (now >= at && now < at + grace && !(last.full || []).includes(slot)) return { mode: 'full', slot, date };
	}
	const [from, to] = cfg.hourly || [7, 21];
	const slot = `${date} ${String(hour).padStart(2, '0')}`;
	if (hour >= from && hour <= to && !(last.hourly || []).includes(slot)) return { mode: 'hourly', slot, date };
	return { mode: null, why: 'nothing due' };
}
