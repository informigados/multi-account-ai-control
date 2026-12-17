import { createRecoveryCode } from "@/lib/auth/recovery-code";
import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { verifyPassword } from "@/lib/security/password";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const credentials = z.object({ password: z.string().min(1).max(128) });

export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (!user) return new NextResponse(null, { status: 401 });
	const rate = consumeRateLimit({
		key: `auth:recovery-code:${user.id}`,
		limit: 5,
		windowMs: 600_000,
	});
	if (!rate.allowed) return new NextResponse(null, { status: 429 });
	const parsed = credentials.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return new NextResponse(null, { status: 400 });

	const current = await db.user.findUnique({
		where: { id: user.id },
		select: { passwordHash: true },
	});
	if (
		!current ||
		!(await verifyPassword(parsed.data.password, current.passwordHash))
	) {
		return new NextResponse(null, { status: 403 });
	}

	const recovery = createRecoveryCode();
	const update = await db.user.updateMany({
		where: { id: user.id, isActive: true, passwordHash: current.passwordHash },
		data: { recoveryCodeHash: recovery.hash },
	});
	if (!update.count) return new NextResponse(null, { status: 403 });
	return NextResponse.json(
		{ recoveryCode: recovery.code },
		{ headers: { "Cache-Control": "no-store" } },
	);
}
