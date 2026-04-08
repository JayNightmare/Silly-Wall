const els = {
	modeBadge: document.getElementById("modeBadge"),
	connectionBadge: document.getElementById("connectionBadge"),
	desktopPane: document.getElementById("desktopPane"),
	mobilePane: document.getElementById("mobilePane"),

	createSessionBtn: document.getElementById("createSessionBtn"),
	joinAsControllerBtn: document.getElementById("joinAsControllerBtn"),
	sessionMeta: document.getElementById("sessionMeta"),
	qrImage: document.getElementById("qrImage"),
	copyJoinBtn: document.getElementById("copyJoinBtn"),
	usersGrid: document.getElementById("usersGrid"),
	reactionTarget: document.getElementById("reactionTarget"),
	reactionBar: document.getElementById("reactionBar"),
	pollQuestionInput: document.getElementById("pollQuestionInput"),
	pollOptionsInput: document.getElementById("pollOptionsInput"),
	createPollBtn: document.getElementById("createPollBtn"),
	desktopPollView: document.getElementById("desktopPollView"),
	startGameBtn: document.getElementById("startGameBtn"),
	desktopGameView: document.getElementById("desktopGameView"),

	mobileSessionInput: document.getElementById("mobileSessionInput"),
	joinSessionBtn: document.getElementById("joinSessionBtn"),
	mobileControllerToggle: document.getElementById(
		"mobileControllerToggle",
	),
	startScanBtn: document.getElementById("startScanBtn"),
	stopScanBtn: document.getElementById("stopScanBtn"),
	scannerHost: document.getElementById("scannerHost"),
	joinStatus: document.getElementById("joinStatus"),

	profilePreview: document.getElementById("profilePreview"),
	nameInput: document.getElementById("nameInput"),
	colorInput: document.getElementById("colorInput"),
	emojiInput: document.getElementById("emojiInput"),
	bioInput: document.getElementById("bioInput"),
	vibeInput: document.getElementById("vibeInput"),
	saveProfileBtn: document.getElementById("saveProfileBtn"),
	mobileReactionPicker: document.getElementById("mobileReactionPicker"),
	mobileRandomReactionBtn: document.getElementById(
		"mobileRandomReactionBtn",
	),
	mobileHypeAllBtn: document.getElementById("mobileHypeAllBtn"),
	mobileChaosPollBtn: document.getElementById("mobileChaosPollBtn"),
	mobileTurboTapBtn: document.getElementById("mobileTurboTapBtn"),
	mobileActionHint: document.getElementById("mobileActionHint"),

	reactionsFeed: document.getElementById("reactionsFeed"),
	mobilePollView: document.getElementById("mobilePollView"),
	mobileGameView: document.getElementById("mobileGameView"),
	tapBtn: document.getElementById("tapBtn"),
	fxLayer: document.getElementById("fxLayer"),
};

const state = {
	mode: "desktop",
	sessionId: null,
	userId: null,
	token: null,
	role: "viewer",
	sessionState: null,
	selectedUserId: null,
	socket: null,
	reactions: [],
	scanner: null,
};

const PROFILE_FIELDS = [
	els.nameInput,
	els.colorInput,
	els.emojiInput,
	els.bioInput,
	els.vibeInput,
];

const PARTY_EMOJIS = ["🔥", "🎉", "💥", "🧠", "🛸", "💫", "⚡️", "😎"];

const gameTicker = setInterval(renderGameViews, 1000);
window.addEventListener("beforeunload", () => clearInterval(gameTicker));

function makeDeviceId() {
	const current = localStorage.getItem("silly:deviceId");
	if (current) {
		return current;
	}
	const fresh = `d_${crypto.randomUUID()}`;
	localStorage.setItem("silly:deviceId", fresh);
	return fresh;
}

const deviceId = makeDeviceId();

function currentMode() {
	const width = window.innerWidth;
	const height = window.innerHeight;
	const aspectRatio = height / Math.max(width, 1);
	const portraitAspect = aspectRatio > 1.05;
	const handheldSized = Math.min(width, height) <= 1024;
	return portraitAspect && handheldSized ? "mobile" : "desktop";
}

