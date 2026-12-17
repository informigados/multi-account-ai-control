import { createHash } from "node:crypto";
import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import {
	loadOpenAiProjectUsage,
	openAiProjectId,
	openAiUsageMarker,
} from "@/lib/usage/openai-project";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
	adminKey: z
		.string()
		.trim()
		.min(16)
		.max(512)
		.regex(/^[\w-]+$/),
});

export async function POST(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (!user) return new NextResponse(null, { status: 401 });
	if (user.role !== "admin") return new NextResponse(null, { status: 403 });
	const { id } = await params;
	const body = bodySchema.safeParse(await request.json().catch(() => null));
	if (!body.success || !z.uuid().safeParse(id).success)
		return new NextResponse(null, { status: 400 });
	const account = await db.account.findUnique({
		where: { id, archivedAt: null, status: { not: "archived" } },
		select: {
			identifier: true,
			providerId: true,
			provider: { select: { slug: true, isActive: true } },
		},
	});
	if (!account) return new NextResponse(null, { status: 404 });
	if (
		!account.provider.isActive ||
		!["openai-chatgpt", "openai", "openai-api"].includes(
			account.provider.slug,
		) ||
		!openAiProjectId.test(account.identifier)
	) {
		return NextResponse.json({ code: "project_required" }, { status: 422 });
	}
	if (
		!consumeRateLimit({
			key: `openai-usage:${user.id}`,
			limit: 10,
			windowMs: 60_000,
		}).allowed
	)
		return new NextResponse(null, { status: 429 });
	const result = await loadOpenAiProjectUsage(
		account.identifier,
		body.data.adminKey,
	).catch(() => ({ error: "upstream_unavailable" }) as const);
	if ("error" in result)
		return NextResponse.json({ code: result.error }, { status: 502 });
	if (result.lastReportedBucketEnd === 0)
		return NextResponse.json({ observed: false });
	// One record per complete rolling window. Re-fetches may complete late usage data.
	const digest = createHash("sha256")
		.update(`openai-usage:${id}:${account.identifier}:${result.end}`)
		.digest("hex");
	const snapshotId = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-8${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
	const data = {
		tokenCount: result.tokenCount,
		requestCount: result.requestCount,
		measuredAt: new Date(result.lastReportedBucketEnd * 1000),
		modelBreakdownJson: {
			projectId: account.identifier,
			start: result.start,
			end: result.end,
		},
	};
	const saved = await db.$transaction(async (transaction) => {
		const current = await transaction.account.findUnique({
			where: { id },
			select: { identifier: true, providerId: true, archivedAt: true },
		});
		if (
			!current ||
			current.archivedAt ||
			current.identifier !== account.identifier ||
			current.providerId !== account.providerId
		)
			return false;
		await transaction.usageSnapshot.upsert({
			where: { id: snapshotId },
			create: {
				...data,
				id: snapshotId,
				accountId: id,
				sourceType: "connector",
				comments: openAiUsageMarker,
			},
			update: data,
		});
		return true;
	});
	return saved
		? NextResponse.json({ observed: true })
		: new NextResponse(null, { status: 409 });
}
