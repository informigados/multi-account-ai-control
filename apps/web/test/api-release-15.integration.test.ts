import { POST as syncProject } from "@/app/api/accounts/[id]/openai-usage/route";
import { GET as listAccounts } from "@/app/api/accounts/route";
import { PUT as savePreferences } from "@/app/api/settings/alert-preferences/route";
import {
	POST as claimAlert,
	GET as listAlerts,
} from "@/app/api/usage/quota-alert/route";
import {
	runDesktopBackup,
	scheduleEntries,
	scheduleLogKey,
} from "@/lib/backup/scheduled";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/security/encryption";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";

beforeEach(resetDatabase);
afterEach(() => vi.unstubAllGlobals());

it("records only usage reported for the linked project and leaves the quota snapshot intact", async () => {
	const user = await createTestUser();
	const provider = await db.provider.create({
		data: { name: "OpenAI", slug: "openai-chatgpt", connectorType: "api" },
	});
	const account = await db.account.create({
		data: {
			providerId: provider.id,
			displayName: "Project",
			identifier: "proj_fixture",
		},
	});
	const prior = await db.usageSnapshot.create({
		data: { accountId: account.id, usedPercent: 30 },
	});
	const ctx = { params: Promise.resolve({ id: account.id }) };
	const key = "sk-admin-test-placeholder";
	const request = () =>
		buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/openai-usage`,
			method: "POST",
			includeCsrfHeaders: true,
			userId: user.id,
			body: { adminKey: key },
		});
	let project = account.identifier;
	const upstream = vi.fn(async (url: URL, options: RequestInit) => {
		expect(url.hostname).toBe("api.openai.com");
		expect(url.searchParams.get("project_ids[]")).toBe(account.identifier);
		expect(url.searchParams.get("group_by[]")).toBe("project_id");
		expect(new Headers(options.headers).get("authorization")).toBe(
			`Bearer ${key}`,
		);
		const end = Number(url.searchParams.get("end_time"));
		return Response.json({
			has_more: false,
			data: [
				{
					start_time: end - 3600,
					end_time: end,
					results: [
						{
							project_id: project,
							input_tokens: 17,
							output_tokens: 3,
							num_model_requests: 1,
						},
					],
				},
			],
		});
	});
	vi.stubGlobal("fetch", upstream);
	expect((await syncProject(request(), ctx)).status).toBe(200);
	expect((await syncProject(request(), ctx)).status).toBe(200);
	const snapshots = await db.usageSnapshot.findMany({
		where: { accountId: account.id, sourceType: "connector" },
	});
	expect(snapshots).toHaveLength(1);
	expect(snapshots[0]).toMatchObject({
		tokenCount: 20,
		requestCount: 1,
		usedPercent: null,
	});
	expect(JSON.stringify(snapshots)).not.toContain(key);
	const listed = await listAccounts(
		buildAuthenticatedRequest({
			url: "http://localhost/api/accounts",
			method: "GET",
			userId: user.id,
		}),
	);
	expect((await listed.json()).accounts[0].latestUsage.id).toBe(prior.id);
	project = "proj_someone_else";
	expect((await syncProject(request(), ctx)).status).toBe(502);
	expect(await db.usageSnapshot.count()).toBe(2);
});

it("applies per-user category and notification preferences", async () => {
	const user = await createTestUser();
	const provider = await db.provider.create({
		data: { name: "OpenAI", slug: "openai", connectorType: "manual" },
	});
	const account = await db.account.create({
		data: {
			providerId: provider.id,
			displayName: "Project",
			identifier: "fixture",
		},
	});
	await db.usageSnapshot.create({
		data: { accountId: account.id, usedPercent: 95 },
	});
	const change = buildAuthenticatedRequest({
		url: "http://localhost/api/settings/alert-preferences",
		method: "PUT",
		includeCsrfHeaders: true,
		userId: user.id,
		body: {
			quota: false,
			stale: true,
			refreshFailures: false,
			systemNotifications: false,
		},
	});
	expect((await savePreferences(change)).status).toBe(204);
	const list = await listAlerts(
		buildAuthenticatedRequest({
			url: "http://localhost/api/usage/quota-alert",
			method: "GET",
			userId: user.id,
		}),
	);
	expect(await list.json()).toMatchObject({
		alerts: [],
		preferences: { refreshFailures: false },
	});
	const claim = await claimAlert(
		buildAuthenticatedRequest({
			url: "http://localhost/api/usage/quota-alert",
			method: "POST",
			includeCsrfHeaders: true,
			userId: user.id,
			body: { accountId: account.id },
		}),
	);
	expect(claim.status).toBe(204);
	expect(
		await db.activityLog.count({ where: { eventType: "quota_alert" } }),
	).toBe(0);
});

it("saves one decryptable desktop backup independently of a signed-in browser", async () => {
	expect(await runDesktopBackup()).toBe(false);
	await createTestUser();
	const provider = await db.provider.create({
		data: { name: "Fixture", slug: "fixture", connectorType: "manual" },
	});
	const runs = await Promise.all([runDesktopBackup(), runDesktopBackup()]);
	expect(runs.sort()).toEqual([false, true]);
	const setting = await db.appSetting.findUniqueOrThrow({
		where: { key: scheduleLogKey },
	});
	const entries = scheduleEntries(setting.valueJson);
	expect(entries).toHaveLength(1);
	const artifact = JSON.parse(entries[0].payload);
	const plain = JSON.parse(decryptSecret(artifact.encryptedPayload));
	expect(plain.data.providers[0].id).toBe(provider.id);
	expect(plain.data.users).toEqual([]);
	expect(
		plain.data.settings.some(
			(entry: { key: string }) => entry.key === scheduleLogKey,
		),
	).toBe(false);
});
