import { writeActivityLog } from "@/lib/audit/log";
import { getRecoverySmtp } from "@/lib/auth/access-settings";
import {
	buildPasswordResetLink,
	cleanupExpiredPasswordResetTokens,
	issuePasswordResetToken,
} from "@/lib/auth/password-reset";
import { accountIdentifierFilter } from "@/lib/auth/recovery-code";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/notifications/email";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { consumeRateLimit, getClientAddress } from "@/lib/security/rate-limit";
import { passwordResetRequestSchema } from "@/schemas/auth";
import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;

	const parsed = passwordResetRequestSchema.safeParse(
		await request.json().catch(() => null),
	);
	if (!parsed.success) {
		return NextResponse.json(
			{ message: "Invalid password reset request." },
			{ status: 400 },
		);
	}

	const client = getClientAddress(request);
	const limit = consumeRateLimit({
		key: `auth:password-reset:request:${client}`,
		limit: 6,
		windowMs: 600_000,
	});
	if (!limit.allowed)
		return new NextResponse(null, {
			status: 429,
			headers: { "Retry-After": String(limit.retryAfterSeconds) },
		});

	const smtp = await getRecoverySmtp().catch(() => null);
	if (!smtp) return new NextResponse(null, { status: 503 });

	const user = await db.user.findFirst({
		where: { ...accountIdentifierFilter(parsed.data), isActive: true },
		select: { id: true, email: true },
	});
	if (
		user &&
		consumeRateLimit({
			key: `auth:password-reset:mail:${user.id}`,
			limit: 2,
			windowMs: 600_000,
		}).allowed
	) {
		await cleanupExpiredPasswordResetTokens();
		const { token } = await issuePasswordResetToken(user.id);

		try {
			await sendEmail(smtp, {
				to: user.email,
				subject:
					"Multi Account AI Control - Password reset / Recuperação de acesso",
				text: `Reset your password / Redefina sua senha:\n${buildPasswordResetLink(token)}\n\nThe link expires in 30 minutes. / O link expira em 30 minutos.\nIf you did not request this, ignore this email. / Se você não fez esse pedido, ignore este e-mail.`,
			});
			await writeActivityLog({
				actorUserId: user.id,
				entityType: "auth",
				entityId: user.id,
				eventType: "password_reset_requested",
				message: "Password reset requested",
			});
		} catch {
			console.error("[auth] Password reset email delivery failed.");
		}
	}

	return NextResponse.json({ ok: true });
}
