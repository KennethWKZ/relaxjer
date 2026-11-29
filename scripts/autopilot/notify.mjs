// A push to the planner's phone through ntfy, on failure only (ADR-20261129-autopilot). The message never carries a
// trip detail: the trip's slug, a stage and what happened to the live page.

/** the push text: nothing from the trip's data, cut to one short line */
export function pushText(stage, what) {
	return `RelaxJer autopilot: ${stage}. ${what}`.replace(/\s+/g, ' ').slice(0, 200);
}

export async function push(userCfg, title, message, { dry = false, log = console.log } = {}) {
	const n = userCfg && userCfg.ntfy;
	if (dry || !n || !n.topic) {
		log(`  push${dry ? ' (dry run)' : ' (no ntfy topic set)'}: ${message}`);
		return false;
	}
	try {
		const r = await fetch(`${(n.server || 'https://ntfy.sh').replace(/\/$/, '')}/${encodeURIComponent(n.topic)}`, {
			method: 'POST',
			body: message,
			headers: { Title: title, Priority: 'high', Tags: 'warning' },
			signal: AbortSignal.timeout(15_000),
		});
		return r.ok;
	} catch (e) {
		log(`  push failed: ${e.message}`);
		return false;
	}
}
