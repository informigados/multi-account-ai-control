import { GET as getAccountUsage } from "@/app/api/accounts/[id]/usage/route";
import { GET as getUsageRecent } from "@/app/api/usage/recent/route";
import { db } from "@/lib/db";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

describe("API integration: usage pagination", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("paginates recent usage and supports account filter", async () => {
		const user = await createTestUser();
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
			},
		});
		const accountA = await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Account A",
				identifier: "acc-a",
				status: "active",
				priority: 5,
			},
		});
		const accountB = await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Account B",
				identifier: "acc-b",
				status: "active",
				priority: 5,
			},
		});

		const now = Date.now();
		await db.usageSnapshot.createMany({
			data: [
				{
					accountId: accountA.id,
					sourceType: "manual",
					usedQuota: 10,
					measuredAt: new Date(now - 60_000),
				},
				{
					accountId: accountA.id,
					sourceType: "manual",
					usedQuota: 20,
					measuredAt: new Date(now - 120_000),
				},
				{
					accountId: accountA.id,
					sourceType: "manual",
					usedQuota: 30,
					measuredAt: new Date(now - 180_000),
				},
				{
					accountId: accountB.id,
					sourceType: "manual",
					usedQuota: 5,
					measuredAt: new Date(now - 240_000),
				},
			],
		});

		const firstPageRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/usage/recent?limit=2",
			method: "GET",
			userId: user.id,
		});
		const firstPageResponse = await getUsageRecent(firstPageRequest);
		expect(firstPageResponse.status).toBe(200);
		const firstPageJson = (await firstPageResponse.json()) as {
			snapshots: Array<{ id: string; accountId: string }>;
			page: { nextCursor: string | null };
		};
		expect(firstPageJson.snapshots).toHaveLength(2);
		expect(firstPageJson.page.nextCursor).not.toBeNull();

		const secondPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/usage/recent?limit=2&cursor=${firstPageJson.page.nextCursor}`,
			method: "GET",
			userId: user.id,
		});
		const secondPageResponse = await getUsageRecent(secondPageRequest);
		expect(secondPageResponse.status).toBe(200);
		const secondPageJson = (await secondPageResponse.json()) as {
			snapshots: Array<{ id: string }>;
		};
		expect(secondPageJson.snapshots.length).toBeGreaterThanOrEqual(1);

		const filteredRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/usage/recent?limit=10&accountId=${accountA.id}`,
			method: "GET",
			userId: user.id,
		});
		const filteredResponse = await getUsageRecent(filteredRequest);
		expect(filteredResponse.status).toBe(200);
		const filteredJson = (await filteredResponse.json()) as {
			snapshots: Array<{ accountId: string }>;
		};
		expect(filteredJson.snapshots.length).toBe(3);
		expect(filteredJson.snapshots.every((snapshot) => snapshot.accountId === accountA.id)).toBe(true);
	});

	it("paginates usage list by account", async () => {
		const user = await createTestUser();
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
				displayName: "Account Usage",
				identifier: "acc-usage",
				status: "active",
				priority: 5,
			},
		});

		const now = Date.now();
		await db.usageSnapshot.createMany({
			data: [
				{
					accountId: account.id,
					sourceType: "manual",
					usedQuota: 11,
					measuredAt: new Date(now - 60_000),
				},
				{
					accountId: account.id,
					sourceType: "manual",
					usedQuota: 22,
					measuredAt: new Date(now - 120_000),
				},
				{
					accountId: account.id,
					sourceType: "manual",
					usedQuota: 33,
					measuredAt: new Date(now - 180_000),
				},
			],
		});

		const firstPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/usage?limit=2`,
			method: "GET",
			userId: user.id,
		});
		const firstPageResponse = await getAccountUsage(firstPageRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(firstPageResponse.status).toBe(200);
		const firstPageJson = (await firstPageResponse.json()) as {
			snapshots: Array<{ id: string }>;
			page: { nextCursor: string | null };
		};
		expect(firstPageJson.snapshots).toHaveLength(2);
		expect(firstPageJson.page.nextCursor).not.toBeNull();

		const secondPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/usage?limit=2&cursor=${firstPageJson.page.nextCursor}`,
			method: "GET",
			userId: user.id,
		});
		const secondPageResponse = await getAccountUsage(secondPageRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(secondPageResponse.status).toBe(200);
		const secondPageJson = (await secondPageResponse.json()) as {
			snapshots: Array<{ id: string }>;
			page: { nextCursor: string | null };
		};
		expect(secondPageJson.snapshots.length).toBeGreaterThanOrEqual(1);
		expect(secondPageJson.page.nextCursor ?? null).toBeNull();
	});
});
