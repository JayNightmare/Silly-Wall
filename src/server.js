import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";
import QRCode from "qrcode";
import { customAlphabet } from "nanoid";
import { Server } from "socket.io";

import { config } from "./config.js";
import { connectDatabase } from "./db.js";
import { issueSessionToken, verifySessionToken } from "./auth.js";
import {
	Session,
	User,
	Profile,
	SessionMember,
	Reaction,
	Vote,
} from "./models.js";
import {
	clampVibe,
	newGameId,
	newPollId,
	newSessionId,
	normalizeBio,
	normalizeColor,
	normalizeDisplayName,
	normalizeEmoji,
} from "./utils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const alpha = customAlphabet("abcdef0123456789", 16);

const onlineSockets = new Map();
const gameTimers = new Map();

function userOnline(sessionId, userId) {
	const key = `${sessionId}:${userId}`;
	return onlineSockets.has(key);
}

function markOnline(sessionId, userId, socketId) {
	const key = `${sessionId}:${userId}`;
	const current = onlineSockets.get(key) || new Set();
	current.add(socketId);
	onlineSockets.set(key, current);
}

function markOffline(sessionId, userId, socketId) {
	const key = `${sessionId}:${userId}`;
	const current = onlineSockets.get(key);
	if (!current) {
		return;
	}
	current.delete(socketId);
	if (current.size === 0) {
		onlineSockets.delete(key);
	}
}

async function serializeSessionState(sessionId) {
	const [members, profiles, sessionDoc] = await Promise.all([
		SessionMember.find({ sessionId }).lean(),
		Profile.find({
			userId: {
				$in: await SessionMember.find({
					sessionId,
				}).distinct("userId"),
			},
		}).lean(),
		Session.findOne({ sessionId }).lean(),
	]);

	const profileMap = new Map(profiles.map((p) => [p.userId, p]));

	const users = members.map((member) => {
		const profile = profileMap.get(member.userId) || {};
		return {
			userId: member.userId,
			role: member.role,
			joinedAt: member.joinedAt,
			online: userOnline(sessionId, member.userId),
			profile: {
				displayName:
					profile.displayName || "Silly Human",
				color: profile.color || "#12c2e9",
				emoji: profile.emoji || "🙂",
				bio: profile.bio || "",
				vibe: profile.vibe ?? 50,
			},
		};
	});

	let poll = null;
	if (sessionDoc?.currentPoll?.pollId) {
		const votes = await Vote.find({
			sessionId,
			pollId: sessionDoc.currentPoll.pollId,
		}).lean();
		const tally = (sessionDoc.currentPoll.options || []).map(
			() => 0,
		);
		for (const vote of votes) {
			if (
				typeof vote.optionIndex === "number" &&
				tally[vote.optionIndex] !== undefined
			) {
				tally[vote.optionIndex] += 1;
			}
		}
		poll = {
			...sessionDoc.currentPoll,
			tally,
			totalVotes: votes.length,
		};
	}

	const game = sessionDoc?.activeGame || null;

	return {
		sessionId,
		users,
		poll,
		game,
	};
}

async function broadcastSessionState(io, sessionId) {
	const state = await serializeSessionState(sessionId);
	io.to(sessionId).emit("session:state", state);
}

function startGameTimer(io, sessionId, gameId, endsAt) {
	const existing = gameTimers.get(sessionId);
	if (existing) {
		clearTimeout(existing);
	}

	const delay = Math.max(0, endsAt.getTime() - Date.now());
	const timer = setTimeout(async () => {
		await Session.updateOne(
			{ sessionId, "activeGame.gameId": gameId },
			{ $set: { "activeGame.status": "ended" } },
		);
		await broadcastSessionState(io, sessionId);
		gameTimers.delete(sessionId);
	}, delay);

	gameTimers.set(sessionId, timer);
}

