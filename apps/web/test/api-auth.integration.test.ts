import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { SESSION_COOKIE_NAME, createSessionToken } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/security/password";
import { resetRateLimitStoreForTests } from "@/lib/security/rate-limit";
import { NextRequest } from "next/server";
import {
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

function buildAuthPostRequest(
	url: string,
	body: unknown,
	extraHeaders?: Record<string, string>,
) {
	const headers = new Headers({
		"content-type": "application/json",
		origin: "http://localhost",
		host: "localhost",
		"sec-fetch-site": "same-origin",
		...extraHeaders,
	});

	return new NextRequest(url, {
		method: "POST",
		headers,
		body: JSON.stringify(body),
	});
}

describe("API integration: auth login/logout", () => {
	beforeEach(async () => {
		await resetDatabase();
		resetRateLimitStoreForTests();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("logs in with valid credentials and returns session cookie", async () => {
		const password = "UltraStrongPass#2026";
		const user = await createTestUser({
			username: "admin",
			email: "admin@local.dev",
			passwordHash: await hashPassword(password),
		});

		const request = buildAuthPostRequest("http://localhost/api/auth/login", {
			identifier: "admin",
			password,
		});
		const response = await login(request);

		expect(response.status).toBe(200);
		const json = (await response.json()) as {
			user: { id: string; username: string };
		};
		expect(json.user.id).toBe(user.id);
		expect(json.user.username).toBe("admin");

		const setCookie = response.headers.get("set-cookie");
		expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
		expect(setCookie).toContain("HttpOnly");
	});

	it("enforces rate limiting after repeated failed logins", async () => {
		for (let i = 0; i < 10; i += 1) {
			const response = await login(
				buildAuthPostRequest(
					"http://localhost/api/auth/login",
					{
						identifier: "unknown-user",
						password: "invalid",
					},
					{ "x-forwarded-for": "198.51.100.10" },
				),
			);
			expect([401, 429]).toContain(response.status);
		}

		const blocked = await login(
			buildAuthPostRequest(
				"http://localhost/api/auth/login",
				{
					identifier: "unknown-user",
					password: "invalid",
				},
				{ "x-forwarded-for": "198.51.100.10" },
			),
		);
		expect(blocked.status).toBe(429);
	});

	it("clears session cookie on logout", async () => {
		const user = await createTestUser();
		const token = createSessionToken(user.id);
		const request = new NextRequest("http://localhost/api/auth/logout", {
			method: "POST",
			headers: {
				origin: "http://localhost",
				host: "localhost",
				"sec-fetch-site": "same-origin",
				cookie: `${SESSION_COOKIE_NAME}=${token}`,
			},
		});

		const response = await logout(request);
		expect(response.status).toBe(200);
		const setCookie = response.headers.get("set-cookie");
		expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
		expect(setCookie).toContain("Max-Age=0");
	});
});
