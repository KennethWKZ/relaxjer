// Group sync (ADR-20261001-group-sync): two phones on one trip, through the test server's stand-in database. A change
// on one phone shows on the other, live; the database only ever holds ciphertext under names it can't read; a phone
// offline keeps its changes and sends them later; personal ticks never leave the phone; and when the planner ends sync,
// the page says so and keeps working on its own copy.
import { test, expect } from '../support/fixtures.mjs';
import { openDayMenu, show, SKIP, skipStop } from '../support/page.mjs';
import { TEST_PLANNER_CODE } from '../support/global-setup.mjs';
import { STORE_KEY } from '../support/store-key.mjs';
import {
	approvalAdminSet,
	approvalConfig,
	approvalStored,
	endSync,
	freshApproval,
	freshDatabase,
	hasApprovalPage,
	hasSyncPage,
	joinSpace,
	openApproval,
	openSync,
	secondPhone,
	skipWelcome,
	stored,
} from '../support/sync.mjs';

const stopLink = (name) => {
	const pack = [['d3', '16:00', name, 25.1366, 121.5069, '', 'Beitou (demo)']];
	return `#add=${Buffer.from(JSON.stringify(pack)).toString('base64url')}`;
};
// ticks (or unticks) a checklist item and makes sure it took: right after a jump to the checklist the page may still be
// scrolling on a phone, and a tap then can miss
const tick = async (page, key) => {
	const was = await page.locator(`[data-check="${key}"]`).isChecked();
	await expect(async () => {
		if ((await page.locator(`[data-check="${key}"]`).isChecked()) === was) await page.locator(`label[for="ck-${key}"]`).click();
		await expect(page.locator(`[data-check="${key}"]`)).toBeChecked({ checked: !was, timeout: 1_000 });
	}).toPass({ timeout: 10_000 });
};
// the sections menu draws when it opens: open it (the bottom bar's More below 1024 px, the Sections button on a
// desktop, which floats in only after a scroll, so it's clicked directly), then read its group-sync row
const syncRow = async (page) => {
	if (!(await page.locator('#toc').evaluate((d) => d.open)))
		await page.locator((await page.locator('#tabbar').isVisible()) ? '#moreBtn' : '#tocBtn').evaluate((el) => el.click());
	return page.locator('#toc [data-sync-label]');
};
const box = (page, key) => page.locator(`[data-check="${key}"]`);
const sheet = (page) => page.locator('#placeSheet');
// the record ids a phone hasn't sent yet (its outbox)
const pendingOf = (page) => page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(`${k}sync`) || '{}').pending || {}), STORE_KEY);
// the Group sync sheet, from the sections menu
const openSyncSheet = async (page) => {
	await syncRow(page);
	await page.locator('#toc [data-sync-open]').click();
	await expect(sheet(page).locator('[data-sync-sheet]')).toBeVisible();
	await openSyncFolds(page);
};
// The group and Recently removed are folds, shut until asked for (audit batch 10): open them as a reader would
async function openSyncFolds(page) {
	const shut = sheet(page).locator('[data-sync-sheet] details.sync-part:not([open]) > summary');
	// one at a time: a fold opened is no longer "not open", and the sheet may redraw in between (it keeps them open)
	for (let i = 0; i < 4 && (await shut.count()); i++) await shut.first().click();
}
// gives the phone a name in Group sync, then closes the sheet
const setName = async (page, name) => {
	await openSyncSheet(page);
	const inp = sheet(page).locator('[data-sync-name]');
	await inp.fill(name);
	await inp.dispatchEvent('change');
	await expect(page.locator('#toast')).toContainText('Name saved');
	await sheet(page).locator('[data-close]').click();
};
// gives the trip's planner code on the phone (the sheet stays open)
const claimPlanner = async (page, code = TEST_PLANNER_CODE) => {
	await openSyncSheet(page);
	await sheet(page).locator('.sync-code > summary').click();
	await sheet(page).locator('[data-planner-code]').fill(code);
	await sheet(page).locator('[data-planner-ok]').click();
};
// adds a stop from a share link (a fresh load: the link is read on load)
const addByLink = async (page, name, day = 'd3', t = '16:00', open = openSync) => {
	await page.goto('about:blank');
	const pack = [[day, t, name, 25.1366, 121.5069, '', '']];
	await open(page, `#add=${Buffer.from(JSON.stringify(pack)).toString('base64url')}`);
	await sheet(page).locator('[data-mine-import]').click();
	await expect(page.locator(`#${day} .stop.mine`, { hasText: name })).toBeAttached(); // in its day's view
};

