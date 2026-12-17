import { GET as exportBackup } from "@/app/api/export/backup/route";
import { POST as importBackup } from "@/app/api/import/backup/route";
import { POST as importJson } from "@/app/api/import/json/route";
import { GET as getImports } from "@/app/api/imports/route";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/security/encryption";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";

const RESTORE_CONFIRM_PHRASE = "RESTORE BACKUP";

describe("API integration: import/export/restore", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("imports JSON payload and persists execution summary", async () => {
		const user = await createTestUser();

		const request = buildAuthenticatedRequest({
			url: "http://localhost/api/import/json",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				fileName: "batch.json",
				accounts: [
					{
						providerName: "OpenAI",
						displayName: "Ops Account",
						identifier: "ops-account-1",
						status: "active",
						priority: 4,
					},
				],
			},
		});

		const response = await importJson(request);
		expect(response.status).toBe(200);
		const json = (await response.json()) as {
			importId: string;
			status: string;
			summary: {
				accounts: { created: number; failed: number };
			};
		};
		expect(json.status).toBe("success");
		expect(json.summary.accounts.created).toBe(1);
		expect(json.summary.accounts.failed).toBe(0);

		const importRow = await db.import.findUnique({
			where: { id: json.importId },
		});
		expect(importRow?.status).toBe("success");

		const account = await db.account.findFirst({
			where: { identifier: "ops-account-1" },
		});
		expect(account).not.toBeNull();
	});

	it("exports encrypted backup and enforces restore confirmation rules", async () => {
		const user = await createTestUser();
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
			},
		});
		await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Primary Account",
				identifier: "acct-001",
				status: "active",
				priority: 5,
			},
		});

		const exportRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/export/backup",
			method: "GET",
			userId: user.id,
		});
		const exportResponse = await exportBackup(exportRequest);
		expect(exportResponse.status).toBe(200);

		const exportedText = await exportResponse.text();
		expect(exportedText).not.toContain("Primary Account");

		const artifact = JSON.parse(exportedText) as {
			version: number;
			metadataVersion: number;
			checksumAlgorithm: string;
			payloadChecksum: string;
			payloadBytes: number;
			encryptedPayload: string;
		};
		expect(artifact.version).toBeGreaterThanOrEqual(2);
		expect(artifact.metadataVersion).toBe(1);
		expect(artifact.checksumAlgorithm).toBe("sha256");
		expect(artifact.payloadChecksum).toHaveLength(64);
		expect(artifact.payloadBytes).toBeGreaterThan(0);
		expect(artifact.encryptedPayload.length).toBeGreaterThan(20);

		const decrypted = JSON.parse(decryptSecret(artifact.encryptedPayload)) as {
			data: {
				users: Array<unknown>;
				accounts: Array<{ identifier: string }>;
			};
		};
		expect(decrypted.data.users).toHaveLength(0);
		expect(decrypted.data.accounts[0]?.identifier).toBe("acct-001");

		const denyRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/import/backup",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				artifact,
			},
		});
		const denyResponse = await importBackup(denyRequest);
		expect(denyResponse.status).toBe(400);
		const denyJson = (await denyResponse.json()) as { message: string };
		expect(denyJson.message).toContain("Restore confirmation required");

		const tamperedChecksumRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/import/backup",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				artifact: {
					...artifact,
					payloadChecksum: `${"0".repeat(63)}1`,
				},
				dryRun: true,
			},
		});
		const tamperedChecksumResponse = await importBackup(
			tamperedChecksumRequest,
		);
		expect(tamperedChecksumResponse.status).toBe(400);
		const tamperedChecksumJson = (await tamperedChecksumResponse.json()) as {
			message: string;
		};
		expect(tamperedChecksumJson.message).toContain("checksum mismatch");

		const beforeDryRunProviderCount = await db.provider.count();
		const dryRunRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/import/backup",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				artifact,
				dryRun: true,
			},
		});
		const dryRunResponse = await importBackup(dryRunRequest);
		expect(dryRunResponse.status).toBe(200);
		const dryRunJson = (await dryRunResponse.json()) as {
			dryRun: boolean;
			summary: { providers: number };
		};
		expect(dryRunJson.dryRun).toBe(true);
		expect(dryRunJson.summary.providers).toBeGreaterThanOrEqual(1);
		const afterDryRunProviderCount = await db.provider.count();
		expect(afterDryRunProviderCount).toBe(beforeDryRunProviderCount);
	});

	it("restores backup when confirmation phrase is provided", async () => {
		const user = await createTestUser();
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
			},
		});
		const restorableAccount = await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Restorable Account",
				identifier: "restore-001",
				status: "active",
				priority: 3,
			},
		});
		const reading = await db.usageSnapshot.create({
			data: {
				accountId: restorableAccount.id,
				sourceType: "import",
				usedPercent: 0,
				measurementTimeKnown: false,
			},
		});

		const exportRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/export/backup",
			method: "GET",
			userId: user.id,
		});
		const exportResponse = await exportBackup(exportRequest);
		const artifact = (await exportResponse.json()) as {
			encryptedPayload: string;
		};

		await db.provider.create({
			data: {
				name: "Temporary Provider",
				slug: "temporary-provider",
				connectorType: "manual",
			},
		});
		expect(await db.provider.count()).toBe(2);

		const restoreRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/import/backup",
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				artifact,
				confirmPhrase: RESTORE_CONFIRM_PHRASE,
			},
		});
		const restoreResponse = await importBackup(restoreRequest);
		expect(restoreResponse.status).toBe(200);
		const restoreJson = (await restoreResponse.json()) as {
			dryRun: boolean;
			summary: { providers: number; accounts: number };
		};
		expect(restoreJson.dryRun).toBe(false);
		expect(restoreJson.summary.providers).toBe(1);
		expect(restoreJson.summary.accounts).toBe(1);

		const providerSlugs = (
			await db.provider.findMany({
				orderBy: { slug: "asc" },
				select: { slug: true },
			})
		).map((entry) => entry.slug);
		expect(providerSlugs).toEqual(["openai"]);
		expect(
			await db.usageSnapshot.findUniqueOrThrow({ where: { id: reading.id } }),
		).toMatchObject({ usedPercent: 0, measurementTimeKnown: false });
	});

	it("lists import history with cursor pagination and filters", async () => {
		const user = await createTestUser();

		await db.import.createMany({
			data: [
				{
					fileName: "import-a.json",
					fileType: "json",
					importedBy: user.id,
					status: "success",
				},
				{
					fileName: "import-b.csv",
					fileType: "csv",
					importedBy: user.id,
					status: "failed",
				},
				{
					fileName: "import-c.json",
					fileType: "json",
					importedBy: user.id,
					status: "partial",
				},
			],
		});

		const firstPageRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/imports?limit=2",
			method: "GET",
			userId: user.id,
		});
		const firstPageResponse = await getImports(firstPageRequest);
		expect(firstPageResponse.status).toBe(200);
		const firstPageJson = (await firstPageResponse.json()) as {
			imports: Array<{ id: string }>;
			page: { nextCursor: string | null };
		};
		expect(firstPageJson.imports).toHaveLength(2);
		expect(firstPageJson.page.nextCursor).not.toBeNull();

		const secondPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/imports?limit=2&cursor=${firstPageJson.page.nextCursor}`,
			method: "GET",
			userId: user.id,
		});
		const secondPageResponse = await getImports(secondPageRequest);
		expect(secondPageResponse.status).toBe(200);
		const secondPageJson = (await secondPageResponse.json()) as {
			imports: Array<{ id: string }>;
		};
		expect(secondPageJson.imports).toHaveLength(1);

		const statusFilterRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/imports?status=failed",
			method: "GET",
			userId: user.id,
		});
		const statusFilterResponse = await getImports(statusFilterRequest);
		expect(statusFilterResponse.status).toBe(200);
		const statusFilterJson = (await statusFilterResponse.json()) as {
			imports: Array<{ status: string; fileName: string }>;
		};
		expect(statusFilterJson.imports).toHaveLength(1);
		expect(statusFilterJson.imports[0]?.status).toBe("failed");
		expect(statusFilterJson.imports[0]?.fileName).toBe("import-b.csv");
	});
});
