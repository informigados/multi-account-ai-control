import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { readAlertPreferences } from "@/lib/usage/alert-preferences";
import { measuredUsage } from "@/lib/usage/measurements";
import {
	alertAccountSelect,
	readAccountAlert,
	readQuotaThresholds,
} from "@/lib/usage/quota-alerts";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const claimSchema = z.object({ accountId: z.string().uuid() });
const recordedEpisode = z.object({
	measuredAt: z.iso.datetime(),
	id: z.string(),
	resetAt: z.iso.datetime().nullable(),
});
const activeAccount = {
	archivedAt: null,
	status: { not: "archived" as const },
};

export async function GET(request: NextRequest) {
	const user = await requireApiUser(request);
	if (!user) return new NextResponse(null, { status: 401 });
	const [thresholdFor, accounts, preferences] = await Promise.all([
		readQuotaThresholds(db),
		db.account.findMany({
			where: { ...activeAccount, usageSnapshots: { some: measuredUsage } },
			select: alertAccountSelect,
			orderBy: [{ priority: "desc" }, { id: "asc" }],
		}),
		readAlertPreferences(user.id),
	]);
	const now = Date.now();
	const alerts = accounts.flatMap((account) => {
		const alert = readAccountAlert(
			account,
			thresholdFor(account.providerId),
			now,
		);
		return alert && (alert.stale ? preferences.stale : preferences.quota)
			? [alert]
			: [];
	});
	return NextResponse.json(
		{ alerts, preferences },
		{ headers: { "Cache-Control": "no-store" } },
	);
}

export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (!user) return new NextResponse(null, { status: 401 });
	const preferences = await readAlertPreferences(user.id);
	if (!preferences.quota || !preferences.systemNotifications)
		return new NextResponse(null, { status: 204 });
	const parsed = claimSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return new NextResponse(null, { status: 400 });

	const { accountId } = parsed.data;
	const claimed = await db.$transaction(async (transaction) => {
		const account = await transaction.account.findUnique({
			where: { id: accountId, ...activeAccount },
			select: alertAccountSelect,
		});
		if (!account) return null;
		const threshold = (await readQuotaThresholds(transaction))(
			account.providerId,
		);
		const alert = readAccountAlert(account, threshold, Date.now());
		if (!alert || alert.stale || alert.percent == null) return null;
		const sample = account.usageSnapshots[0];
		const key = `app.quota_episode.${accountId}`;
		const record = await transaction.appSetting.findUnique({ where: { key } });
		const previous = recordedEpisode.safeParse(record?.valueJson);
		if (previous.success) {
			if (previous.data.id === sample.id) return null;
			const start = new Date(previous.data.measuredAt);
			const reset = previous.data.resetAt && new Date(previous.data.resetAt);
			if (!reset || reset <= start || reset > sample.measuredAt) {
				const recovered = await transaction.usageSnapshot.findFirst({
					where: {
						AND: [
							measuredUsage,
							{
								OR: [
									{ measuredAt: { gt: start } },
									{ measuredAt: start, id: { gt: previous.data.id } },
								],
							},
						],
						accountId,
						measurementTimeKnown: true,
						usedPercent: { lt: threshold },
					},
					select: { id: true },
				});
				if (!recovered) return null;
			}
		}
		const valueJson = {
			id: sample.id,
			measuredAt: alert.measurement.measuredAt,
			resetAt: alert.measurement.resetAt,
		};
		await transaction.appSetting.upsert({
			where: { key },
			create: { key, valueJson },
			update: { valueJson },
		});
		await transaction.activityLog.create({
			data: {
				actorUserId: user.id,
				entityType: "account",
				entityId: accountId,
				eventType: "quota_alert",
				message: `Quota alert: ${account.displayName} reached ${alert.percent.toFixed(1)}%`,
				metadataJson: {
					sampleId: sample.id,
					usedPercent: alert.percent,
					threshold,
				},
			},
		});
		return alert;
	});
	return claimed
		? NextResponse.json({ alert: claimed }, { status: 201 })
		: new NextResponse(null, { status: 204 });
}
