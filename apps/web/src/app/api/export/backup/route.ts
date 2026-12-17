import { writeActivityLog } from "@/lib/audit/log";
import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { type NextRequest, NextResponse } from "next/server";

import { createBackupArtifact } from "@/lib/backup/artifact";
import { BACKUP_CHECKSUM_ALGORITHM } from "@/lib/security/integrity";

export async function GET(request: NextRequest) {
	const user = await requireApiUser(request);
	if (!user) {
		return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
	}

	const { backupPayload, exportedAt, counts } = await db.$transaction(
		createBackupArtifact,
		{ timeout: 30000 },
	);
	const { payloadChecksum, payloadBytes } = backupPayload;

	await writeActivityLog({
		actorUserId: user.id,
		entityType: "export",
		entityId: null,
		eventType: "export_created",
		message: "Encrypted backup export generated",
		metadata: {
			exportType: "backup",
			counts,
			authUsersExcluded: true,
			integrity: {
				checksumAlgorithm: BACKUP_CHECKSUM_ALGORITHM,
				payloadChecksum,
				payloadBytes,
				metadataVersion: 1,
			},
		},
	});

	const fileName = `multi-account-backup-${exportedAt
		.toISOString()
		.replace(/[:.]/g, "-")}.json`;

	return new NextResponse(JSON.stringify(backupPayload, null, 2), {
		status: 200,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"content-disposition": `attachment; filename="${fileName}"`,
		},
	});
}
