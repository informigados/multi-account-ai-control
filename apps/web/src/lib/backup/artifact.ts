import { encryptSecret } from "@/lib/security/encryption";
import {
	BACKUP_CHECKSUM_ALGORITHM,
	computeSha256Hex,
} from "@/lib/security/integrity";
import type { Prisma } from "@prisma/client";

type WithId = { id: string };

async function collectInBatches<T extends WithId>(
	fetchBatch: (cursor?: string) => Promise<T[]>,
) {
	const rows: T[] = [];
	let cursor: string | undefined;

	while (true) {
		const batch = await fetchBatch(cursor);
		if (batch.length === 0) break;

		rows.push(...batch);
		cursor = batch[batch.length - 1]?.id;
	}

	return rows;
}

export async function createBackupArtifact(store: Prisma.TransactionClient) {
	const providers = await collectInBatches((cursor) =>
		store.provider.findMany({
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);
	const accounts = await collectInBatches((cursor) =>
		store.account.findMany({
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);
	const usageSnapshots = await collectInBatches((cursor) =>
		store.usageSnapshot.findMany({
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);
	const notes = await collectInBatches((cursor) =>
		store.note.findMany({
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);
	const activityLogs = await collectInBatches((cursor) =>
		store.activityLog.findMany({
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);
	const imports = await collectInBatches((cursor) =>
		store.import.findMany({
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);
	const settings = await collectInBatches((cursor) =>
		store.appSetting.findMany({
			where: { key: { not: "app.backup_schedule_log" } },
			orderBy: { id: "asc" },
			take: 500,
			...(cursor
				? {
						cursor: { id: cursor },
						skip: 1,
					}
				: {}),
		}),
	);

	const exportedAt = new Date();
	const plainPayload = {
		version: 1,
		exportType: "backup",
		exportedAt: exportedAt.toISOString(),
		data: {
			users: [],
			providers,
			accounts,
			usageSnapshots,
			notes,
			activityLogs,
			imports,
			settings,
		},
	};

	const plainPayloadText = JSON.stringify(plainPayload);
	const payloadChecksum = computeSha256Hex(plainPayloadText);
	const payloadBytes = Buffer.byteLength(plainPayloadText, "utf8");
	const encryptedBackup = encryptSecret(plainPayloadText);
	const backupPayload = {
		version: 2,
		exportType: "backup",
		metadataVersion: 1,
		algorithm: "aes-256-gcm",
		checksumAlgorithm: BACKUP_CHECKSUM_ALGORITHM,
		payloadChecksum,
		payloadBytes,
		exportedAt: exportedAt.toISOString(),
		encryptedPayload: encryptedBackup,
	};

	return {
		backupPayload,
		exportedAt,
		counts: {
			users: 0,
			providers: providers.length,
			accounts: accounts.length,
			usageSnapshots: usageSnapshots.length,
			notes: notes.length,
			activityLogs: activityLogs.length,
			imports: imports.length,
			settings: settings.length,
		},
	};
}
