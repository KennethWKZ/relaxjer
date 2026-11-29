// .claude/hooks/guard-publish.mjs: publishing has one door. A plain `pnpm publish:trip …` passes (the settings "ask"
// rule then prompts the planner); every other route to the script, the share or the secrets is denied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const hook = path.join(root, '.claude', 'hooks', 'guard-publish.mjs');
const decide = (toolInput) => {
	const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_input: toolInput }), encoding: 'utf8' });
	assert.equal(r.status, 0, r.stderr);
	return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : 'pass';
};

test('guard-publish: the plain package script passes, to meet the settings ask rule', () => {
	const settings = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'settings.json'), 'utf8'));
	assert.ok(settings.permissions.ask.includes('Bash(pnpm publish:trip:*)'), 'the ask rule the door leads to');
	for (const command of ['pnpm publish:trip trips/demo', 'pnpm publish:trip trips/demo --dry-run', ' pnpm publish:trip trips/demo --check '])
		assert.equal(decide({ command }), 'pass', command);
});

test('guard-publish: every other route is denied', () => {
	for (const command of [
		'node scripts/publish-trip.mjs trips/demo',
		'pnpm run publish:trip trips/demo',
		'pnpm exec node scripts/publish-trip.mjs trips/demo',
		'npx tsx scripts/publish-trip.mjs trips/demo',
		`node -e "import('./scripts/publish-trip.mjs')"`,
		'npm run publish:trip -- trips/demo',
		'cd /tmp && pnpm publish:trip trips/demo',
		'pnpm publish:trip trips/demo; echo done',
		'pnpm publish:trip $(echo trips/demo)',
		'lavish-axi share x.html --site abc123de --update-key "$K"',
		'cat ~/.config/relaxjer/publish/demo.txt',
		'security find-generic-password -s relaxjer-publish -a demo -w',
		// a flag that takes a value, and a read-only command that runs another inside it
		'node -r ./x.cjs scripts/publish-trip.mjs trips/demo',
		'node --env-file .env scripts/publish-trip.mjs trips/demo',
		'echo "$(node scripts/publish-trip.mjs trips/demo)"',
		'cat `node scripts/publish-trip.mjs trips/demo`',
		'cat <(node scripts/publish-trip.mjs trips/demo)',
	])
		assert.equal(decide({ command }), 'deny', command);
	assert.equal(decide({ command: 'node scripts/publish-trip.mjs trips/demo', description: 'x', timeout_ms: 1000 }), 'deny', 'Monitor');
	assert.equal(decide({ code: "import('./scripts/publish-trip.mjs')" }), 'deny', 'ctx_execute code');
	assert.equal(decide({ path: '/x/.config/relaxjer/publish/demo.txt', code: 'print(1)' }), 'deny', 'ctx_execute_file path');
	assert.equal(decide({ commands: [{ label: 'x', command: 'pnpm publish:trip trips/demo' }] }), 'deny', 'ctx_batch_execute');
});

test('guard-publish: the shell guards also see the Monitor tool, which runs a command too', () => {
	const settings = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'settings.json'), 'utf8'));
	for (const script of ['guard-bash.mjs', 'guard-publish.mjs']) {
		const group = settings.hooks.PreToolUse.find((g) => g.hooks.some((h) => h.command.includes(script)));
		for (const tool of ['Bash', 'Monitor']) assert.match(tool, new RegExp(`^(${group.matcher})$`), `${script} misses ${tool}`);
	}
});

test('guard-publish: work on the script itself is not publishing', () => {
	for (const command of [
		'git add scripts/publish-trip.mjs',
		'pnpm exec prettier --write scripts/publish-trip.mjs',
		'pnpm test',
		'pnpm build --trip trips/demo --keys ~/.config/relaxjer/google.json',
		'grep -n "pnpm publish:trip" .agents/skills/publish-htmlapp/SKILL.md',
		'sed -n 1,30p scripts/publish-trip.mjs',
		'git show fb7b7a9 -- scripts/publish-trip.mjs | head',
		'rg "lavish-axi share .* --update-key" knowledge',
		"git commit -F - -- scripts/publish-trip.mjs <<'EOF'\nfeat: pnpm publish:trip trips/demo now asks\nEOF",
		'node --test tests/unit/publish.test.mjs',
	])
		assert.equal(decide({ command }), 'pass', command);
});

