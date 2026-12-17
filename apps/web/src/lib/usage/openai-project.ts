import { z } from "zod";

export const openAiProjectId = /^proj_[A-Za-z0-9_-]{1,128}$/;
export const openAiUsageMarker = "openai_project_usage";

const count = z.number().int().min(0).max(2_147_483_647);
const responseSchema = z.object({
	data: z
		.array(
			z.object({
				start_time: z.number().int(),
				end_time: z.number().int(),
				results: z
					.array(
						z.object({
							project_id: z.string(),
							input_tokens: count,
							output_tokens: count,
							num_model_requests: count,
						}),
					)
					.max(100),
			}),
		)
		.max(24),
	has_more: z.boolean(),
});

export async function loadOpenAiProjectUsage(
	projectId: string,
	adminKey: string,
	now = Date.now(),
) {
	const hour = 3600;
	const end = Math.floor(now / (hour * 1000)) * hour;
	const start = end - 24 * hour;
	const url = new URL(
		"https://api.openai.com/v1/organization/usage/completions",
	);
	url.search = new URLSearchParams({
		start_time: String(start),
		end_time: String(end),
		bucket_width: "1h",
		limit: "24",
		"project_ids[]": projectId,
		"group_by[]": "project_id",
	}).toString();
	const response = await fetch(url, {
		headers: { Authorization: `Bearer ${adminKey}` },
		redirect: "error",
		cache: "no-store",
		signal: AbortSignal.timeout(10_000),
	});
	if (!response.ok)
		return {
			error:
				response.status === 401 || response.status === 403
					? "credential_rejected"
					: "upstream_unavailable",
		} as const;
	const parsed = responseSchema.safeParse(await response.json());
	if (!parsed.success || parsed.data.has_more)
		return { error: "invalid_response" } as const;
	const buckets = new Set<number>();
	let tokenCount = 0;
	let requestCount = 0;
	let lastReportedBucketEnd = 0;
	for (const bucket of parsed.data.data) {
		if (
			bucket.start_time < start ||
			bucket.end_time > end ||
			bucket.end_time - bucket.start_time !== hour ||
			bucket.start_time % hour !== 0 ||
			buckets.has(bucket.start_time)
		)
			return { error: "invalid_response" } as const;
		buckets.add(bucket.start_time);
		for (const result of bucket.results) {
			if (result.project_id !== projectId)
				return { error: "invalid_response" } as const;
			tokenCount += result.input_tokens + result.output_tokens;
			requestCount += result.num_model_requests;
			if (result.num_model_requests > 0)
				lastReportedBucketEnd = Math.max(
					lastReportedBucketEnd,
					bucket.end_time,
				);
		}
	}
	if (
		!count.safeParse(tokenCount).success ||
		!count.safeParse(requestCount).success
	)
		return { error: "invalid_response" } as const;
	return {
		tokenCount,
		requestCount,
		start,
		end,
		lastReportedBucketEnd,
	} as const;
}