// tagged @demo: the day, the shared checklist group and its items are the demo trip's
test.describe('group sync', { tag: '@demo' }, () => {
	// two phones, a page each, and the add sheet's checks on every stop: CI's Linux WebKit needs more than 30 s for the
	// longer journeys (blocking a phone, putting the plan back), so the group gets three times the budget
	test.slow();
	test.skip(() => !hasSyncPage(), 'the legacy engine has no group sync');
	let b;
	test.beforeEach(async ({ browser, request, tripNow, tripLang, page, context }, testInfo) => {
		await freshDatabase(request, testInfo);
		await joinSpace(context, testInfo);
		await skipWelcome(context);
		page.on('dialog', (d) => d.accept());
		b = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang });
		b.page.on('dialog', (d) => d.accept());
	});
	test.afterEach(async () => {
		expect(b.errors, 'the second phone threw or logged errors').toEqual([]);
		await b.context.close();
	});

	test('a stop added on one phone shows on the other, and the database holds only ciphertext', async ({ page, request }, testInfo) => {
		await openSync(b.page);
		await openSync(page, stopLink('Demo Synced Stop'));
		await page.locator('#placeSheet [data-mine-import]').click();
		await expect(page.locator('#d3 .stop.mine')).toContainText('Demo Synced Stop');
		await expect(b.page.locator('#d3 .stop.mine'), 'live on the other phone').toContainText('Demo Synced Stop', { timeout: 15_000 });
		await expect(b.page.locator('#toast')).toContainText('Demo Synced Stop');

		const recs = await stored(request, testInfo);
		const names = Object.keys(recs);
		expect(names.length).toBeGreaterThan(0);
		for (const n of names) expect(n).toMatch(/^[A-Za-z0-9_-]{22}$/);
		const raw = JSON.stringify(recs);
		for (const plain of ['Demo Synced Stop', 'Beitou', 'stop:', 'mine-', '16:00']) expect(raw, `"${plain}" in the database`).not.toContain(plain);

		await b.page.reload();
		await expect(b.page.locator('#d3 .stop.mine'), 'saved on the other phone too').toContainText('Demo Synced Stop');
	});

	test('ticks in a shared list reach the group, personal ticks stay on the phone', async ({ page }) => {
		await openSync(page, '#checklist');
		await openSync(b.page, '#checklist');
		await expect(page.locator('#checklist .sync-tag')).toHaveCount(1); // the demo shares "Before the trip" only
		await tick(page, 'before-charter');
		await tick(page, 'pack-umbrella');
		await expect(box(b.page, 'before-charter')).toBeChecked({ timeout: 15_000 });
		await b.page.waitForTimeout(1500);
		await expect(box(b.page, 'pack-umbrella'), 'a packing tick is personal').not.toBeChecked();
		await tick(b.page, 'before-charter');
		await expect(box(page, 'before-charter'), 'unticking travels back').not.toBeChecked({ timeout: 15_000 });
		await expect(box(page, 'pack-umbrella')).toBeChecked();
	});

	test('a phone offline keeps its changes and sends them when it is back', async ({ page, context }) => {
		await openSync(page, '#checklist');
		await openSync(b.page, '#checklist');
		await context.setOffline(true);
		await tick(page, 'before-passport');
		await b.page.waitForTimeout(2000);
		await expect(box(b.page, 'before-passport'), 'not while offline').not.toBeChecked();
		await expect(await syncRow(page)).toContainText(/waiting/i);
		await page.locator('#toc [data-close]').click();
		await context.setOffline(false);
		await expect(box(b.page, 'before-passport'), 'sent once back online').toBeChecked({ timeout: 15_000 });
	});

	test('a change made while the last one is still on its way follows right behind it', async ({ page }) => {
		await openSync(page, '#checklist');
		await openSync(b.page, '#checklist');
		// hold this phone's first send until it has made a second change
		let release;
		const held = new Promise((r) => (release = r));
		let sending = false;
		await page.route(
			(u) => u.pathname.endsWith('/r.json'),
			async (route) => {
				if (route.request().method() !== 'PATCH' || sending) return route.fallback();
				sending = true;
				await held;
				await route.fallback();
			},
		);
		await tick(page, 'before-charter');
		await expect.poll(() => sending, { message: 'the first send is on its way' }).toBe(true);
		await tick(page, 'before-arrival');
		await page.waitForTimeout(800); // its send comes and finds the first still going
		release();
		await expect(box(b.page, 'before-charter')).toBeChecked({ timeout: 15_000 });
		// not at the next 30 s tick
		await expect(box(b.page, 'before-arrival'), 'the second change, right behind the first').toBeChecked({ timeout: 10_000 });
	});

	test('a send that landed while the phone never heard back doesn’t hold up the next one', async ({ page }) => {
		await openSync(page, '#checklist');
		await openSync(b.page, '#checklist');
		// the first send reaches the database, and the answer never reaches the phone (the page closed, the line dropped)
		let lost = false;
		await page.route(
			(u) => u.pathname.endsWith('/r.json'),
			async (route) => {
				if (route.request().method() !== 'PATCH' || lost) return route.fallback();
				lost = true;
				await route.fetch();
				await route.abort('connectionreset');
			},
		);
		await tick(page, 'before-charter');
		await expect(box(b.page, 'before-charter'), 'it did reach the group').toBeChecked({ timeout: 15_000 });
		await tick(page, 'before-arrival');
		await expect(box(b.page, 'before-arrival'), 'the next change still goes').toBeChecked({ timeout: 15_000 });
	});

	test('the name a person gives travels with their changes', async ({ page }) => {
		await openSync(page);
		await openSync(b.page, '#checklist');
		await syncRow(page);
		await page.locator('#toc [data-sync-open]').click();
		const name = page.locator('#placeSheet [data-sync-name]');
		await name.fill('Lee');
		await name.dispatchEvent('change');
		await page.locator('#placeSheet [data-close]').click();
		await openSync(page, '#checklist');
		await tick(page, 'before-arrival');
		await expect(b.page.locator('#toast')).toContainText('Lee ticked', { timeout: 15_000 });
	});

	test('an added stop says who put it in the plan; only that phone can remove it, and it goes for everyone', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Lee');
		await addByLink(page, 'Demo Named Stop');
		const row = b.page.locator('#d3 .stop.mine', { hasText: 'Demo Named Stop' });
		await expect(row.locator('.mine-tag'), 'the other phone sees who added it').toHaveText('Added by Lee', { timeout: 15_000 });
		const menu = await openDayMenu(page, 'd3'); // what this phone changed sits in the day's ⋯ sheet
		await expect(menu.locator('[data-mine-share]'), 'everyone has the stops already: no share link').toHaveCount(0);
		await expect(menu.locator('[data-mine-clear-own]'), 'but it can clear its own').toContainText('Remove the 1 stop I added');
		await expect(menu.locator('[data-reset-all]'), 'putting everyone’s plan back is a planner’s, in Group sync').toHaveCount(0);
		await menu.locator('[data-close]').click();
		await expect(row.locator('[data-mine-del]'), 'not the other phone’s to remove').toHaveCount(0);
		await expect(row.locator('[data-mine-edit]')).toHaveCount(0);

		const asked = [];
		page.on('dialog', (d) => asked.push(d.message()));
		await (await show(page, page.locator('#d3 .stop.mine', { hasText: 'Demo Named Stop' }).locator('[data-mine-del]'))).click();
		expect(asked.join(' ')).toContain('everyone');
		await expect(row, 'gone from the other phone too').toHaveCount(0, { timeout: 15_000 });
	});

	test('the planner code makes a phone a planner, who can change anyone’s stops and make others planners', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Lee');
		await setName(b.page, 'Ana');
		await addByLink(page, 'Demo Lee Stop');
		const there = b.page.locator('#d3 .stop.mine', { hasText: 'Demo Lee Stop' });
		await expect(there).toBeAttached({ timeout: 15_000 });
		await expect(there.locator('[data-mine-del]')).toHaveCount(0);

		await claimPlanner(b.page, 'not-the-code');
		await expect(b.page.locator('#toast')).toContainText('isn’t the planner code');
		await expect(sheet(b.page).locator('.sync-role'), 'not a planner yet').toHaveCount(0);
		await sheet(b.page).locator('[data-planner-code]').fill(TEST_PLANNER_CODE);
		await sheet(b.page).locator('[data-planner-ok]').click();
		await expect(sheet(b.page).locator('.sync-role')).toContainText('planner');
		const kenRow = sheet(b.page).locator('.sync-row', { hasText: 'Lee' });
		await expect(kenRow).toContainText('1 added stop');
		await sheet(b.page).locator('[data-close]').click();
		await (await show(b.page, there.locator('[data-mine-del]'))).click();
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Lee Stop' }), 'the planner removed it for everyone').toHaveCount(0, {
			timeout: 15_000,
		});

		// the planner makes Lee a planner too; then Lee's phone can change Ana's stop
		await addByLink(b.page, 'Demo Ana Stop', 'd3', '18:00');
		await openSyncSheet(b.page);
		await sheet(b.page).locator('.sync-row', { hasText: 'Lee' }).locator('[data-role-set]').click();
		await expect(b.page.locator('#toast')).toContainText('Lee is a planner now');
		await expect(page.locator('#toast'), 'Lee hears it').toContainText('made Lee a planner', { timeout: 15_000 });
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Ana Stop' }).locator('[data-mine-del]')).toHaveCount(1);

		// a planner's name isn't for another phone to take
		await openSyncSheet(page);
		await expect(sheet(page).locator('.sync-row', { hasText: 'Ana' }).locator('.sync-badge')).toHaveText('Planner');
	});

	test('a planner can block a phone: its stops and last changes go, and what it does next reaches nobody', async ({ page, request }, testInfo) => {
		await openSync(b.page, '#checklist');
		await openSync(page);
		await setName(page, 'Lee');
		await claimPlanner(page);
		await expect(sheet(page).locator('.sync-role')).toContainText('planner');
		await sheet(page).locator('[data-close]').click();
		await setName(b.page, 'Ana');
		await addByLink(b.page, 'Demo Tester Stop');
		await openSync(b.page, '#checklist');
		await tick(b.page, 'before-charter');
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Tester Stop' })).toBeAttached({ timeout: 15_000 });
		// the tick has left the other phone; this one reads it on load rather than waiting on the live stream
		await expect.poll(() => pendingOf(b.page), { timeout: 15_000 }).not.toContain('tick:before-charter');
		await openSync(page, '#checklist');
		await page.reload();
		await expect(box(page, 'before-charter')).toBeChecked({ timeout: 15_000 });

		await openSyncSheet(page);
		const row = sheet(page).locator('.sync-row', { hasText: 'Ana' });
		await row.locator('[data-block-set]').click();
		await expect(page.locator('#toast')).toContainText('Blocked Ana');
		await expect(sheet(page).locator('.sync-row', { hasText: 'Ana' }).locator('.sync-badge')).toHaveText('Blocked');
		// a blocked phone folds away at the end of The group, out of the people using the trip
		const fold = sheet(page).locator('[data-fold="blocked"]');
		await expect(fold.locator('summary')).toContainText('Blocked devices (1)');
		await expect(sheet(page).locator('.sync-row', { hasText: 'Ana' }), 'folded until opened').toBeHidden();
		await sheet(page).locator('[data-close]').click();
		await expect(box(page, 'before-charter'), 'its last tick goes back').not.toBeChecked();
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Tester Stop' })).toHaveCount(0);

		await expect(b.page.locator('#syncBar'), 'the blocked device is told').toContainText('This device is blocked', { timeout: 15_000 });
		await expect(b.page.locator('#d3 .stop.mine', { hasText: 'Demo Tester Stop' })).toHaveCount(0);
		// what the blocked phone does next waits on it: its outbox holds it, and the database gets nothing new
		const before = Object.keys((await stored(request, testInfo)) || {}).length;
		await tick(b.page, 'before-passport');
		await expect.poll(() => pendingOf(b.page)).toContain('tick:before-passport');
		await b.page.evaluate(() => new Promise((r) => setTimeout(r, 600))); // past the outbox's own 400 ms push delay
		expect(Object.keys((await stored(request, testInfo)) || {}).length, 'nothing it does reaches the group').toBe(before);
		await expect(box(page, 'before-passport')).not.toBeChecked();

		await openSyncSheet(page);
		await sheet(page).locator('[data-fold="blocked"] > summary').click();
		await sheet(page).locator('.sync-row', { hasText: 'Ana' }).locator('[data-block-drop]').click();
		await expect(page.locator('#toast')).toContainText('Unblocked Ana');
		await sheet(page).locator('[data-close]').click();
		await expect(box(page, 'before-passport'), 'unblocked: what waited arrives').toBeChecked({ timeout: 15_000 });
	});

	test('a phone can’t take a planner’s name', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(b.page, 'Ana');
		await claimPlanner(b.page);
		await expect(sheet(b.page).locator('.sync-role')).toContainText('planner');
		await openSyncSheet(page);
		await expect(sheet(page).locator('.sync-row', { hasText: 'Ana' })).toBeVisible({ timeout: 15_000 });
		const inp = sheet(page).locator('[data-sync-name]');
		await inp.fill(' ana ');
		await inp.dispatchEvent('change');
		await expect(page.locator('#toast')).toContainText('planner’s name');
		await expect(inp).toHaveValue('');
	});

	// one person often has a phone, a tablet and a laptop: one name is one entry in The group, each device under it by
	// its kind. A planner's name stays theirs: another device takes it only once it has given the planner code too
	test('one person on two devices is one entry in The group, each device by its kind', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Ana');
		await claimPlanner(page);
		await expect(sheet(page).locator('.sync-role')).toContainText('planner');
		await sheet(page).locator('[data-close]').click();

		await openSyncSheet(b.page);
		// Ana's planner role has reached this phone; a toast from the group can still cover the answer, so ask until it shows
		await expect(sheet(b.page).locator('.sync-row', { hasText: 'Ana' }).locator('.sync-badge')).toHaveText('Planner', { timeout: 15_000 });
		const inp = sheet(b.page).locator('[data-sync-name]');
		await expect(async () => {
			await inp.fill('Ana');
			await inp.dispatchEvent('change');
			await expect(b.page.locator('#toast'), 'not yet: it says how').toContainText('If it’s yours, give the planner code', { timeout: 2_000 });
		}).toPass({ timeout: 15_000 });
		await expect(inp, 'the name stays free').toHaveValue('');
		await sheet(b.page).locator('[data-close]').click();
		await claimPlanner(b.page);
		await expect(sheet(b.page).locator('.sync-role')).toContainText('planner');
		await sheet(b.page).locator('[data-sync-name]').fill('Ana');
		await sheet(b.page).locator('[data-sync-name]').dispatchEvent('change');
		await expect(b.page.locator('#toast')).toContainText('Name saved');
		await sheet(b.page).locator('[data-close]').click();

		await openSyncSheet(page);
		const ana = sheet(page).locator('.sync-person');
		await expect(ana, 'one entry for both devices').toHaveCount(1, { timeout: 15_000 });
		await expect(ana.locator('.sync-person-h')).toContainText('You (Ana)');
		await expect(ana.locator('.sync-person-h')).toContainText('2 devices');
		const devs = ana.locator('.sync-devs > .sync-row');
		await expect(devs).toHaveCount(2);
		await expect(devs.first().locator('.sync-badge.is-me'), 'this device first, and marked').toHaveText('This one');
		await expect(devs.nth(1)).toContainText(/iPhone|iPad|Android|Mac|Windows|Linux|Chromebook/);
		await expect(devs.nth(1).locator('.sync-badge')).toHaveText('Planner');
		await expect(devs.nth(1)).toContainText('last change');
		await expect(sheet(page).locator('[data-sync-dev]'), 'nobody else in the group').toHaveCount(2);
	});

	test('a removal can be undone from the toast, and put back later from Recently removed', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Lee');
		await addByLink(page, 'Demo Oops Stop');
		const there = b.page.locator('#d3 .stop.mine', { hasText: 'Demo Oops Stop' });
		await expect(there).toBeAttached({ timeout: 15_000 });
		const here = page.locator('#d3 .stop.mine', { hasText: 'Demo Oops Stop' });

		await (await show(page, here.locator('[data-mine-del]'))).click();
		await expect(there).toHaveCount(0, { timeout: 15_000 });
		await page.locator('#toast [data-toast-act]').click();
		await expect(there, 'Undo brings it back on every phone').toBeAttached({ timeout: 15_000 });

		await (await show(page, here.locator('[data-mine-del]'))).click();
		await expect(there).toHaveCount(0, { timeout: 15_000 });
		// More has a row into them, with how many, opening the Group sync sheet at that part (ADR-20261124-bottom-app-bar,
		// amended 2026-11-28)
		await syncRow(b.page);
		const into = b.page.locator('#toc [data-sync-gone-open]');
		await expect(into).toContainText('Recently removed or skipped');
		await into.click();
		await expect(sheet(b.page).locator('[data-sync-gone]')).toBeInViewport();
		await sheet(b.page).locator('[data-close]').click();
		await openSyncSheet(b.page);
		const gone = sheet(b.page).locator('.sync-row', { hasText: 'Demo Oops Stop' });
		await expect(gone, 'the other phone lists it, and who removed it').toContainText('removed by Lee');
		await expect(gone.locator('[data-gone-back]'), 'not its stop to put back').toHaveCount(0);
		await sheet(b.page).locator('[data-close]').click();

		await openSyncSheet(page);
		await sheet(page).locator('.sync-row', { hasText: 'Demo Oops Stop' }).locator('[data-gone-back]').click();
		await expect(there, 'put back for everyone').toBeAttached({ timeout: 15_000 });
	});

	// ADR-20261128-group-wishlist: anyone adds to the group's wishlist; the phone that added a place (or a planner) takes
	// it off, and it waits in Recently removed with Put back for that phone
	test('the group’s wishlist: a place one phone adds shows on the other with who added it; only its phone takes it off', async ({
		page,
		request,
	}, testInfo) => {
		const ours = (p) => p.locator('#wish details.wl-ours');
		const openOurs = async (p) => {
			await show(p, ours(p).locator('> summary'));
			if (!(await ours(p).evaluate((d) => d.open))) await ours(p).locator('> summary').click();
		};
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Ana');
		await page.evaluate(() => (location.hash = '#wish'));
		await page.locator('#wish [data-gwish-new]').click();
		await sheet(page).locator('[data-gwish-name]').fill('Demo Group Place');
		await sheet(page).locator('[data-gwish-save]').click();
		await expect(page.locator('#toast')).toContainText('on everyone’s page');

		// the other phone: told, and on its wishlist with who added it; not its place to take off
		await expect(b.page.locator('#toast')).toContainText('Ana added Demo Group Place to the wishlist', { timeout: 15_000 });
		await b.page.evaluate(() => (location.hash = '#wish'));
		await expect(ours(b.page).locator('> summary .fold-n')).toHaveText('1');
		await openOurs(b.page);
		const theirs = ours(b.page).locator('.wl-row', { hasText: 'Demo Group Place' });
		await expect(theirs.locator('.wl-by')).toHaveText('Ana');
		await theirs.click();
		await expect(sheet(b.page).locator('article.gwish .hang-meta')).toContainText('Added by Ana');
		await expect(sheet(b.page).locator('[data-gwish-del]'), 'only its phone or a planner takes it off').toHaveCount(0);
		await sheet(b.page).locator('[data-close]').first().click();

		// and asked to anyway (a Remove made by hand, as a stale page could still hold), it says no and keeps the place
		// on both phones (step 3 re-audit L9)
		const id = await b.page.evaluate(() => {
			const btn = document.createElement('button');
			btn.dataset.gwishDel = [...document.querySelectorAll('#wish details.wl-ours .wl-row')]
				.map((r) => r.getAttribute('href') || '')
				.map((h) => h.replace(/^#gwish-/, ''))
				.find(Boolean);
			document.querySelector('#app').append(btn);
			btn.click();
			btn.remove();
			return btn.dataset.gwishDel;
		});
		expect(id, 'the place to ask about').toBeTruthy();
		await expect(b.page.locator('#toast')).toContainText('Only the person who added it, or a planner, can remove this place');
		await expect(ours(b.page).locator('> summary .fold-n'), 'still on the phone that asked').toHaveText('1');
		await page.waitForTimeout(1500); // nothing on its way to the other phone either
		await expect(ours(page).locator('> summary .fold-n'), 'still on the phone that added it').toHaveText('1');

		// the database holds only ciphertext
		const raw = JSON.stringify(await stored(request, testInfo));
		for (const plain of ['Demo Group Place', 'wish:', 'gw-']) expect(raw, `"${plain}" in the database`).not.toContain(plain);

		// its phone takes it off: gone from both, and in the other phone's Recently removed, with no Put back there
		await openOurs(page);
		await ours(page).locator('.wl-row').first().click();
		await sheet(page).locator('[data-gwish-del]').click();
		await expect(ours(b.page), 'off the other phone').toHaveCount(0, { timeout: 15_000 });
		await openSyncSheet(b.page);
		const gone = sheet(b.page).locator('.sync-row', { hasText: 'Demo Group Place' });
		await expect(gone).toContainText('removed by Ana');
		await expect(gone.locator('[data-gwish-back]')).toHaveCount(0);
		await sheet(b.page).locator('[data-close]').click();

		// and its phone puts it back from there, for everyone
		await openSyncSheet(page);
		await sheet(page).locator('.sync-row', { hasText: 'Demo Group Place' }).locator('[data-gwish-back]').click();
		await expect(ours(b.page).locator('> summary .fold-n'), 'back on every phone').toHaveText('1', { timeout: 15_000 });
	});

	// ADR-20261128-group-wishlist: a planner takes anyone's place off; the phone that added it sees it go, and why
	test('a planner takes another phone’s place off the group’s wishlist, for everyone', async ({ page }) => {
		const ours = (p) => p.locator('#wish details.wl-ours');
		const openOurs = async (p) => {
			await show(p, ours(p).locator('> summary'));
			if (!(await ours(p).evaluate((d) => d.open))) await ours(p).locator('> summary').click();
		};
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Ana');
		await setName(b.page, 'Lee');
		await page.evaluate(() => (location.hash = '#wish'));
		await page.locator('#wish [data-gwish-new]').click();
		await sheet(page).locator('[data-gwish-name]').fill('Demo Ana Place');
		await sheet(page).locator('[data-gwish-save]').click();
		await expect(b.page.locator('#toast')).toContainText('Ana added Demo Ana Place to the wishlist', { timeout: 15_000 });

		// Lee becomes a planner; the sheet counts Ana's place beside her stops
		await claimPlanner(b.page);
		await expect(sheet(b.page).locator('.sync-role')).toContainText('planner');
		await expect(sheet(b.page).locator('.sync-row', { hasText: 'Ana' })).toContainText('1 wishlist place');
		await sheet(b.page).locator('[data-close]').click();

		// a planner may take it off: gone from both phones, and Ana's Recently removed says who
		await b.page.evaluate(() => (location.hash = '#wish'));
		await openOurs(b.page);
		await ours(b.page).locator('.wl-row', { hasText: 'Demo Ana Place' }).click();
		await sheet(b.page).locator('[data-gwish-del]').click();
		await expect(ours(b.page)).toHaveCount(0);
		await expect(ours(page), 'off the phone that added it').toHaveCount(0, { timeout: 15_000 });
		await openSyncSheet(page);
		await expect(sheet(page).locator('.sync-row', { hasText: 'Demo Ana Place' })).toContainText('removed by Lee');
	});

	// ADR-20261128-skip-planned-stops: skipping is open to every phone, not only planners and not only the one that skipped
	test('anyone skips a planned stop: every phone folds it, Recently removed says who, and anyone puts it back', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Lee');
		await skipStop(page, 'd3-s4'); // Day 3's Thermal Valley
		await expect(page.locator('#toast')).toContainText('on everyone’s page');
		await expect(b.page.locator(SKIP.sum('d3')), 'folded on the other phone too').toContainText('1 skipped', { timeout: 15_000 });
		await expect(b.page.locator(SKIP.onString('d3-s4'))).toHaveCount(0);
		await expect(b.page.locator(SKIP.row('d3-s4'))).toContainText('skipped by Lee');
		await expect(b.page.locator('#toast')).toContainText('Lee skipped Thermal Valley');

		// the other phone, no planner and not the one that skipped it, finds it in Recently removed and puts it back
		await openSyncSheet(b.page);
		const gone = sheet(b.page).locator('.sync-row', { hasText: 'Thermal Valley' });
		await expect(gone).toContainText('skipped by Lee');
		await gone.locator('[data-unskip]').click();
		await expect(page.locator(SKIP.fold('d3')), 'back on every phone').toHaveCount(0, { timeout: 15_000 });
		await expect(page.locator(SKIP.onString('d3-s4'))).toHaveCount(1);
	});

	test('“Remove the stops I added” takes only this phone’s; who added what is in the sheet', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Lee');
		await setName(b.page, 'Ana');
		await addByLink(b.page, 'Demo Ana Stop', 'd3', '18:00');
		await addByLink(page, 'Demo Lee One', 'd3', '16:00');
		await addByLink(page, 'Demo Lee Two', 'd3', '17:00');
		await expect(b.page.locator('#d3 .stop.mine')).toHaveCount(3, { timeout: 15_000 });
		await expect(page.locator('#d3 .stop.mine')).toHaveCount(3, { timeout: 15_000 });

		await openSyncSheet(page);
		await expect(sheet(page).locator('.sync-row', { hasText: 'You (Lee)' })).toContainText('2 added stops');
		await expect(sheet(page).locator('.sync-row', { hasText: 'Ana' })).toContainText('1 added stop');
		await expect(sheet(page).locator('[data-mine-clear-dev]'), 'clearing someone else’s is a planner’s').toHaveCount(0);
		await expect(sheet(page).locator('[data-reset-all]'), 'so is resetting everyone’s plan').toHaveCount(0);
		await sheet(page).locator('[data-mine-clear-own]').click();
		await expect(b.page.locator('#d3 .stop.mine'), 'only Ana’s stays').toHaveCount(1, { timeout: 15_000 });
		await expect(b.page.locator('#d3 .stop.mine')).toContainText('Demo Ana Stop');
	});

	test('a planner can put everyone’s plan back; names stay, and Undo restores it', async ({ page }) => {
		await openSync(b.page);
		await openSync(page);
		await setName(page, 'Lee');
		await addByLink(page, 'Demo Reset One', 'd3', '16:00');
		await setName(b.page, 'Ana');
		await claimPlanner(b.page);
		await expect(sheet(b.page).locator('.sync-role')).toContainText('planner');
		await sheet(b.page).locator('[data-close]').click();
		await addByLink(b.page, 'Demo Reset Two', 'd3', '18:00');
		await expect(page.locator('#d3 .stop.mine')).toHaveCount(2, { timeout: 15_000 });

		await openSyncSheet(b.page);
		await sheet(b.page).locator('[data-reset-all]').click();
		await expect(b.page.locator('#toast')).toContainText('Back to the original plan');
		await expect(page.locator('#d3 .stop.mine'), 'gone on every phone').toHaveCount(0, { timeout: 15_000 });
		await b.page.locator('#toast [data-toast-act]').click();
		await expect(page.locator('#d3 .stop.mine'), 'Undo puts both back').toHaveCount(2, { timeout: 15_000 });

		await openSyncSheet(page);
		await expect(sheet(page).locator('[data-sync-name]'), 'the reset leaves names alone').toHaveValue('Lee');
		await sheet(page).locator('[data-close]').click();
		await openSyncSheet(b.page);
		await expect(sheet(b.page).locator('[data-sync-name]')).toHaveValue('Ana');
		await expect(sheet(b.page).locator('.sync-role'), 'and planners').toContainText('planner');
	});

	test('a name field’s Enter saves the name and puts the keyboard away, but not while an input method is composing', async ({
		browser,
		tripNow,
		tripLang,
	}, testInfo) => {
		const c = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang, welcome: true });
		await openSync(c.page);
		const welcome = c.page.locator('#placeSheet [data-sync-welcome]');
		await expect(welcome, 'after the page has drawn').toBeVisible({ timeout: 5_000 });
		const inp = welcome.locator('[data-welcome-name]');
		await inp.fill('Mei');
		// a Chinese name half typed: the input method's Enter picks characters, and saves nothing
		await inp.evaluate((el) => {
			el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
			el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true }));
		});
		await expect(c.page.locator('#placeSheet'), 'still asking').toHaveAttribute('open', '');
		await expect(inp).toBeFocused();
		await inp.press('Enter');
		await expect(c.page.locator('#toast')).toContainText('Name saved');
		await expect(c.page.locator('#placeSheet')).not.toHaveAttribute('open', '');

		// the Group sync sheet's name: its Enter ("done") saves it and lets go of the field
		await openSyncSheet(c.page);
		const name = sheet(c.page).locator('[data-sync-name]');
		await name.fill('Mei Lin');
		await name.press('Enter');
		await expect(name, 'Enter lets go of the field').not.toBeFocused();
		await expect(c.page.locator('#toast')).toContainText('Name saved');
		expect(c.errors).toEqual([]);
		await c.context.close();
	});

	test('a phone’s first open asks for its name once, after the page shows; Not now leaves the bar', async ({
		browser,
		tripNow,
		tripLang,
	}, testInfo) => {
		const c = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang, welcome: true });
		await openSync(c.page);
		const welcome = c.page.locator('#placeSheet [data-sync-welcome]');
		await expect(welcome, 'after the page has drawn').toBeVisible({ timeout: 5_000 });
		await welcome.locator('[data-welcome-name]').fill('Mei');
		await welcome.locator('[data-welcome-save]').click();
		await expect(c.page.locator('#placeSheet')).not.toHaveAttribute('open', '');
		await expect(c.page.locator('#toast')).toContainText('Name saved');
		await expect(c.page.locator('#syncBar')).toBeHidden();
		await c.page.reload();
		await c.page.waitForTimeout(1800);
		await expect(c.page.locator('#placeSheet [data-sync-welcome]'), 'once only').toHaveCount(0);
		expect(c.errors).toEqual([]);
		await c.context.close();

		const d = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang, welcome: true });
		await openSync(d.page);
		await expect(d.page.locator('#placeSheet [data-sync-welcome]')).toBeVisible({ timeout: 5_000 });
		await d.page.locator('#placeSheet [data-sync-welcome] [data-close]').click();
		await expect(d.page.locator('#syncBar'), 'Not now: the bar stays as the reminder').toContainText('Group sync is on');
		await d.page.reload();
		await d.page.waitForTimeout(1800);
		await expect(d.page.locator('#placeSheet [data-sync-welcome]'), 'asked once, not every open').toHaveCount(0);
		expect(d.errors).toEqual([]);
		await d.context.close();
	});

	test('a phone with no name gets a bar that asks for one, and “Later” puts it away', async ({ page }) => {
		await openSync(page);
		const bar = page.locator('#syncBar');
		await expect(bar).toContainText('Group sync is on');
		await bar.locator('[data-sync-later]').click();
		await expect(bar).toBeHidden();
		await page.reload();
		await expect(bar, 'still away after a reload').toBeHidden();

		await openSync(b.page);
		await b.page.locator('#syncBar [data-sync-open]').click();
		const inp = sheet(b.page).locator('[data-sync-name]');
		await inp.fill('Ana');
		await inp.dispatchEvent('change');
		await sheet(b.page).locator('[data-close]').click();
		await expect(b.page.locator('#syncBar')).toBeHidden();
	});

	test('a name given after adding a stop goes on that stop too, on every phone', async ({ page }) => {
		await openSync(b.page);
		await openSync(page, stopLink('Demo Early Stop'));
		await page.locator('#placeSheet [data-mine-import]').click();
		const there = b.page.locator('#d3 .stop.mine', { hasText: 'Demo Early Stop' });
		await expect(there.locator('.mine-tag'), 'no name yet').toHaveText('Added', { timeout: 15_000 });
		await syncRow(page);
		await page.locator('#toc [data-sync-open]').click();
		const name = page.locator('#placeSheet [data-sync-name]');
		await name.fill('Lee');
		await name.dispatchEvent('change');
		await expect(page.locator('#toast')).toContainText('put on the 1 stop you added');
		await expect(there.locator('.mine-tag'), 'the other phone gets the name').toHaveText('Added by Lee', { timeout: 15_000 });
	});

	test('Sync now says it is working, then that it is done, and a second press meanwhile does nothing', async ({ page }) => {
		await openSync(page);
		await syncRow(page);
		await page.locator('#toc [data-sync-open]').click();
		const btn = page.locator('#placeSheet [data-sync-now]');
		await expect(btn).toHaveText('Sync now');
		await btn.click();
		await expect(btn).toHaveAttribute('aria-busy', 'true');
		await expect(btn).toHaveText('Syncing…');
		await expect(btn).toHaveText('Up to date', { timeout: 15_000 });
		await expect(btn).toHaveAttribute('data-state', 'done');
		await btn.click(); // ignored while it shows the result
		await expect(btn).not.toHaveAttribute('aria-busy', 'true');
		await expect(btn).toHaveText('Sync now', { timeout: 5_000 });
		await expect(btn).not.toHaveAttribute('data-state', /./);
	});

	// ADR-20261127-while-away: what the group changed while this phone's page was closed waits on Today, in both
	// languages, until Got it; what changes while the reader is looking stays a toast
	test('what the group changed while a phone was away waits on Today until Got it', async ({ page }) => {
		const syncMetaOf = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(`${k}sync`) || '{}'), STORE_KEY);
		await openSync(b.page);
		await expect.poll(async () => (await syncMetaOf(b.page)).read, { message: 'the second phone has read the group once' }).toBe(true);
		await b.page.goto('about:blank'); // the second phone's page is closed

		await openSync(page);
		await setName(page, 'Ana');
		await addByLink(page, 'Demo Away Stop');
		await expect.poll(() => pendingOf(page), { message: 'the change has reached the group' }).toEqual([]);

		await openSync(b.page);
		const card = b.page.locator('#syncAway');
		await expect(card).toBeAttached();
		await expect(card.locator('.sync-row').first()).toContainText('Ana added Demo Away Stop · Day 3 16:00');
		await expect(card.locator('.wg-n')).toHaveText('1');
		await expect(card.locator('a[href="#d3"]'), 'a way to the day it changed').toHaveCount(1);
		const toastEl = b.page.locator('#toast');
		await expect(toastEl).toContainText('1 change while you were away');
		await toastEl.locator('[data-toast-act]').click();
		await expect(card, 'See goes to the card on Today').toBeInViewport();

		// in the reader's language, whichever it is now, and still there after a reload
		await b.page.locator('#langBtn').click();
		await expect(b.page.locator('#syncAway .sync-row').first()).toContainText('Ana加了「Demo Away Stop」');
		await b.page.locator('#langBtn').click();
		await b.page.reload();
		await expect(b.page.locator('#syncAway')).toBeAttached();

		// Got it: gone, and it stays gone
		await show(b.page, '#syncAway [data-sync-away-ok]');
		await b.page.locator('#syncAway [data-sync-away-ok]').click();
		await expect(b.page.locator('#syncAway')).toHaveCount(0);
		await b.page.reload();
		await expect(b.page.locator('#app [data-sec]').first()).toBeAttached();
		await expect(b.page.locator('#syncAway')).toHaveCount(0);

		// a change while the reader is looking is a toast, not the card
		await addByLink(page, 'Demo Live Stop', 'd3', '17:00');
		await expect(b.page.locator('#d3 .stop.mine', { hasText: 'Demo Live Stop' })).toBeAttached({ timeout: 15_000 });
		await expect(toastEl).toContainText('Ana added Demo Live Stop');
		await expect(b.page.locator('#syncAway')).toHaveCount(0);
	});

	test('when the planner ends sync, the page says so and keeps its own copy', async ({ page, request }, testInfo) => {
		await openSync(page, '#checklist');
		await tick(page, 'before-charter');
		await expect.poll(async () => Object.keys((await stored(request, testInfo)) || {}).length, { timeout: 15_000 }).toBeGreaterThan(0);
		await endSync(request, testInfo);
		await tick(page, 'before-passport');
		await expect(await syncRow(page)).toContainText(/stopped/i, { timeout: 15_000 });
		await page.locator('#toc [data-close]').click();
		await expect(box(page, 'before-charter'), 'what this phone had stays').toBeChecked();
		await expect(box(page, 'before-passport')).toBeChecked();
	});
});