async function run() {
	await connectDatabase();

	const app = express();
	const server = http.createServer(app);

	const io = new Server(server, {
		cors: {
			origin: true,
			credentials: true,
		},
	});

	app.use(cors());
	app.use(express.json({ limit: "1mb" }));
	app.use(express.static(path.join(__dirname, "..", "public")));

	app.get("/api/health", (_req, res) => {
		res.json({ ok: true });
	});

	app.post("/api/sessions", async (req, res) => {
		const role =
			req.body?.role === "controller"
				? "controller"
				: "viewer";
		const sessionId = newSessionId();
		const expiresAt = new Date(
			Date.now() + config.sessionTtlHours * 60 * 60 * 1000,
		);

		await Session.create({
			sessionId,
			expiresAt,
			status: "active",
		});

		const joinUrl = `${config.baseUrl}/?session=${sessionId}`;
		const qrDataUrl = await QRCode.toDataURL(joinUrl, {
			margin: 1,
			width: 280,
		});

		res.status(201).json({ sessionId, joinUrl, qrDataUrl, role });
	});

	app.post("/api/join", async (req, res) => {
		const sessionId = String(req.body?.sessionId || "")
			.trim()
			.toUpperCase();
		const requestedRole =
			req.body?.role === "controller"
				? "controller"
				: "viewer";
		const deviceId = String(req.body?.deviceId || "").trim();

		if (!sessionId || !deviceId) {
			res.status(400).json({
				error: "sessionId and deviceId are required.",
			});
			return;
		}

		const sessionDoc = await Session.findOne({
			sessionId,
			status: "active",
		});
		if (!sessionDoc) {
			res.status(404).json({
				error: "Session not found or expired.",
			});
			return;
		}

		const userId = `u_${alpha()}`;
		const now = new Date();

		const user = await User.findOneAndUpdate(
			{ deviceId },
			{
				$set: { lastSeenAt: now },
				$setOnInsert: {
					userId,
					deviceId,
					createdAt: now,
				},
			},
			{ new: true, upsert: true },
		);

		await Profile.findOneAndUpdate(
			{ userId: user.userId },
			{
				$setOnInsert: {
					userId: user.userId,
					displayName: "Silly Human",
					color: "#12c2e9",
					emoji: "🙂",
					bio: "",
					vibe: 50,
					updatedAt: now,
				},
			},
			{ upsert: true },
		);

		await SessionMember.findOneAndUpdate(
			{ sessionId, userId: user.userId },
			{
				$set: {
					role: requestedRole,
					lastJoinedAt: now,
				},
				$setOnInsert: { joinedAt: now },
			},
			{ upsert: true, new: true },
		);

		const profile = await Profile.findOne({
			userId: user.userId,
		}).lean();

		const token = issueSessionToken({
			userId: user.userId,
			sessionId,
		});

		res.json({
			sessionId,
			userId: user.userId,
			role: requestedRole,
			token,
			profile: {
				displayName: profile.displayName,
				color: profile.color,
				emoji: profile.emoji,
				bio: profile.bio,
				vibe: profile.vibe,
			},
		});
	});

	io.use((socket, next) => {
		try {
			const token = socket.handshake.auth?.token;
			if (!token) {
				next(new Error("Missing token"));
				return;
			}
			const decoded = verifySessionToken(token);
			socket.data.userId = decoded.userId;
			socket.data.sessionId = decoded.sessionId;
			next();
		} catch (_err) {
			next(new Error("Invalid token"));
		}
	});

	io.on("connection", async (socket) => {
		const { sessionId, userId } = socket.data;
		socket.join(sessionId);
		markOnline(sessionId, userId, socket.id);

		await broadcastSessionState(io, sessionId);

		socket.on("profile:update", async (payload) => {
			const patch = {
				displayName: normalizeDisplayName(
					payload?.displayName,
				),
				color: normalizeColor(payload?.color),
				emoji: normalizeEmoji(payload?.emoji),
				bio: normalizeBio(payload?.bio),
				vibe: clampVibe(payload?.vibe),
				updatedAt: new Date(),
			};

			await Profile.updateOne(
				{ userId },
				{ $set: patch },
				{ upsert: true },
			);
			await broadcastSessionState(io, sessionId);
		});

		socket.on("reaction:send", async (payload) => {
			const toUserId = String(payload?.toUserId || "");
			const emoji = normalizeEmoji(payload?.emoji);
			if (!toUserId) {
				return;
			}

			await Reaction.create({
				sessionId,
				fromUserId: userId,
				toUserId,
				emoji,
				expiresAt: new Date(
					Date.now() + 60 * 60 * 1000,
				),
			});

			io.to(sessionId).emit("reaction:new", {
				sessionId,
				fromUserId: userId,
				toUserId,
				emoji,
				createdAt: new Date().toISOString(),
			});
		});

		socket.on("poll:create", async (payload) => {
			const question = String(payload?.question || "")
				.trim()
				.slice(0, 120);
			const options = Array.isArray(payload?.options)
				? payload.options
						.map((opt) =>
							String(
								opt || "",
							).trim(),
						)
						.filter(Boolean)
						.slice(0, 5)
				: [];

			if (!question || options.length < 2) {
				return;
			}

			const pollId = newPollId();
			await Vote.deleteMany({ sessionId, pollId });
			await Session.updateOne(
				{ sessionId },
				{
					$set: {
						currentPoll: {
							pollId,
							question,
							options,
							createdAt: new Date(),
							createdBy: userId,
						},
					},
				},
			);

			await broadcastSessionState(io, sessionId);
		});

		socket.on("poll:vote", async (payload) => {
			const pollId = String(payload?.pollId || "");
			const optionIndex = Number(payload?.optionIndex);
			const sessionDoc = await Session.findOne({
				sessionId,
			}).lean();
			const current = sessionDoc?.currentPoll;
			if (!current || current.pollId !== pollId) {
				return;
			}
			if (
				!Number.isInteger(optionIndex) ||
				optionIndex < 0 ||
				optionIndex >= current.options.length
			) {
				return;
			}

			await Vote.updateOne(
				{ sessionId, pollId, userId },
				{
					$set: {
						optionIndex,
						updatedAt: new Date(),
					},
				},
				{ upsert: true },
			);

			await broadcastSessionState(io, sessionId);
		});

		socket.on("game:start", async () => {
			const gameId = newGameId();
			const startedAt = new Date();
			const endsAt = new Date(Date.now() + 20000);

			await Session.updateOne(
				{ sessionId },
				{
					$set: {
						activeGame: {
							gameId,
							name: "tap-race",
							status: "running",
							startedAt,
							endsAt,
							scores: {},
						},
					},
				},
			);

			startGameTimer(io, sessionId, gameId, endsAt);
			await broadcastSessionState(io, sessionId);
		});

		socket.on("game:tap", async () => {
			const sessionDoc = await Session.findOne({
				sessionId,
			}).lean();
			const game = sessionDoc?.activeGame;
			if (!game || game.status !== "running") {
				return;
			}
			if (new Date(game.endsAt).getTime() < Date.now()) {
				return;
			}

			const pathKey = `activeGame.scores.${userId}`;
			await Session.updateOne(
				{ sessionId },
				{ $inc: { [pathKey]: 1 } },
			);
			await broadcastSessionState(io, sessionId);
		});

		socket.on("disconnect", async () => {
			markOffline(sessionId, userId, socket.id);
			await broadcastSessionState(io, sessionId);
		});
	});

	app.get("*", (_req, res) => {
		res.sendFile(
			path.join(__dirname, "..", "public", "index.html"),
		);
	});

	server.listen(config.port, () => {
		console.log(
			`Silly wall listening on http://localhost:${config.port}`,
		);
	});
}

run().catch((error) => {
	console.error("Failed to start server", error);
	process.exit(1);
});
