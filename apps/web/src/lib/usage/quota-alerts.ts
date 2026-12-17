import { isMeasurementStale } from "@/features/usage/measurement-freshness";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { latestMeasurement } from "./measurements";

export const quotaConfigKey = "app.quota_config";
export const providerAlertsKey = "app.provider_alert_overrides";
export const defaultAlertThreshold = 80;

const thresholdSchema = z.number().min(1).max(100);
const configSchema = z.object({ alertThresholdPercent: thresholdSchema });
const providerSchema = z.object({ threshold: thresholdSchema });

export async function readQuotaThresholds(
	store: Pick<Prisma.TransactionClient, "appSetting">,
) {
	const settings = await store.appSetting.findMany({
		where: { key: { in: [quotaConfigKey, providerAlertsKey] } },
	});
	const config = configSchema.safeParse(
		settings.find((setting) => setting.key === quotaConfigKey)?.valueJson,
	);
	const overrides = settings.find(
		(setting) => setting.key === providerAlertsKey,
	)?.valueJson;
	return (providerId: string) => {
		const override =
			overrides && typeof overrides === "object" && !Array.isArray(overrides)
				? providerSchema.safeParse(overrides[providerId])
				: null;
		return override?.success
			? override.data.threshold
			: config.success
				? config.data.alertThresholdPercent
				: defaultAlertThreshold;
	};
}

export const alertAccountSelect = {
	id: true,
	displayName: true,
	providerId: true,
	usageSnapshots: latestMeasurement,
} satisfies Prisma.AccountSelect;

export function readAccountAlert(
	account: Prisma.AccountGetPayload<{ select: typeof alertAccountSelect }>,
	threshold: number,
	now: number,
) {
	const sample = account.usageSnapshots[0];
	if (!sample) return null;
	const measurement = {
		measuredAt: sample.measuredAt.toISOString(),
		measurementTimeKnown: sample.measurementTimeKnown,
		resetAt: sample.resetAt?.toISOString() ?? null,
		sourceType: sample.sourceType,
	};
	const stale = isMeasurementStale(measurement, now);
	if (!stale && (sample.usedPercent == null || sample.usedPercent < threshold))
		return null;
	return {
		accountId: account.id,
		accountName: account.displayName,
		measurement,
		threshold,
		percent: sample.usedPercent,
		stale,
	};
}
