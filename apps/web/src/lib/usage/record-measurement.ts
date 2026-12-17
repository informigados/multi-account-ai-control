import { writeActivityLog } from "@/lib/audit/log";
import { pruneActivityLogsByRetentionPolicy } from "@/lib/audit/retention";
import { db } from "@/lib/db";
import type { UsageCreateInput } from "@/schemas/usage";
import type { Prisma } from "@prisma/client";
import { legacyAutomaticSnapshot } from "./measurements";
import { normalizeUsagePayload } from "./normalize";

export async function recordMeasurement(
	accountId: string,
	input: UsageCreateInput,
	audit?: { userId: string; accountName: string },
) {
	const normalized = normalizeUsagePayload(input);
	if (
		normalized.sourceType === "manual" &&
		normalized.comments === legacyAutomaticSnapshot
	) {
		throw new Error("An automatic refresh cannot record a measurement.");
	}
	const { modelBreakdownJson, ...measurement } = normalized;
	const measurementTimeKnown =
		input.measurementTimeKnown !== false &&
		(input.measuredAt !== undefined || input.sourceType === "manual");
	if (audit) await pruneActivityLogsByRetentionPolicy();
	return db.$transaction(async (transaction) => {
		const snapshot = await transaction.usageSnapshot.create({
			data: {
				accountId,
				...measurement,
				measurementTimeKnown,
				modelBreakdownJson: modelBreakdownJson as
					| Prisma.InputJsonValue
					| undefined,
			},
		});
		if (measurementTimeKnown)
			await transaction.account.updateMany({
				where: {
					id: accountId,
					OR: [
						{ lastSyncAt: null },
						{ lastSyncAt: { lte: measurement.measuredAt } },
					],
				},
				data: {
					lastSyncAt: measurement.measuredAt,
					nextResetAt: measurement.resetAt ?? undefined,
				},
			});
		if (audit)
			await writeActivityLog(
				{
					actorUserId: audit.userId,
					entityType: "account",
					entityId: accountId,
					eventType: "usage_updated",
					message: `Usage updated for ${audit.accountName}`,
					metadata: {
						accountId,
						usageSnapshotId: snapshot.id,
						sourceType: snapshot.sourceType,
					},
				},
				transaction,
			);
		return snapshot;
	});
}
