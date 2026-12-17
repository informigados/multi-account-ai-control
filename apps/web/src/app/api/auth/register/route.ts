import { getAccessSettings } from "@/lib/auth/access-settings";
import { createRecoveryCode } from "@/lib/auth/recovery-code";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { hashPassword } from "@/lib/security/password";
import { consumeRateLimit, getClientAddress } from "@/lib/security/rate-limit";
import { registrationSchema } from "@/schemas/auth";
import { Prisma } from "@prisma/client";
import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const limit = consumeRateLimit({
		key: `auth:register:${getClientAddress(request)}`,
		limit: 5,
		windowMs: 600_000,
	});
	if (!limit.allowed) return new NextResponse(null, { status: 429 });

	const parsed = registrationSchema.safeParse(
		await request.json().catch(() => null),
	);
	if (!parsed.success) return new NextResponse(null, { status: 400 });
	if (!(await getAccessSettings()).registration)
		return new NextResponse(null, { status: 403 });

	const { username, email, password, locale } = parsed.data;
	const recovery = createRecoveryCode();
	const passwordHash = await hashPassword(password);
	try {
		await db.user.create({
			data: {
				username,
				email: email.toLowerCase(),
				locale,
				passwordHash,
				role: "operator",
				recoveryCodeHash: recovery.hash,
			},
		});
	} catch (error) {
		if (
			error instanceof Prisma.PrismaClientKnownRequestError &&
			error.code === "P2002"
		) {
			return new NextResponse(null, { status: 409 });
		}
		throw error;
	}
	return NextResponse.json(
		{ recoveryCode: recovery.code },
		{ status: 201, headers: { "Cache-Control": "no-store" } },
	);
}
