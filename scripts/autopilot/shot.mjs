// The autopilot agent's one shell command (ADR-20261129-autopilot, amendment 2026-11-30): a ccs-browser screenshot too
// big to come back inline is saved by Claude Code as text (tool-results/mcp-ccs-browser-browser_take_screenshot-….txt,
// the image as base64). This decodes it into a picture the agent can Read: a New Year calendar that is an image or a PDF.
//   node scripts/autopilot/shot.mjs <that .txt file>
// It reads only such a file, writes only into .cache/shots/ (ignored by git, outside every trip folder), and prints the
// picture's path and size. Nothing leaves the laptop.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SHOTS = path.join(ROOT, '.cache', 'shots');
/** the name Claude Code gives a screenshot it saved as text, and nothing else */
export const SAVED = /^mcp-ccs-browser-browser_take(?:_element)?_screenshot-[\w.-]{1,80}\.txt$/;
/** the tallest picture worth reading whole: past it, a screenshot of the visible screen or one element reads better */
export const MAX_SIDE = 8000;

/** is this a screenshot Claude Code saved as text? Its name, and a tool-results folder */
export function isSavedShot(file) {
	return SAVED.test(path.basename(file)) && path.basename(path.dirname(file)) === 'tool-results';
}

/** the picture in a saved screenshot: { ext, bytes, width, height }, or null when there's none */
export function decodeShot(text) {
	const m = String(text).match(/(iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/]{100,}={0,2}/);
	if (!m) return null;
	const bytes = Buffer.from(m[0], 'base64');
	if (m[1] === 'iVBORw0KGgo') {
		if (bytes.length < 24 || bytes.toString('latin1', 12, 16) !== 'IHDR') return null;
		return { ext: 'png', bytes, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
	}
	// a JPEG's size sits in its first start-of-frame segment
	for (let i = 2; i + 9 < bytes.length;) {
		if (bytes[i] !== 0xff) return null;
		const marker = bytes[i + 1];
		if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
			return { ext: 'jpg', bytes, width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) };
		i += 2 + bytes.readUInt16BE(i + 2);
	}
	return null;
}

/** decode one saved screenshot into .cache/shots/; returns the line to print */
export function saveShot(file, { dir = SHOTS } = {}) {
	if (!isSavedShot(file)) throw new Error('not a screenshot Claude Code saved as text (tool-results/mcp-ccs-browser-browser_take_screenshot-….txt)');
	const shot = decodeShot(fs.readFileSync(file, 'utf8'));
	if (!shot) throw new Error('no PNG or JPEG picture found in that file');
	fs.mkdirSync(dir, { recursive: true });
	const out = path.join(dir, `${path.basename(file, '.txt')}.${shot.ext}`);
	fs.writeFileSync(out, shot.bytes);
	const big = Math.max(shot.width, shot.height) > MAX_SIDE;
	return `${out} (${shot.width}×${shot.height})${big ? ': too big to read whole; take a screenshot without fullPage, or of one element' : ''}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
	try {
		console.log(saveShot(process.argv[2] || ''));
	} catch (e) {
		console.error(`shot: ${e.message}`);
		process.exit(1);
	}
}
