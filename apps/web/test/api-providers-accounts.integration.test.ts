import { POST as archiveAccount } from "@/app/api/accounts/[id]/archive/route";
import {
	DELETE as deleteAccount,
	PUT as updateAccount,
} from "@/app/api/accounts/[id]/route";
import {
	POST as createAccount,
	GET as getAccounts,
} from "@/app/api/accounts/route";
import {
	DELETE as deleteProvider,
	PUT as updateProvider,
} from "@/app/api/providers/[id]/route";
import {
	POST as createProvider,
	GET as getProviders,
} from "@/app/api/providers/route";
import { db } from "@/lib/db";
import {
	HIGH_RISK_CONNECTOR_CONFIRMATION_PHRASE,
	SENSITIVE_CONNECTOR_CONFIRMATION_HEADER,
} from "@/lib/security/connector-gate";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";

describe("API integration: providers and accounts", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("runs provider CRUD and blocks delete while linked accounts exist", async () => {
		const user = await createTestUser();

		const createProviderRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/providers",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
				isActive: true,
			},
		});
		const createProviderResponse = await createProvider(createProviderRequest);
		expect(createProviderResponse.status).toBe(201);
		const createProviderJson = (await createProviderResponse.json()) as {
			provider: { id: string; name: string };
		};
		expect(createProviderJson.provider.name).toBe("OpenAI");

		const updateProviderRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/providers/${createProviderJson.provider.id}`,
			method: "PUT",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				name: "OpenAI Updated",
			},
		});
		const updateProviderResponse = await updateProvider(updateProviderRequest, {
			params: Promise.resolve({ id: createProviderJson.provider.id }),
		});
		expect(updateProviderResponse.status).toBe(200);

		await db.account.create({
			data: {
				providerId: createProviderJson.provider.id,
				displayName: "Linked account",
				identifier: "linked-account",
				status: "active",
				priority: 5,
			},
		});

		const deleteBlockedRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/providers/${createProviderJson.provider.id}`,
			method: "DELETE",
			userId: user.id,
			includeCsrfHeaders: true,
		});
		const deleteBlockedResponse = await deleteProvider(deleteBlockedRequest, {
			params: Promise.resolve({ id: createProviderJson.provider.id }),
		});
		expect(deleteBlockedResponse.status).toBe(409);

		await db.account.deleteMany({
			where: { providerId: createProviderJson.provider.id },
		});

		const deleteProviderRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/providers/${createProviderJson.provider.id}`,
			method: "DELETE",
			userId: user.id,
			includeCsrfHeaders: true,
		});
		const deleteProviderResponse = await deleteProvider(deleteProviderRequest, {
			params: Promise.resolve({ id: createProviderJson.provider.id }),
		});
		expect(deleteProviderResponse.status).toBe(200);

		const listProvidersRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/providers",
			method: "GET",
			userId: user.id,
		});
		const listProvidersResponse = await getProviders(listProvidersRequest);
		expect(listProvidersResponse.status).toBe(200);
		const listProvidersJson = (await listProvidersResponse.json()) as {
			providers: Array<{ id: string }>;
		};
		expect(listProvidersJson.providers).toHaveLength(0);
	});

	it("runs account CRUD with cursor pagination and uniqueness enforcement", async () => {
		const user = await createTestUser();
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
			},
		});

		for (let index = 1; index <= 3; index += 1) {
			const createAccountRequest = buildAuthenticatedRequest({
				url: "http://localhost/api/accounts",
				method: "POST",
				userId: user.id,
				includeCsrfHeaders: true,
				body: {
					providerId: provider.id,
					displayName: `Account ${index}`,
					identifier: `acc-${index}`,
					status: "active",
					priority: 5,
				},
			});
			const createAccountResponse = await createAccount(createAccountRequest);
			expect(createAccountResponse.status).toBe(201);
		}

		const duplicateRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/accounts",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				providerId: provider.id,
				displayName: "Duplicate",
				identifier: "acc-1",
				status: "active",
				priority: 5,
			},
		});
		const duplicateResponse = await createAccount(duplicateRequest);
		expect(duplicateResponse.status).toBe(409);

		const firstPageRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/accounts?limit=2",
			method: "GET",
			userId: user.id,
		});
		const firstPageResponse = await getAccounts(firstPageRequest);
		expect(firstPageResponse.status).toBe(200);
		const firstPageJson = (await firstPageResponse.json()) as {
			accounts: Array<{ id: string }>;
			page: { nextCursor: string | null };
		};
		expect(firstPageJson.accounts).toHaveLength(2);
		expect(firstPageJson.page.nextCursor).not.toBeNull();

		const secondPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts?limit=2&cursor=${firstPageJson.page.nextCursor}`,
			method: "GET",
			userId: user.id,
		});
		const secondPageResponse = await getAccounts(secondPageRequest);
		expect(secondPageResponse.status).toBe(200);
		const secondPageJson = (await secondPageResponse.json()) as {
			accounts: Array<{ id: string }>;
		};
		expect(secondPageJson.accounts.length).toBeGreaterThanOrEqual(1);

		const accountId = firstPageJson.accounts[0]?.id;
		expect(accountId).toBeDefined();
		if (!accountId) return;

		const updateAccountRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${accountId}`,
			method: "PUT",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				displayName: "Account Updated",
				priority: 7,
			},
		});
		const updateAccountResponse = await updateAccount(updateAccountRequest, {
			params: Promise.resolve({ id: accountId }),
		});
		expect(updateAccountResponse.status).toBe(200);

		const archiveAccountRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${accountId}/archive`,
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
		});
		const archiveAccountResponse = await archiveAccount(archiveAccountRequest, {
			params: Promise.resolve({ id: accountId }),
		});
		expect(archiveAccountResponse.status).toBe(200);

		const deleteAccountRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${accountId}`,
			method: "DELETE",
			userId: user.id,
			includeCsrfHeaders: true,
		});
		const deleteAccountResponse = await deleteAccount(deleteAccountRequest, {
			params: Promise.resolve({ id: accountId }),
		});
		expect(deleteAccountResponse.status).toBe(200);
	});

	it("paginates providers list with cursor", async () => {
		const user = await createTestUser();

		for (let index = 1; index <= 3; index += 1) {
			await db.provider.create({
				data: {
					name: `Provider ${index}`,
					slug: `provider-${index}`,
					connectorType: "manual",
					isActive: true,
				},
			});
		}

		const firstPageRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/providers?limit=2",
			method: "GET",
			userId: user.id,
		});
		const firstPageResponse = await getProviders(firstPageRequest);
		expect(firstPageResponse.status).toBe(200);
		const firstPageJson = (await firstPageResponse.json()) as {
			providers: Array<{ id: string; name: string }>;
			page: { nextCursor: string | null };
		};
		expect(firstPageJson.providers).toHaveLength(2);
		expect(firstPageJson.page.nextCursor).not.toBeNull();

		const secondPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/providers?limit=2&cursor=${firstPageJson.page.nextCursor}`,
			method: "GET",
			userId: user.id,
		});
		const secondPageResponse = await getProviders(secondPageRequest);
		expect(secondPageResponse.status).toBe(200);
		const secondPageJson = (await secondPageResponse.json()) as {
			providers: Array<{ id: string; name: string }>;
			page: { nextCursor: string | null };
		};
		expect(secondPageJson.providers).toHaveLength(1);
		expect(secondPageJson.page.nextCursor).toBeNull();
	});

	it("enforces sensitive connector gate by role and confirmation phrase", async () => {
		const operator = await createTestUser({
			username: "operator",
			email: "operator@local.dev",
			role: "operator",
		});

		const operatorRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/providers",
			method: "POST",
			userId: operator.id,
			includeCsrfHeaders: true,
			body: {
				name: "Operator API Provider",
				slug: "operator-api-provider",
				connectorType: "api",
				isActive: true,
			},
		});
		const operatorResponse = await createProvider(operatorRequest);
		expect(operatorResponse.status).toBe(403);

		const admin = await createTestUser({
			username: "admin2",
			email: "admin2@local.dev",
			role: "admin",
		});

		const missingPhraseRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/providers",
			method: "POST",
			userId: admin.id,
			includeCsrfHeaders: true,
			body: {
				name: "Automation Provider",
				slug: "automation-provider",
				connectorType: "web_automation",
				isActive: true,
			},
		});
		const missingPhraseResponse = await createProvider(missingPhraseRequest);
		expect(missingPhraseResponse.status).toBe(400);

		const confirmedRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/providers",
			method: "POST",
			userId: admin.id,
			includeCsrfHeaders: true,
			extraHeaders: {
				[SENSITIVE_CONNECTOR_CONFIRMATION_HEADER]:
					HIGH_RISK_CONNECTOR_CONFIRMATION_PHRASE,
			},
			body: {
				name: "Automation Provider Confirmed",
				slug: "automation-provider-confirmed",
				connectorType: "web_automation",
				isActive: true,
			},
		});
		const confirmedResponse = await createProvider(confirmedRequest);
		expect(confirmedResponse.status).toBe(201);
	});
});
