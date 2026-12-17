import { DELETE, PATCH } from "@/app/api/users/[id]/route";
import { GET, POST } from "@/app/api/users/route";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/security/password";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

describe("API integration: users management", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("allows admin to list and create users", async () => {
		const admin = await createTestUser({
			username: "admin",
			email: "admin@local.dev",
			passwordHash: await hashPassword("AdminPass#2026"),
			role: "admin",
			isSystemAdmin: true,
		});

		const listResponse = await GET(
			buildAuthenticatedRequest({
				url: "http://localhost/api/users?limit=20",
				method: "GET",
				userId: admin.id,
			}),
		);
		expect(listResponse.status).toBe(200);

		const createResponse = await POST(
			buildAuthenticatedRequest({
				url: "http://localhost/api/users",
				method: "POST",
				userId: admin.id,
				includeCsrfHeaders: true,
				body: {
					username: "operator-one",
					email: "operator1@local.dev",
					password: "OperatorPass#2026",
					role: "operator",
					locale: "en",
					isActive: true,
				},
			}),
		);

		expect(createResponse.status).toBe(201);
		const createPayload = (await createResponse.json()) as {
			user: { username: string; locale: string; isSystemAdmin: boolean };
		};
		expect(createPayload.user.username).toBe("operator-one");
		expect(createPayload.user.locale).toBe("en");
		expect(createPayload.user.isSystemAdmin).toBe(false);
	});

	it("prevents deleting the protected admin", async () => {
		const admin = await createTestUser({
			username: "admin",
			email: "admin@local.dev",
			passwordHash: await hashPassword("AdminPass#2026"),
			role: "admin",
			isSystemAdmin: true,
		});
		const helperAdmin = await createTestUser({
			username: "helper-admin",
			email: "helper@local.dev",
			passwordHash: await hashPassword("HelperPass#2026"),
			role: "admin",
			isSystemAdmin: false,
		});

		const response = await DELETE(
			buildAuthenticatedRequest({
				url: `http://localhost/api/users/${admin.id}`,
				method: "DELETE",
				userId: helperAdmin.id,
				includeCsrfHeaders: true,
			}),
			{ params: Promise.resolve({ id: admin.id }) },
		);

		expect(response.status).toBe(400);
		const payload = (await response.json()) as { message: string };
		expect(payload.message).toContain("Protected admin");
	});

	it("allows only email/password updates for protected admin", async () => {
		const admin = await createTestUser({
			username: "admin",
			email: "admin@local.dev",
			passwordHash: await hashPassword("AdminPass#2026"),
			role: "admin",
			isSystemAdmin: true,
		});
		const helperAdmin = await createTestUser({
			username: "helper-admin",
			email: "helper@local.dev",
			passwordHash: await hashPassword("HelperPass#2026"),
			role: "admin",
			isSystemAdmin: false,
		});

		const invalidResponse = await PATCH(
			buildAuthenticatedRequest({
				url: `http://localhost/api/users/${admin.id}`,
				method: "PUT",
				userId: helperAdmin.id,
				includeCsrfHeaders: true,
				body: {
					username: "new-admin-name",
				},
			}),
			{ params: Promise.resolve({ id: admin.id }) },
		);
		expect(invalidResponse.status).toBe(400);

		const validResponse = await PATCH(
			buildAuthenticatedRequest({
				url: `http://localhost/api/users/${admin.id}`,
				method: "PUT",
				userId: helperAdmin.id,
				includeCsrfHeaders: true,
				body: {
					email: "admin-updated@local.dev",
				},
			}),
			{ params: Promise.resolve({ id: admin.id }) },
		);
		expect(validResponse.status).toBe(200);

		const payload = (await validResponse.json()) as {
			user: { username: string; email: string };
		};
		expect(payload.user.username).toBe("admin");
		expect(payload.user.email).toBe("admin-updated@local.dev");
	});
});