function setMode() {
	state.mode = currentMode();
	document.body.dataset.mode = state.mode;
	els.modeBadge.textContent =
		state.mode === "mobile"
			? "Mobile Profile Mode"
			: "Desktop Wall Mode";
}

window.addEventListener("resize", setMode);
window.addEventListener("orientationchange", setMode);
setMode();

function toast(message) {
	els.joinStatus.textContent = message;
}

async function api(path, options = {}) {
	const response = await fetch(path, {
		method: options.method || "GET",
		headers: {
			"Content-Type": "application/json",
			...(options.headers || {}),
		},
		body: options.body ? JSON.stringify(options.body) : undefined,
	});

	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		throw new Error(
			data.error || `Request failed (${response.status})`,
		);
	}

	return response.json();
}

function updateConnectionBadge(isOnline) {
	els.connectionBadge.textContent = isOnline
		? "Realtime Connected"
		: "Offline";
	els.connectionBadge.classList.toggle("muted", !isOnline);
}

function renderSessionMeta(joinUrl) {
	if (!state.sessionId) {
		els.sessionMeta.classList.add("empty");
		els.sessionMeta.textContent = "No active session yet.";
		els.copyJoinBtn.disabled = true;
		els.qrImage.style.display = "none";
		return;
	}

	els.sessionMeta.classList.remove("empty");
	const roleLabel = state.role === "controller" ? "controller" : "viewer";
	els.sessionMeta.innerHTML = `
    <div><strong>Code:</strong> ${state.sessionId}</div>
    <div><strong>You:</strong> ${state.userId}</div>
    <div><strong>Role:</strong> ${roleLabel}</div>
  `;

	const url =
		joinUrl ||
		`${window.location.origin}/?session=${state.sessionId}`;
	els.copyJoinBtn.dataset.joinUrl = url;
	els.copyJoinBtn.disabled = false;
}

function profileOf(user) {
	return (
		user?.profile || {
			displayName: "Silly Human",
			color: "#12c2e9",
			emoji: "🙂",
			bio: "",
			vibe: 50,
		}
	);
}

function currentUserInSession() {
	return (state.sessionState?.users || []).find(
		(u) => u.userId === state.userId,
	);
}

function profileInputsFocused() {
	return PROFILE_FIELDS.some((field) => field === document.activeElement);
}

function profileFromInputs(fallback) {
	return {
		displayName: els.nameInput.value || fallback.displayName,
		color: els.colorInput.value || fallback.color,
		emoji: els.emojiInput.value || fallback.emoji,
		bio: els.bioInput.value || fallback.bio,
		vibe: Number(els.vibeInput.value || fallback.vibe),
	};
}

function renderProfilePreview(profile) {
	els.profilePreview.innerHTML = `
    <div style="display:flex;align-items:center;gap:.65rem;">
      <div style="width:42px;height:42px;border-radius:50%;background:${profile.color};display:grid;place-items:center;font-size:1.35rem;">${profile.emoji}</div>
      <div>
        <strong>${escapeHtml(profile.displayName)}</strong>
        <div class="muted-line" style="margin:0;">Energy ${profile.vibe}</div>
      </div>
    </div>
    <p class="muted-line">${escapeHtml(profile.bio || "No bio yet.")}</p>
  `;
}

function renderUsersGrid() {
	const users = state.sessionState?.users || [];
	if (users.length === 0) {
		els.usersGrid.innerHTML =
			"<p class='muted-line'>No users yet. Share the QR code.</p>";
		return;
	}

	els.usersGrid.innerHTML = users
		.map((user) => {
			const p = profileOf(user);
			const selected =
				user.userId === state.selectedUserId
					? "selected"
					: "";
			return `
      <button class="user-tile ${selected}" data-user-id="${user.userId}" style="background:linear-gradient(180deg, ${p.color}22, transparent)">
        <div>
          <div class="user-name">${p.emoji} ${escapeHtml(p.displayName)}</div>
          <div class="user-badge">${user.userId}</div>
          <div class="user-badge">${user.role} ${user.online ? "• online" : "• away"}</div>
        </div>
        <small>${escapeHtml((p.bio || "").slice(0, 46))}</small>
      </button>
      `;
		})
		.join("");

	[...els.usersGrid.querySelectorAll(".user-tile")].forEach((tile) => {
		tile.addEventListener("click", () => {
			state.selectedUserId = tile.dataset.userId;
			renderUsersGrid();
			const user = users.find(
				(item) => item.userId === state.selectedUserId,
			);
			const p = profileOf(user);
			els.reactionTarget.textContent = `Reaction target: ${p.emoji} ${p.displayName}`;
		});
	});
}

