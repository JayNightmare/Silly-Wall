import dotenv from "dotenv";

dotenv.config();

export const config = {
	port: Number(process.env.PORT || 4000),
	jwtSecret: process.env.JWT_SECRET || "dev-secret-change-me",
	mongodbUri:
		process.env.MONGODB_URI || "mongodb://localhost:27017/silly",
	baseUrl: process.env.BASE_URL || "http://localhost:4000",
	sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 24),
};
