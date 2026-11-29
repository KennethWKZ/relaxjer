/* ───────── the live demo's year ───────── */
// The live demo (build --demo-clock, the demo trip only) is written for one March. A visitor sees it in their own year
// instead: before anything reads a date, every date of the trip season moves by whole weeks (Time.demoShift), so each
// weekday holds and the page still opens mid-morning on Day 3. Only dates in the trip data and its side files move;
// the storage key stays the one the build wrote, and the tab's title follows on the first render. Every other page keeps its dates exactly as written.
if (window.DEMO_CLOCK) {
	const days = Time.demoShift(TRIP.start, Time.nowIn(TRIP.tz || 'UTC').date);
	if (days) {
		if (!TRIP.storageKey) TRIP.storageKey = Plan.storeKey(TRIP);
		const from = Time.addDays(TRIP.start, -120);
		const to = Time.addDays(TRIP.end, 120);
		const move = (o) => {
			// a value kept under its date (the forecast's days) moves with it: all its date keys at once, so a key moved
			// onto another one not moved yet never takes its place
			const keyed = Array.isArray(o) ? [] : Object.keys(o).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
			const moved = keyed.map((k) => [Time.shiftDates(k, days, from, to), o[k]]);
			keyed.forEach((k) => delete o[k]);
			moved.forEach(([k, v]) => (o[k] = v));
			for (const k of Object.keys(o)) {
				const v = o[k];
				if (typeof v === 'string') o[k] = Time.shiftDates(v, days, from, to);
				else if (v && typeof v === 'object') move(v);
			}
		};
		// the trip format's top-level data (memory-bank/standards/trip-format.md), as far as this trip has it
		const data = [
			TRIP,
			typeof PLACES !== 'undefined' && PLACES,
			typeof SITES !== 'undefined' && SITES,
			typeof FACTS !== 'undefined' && FACTS,
			typeof BACKUPS !== 'undefined' && BACKUPS,
			DAYS,
			typeof OPTIONAL !== 'undefined' && OPTIONAL,
			typeof SHOPLISTS !== 'undefined' && SHOPLISTS,
			typeof SNOW !== 'undefined' && SNOW,
			typeof BUDGET !== 'undefined' && BUDGET,
			typeof MONEY !== 'undefined' && MONEY,
			typeof WEATHER !== 'undefined' && WEATHER,
			typeof TAX !== 'undefined' && TAX,
			typeof FLIGHTS !== 'undefined' && FLIGHTS,
			typeof CHECKLIST !== 'undefined' && CHECKLIST,
			typeof PRIORITIES !== 'undefined' && PRIORITIES,
			typeof PRINCIPLE !== 'undefined' && PRINCIPLE,
			typeof AIRPORT !== 'undefined' && AIRPORT,
			typeof ENTRY !== 'undefined' && ENTRY,
			typeof ENTRY_CHECKS !== 'undefined' && ENTRY_CHECKS,
			typeof INSURANCE !== 'undefined' && INSURANCE,
			// the side files (build.mjs): when hours were checked, the forecast's days, the notices' days, and the places'
			// closed days (a closed notice folds into GEO's at build time, engine/notices.mjs)
			...['GEO', 'EXTRA', 'WISH', 'FORECAST', 'NOTICES', 'NOTICE_FOLDS', 'WARNINGS', 'DRINKS', 'TOILETS', 'REFILL', 'YB', 'BUS', 'SHOPS'].map(
				(n) => window[n],
			),
		];
		for (const o of data) if (o && typeof o === 'object') move(o);
		window.DEMO_CLOCK = `${Time.addDays(window.DEMO_CLOCK.slice(0, 10), days)}${window.DEMO_CLOCK.slice(10)}`;
	}
}