function renderProfileEditor() {
	const user = currentUserInSession();
	const p = profileOf(user);
	if (!profileInputsFocused()) {
		els.nameInput.value = p.displayName;
		els.colorInput.value = p.color;
		els.emojiInput.value = p.emoji;
		els.bioInput.value = p.bio;
		els.vibeInput.value = String(p.vibe);
		renderProfilePreview(p);
		return;
	}

	renderProfilePreview(profileFromInputs(p));
}

function userLabel(userId) {
	const users = state.sessionState?.users || [];
	const user = users.find((item) => item.userId === userId);
	if (!user) {
		return userId;
	}
	const profile = profileOf(user);
	return `${profile.emoji} ${profile.displayName}`;
}

function otherUsersInSession() {
	const users = state.sessionState?.users || [];
	return users.filter((user) => user.userId !== state.userId);
}

function randomPartyEmoji() {
	return PARTY_EMOJIS[Math.floor(Math.random() * PARTY_EMOJIS.length)];
}

function burstEmoji(emoji, count = 8) {
	if (!els.fxLayer) {
		return;
	}
	for (let i = 0; i < count; i += 1) {
		const pop = document.createElement("span");
		pop.className = "emoji-pop";
		pop.textContent = emoji;
		pop.style.left = `${8 + Math.random() * 84}%`;
		pop.style.bottom = `${10 + Math.random() * 18}%`;
		pop.style.animationDelay = `${Math.random() * 180}ms`;
		pop.style.fontSize = `${1.1 + Math.random() * 1.2}rem`;
		els.fxLayer.appendChild(pop);
		setTimeout(() => pop.remove(), 950);
	}
}

function sendReaction(toUserId, emoji) {
	if (!state.socket || !toUserId) {
		return;
	}
	state.socket.emit("reaction:send", {
		toUserId,
		emoji: emoji || randomPartyEmoji(),
	});
}

function renderActionControls() {
	const connected = Boolean(state.socket && state.socket.connected);
	const others = otherUsersInSession();
	const hasOthers = others.length > 0;

	els.mobileRandomReactionBtn.disabled = !connected || !hasOthers;
	els.mobileHypeAllBtn.disabled = !connected || !hasOthers;
	els.mobileChaosPollBtn.disabled = !connected;
	els.mobileTurboTapBtn.disabled = !connected;

	if (!connected) {
		els.mobileActionHint.textContent =
			"Join a session to unlock the chaos panel.";
		return;
	}

	if (!hasOthers) {
		els.mobileActionHint.textContent =
			"You are in. Waiting for more players to join.";
		return;
	}

	els.mobileActionHint.textContent = `${others.length} target${others.length === 1 ? "" : "s"} ready for silliness.`;
}

