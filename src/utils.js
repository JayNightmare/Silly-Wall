import { customAlphabet } from "nanoid";

const codeAlphabet = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

export function newSessionId() {
	return codeAlphabet();
}

export function newPollId() {
	return `poll_${Date.now().toString(36)}`;
}

export function newGameId() {
	return `game_${Date.now().toString(36)}`;
}

export function clampVibe(value) {
	const num = Number(value);
	if (Number.isNaN(num)) {
		return 50;
	}
	return Math.max(0, Math.min(100, num));
}

export function normalizeColor(value) {
	const color = String(value || "").trim();
	if (/^#[0-9a-fA-F]{6}$/.test(color)) {
		return color;
	}
	return "#12c2e9";
}

export function normalizeDisplayName(value) {
	const name = String(value || "").trim();
	return name.slice(0, 24) || "Silly Human";
}

export function normalizeEmoji(value) {
	const emoji = String(value || "").trim();
	return emoji.slice(0, 4) || "🙂";
}

export function normalizeBio(value) {
	return String(value || "").slice(0, 120);
}
