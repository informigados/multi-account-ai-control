import { createSessionToken, verifySessionToken } from "@/lib/auth/session";
import { describe, expect, it } from "vitest";

describe("session token", () => {
	it("creates and verifies a valid session token", () => {
		const token = createSessionToken("user-123");
		const payload = verifySessionToken(token);

		expect(payload).not.toBeNull();
		expect(payload?.sub).toBe("user-123");
		expect(payload?.exp).toBeGreaterThan(payload?.iat ?? 0);
	});

	it("rejects tampered signatures", () => {
		const token = createSessionToken("user-123");
		const [payload, signature] = token.split(".");
		const tampered = `${payload}.${signature?.slice(0, -1)}x`;

		expect(verifySessionToken(tampered)).toBeNull();
	});
});
