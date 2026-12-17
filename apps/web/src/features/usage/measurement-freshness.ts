import type { UsageSnapshotView } from "./usage-types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function isMeasurementStale(
	measurement: Pick<
		UsageSnapshotView,
		"measuredAt" | "resetAt" | "measurementTimeKnown"
	>,
	now: number,
) {
	if (!measurement.measurementTimeKnown) return true;
	const measuredAt = Date.parse(measurement.measuredAt);
	const resetAt = measurement.resetAt
		? Date.parse(measurement.resetAt)
		: Number.NaN;
	return now - measuredAt >= DAY_MS || (resetAt > measuredAt && resetAt <= now);
}
