import { GET as getTrend } from "@/app/api/accounts/[id]/snapshots/route";
import { POST as addUsage } from "@/app/api/accounts/[id]/usage/route";
import { POST as importLocal } from "@/app/api/accounts/import-local/route";
import { GET as listAccounts } from "@/app/api/accounts/route";
import {
	POST as claimAlert,
	GET as getAlerts,
} from "@/app/api/usage/quota-alert/route";
import { db } from "@/lib/db";
import { providerAlertsKey } from "@/lib/usage/quota-alerts";
import { afterAll, beforeEach, expect, it } from "vitest";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function fixture() {
	const user = await createTestUser();
	const provider = await db.provider.create({
		data: { name: "Zed", slug: "zed", connectorType: "manual" },
	});
	const account = await db.account.create({
		data: {
			providerId: provider.id,
			displayName: "Example",
			identifier: "existing",
		},
	});
	const request = (path: string, body?: unknown) =>
		buildAuthenticatedRequest({
			url: `http://localhost/api/${path}`,
			method: body ? "POST" : "GET",
			includeCsrfHeaders: Boolean(body),
			userId: user.id,
			body,
		});
	return { account, provider, request };
}

it("keeps genuine zero readings and excludes historical automatic copies from operational views", async () => {
	const { account, request } = await fixture();
	const measuredAt = new Date(Date.now() - 2 * 86_400_000);
	const actual = await db.usageSnapshot.create({
		data: {
			accountId: account.id,
			sourceType: "import",
			usedPercent: 0,
			measuredAt,
		},
	});
	await db.usageSnapshot.create({
		data: {
			accountId: account.id,
			sourceType: "manual",
			usedPercent: 98,
			comments: "auto_poll",
		},
	});
	const list = await listAccounts(request("accounts"));
	expect((await list.json()).accounts[0].latestUsage).toMatchObject({
		id: actual.id,
		usedPercent: 0,
		sourceType: "import",
		measuredAt: measuredAt.toISOString(),
	});
	const context = { params: Promise.resolve({ id: account.id }) };
	const trend = await getTrend(
		request(`accounts/${account.id}/snapshots`),
		context,
	);
	expect(
		(await trend.json()).snapshots.map((entry: { id: string }) => entry.id),
	).toEqual([actual.id]);
	const oldClient = await addUsage(
		request(`accounts/${account.id}/usage`, {
			usedPercent: 0,
			comments: "auto_poll",
		}),
		context,
	);
	expect(oldClient.status).toBe(400);
	const stale = await getAlerts(request("usage/quota-alert"));
	expect((await stale.json()).alerts).toMatchObject([
		{ accountId: account.id, percent: 0, stale: true },
	]);
	expect(await db.usageSnapshot.count()).toBe(2);
});

it("resolves sessions to compatible providers and keeps existing account data after repeated import", async () => {
	const { request, account } = await fixture();
	const localImport = (providerSlug: string, identifier: string) =>
		importLocal(
			request("accounts/import-local", {
				providerSlug,
				identifier,
				displayName: "Detected",
			}),
		);
	const unmatched = await localImport("gemini-cli", "other");
	expect(unmatched.status).toBe(422);
	const original = await localImport("zed", "existing");
	expect(original.status).toBe(200);
	expect(await original.json()).toMatchObject({
		created: false,
		account: { id: account.id, displayName: "Example" },
	});
	const first = await localImport("zed", "new");
	const retry = await localImport("zed", "new");
	expect(first.status).toBe(201);
	expect(retry.status).toBe(200);
	const created = await first.json();
	expect(created.created).toBe(true);
	expect((await retry.json()).account.id).toBe(created.account.id);
	expect(await db.account.count()).toBe(2);
});

it("uses the provider threshold and atomically records one alert per quota episode", async () => {
	const { account, provider, request } = await fixture();
	await db.appSetting.create({
		data: {
			key: providerAlertsKey,
			valueJson: { [provider.id]: { threshold: 95 } },
		},
	});
	const start = Date.now() - 60_000;
	const reading = (percent: number, offset: number) =>
		db.usageSnapshot.create({
			data: {
				accountId: account.id,
				usedPercent: percent,
				measuredAt: new Date(start + offset),
			},
		});
	const claim = () =>
		claimAlert(request("usage/quota-alert", { accountId: account.id }));
	await reading(93, 0);
	expect((await claim()).status).toBe(204);
	await reading(96, 10);
	expect((await claim()).status).toBe(201);
	expect((await claim()).status).toBe(204);
	await reading(97, 20);
	expect((await claim()).status).toBe(204);
	await reading(0, 30);
	await reading(98, 40);
	const results = await Promise.all([claim(), claim()]);
	expect(results.map((result) => result.status).sort()).toEqual([201, 204]);
	expect(
		await db.activityLog.count({ where: { eventType: "quota_alert" } }),
	).toBe(2);
});

it("preserves the latest refresh metadata when importing an older measurement", async () => {
	const { account, request } = await fixture();
	const context = { params: Promise.resolve({ id: account.id }) };
	const recent = new Date(Date.now() - 60_000);
	const reset = new Date(Date.now() + 60_000);
	const post = (measuredAt: Date, resetAt: Date) =>
		addUsage(
			request(`accounts/${account.id}/usage`, {
				sourceType: "import",
				usedPercent: 0,
				measuredAt,
				resetAt,
			}),
			context,
		);
	expect((await post(recent, reset)).status).toBe(201);
	expect((await post(new Date(recent.getTime() - 60_000), recent)).status).toBe(
		201,
	);
	expect(
		await db.account.findUniqueOrThrow({ where: { id: account.id } }),
	).toMatchObject({ lastSyncAt: recent, nextResetAt: reset });
});

it("keeps an imported value without inventing a measurement time or triggering a quota alert", async () => {
	const { account, request } = await fixture();
	const context = { params: Promise.resolve({ id: account.id }) };
	const imported = await addUsage(
		request(`accounts/${account.id}/usage`, {
			sourceType: "import",
			usedPercent: 100,
		}),
		context,
	);
	expect(imported.status).toBe(201);
	expect((await imported.json()).snapshot).toMatchObject({
		usedPercent: 100,
		measurementTimeKnown: false,
	});
	expect(
		(await db.account.findUniqueOrThrow({ where: { id: account.id } }))
			.lastSyncAt,
	).toBeNull();
	const claim = await claimAlert(
		request("usage/quota-alert", { accountId: account.id }),
	);
	expect(claim.status).toBe(204);
	const trend = await getTrend(
		request(`accounts/${account.id}/snapshots`),
		context,
	);
	expect((await trend.json()).snapshots).toEqual([]);
});
