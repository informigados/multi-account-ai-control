import type { Prisma } from "@prisma/client";
import { openAiUsageMarker } from "./openai-project";

export const legacyAutomaticSnapshot = "auto_poll";

// Older dashboards periodically saved a new row using the previous reading.
export const measuredUsage = {
	OR: [
		{ sourceType: { not: "manual" } },
		{ comments: null },
		{ comments: { not: legacyAutomaticSnapshot } },
	],
} satisfies Prisma.UsageSnapshotWhereInput;

export const latestMeasurement = {
	where: {
		AND: [
			measuredUsage,
			{ OR: [{ comments: null }, { comments: { not: openAiUsageMarker } }] },
		],
	},
	orderBy: [
		{ measurementTimeKnown: "desc" },
		{ measuredAt: "desc" },
		{ id: "desc" },
	],
	take: 1,
} satisfies Prisma.Account$usageSnapshotsArgs;
