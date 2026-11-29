// PreToolUse (Bash, Monitor and context-mode's shells): publishing reaches the group, so it has exactly one door. A plain
// `pnpm publish:trip …` passes here and meets the settings.json "ask" rule, which prompts the planner in every mode.
// Every other route to the script, the share or the publish secrets is denied, since a hook "ask" isn't documented to
// prompt in bypass mode but a deny holds in all of them. The planner's own `!` commands don't go through hooks.
import { readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}').tool_input || {};
const cmd = typeof input.command === 'string' ? input.command : '';
// Bash sends `command`; ctx_execute `code`; ctx_execute_file `path` and `code`; ctx_batch_execute `commands[].command`
const text = JSON.stringify(input);
// the one door: the package script alone, with plain arguments (no chaining, substitution or redirects)
const plain = /^\s*pnpm\s+publish:trip(\s+[\w./-]+)*\s*$/.test(cmd) && input.code == null && input.commands == null;
// Bash and Monitor: look at each command in the line, skipping heredoc bodies (a commit message may name the script) and
// parts that only read (grep, cat, sed -n, git show…). A part that substitutes a command (`$( )`, backticks, `<( )`)
// runs it, so it isn't read-only. Code in a context-mode shell can run the script any way: any mention counts.
const READ_ONLY = /^(grep|rg|cat|head|tail|less|more|wc|ls|stat|file|echo|printf|sed\s+-n|git\s+(show|log|diff|grep|blame|status))\b/;
const RUNS_INSIDE = /\$\(|`|[<>]\(/;
const noHeredocs = cmd.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2[ \t]*(?=\n|$)/g, ' ');
const parts = noHeredocs
	.split(/&&|\|\||[;|\n]/)
	.map((p) => p.trim())
	.filter((p) => p && !(READ_ONLY.test(p) && !RUNS_INSIDE.test(p)));
const shellCode = input.code != null || input.commands != null;
const acts = (re) => (shellCode ? re.test(text) : parts.some((p) => re.test(p)));
// the scheduled job under any spelling: its path with `//` or `/./` in it, the package script, or a JS runtime starting
// a run(.mjs) from inside its folder (`cd scripts/autopilot && node run.mjs`, `env -C scripts/autopilot node run.mjs`)
const norm = (s) => s.replace(/\/(\.\/)+/g, '/').replace(/\/{2,}/g, '/');
const inAutopilot = /\b(cd|pushd)\s+[^\s;&|]*autopilot|-C\s+[^\s;&|]*autopilot/.test(noHeredocs);
const runsAutopilot = (p) =>
	/autopilot\/run(\.mjs)?\b/.test(norm(p)) ||
	/\b(pnpm|npm|yarn|bun|node)\b(\s+\S+)*?\s+((run|run-script)\s+)?autopilot(\s|$)/.test(p) ||
	(/\b(node|bun|deno|tsx)\b(\s+\S+)*?\s+(\S*\/)?run(\.mjs)?(\s|$)/.test(p) && (inAutopilot || /autopilot/.test(p)));
// its --dry-run passes only as a plain command whose own arguments carry the flag: the package script or a runtime on
// run(.mjs), plain words (no quotes, `$`, `#` comment, `&` or `;`), and at most an output redirect. So a `--dry-run` in a
// comment, after a `&` or handed to a wrapper (`bash -c "…" --dry-run`) doesn't count
const WORD = String.raw`[\w./:=+@-]+`;
const DRY_SHAPE = new RegExp(
	String.raw`^(nice\s+(-n\s*)?-?\d+\s+)?(pnpm(\s+--silent)?(\s+run)?\s+autopilot|(node|bun)(\s+--?[\w-]+)*\s+[\w./-]*run(\.mjs)?)` +
		String.raw`(\s+${WORD})*(\s+(\d?>>?|&>)\s*[\w./-]+|\s+\d>&\d)*$`,
);
const dryOnly = (p) => DRY_SHAPE.test(p) && /(^|\s)--dry-run(\s|$)/.test(p);
// a command that hands text to another shell or interpreter (`bash -c`, `eval`, a pipe into a shell, a heredoc fed to
// one, xargs) can run what the parts above can't see: then any mention of the autopilot counts. A wrapper file that
// imports it is beyond a guard that reads the command line (ADR-20261129-autopilot, Security)
const SHELLS = String.raw`(sh|bash|zsh|dash|ksh|fish|node|bun|deno|tsx|python3?|perl|ruby|osascript)`;
const wraps =
	new RegExp(
		String.raw`\|\s*(\S*\/)?(${SHELLS}|xargs|env|nice|nohup|timeout|time)\b|\b${SHELLS}\s+(-\S+\s+)*-\w*c\b|\b(eval|source|xargs)\b|(^|[;&|(\s])\.\s+\S|<<<`,
	).test(noHeredocs) || new RegExp(String.raw`(^|\n)[^\n]*\b${SHELLS}\b[^\n]*<<`).test(cmd);

const RULES = [
	// running it: a JS runtime pointed at the file (after any flags, with or without values, or inline code naming it),
	// or the package script under another spelling. `pnpm exec prettier … publish-trip.mjs` only touches the file
	[
		acts(shellCode ? /publish[-:]trip/ : /\b(node|bun|deno|tsx)\b(\s+\S+)*?\s+\S*publish-trip\b|\b(pnpm|npm|yarn|bun)\b(\s+\S+)*?\s+publish:trip\b/),
		'runs the publish script another way',
	],
	[acts(/lavish-axi\b.*\bshare\b.*--update-key/), 'republishes a live page directly'],
	// the trip's scheduled job publishes unattended (ADR-20261129-autopilot): launchd only. A session may run its
	// --dry-run, which builds but never publishes or pays Google; any other run is denied
	[
		shellCode ? /autopilot\/run/.test(norm(text)) : (wraps && /autopilot/.test(norm(cmd))) || parts.some((p) => runsAutopilot(p) && !dryOnly(p)),
		'runs the scheduled publish job (launchd only; a session may run it with --dry-run)',
	],
	// the script's own check (scripts/autopilot/launchd.mjs isLaunchdRun) reads the launchd job's marker and Claude
	// Code's CLAUDECODE: a session setting the one or clearing the other is reaching for the real run
	[
		acts(/RELAXJER_AUTOPILOT_JOB|\bCLAUDECODE\s*=|(\bunset|\s-u)\s+CLAUDECODE\b|\benv\s+(-\S+\s+)*-i\b/),
		'fakes the scheduled job’s marker (the autopilot publishes only when launchd starts it)',
	],
	// the secrets folder: even reading it is refused, whatever the tool
	[/\.config\/relaxjer\/publish/.test(text), 'touches the publish secrets'],
	[acts(/\bfind-generic-password\b.*relaxjer-publish/), 'reads the publish key from the Keychain'],
];

const hit = !plain && RULES.find(([on]) => on);
if (hit)
	process.stdout.write(
		JSON.stringify({
			hookSpecificOutput: {
				hookEventName: 'PreToolUse',
				permissionDecision: 'deny',
				permissionDecisionReason:
					`Publishing guard (.claude/hooks/guard-publish.mjs): this ${hit[1]}. Publishing reaches the group, so it has one ` +
					'door: run `pnpm publish:trip trips/<slug>` on its own in Bash, and the planner approves it (publish-htmlapp skill).',
			},
		}),
	);
