// Bar-chart axes sized to the data. Pure; wrapped as `Chart` inside the page script.

/** an axis from 0 past `max` in `ticks` round steps (1, 1.5, 2, 2.5, 3, 4, 5 or 6 × 10ⁿ): { top, marks: [0, step, …,
 *  top] }. The steps between 1 and 2 and past 3 keep the top near the largest bar (step 3 re-audit L5: RM 460 ran on an
 *  axis to 800, its bars in the left half) */
export function axis(max, ticks = 4) {
	const raw = Math.max(max, 1) / ticks;
	const p = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 10].map((m) => m * p).find((s) => s >= raw);
	return { top: step * ticks, marks: Array.from({ length: ticks + 1 }, (_, i) => i * step) };
}
