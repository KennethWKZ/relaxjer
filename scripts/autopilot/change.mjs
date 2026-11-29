// "Is this worth a publish?" Each publish shows the group an Update bar, so the hourly run publishes only when
// something the group would act on changed (ADR-20261129-autopilot). The full runs publish any change.

const wet = (d) => d && ((d.code != null && d.code >= 51) || (d.rain != null && d.rain >= 50));

/** the reasons the forecast changed enough, comparing the same spot and date */
export function forecastReasons(prev, next, dates, th = {}) {
	const t = { temp: 3, snow: 10, wind: 10, ...th };
	const out = [];
	for (const date of dates) {
		const a = prev?.days?.[date] || {};
		const b = next?.days?.[date] || {};
		for (const spot of Object.keys(b)) {
			const x = a[spot];
			const y = b[spot];
			if (!x) {
				out.push(`${date} ${spot}: first forecast`);
				continue;
			}
			if (wet(x) !== wet(y)) out.push(`${date} ${spot}: ${wet(y) ? 'rain or snow now expected' : 'now dry'}`);
			if (Math.abs((y.tmax ?? 0) - (x.tmax ?? 0)) >= t.temp || Math.abs((y.tmin ?? 0) - (x.tmin ?? 0)) >= t.temp)
				out.push(`${date} ${spot}: temperature moved ${t.temp} °C or more`);
			if ((y.snow ?? 0) >= t.snow && (x.snow ?? 0) < t.snow) out.push(`${date} ${spot}: ${t.snow} cm of snow or more`);
			if ((y.wind ?? 0) >= t.wind && (x.wind ?? 0) < t.wind) out.push(`${date} ${spot}: wind ${t.wind} m/s or more`);
		}
	}
	return out;
}

/** every reason to publish, from the last published state to the new one */
export function publishReasons(prev, next, dates, th) {
	const out = [];
	if ((prev?.noticesKey ?? '') !== next.noticesKey) out.push('notices changed');
	if ((prev?.warningsKey ?? '') !== next.warningsKey) out.push('official warnings changed');
	// a new day's forecast publishes once (the first full run of the day), so the page's "checked yesterday" means the
	// refresh stopped, not that nothing changed
	if (next.forecast?.checked && (prev?.forecast?.checked ?? '') < next.forecast.checked) out.push("today's forecast");
	out.push(...forecastReasons(prev?.forecast, next.forecast, dates, th));
	return out;
}