// An approval trip (ADR-20261127-sync-approval): each device signs in on the stand-in's sign-in, asks to join with its
// name, and reads or writes the group's changes only once a planner let it in; the stand-in refuses everything else,
// as the rules do. Tagged @demo for the same reason as above.
const bar = (page) => page.locator('#syncBar');
const WAITING = 'Waiting for a planner to let this device into the group’s changes';
// the device's user id, as its storage keeps its anonymous account
const uidOn = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(`${k}syncAuth`) || '{}').uid || '', STORE_KEY);
// opens the approval page and asks to join with a name; it then waits with the bar and its join code
const askToJoin = async (page, name) => {
	await openApproval(page);
	await setName(page, name);
	await expect(bar(page)).toContainText(WAITING, { timeout: 15_000 });
	return (await bar(page).locator('b').last().textContent()).trim();
};
// what `pnpm sync approve --code … [--planner]` writes from the planner's laptop
const letInFromLaptop = async (request, testInfo, page, { planner = false } = {}) => {
	const uid = await uidOn(page);
	await approvalAdminSet(request, testInfo, {
		[`devices/${uid}/state`]: 'approved',
		[`devices/${uid}/person`]: uid.slice(0, 24),
		...(planner ? { [`planners/${uid}`]: true } : {}),
	});
	await expect(bar(page), 'let in: the bar goes').toBeHidden({ timeout: 15_000 });
};