function renderPoll(target, isMobile) {
	const poll = state.sessionState?.poll;
	if (!poll) {
		target.innerHTML = "<p class='muted-line'>No active poll.</p>";
		return;
	}

	const total = poll.totalVotes || 0;
	const optionsMarkup = poll.options
		.map((opt, idx) => {
			const count = poll.tally?.[idx] || 0;
			const ratio =
				total > 0
					? Math.round((count / total) * 100)
					: 0;
			const voteBtn = isMobile
				? `<button class='btn vote-btn' data-vote='${idx}'>Vote</button>`
				: "";
			return `
      <div class='poll-option'>
        <div style='display:flex;justify-content:space-between;gap:.6rem;align-items:center;'>
          <strong>${escapeHtml(opt)}</strong>
          <span>${count} (${ratio}%)</span>
        </div>
        <div class='poll-bar'><span style='width:${ratio}%;'></span></div>
        ${voteBtn}
      </div>
      `;
		})
		.join("");

	target.innerHTML = `
    <p><strong>${escapeHtml(poll.question)}</strong></p>
    ${optionsMarkup}
    <small class='muted-line'>Total votes: ${total}</small>
  `;

	if (isMobile) {
		[...target.querySelectorAll(".vote-btn")].forEach((button) => {
			button.addEventListener("click", () => {
				if (!state.socket) {
					return;
				}
				state.socket.emit("poll:vote", {
					pollId: poll.pollId,
					optionIndex: Number(
						button.dataset.vote,
					),
				});
			});
		});
	}
}

function renderGameViews() {
	const game = state.sessionState?.game;
	const render = (el) => {
		if (!game || !game.name || !game.status) {
			el.innerHTML =
				"<p class='muted-line'>No game running.</p>";
			return;
		}

		const scores = Object.entries(game.scores || {})
			.sort((a, b) => b[1] - a[1])
			.map(
				([id, score]) =>
					`<li>${id}: <strong>${score}</strong></li>`,
			)
			.join("");

		const secondsLeft = Math.max(
			0,
			Math.ceil(
				(new Date(game.endsAt).getTime() - Date.now()) /
					1000,
			),
		);

		el.innerHTML = `
      <p><strong>${game.name}</strong> • ${game.status}</p>
      <p class='muted-line'>${game.status === "running" ? `${secondsLeft}s left` : "Round complete"}</p>
      <ul class='feed-list'>${scores || "<li>No taps yet.</li>"}</ul>
    `;
	};

	render(els.desktopGameView);
	render(els.mobileGameView);
	els.tapBtn.disabled = !game || game.status !== "running";
}

function renderReactionsFeed() {
	const recent = state.reactions.slice(0, 15);
	if (recent.length === 0) {
		els.reactionsFeed.innerHTML = "<li>No reactions yet.</li>";
		return;
	}
	els.reactionsFeed.innerHTML = recent
		.map((item) => {
			const from =
				item.fromUserId === state.userId
					? "You"
					: userLabel(item.fromUserId);
			const to =
				item.toUserId === state.userId
					? "you"
					: userLabel(item.toUserId);
			return `<li>${item.emoji} ${from} -> ${to}</li>`;
		})
		.join("");
}

function renderAll() {
	renderSessionMeta();
	renderUsersGrid();
	renderProfileEditor();
	renderPoll(els.desktopPollView, false);
	renderPoll(els.mobilePollView, true);
	renderGameViews();
	renderReactionsFeed();
	renderActionControls();
}

function connectSocket() {
	if (!state.token) {
		return;
	}

	if (state.socket) {
		state.socket.disconnect();
	}

	state.socket = io({
		auth: {
			token: state.token,
		},
		transports: ["websocket", "polling"],
	});

	state.socket.on("connect", () => {
		updateConnectionBadge(true);
		renderActionControls();
	});

	state.socket.on("disconnect", () => {
		updateConnectionBadge(false);
		renderActionControls();
	});

	state.socket.on("session:state", (payload) => {
		state.sessionState = payload;
		renderAll();
	});

	state.socket.on("reaction:new", (payload) => {
		state.reactions.unshift(payload);
		renderReactionsFeed();
		if (payload.toUserId === state.userId) {
			burstEmoji(payload.emoji, 10);
		}
	});
}

function normalizeSessionCode(input) {
	return String(input || "")
		.trim()
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, "")
		.slice(0, 6);
}

async function joinSession(sessionId, role) {
	const cleanSessionId = normalizeSessionCode(sessionId);
	if (!cleanSessionId) {
		toast("Enter a valid session code.");
		return;
	}

	try {
		const data = await api("/api/join", {
			method: "POST",
			body: {
				sessionId: cleanSessionId,
				role,
				deviceId,
			},
		});

		state.sessionId = data.sessionId;
		state.userId = data.userId;
		state.token = data.token;
		state.role = data.role;
		updateUrlSession(cleanSessionId);
		renderSessionMeta();
		toast(`Joined ${cleanSessionId} as ${role}.`);
		connectSocket();
	} catch (error) {
		toast(error.message);
	}
}

