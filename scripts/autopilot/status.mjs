// Attractions that post today's status on their own site, read by the hourly run without an agent
// (ADR-20261129-autopilot). A trip's autopilot.json lists them:
//   { "place": "<PLACES key>", "url": "https://…", "kind": "class", "label": "<css class of the status>",
//     "detail": "<css class of the reason>", "closedWords": ["運休", "休業"] }
//   { "place": "<PLACES key>", "url": "https://…", "kind": "hours-time" }   (today's hours in <time datetime> tags)
// Each becomes a notice (notices.mjs) with by: 'status'. A page that changed shape yields null, never a guess.

const text = (s) =>
	s
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** the text of the first element whose class list holds `cls` (classes as in BEM: exact token match) */
export function textByClass(html, cls) {
	const re = new RegExp(`<(\\w+)[^>]*class="(?:[^"]*\\s)?${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s[^"]*)?"[^>]*>([\\s\\S]*?)</\\1>`);
	const m = html.match(re);
	return m ? text(m[2]) : null;
}

/** one source's status today: { state: 'closed' | 'open' | 'hours', label, detail, hours } or null when unreadable */
export function readStatus(html, src) {
	if (src.kind === 'class') {
		const label = textByClass(html, src.label);
		if (!label) return null;
		const detail = src.detail ? textByClass(html, src.detail) : null;
		const closed = (src.closedWords || ['運休', '休業', '休園', '休館', '中止']).some((w) => label.includes(w) || (detail || '').includes(w));
		return { state: closed ? 'closed' : 'open', label, detail };
	}
	if (src.kind === 'hours-time') {
		const times = [...html.matchAll(/<time[^>]*datetime="[^"]*?(\d{2}:\d{2})[^"]*"/g)].map((m) => m[1]);
		if (times.length < 2) return null;
		return { state: 'hours', hours: `${times[0]}–${times[1]}` };
	}
	return null;
}

/** a status as a notice for today (closed or changed hours only; an ordinary "open" says nothing) */
export function statusNotice(src, st, date, checked) {
	if (!st) return null;
	const base = { id: `status:${src.place}:${date}`, date, place: src.place, source: src.url, owner: true, checked, by: 'status' };
	if (st.state === 'closed') {
		const why = st.detail ? `${st.label}：${st.detail}` : st.label;
		return { ...base, kind: 'closed', text: [`今天${why}（官网）`, `Today: ${why} (its own site)`] };
	}
	if (st.state === 'hours' && src.usualHours && st.hours !== src.usualHours)
		return {
			...base,
			kind: 'hours',
			hours: [st.hours, st.hours],
			text: [`今天营业 ${st.hours}（官网）`, `Today’s hours ${st.hours} (its own site)`],
		};
	return null;
}
