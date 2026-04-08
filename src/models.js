import mongoose from "mongoose";

const { Schema } = mongoose;

const SessionSchema = new Schema(
	{
		sessionId: {
			type: String,
			required: true,
			unique: true,
			index: true,
		},
		createdAt: { type: Date, default: Date.now },
		expiresAt: { type: Date, required: true },
		status: {
			type: String,
			enum: ["active", "ended"],
			default: "active",
		},
		hostUserId: { type: String, default: null },
		currentPoll: {
			pollId: String,
			question: String,
			options: [String],
			createdAt: Date,
			createdBy: String,
		},
		activeGame: {
			gameId: String,
			name: String,
			status: {
				type: String,
				enum: ["idle", "running", "ended"],
				default: "idle",
			},
			startedAt: Date,
			endsAt: Date,
			scores: { type: Map, of: Number },
		},
	},
	{ versionKey: false },
);

SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const UserSchema = new Schema(
	{
		userId: {
			type: String,
			required: true,
			unique: true,
			index: true,
		},
		deviceId: {
			type: String,
			required: true,
			unique: true,
			index: true,
		},
		createdAt: { type: Date, default: Date.now },
		lastSeenAt: { type: Date, default: Date.now },
	},
	{ versionKey: false },
);

const ProfileSchema = new Schema(
	{
		userId: {
			type: String,
			required: true,
			unique: true,
			index: true,
		},
		displayName: { type: String, default: "Silly Human" },
		color: { type: String, default: "#12c2e9" },
		emoji: { type: String, default: "🙂" },
		bio: { type: String, default: "" },
		vibe: { type: Number, default: 50 },
		updatedAt: { type: Date, default: Date.now },
	},
	{ versionKey: false },
);

const SessionMemberSchema = new Schema(
	{
		sessionId: { type: String, required: true, index: true },
		userId: { type: String, required: true, index: true },
		role: {
			type: String,
			enum: ["viewer", "controller"],
			default: "viewer",
		},
		joinedAt: { type: Date, default: Date.now },
		lastJoinedAt: { type: Date, default: Date.now },
	},
	{ versionKey: false },
);

SessionMemberSchema.index({ sessionId: 1, userId: 1 }, { unique: true });

const ReactionSchema = new Schema(
	{
		sessionId: { type: String, required: true, index: true },
		fromUserId: { type: String, required: true },
		toUserId: { type: String, required: true },
		emoji: { type: String, required: true },
		createdAt: { type: Date, default: Date.now },
		expiresAt: { type: Date, required: true },
	},
	{ versionKey: false },
);

ReactionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const VoteSchema = new Schema(
	{
		sessionId: { type: String, required: true, index: true },
		pollId: { type: String, required: true, index: true },
		userId: { type: String, required: true, index: true },
		optionIndex: { type: Number, required: true },
		updatedAt: { type: Date, default: Date.now },
	},
	{ versionKey: false },
);

VoteSchema.index({ sessionId: 1, pollId: 1, userId: 1 }, { unique: true });

export const Session = mongoose.model("Session", SessionSchema);
export const User = mongoose.model("User", UserSchema);
export const Profile = mongoose.model("Profile", ProfileSchema);
export const SessionMember = mongoose.model(
	"SessionMember",
	SessionMemberSchema,
);
export const Reaction = mongoose.model("Reaction", ReactionSchema);
export const Vote = mongoose.model("Vote", VoteSchema);