function updateUrlSession(sessionId) {
	const url = new URL(window.location.href);
	url.searchParams.set("session", sessionId);
	window.history.replaceState({}, "", url);
}

async function createSession() {
	try {
		const data = await api("/api/sessions", {
			method: "POST",
			body: { role: "controller" },
		});
		state.sessionId = data.sessionId;
		els.qrImage.src = data.qrDataUrl;
		els.qrImage.style.display = "block";
		renderSessionMeta(data.joinUrl);
		await joinSession(data.sessionId, "controller");
	} catch (error) {
		toast(error.message);
	}
}

function buildProfilePayload() {
	return profileFromInputs(profileOf(currentUserInSession()));
}

let profileTimer = null;
function queueProfileSync() {
	if (!state.socket) {
		return;
	}
	clearTimeout(profileTimer);
	profileTimer = setTimeout(() => {
		state.socket.emit("profile:update", buildProfilePayload());
	}, 180);
}

function setupScanner() {
	if (typeof Html5Qrcode === "undefined") {
		toast("QR scanner library unavailable in this browser.");
		return;
	}

	if (!state.scanner) {
		state.scanner = new Html5Qrcode("scannerHost");
	}
}

async function startScan() {
	setupScanner();
	if (!state.scanner) {
		return;
	}

	els.scannerHost.classList.remove("hidden");
	els.stopScanBtn.disabled = false;
	els.startScanBtn.disabled = true;

	try {
		await state.scanner.start(
			{ facingMode: "environment" },
			{ fps: 8, qrbox: 240 },
			(decodedText) => {
				const code = parseSessionFromText(decodedText);
				if (code) {
					els.mobileSessionInput.value = code;
					stopScan();
					toast("QR scanned. Ready to join.");
				}
			},
			() => {},
		);
	} catch (_error) {
		toast("Could not access camera. Paste code manually.");
		await stopScan();
	}
}

async function stopScan() {
	if (state.scanner) {
		try {
			await state.scanner.stop();
			await state.scanner.clear();
		} catch (_error) {
			// ignore scanner stop noise
		}
	}
	els.scannerHost.classList.add("hidden");
	els.stopScanBtn.disabled = true;
	els.startScanBtn.disabled = false;
}

function parseSessionFromText(text) {
	const raw = String(text || "").trim();

	try {
		const url = new URL(raw);
		const queryCode = url.searchParams.get("session");
		if (queryCode) {
			return normalizeSessionCode(queryCode);
		}
	} catch (_error) {
		// Not a URL, treat as code
	}

	return normalizeSessionCode(raw);
}

function escapeHtml(value) {
	return String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#039;");
}

els.createSessionBtn.addEventListener("click", () => createSession());
els.joinAsControllerBtn.addEventListener("click", async () => {
	const code = prompt("Session code to join as controller:");
	if (!code) {
		return;
	}
	await joinSession(code, "controller");
});

els.copyJoinBtn.addEventListener("click", async () => {
	const joinUrl = els.copyJoinBtn.dataset.joinUrl;
	if (!joinUrl) {
		return;
	}
	await navigator.clipboard.writeText(joinUrl);
	toast("Join link copied.");
});

[...els.reactionBar.querySelectorAll(".emoji-btn")].forEach((button) => {
	button.addEventListener("click", () => {
		if (!state.socket || !state.selectedUserId) {
			toast("Pick a user tile first.");
			return;
		}

		state.socket.emit("reaction:send", {
			toUserId: state.selectedUserId,
			emoji: button.dataset.emoji,
		});
	});
});

els.createPollBtn.addEventListener("click", () => {
	if (!state.socket) {
		toast("Join a session first.");
		return;
	}
	const question = els.pollQuestionInput.value.trim();
	const options = els.pollOptionsInput.value
		.split(",")
		.map((v) => v.trim())
		.filter(Boolean);

	state.socket.emit("poll:create", { question, options });
	els.pollQuestionInput.value = "";
	els.pollOptionsInput.value = "";
});

