import jwt from "jsonwebtoken";
import { config } from "./config.js";

export function issueSessionToken({ userId, sessionId }) {
	return jwt.sign({ userId, sessionId }, config.jwtSecret, {
		expiresIn: "12h",
	});
}

export function verifySessionToken(token) {
	return jwt.verify(token, config.jwtSecret);
}