test.describe('group sync with approval', { tag: '@demo' }, () => {
	test.slow();
	test.skip(() => !hasApprovalPage(), 'the legacy engine has no group sync');
	let b;
	test.beforeEach(async ({ browser, request, tripNow, tripLang, page, context }, testInfo) => {
		await freshApproval(request, testInfo);
		await joinSpace(context, testInfo);
		await skipWelcome(context);
		page.on('dialog', (d) => d.accept());
		b = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang });
		b.page.on('dialog', (d) => d.accept());
	});
	test.afterEach(async () => {
		expect(b.errors, 'the second device threw or logged errors').toEqual([]);
		await b.context.close();
	});

	test('a device asks to join, waits with a bar, and once a planner lets it in, changes flow both ways', async ({ page }) => {
		// the planner's device lets itself in with the planner code: no laptop step
		await askToJoin(page, 'Ana');
		await claimPlanner(page);
		await expect(sheet(page).locator('.sync-role')).toContainText('planner', { timeout: 15_000 });
		await sheet(page).locator('[data-close]').click();
		await expect(bar(page)).toBeHidden();
		await openApproval(page, '#checklist');
		await tick(page, 'before-charter');

		// another device: its own stop stays on it while it waits, and it sees nothing of the group's
		await addByLink(b.page, 'Demo Waiting Stop', 'd3', '16:00', openApproval);
		const code = await askToJoin(b.page, 'Mei');
		expect(code).toMatch(/^\d{4}$/);
		await openApproval(b.page, '#checklist');
		await expect(bar(b.page)).toContainText(code);
		await b.page.waitForTimeout(1500);
		await expect(box(b.page, 'before-charter'), 'no group changes while it waits').not.toBeChecked();
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Waiting Stop' })).toHaveCount(0);

		// the planner sees the request by name, kind and the same join code, and approves it as typed
		await openSyncSheet(page);
		const ask = sheet(page).locator('[data-sync-ask]');
		await expect(ask).toHaveCount(1, { timeout: 15_000 });
		await expect(ask.locator('b').first()).toHaveText(/^Mei · .+/);
		await expect(ask).toContainText(`join code ${code}`);
		await expect(ask.locator('.join-chip .sync-join-code'), 'the code stands out as a chip').toHaveText(code);
		await ask.locator('[data-ask-ok]').click();
		// (no toast check: Mei's waiting stop arrives at once, and its toast takes the place of "Mei is in the group now")
		await expect(sheet(page).locator('[data-sync-ask]')).toHaveCount(0, { timeout: 15_000 });
		await expect(sheet(page).locator('.sync-row > span > b', { hasText: /^Mei$/ })).toBeAttached();
		await sheet(page).locator('[data-close]').click();

		// let in: the bar goes, what waited on it reaches the group, and the group's changes reach it
		await expect(bar(b.page)).toBeHidden({ timeout: 15_000 });
		await expect(box(b.page, 'before-charter'), 'the group’s tick arrives').toBeChecked({ timeout: 15_000 });
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Waiting Stop' }), 'its own stop went to the group').toBeAttached({
			timeout: 15_000,
		});
		await tick(b.page, 'before-passport');
		await openApproval(page, '#checklist');
		await expect(box(page, 'before-passport'), 'and back the other way').toBeChecked({ timeout: 15_000 });
		// once in, its name is the planner's to change
		await openSyncSheet(b.page);
		await expect(sheet(b.page).locator('[data-sync-name]')).toHaveCount(0);
		await expect(sheet(b.page).locator('.sync-name-set')).toContainText('Mei');
	});

	test('a planner edits a request’s name, or puts a device under a person already in the group', async ({
		browser,
		page,
		request,
		tripNow,
		tripLang,
	}, testInfo) => {
		await askToJoin(page, 'Ana');
		await letInFromLaptop(request, testInfo, page, { planner: true }); // the laptop's recovery path
		await askToJoin(b.page, 'Mei');
		await openSyncSheet(page);
		await sheet(page).locator('[data-sync-ask] [data-ask-ok]').click();
		await expect(page.locator('#toast')).toContainText('Mei is in the group now');
		await sheet(page).locator('[data-close]').click();

		// Mei's tablet, typed in lower case: the request offers "Same person as Mei (…)"
		const c = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang });
		try {
			await askToJoin(c.page, 'mei');
			await openSyncSheet(page);
			const same = sheet(page).locator('[data-sync-ask] [data-person]', { hasText: /^Same person as Mei \(/ });
			await expect(same).toHaveCount(1, { timeout: 15_000 });
			await same.click();
			await expect(page.locator('#toast')).toContainText('Another device of Mei is in the group now');
			const mei = sheet(page).locator('.sync-person', { hasText: 'Mei' });
			await expect(mei.locator('.sync-person-h')).toContainText('2 devices');
			await sheet(page).locator('[data-close]').click();
			await expect(bar(c.page)).toBeHidden({ timeout: 15_000 });
			await openSyncSheet(c.page);
			await expect(sheet(c.page).locator('.sync-name-set b'), 'it goes by the person’s name').toHaveText('Mei');
			expect(c.errors).toEqual([]);
		} finally {
			await c.context.close();
		}

		// a request whose name the planner fixes before approving
		const d = await secondPhone(browser, testInfo, { now: tripNow, lang: tripLang });
		try {
			await askToJoin(d.page, 'Kenny boy');
			await openSyncSheet(page);
			const ask = sheet(page).locator('[data-sync-ask]', { hasText: 'Kenny boy' });
			await ask.locator('.sync-ask-more > summary').click();
			await ask.locator('[data-ask-name]').fill('Ken');
			await ask.locator('[data-ask-named]').click();
			await expect(page.locator('#toast')).toContainText('Ken is in the group now');
			await expect(bar(d.page)).toBeHidden({ timeout: 15_000 });
			await openSyncSheet(d.page);
			await expect(sheet(d.page).locator('.sync-name-set b')).toHaveText('Ken', { timeout: 15_000 });
			expect(d.errors).toEqual([]);
		} finally {
			await d.context.close();
		}
	});

	test('someone with the page who isn’t let in reads nothing and writes nothing', async ({ page, request }, testInfo) => {
		await askToJoin(page, 'Ana');
		await letInFromLaptop(request, testInfo, page, { planner: true });
		await addByLink(page, 'Demo Group Stop', 'd3', '16:00', openApproval);
		await expect.poll(async () => Object.keys((await approvalStored(request, testInfo)) || {}).length, { timeout: 15_000 }).toBeGreaterThan(0);

		// a stranger opens the page: it signs in and asks, but sees none of the group's changes, and sends none of its own
		await addByLink(b.page, 'Demo Stranger Stop', 'd3', '17:00', openApproval);
		await askToJoin(b.page, 'Stranger');
		await b.page.reload();
		await expect(b.page.locator('#app [data-sec]').first()).toBeAttached();
		await b.page.waitForTimeout(1500);
		await expect(b.page.locator('#d3 .stop.mine', { hasText: 'Demo Group Stop' })).toHaveCount(0);
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Stranger Stop' })).toHaveCount(0);
		const strangerDev = (await uidOn(b.page)).slice(0, 24);
		const recs = Object.values((await approvalStored(request, testInfo)) || {});
		expect(
			recs.filter((x) => x.d === strangerDev),
			'nothing from it in the database',
		).toEqual([]);
		// the database itself refuses it: with its own sign-in, and with none at all
		const ns = (await b.context.cookies()).find((x) => x.name === 'rtdb_ns').value;
		const token = await b.page.evaluate((k) => JSON.parse(localStorage.getItem(`${k}syncAuth`) || '{}').id || '', STORE_KEY);
		const at = (p, auth = '') => `/__rtdb/trips/${approvalConfig().trip}/${p}.json?ns=${ns}${auth ? `&auth=${auth}` : ''}`;
		const rec = { ['x'.repeat(22)]: { c: 'aaaa.bbbb', u: Date.now(), d: strangerDev } };
		for (const auth of [token, '']) {
			const who = auth ? 'signed in' : 'signed out';
			expect((await request.get(at('r', auth))).status(), `${who}: no reading the records`).toBe(401);
			expect((await request.get(at('devices', auth))).status(), `${who}: nor the devices`).toBe(401);
			expect((await request.patch(at('r', auth), { data: JSON.stringify(rec) })).status(), `${who}: no writing a record`).toBe(401);
		}
	});

	test('a blocked device is refused by the database, and its bar says so', async ({ page, request }, testInfo) => {
		await askToJoin(page, 'Ana');
		await letInFromLaptop(request, testInfo, page, { planner: true });
		await askToJoin(b.page, 'Tester');
		await letInFromLaptop(request, testInfo, b.page);
		await addByLink(b.page, 'Demo Tester Stop', 'd3', '16:00', openApproval);
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Tester Stop' })).toBeAttached({ timeout: 15_000 });

		await openSyncSheet(page);
		await sheet(page).locator('.sync-row', { hasText: 'Tester' }).locator('[data-block-set]').click();
		await expect(page.locator('#toast')).toContainText('Blocked Tester');
		await sheet(page).locator('[data-close]').click();
		await expect(page.locator('#d3 .stop.mine', { hasText: 'Demo Tester Stop' }), 'its stop goes back for everyone').toHaveCount(0);
		const uid = await uidOn(b.page);
		await expect.poll(async () => (await approvalStored(request, testInfo, `devices/${uid}`))?.state, { timeout: 15_000 }).toBe('blocked');

		await expect(bar(b.page), 'the blocked device is told').toContainText('This device is blocked', { timeout: 15_000 });
		// what it does next waits on it; the database takes nothing from it
		const before = Object.keys((await approvalStored(request, testInfo)) || {}).length;
		await openApproval(b.page, '#checklist');
		await tick(b.page, 'before-passport');
		await b.page.evaluate(() => new Promise((r) => setTimeout(r, 600)));
		expect(Object.keys((await approvalStored(request, testInfo)) || {}).length).toBe(before);

		// unblocked: what waited goes
		await openSyncSheet(page);
		await sheet(page).locator('[data-fold="blocked"] > summary').click();
		await sheet(page).locator('.sync-row', { hasText: 'Tester' }).locator('[data-block-drop]').click();
		await expect.poll(async () => (await approvalStored(request, testInfo, `devices/${uid}`))?.state, { timeout: 15_000 }).not.toBe('blocked');
		// the waiting tick can land at once and its toast replace "Unblocked Tester": either says the unblock worked
		await expect(page.locator('#toast')).toContainText(/Unblocked Tester|Tester ticked/);
		await sheet(page).locator('[data-close]').click();
		await openApproval(page, '#checklist');
		await expect(box(page, 'before-passport'), 'unblocked: what waited arrives').toBeChecked({ timeout: 20_000 });
	});

	test('without the proof in the database, the planner code lets no device in', async ({ page, request }, testInfo) => {
		await freshApproval(request, testInfo, { proof: false });
		await askToJoin(page, 'Ana');
		await claimPlanner(page);
		await expect(page.locator('#toast')).toContainText('The database didn’t take the planner code', { timeout: 15_000 });
		await expect(sheet(page).locator('.sync-role')).toHaveCount(0);
		await sheet(page).locator('[data-close]').click();
		await expect(bar(page)).toContainText(WAITING);
	});
});
