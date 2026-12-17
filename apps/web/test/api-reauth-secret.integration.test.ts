import { POST as revealAccountSecret } from "@/app/api/accounts/[id]/secret/route";
import { POST as reauth } from "@/app/api/auth/reauth/route";
import { db } from "@/lib/db";
import { encryptSecret } from "@/lib/security/encryption";
import { hashPassword } from "@/lib/security/password";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

describe("API integration: re-auth and secret reveal", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("validates re-auth credentials and records auth events", async () => {
		const password = "Str0ng#Password!";
		const user = await createTestUser({
			passwordHash: await hashPassword(password),
		});

		const successRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/auth/reauth",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: { password },
		});
		const successResponse = await reauth(successRequest);
		expect(successResponse.status).toBe(200);
		expect(await successResponse.json()).toEqual({ ok: true });

		const failureRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/auth/reauth",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: { password: "wrong-password" },
		});
		const failureResponse = await reauth(failureRequest);
		expect(failureResponse.status).toBe(401);

		const events = await db.activityLog.findMany({
			where: { entityType: "auth" },
			orderBy: { createdAt: "asc" },
			select: { eventType: true },
		});
		expect(events.map((event) => event.eventType)).toEqual([
			"reauth_success",
			"reauth_failure",
		]);
	});

	it("reveals account secret only with valid re-auth password", async () => {
		const password = "Str0ng#Password!";
		const user = await createTestUser({
			passwordHash: await hashPassword(password),
		});
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
			},
		});
		const account = await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Secret Account",
				identifier: "secret-acc-001",
				status: "active",
				priority: 5,
				encryptedSecretBlob: encryptSecret(
					JSON.stringify({
						apiKey: "sk-live-123",
						sessionToken: "sess_abc",
					}),
				),
			},
		});

		const deniedRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/secret`,
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: { password: "wrong-password" },
		});
		const deniedResponse = await revealAccountSecret(deniedRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(deniedResponse.status).toBe(401);

		const revealRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/secret`,
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: { password },
		});
		const revealResponse = await revealAccountSecret(revealRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(revealResponse.status).toBe(200);
		const revealJson = (await revealResponse.json()) as {
			hasSecret: boolean;
			secret: { apiKey?: string; sessionToken?: string };
		};
		expect(revealJson.hasSecret).toBe(true);
		expect(revealJson.secret.apiKey).toBe("sk-live-123");
		expect(revealJson.secret.sessionToken).toBe("sess_abc");

		const secretEvents = await db.activityLog.findMany({
			where: { entityType: "account", entityId: account.id },
			orderBy: { createdAt: "asc" },
			select: { eventType: true },
		});
		expect(secretEvents.map((event) => event.eventType)).toEqual([
			"secret_reveal_denied",
			"secret_revealed",
		]);
	});
});