test('guard-publish: the scheduled job is launchd only; a session may run its --dry-run (ADR-20261129-autopilot)', () => {
	for (const command of [
		'node scripts/autopilot/run.mjs --trip trips/demo --dry-run',
		'node scripts/autopilot/run.mjs --trip trips/demo --mode full --dry-run --no-agent',
		'pnpm autopilot --trip trips/demo --dry-run',
		'rg autopilot scripts',
		'node --test tests/unit/autopilot.test.mjs',
		'pnpm autopilot:launchd --trip trips/demo',
		'cd scripts/autopilot && node run.mjs --trip ../../trips/demo --dry-run',
		'node --test tests/unit/autopilot.test.mjs tests/unit/clock.test.mjs',
		'pnpm --silent autopilot --trip trips/demo --mode hourly --dry-run --now 2030-02-02T04:20:00Z > /tmp/ap.log 2>&1; echo $?',
		'nice -n 10 pnpm autopilot --trip trips/demo --dry-run',
		"git commit -F - <<'EOF'\nfix: the autopilot no longer runs under bash -c\nEOF",
	])
		assert.equal(decide({ command }), 'pass', command);
	for (const command of [
		'node scripts/autopilot/run.mjs --trip trips/demo',
		'node scripts/autopilot/run.mjs --trip trips/demo --mode full',
		'pnpm autopilot --trip trips/demo',
		'cd /tmp && node /x/scripts/autopilot/run.mjs --trip trips/demo',
		'cd scripts/autopilot && node run.mjs --trip ../../trips/demo',
		'cd scripts/autopilot\nnode ./run.mjs --trip ../../trips/demo',
		'env -C scripts/autopilot node run.mjs --trip ../../trips/demo',
		'node scripts/autopilot/./run.mjs --trip trips/demo',
		'node scripts//autopilot//run.mjs --trip trips/demo',
		'node scripts/autopilot/run.mjs --trip trips/demo --dry-run; node scripts/autopilot/run.mjs --trip trips/demo',
		// a --dry-run that never reaches the script: in a comment, after a `&`, or handed to a wrapper
		'node scripts/autopilot/run.mjs --trip trips/demo # --dry-run',
		'node scripts/autopilot/run.mjs --trip trips/demo & echo --dry-run',
		'bash -c "node scripts/autopilot/run.mjs --trip trips/demo" --dry-run',
		`sh -c 'pnpm autopilot --trip trips/demo' x --dry-run`,
		'eval "pnpm autopilot --trip trips/demo" --dry-run',
		'echo "node scripts/autopilot/run.mjs --trip trips/demo" | sh',
		'echo trips/demo | xargs -I{} node scripts/autopilot/run.mjs --trip {} --dry-run-not',
		"bash <<'EOF'\nnode scripts/autopilot/run.mjs --trip trips/demo\nEOF",
		"cd scripts/autopilot && bash <<< 'node run.mjs --trip ../../trips/demo'",
		`node -e "import('./scripts/autopilot/run.mjs')" --dry-run`,
		'node scripts/autopilot/run.mjs --trip "$T" --dry-run',
		// the package script with options before its name, or through node's own script runner
		'pnpm --silent autopilot --trip trips/demo',
		'pnpm run --silent autopilot --trip trips/demo',
		'pnpm --dir /x autopilot --trip trips/demo',
		'npm run-script autopilot -- --trip trips/demo',
		'node --run autopilot -- --trip trips/demo',
		// faking what the script's own check reads (launchd.mjs isLaunchdRun)
		'RELAXJER_AUTOPILOT_JOB=local.relaxjer.autopilot.demo node x.mjs',
		'export RELAXJER_AUTOPILOT_JOB=x',
		'CLAUDECODE= node x.mjs',
		'unset CLAUDECODE; node x.mjs',
		'env -u CLAUDECODE node x.mjs',
		'env -i PATH=/usr/bin node x.mjs',
	])
		assert.equal(decide({ command }), 'deny', command);
	assert.equal(decide({ code: "spawn('node', ['scripts/autopilot/run.mjs'])" }), 'deny', 'a context-mode shell naming it');
});