els.startGameBtn.addEventListener("click", () => {
	if (!state.socket) {
		toast("Join a session first.");
		return;
	}
	state.socket.emit("game:start");
});

els.joinSessionBtn.addEventListener("click", async () => {
	const role = els.mobileControllerToggle.checked
		? "controller"
		: "viewer";
	await joinSession(els.mobileSessionInput.value, role);
});

els.startScanBtn.addEventListener("click", () => startScan());
els.stopScanBtn.addEventListener("click", () => stopScan());

els.saveProfileBtn.addEventListener("click", () => {
	if (!state.socket) {
		toast("Join a session first.");
		return;
	}
	state.socket.emit("profile:update", buildProfilePayload());
	burstEmoji(els.emojiInput.value || "✨", 8);
	toast("Profile synced.");
});

PROFILE_FIELDS.forEach((field) => {
	field.addEventListener("input", () => {
		renderProfileEditor();
		queueProfileSync();
	});
});

els.mobileRandomReactionBtn.addEventListener("click", () => {
	if (!state.socket) {
		return;
	}
	const targets = otherUsersInSession();
	if (targets.length === 0) {
		toast("Need more players in the room first.");
		return;
	}
	const target = targets[Math.floor(Math.random() * targets.length)];
	const emoji = els.mobileReactionPicker.value || randomPartyEmoji();
	sendReaction(target.userId, emoji);
	burstEmoji(emoji, 7);
});

els.mobileHypeAllBtn.addEventListener("click", () => {
	if (!state.socket) {
		return;
	}
	const targets = otherUsersInSession();
	if (targets.length === 0) {
		toast("Need more players in the room first.");
		return;
	}
	const emoji = els.mobileReactionPicker.value || randomPartyEmoji();
	targets.forEach((target, index) => {
		setTimeout(
			() => sendReaction(target.userId, emoji),
			index * 120,
		);
	});
	burstEmoji(emoji, 14);
	toast("Hype wave sent to everyone.");
});

els.mobileChaosPollBtn.addEventListener("click", () => {
	if (!state.socket) {
		return;
	}
	const chaosPacks = [
		{
			question: "Choose tonight's vibe",
			options: [
				"Neon Disco",
				"Space Rodeo",
				"Chill Goblin",
				"Laser Yoga",
			],
		},
		{
			question: "Pick a power-up",
			options: [
				"Double Jump",
				"Clone Army",
				"Snack Shield",
				"Teleport Hat",
			],
		},
		{
			question: "What should the room chant?",
			options: [
				"Go Go Go",
				"Chaos Mode",
				"Dance Break",
				"Tap Frenzy",
			],
		},
	];
	const pick = chaosPacks[Math.floor(Math.random() * chaosPacks.length)];
	state.socket.emit("poll:create", pick);
	burstEmoji("🗳️", 9);
	toast("Chaos poll launched.");
});

els.mobileTurboTapBtn.addEventListener("click", () => {
	if (!state.socket) {
		return;
	}
	const game = state.sessionState?.game;
	if (!game || game.status !== "running") {
		toast("No active tap race yet.");
		return;
	}
	for (let i = 0; i < 10; i += 1) {
		setTimeout(() => state.socket.emit("game:tap"), i * 40);
	}
	burstEmoji("⚡️", 12);
});

els.tapBtn.addEventListener("click", () => {
	if (!state.socket) {
		return;
	}
	state.socket.emit("game:tap");
});

(async function bootstrap() {
	const codeFromUrl = normalizeSessionCode(
		new URL(window.location.href).searchParams.get("session"),
	);
	if (codeFromUrl) {
		els.mobileSessionInput.value = codeFromUrl;
		if (state.mode === "desktop") {
			await joinSession(codeFromUrl, "controller");
		} else {
			toast("Session code loaded. Tap Join when ready.");
		}
	}
	renderAll();
})();
