import { writeActivityLog } from "@/lib/audit/log";
import { getAccessSettings } from "@/lib/auth/access-settings";
import { consumePasswordResetToken } from "@/lib/auth/password-reset";
import {
	accountIdentifierFilter,
	createRecoveryCode,
	hashRecoveryCode,
} from "@/lib/auth/recovery-code";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { hashPassword } from "@/lib/security/password";
import { consumeRateLimit, getClientAddress } from "@/lib/security/rate-limit";
import { passwordResetConfirmSchema } from "@/schemas/auth";
import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;

	const parsed = passwordResetConfirmSchema.safeParse(
		await request.json().catch(() => null),
	);
	if (!parsed.success) return new NextResponse(null, { status: 400 });

	const client = getClientAddress(request);
	const limit = consumeRateLimit({
		key: `auth:password-reset:confirm:${client}`,
		limit: 8,
		windowMs: 600_000,
	});
	if (!limit.allowed)
		return new NextResponse(null, {
			status: 429,
			headers: { "Retry-After": String(limit.retryAfterSeconds) },
		});

	const input = parsed.data;
	if ("token" in input && !(await getAccessSettings()).emailRecovery) {
		return new NextResponse(null, { status: 503 });
	}
	const recovery = createRecoveryCode();
	const passwordHash = await hashPassword(input.password);
	const changes = {
		passwordHash,
		recoveryCodeHash: recovery.hash,
		sessionVersion: { increment: 1 },
	};

	const userId = await db.$transaction(async (transaction) => {
		if ("token" in input) {
			const token = await consumePasswordResetToken(input.token, transaction);
			if (!token) return null;

			const updated = await transaction.user.updateMany({
				where: { id: token.userId, isActive: true },
				data: changes,
			});
			if (!updated.count) return null;
			await transaction.passwordResetToken.deleteMany({
				where: { userId: token.userId },
			});
			return token.userId;
		}

		const user = await transaction.user.findFirst({
			where: { ...accountIdentifierFilter(input.identifier), isActive: true },
			select: { id: true },
		});
		if (!user) return null;
		const updated = await transaction.user.updateMany({
			where: {
				id: user.id,
				isActive: true,
				recoveryCodeHash: hashRecoveryCode(input.recoveryCode),
			},
			data: changes,
		});
		if (!updated.count) return null;
		await transaction.passwordResetToken.deleteMany({
			where: { userId: user.id },
		});
		return user.id;
	});

	if (!userId) return new NextResponse(null, { status: 400 });

	await writeActivityLog({
		actorUserId: userId,
		entityType: "auth",
		entityId: userId,
		eventType: "password_reset_confirmed",
		message: "Password reset confirmed",
	});

	return NextResponse.json(
		{ ok: true, recoveryCode: recovery.code },
		{
			headers: { "Cache-Control": "no-store" },
		},
	);
}
