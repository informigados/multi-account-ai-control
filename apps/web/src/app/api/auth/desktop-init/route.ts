import { timingSafeEqual } from "node:crypto";
import { createRecoveryCode } from "@/lib/auth/recovery-code";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/security/password";
import { userCreateSchema } from "@/schemas/user";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

function validLaunchToken(request: NextRequest) {
	const expected = process.env.MAAC_DESKTOP_TOKEN;
	const supplied = request.headers.get("x-maac-launch-token");
	return Boolean(
		expected &&
			/^[a-f0-9]{64}$/.test(expected) &&
			supplied &&
			/^[a-f0-9]{64}$/.test(supplied) &&
			timingSafeEqual(Buffer.from(expected), Buffer.from(supplied)),
	);
}

export async function GET(request: NextRequest) {
	if (!process.env.MAAC_DESKTOP_TOKEN)
		return new NextResponse(null, { status: 404 });
	if (request.nextUrl.searchParams.has("ready")) {
		return new NextResponse(null, {
			status: 204,
			headers: { "x-maac-ready": process.env.MAAC_DESKTOP_READY_ID ?? "" },
		});
	}

	const jar = await cookies();
	jar.delete(SESSION_COOKIE_NAME);
	return new NextResponse(null, {
		status: 303,
		headers: { Location: "/login" },
	});
}

export async function POST(request: NextRequest) {
	if (!validLaunchToken(request))
		return new NextResponse(null, { status: 403 });

	const body = await request.json().catch(() => null);
	const parsed = userCreateSchema.safeParse({
		username: "admin",
		email: body?.email,
		password: body?.password,
		locale: body?.locale,
	});
	if (!parsed.success || Buffer.byteLength(parsed.data.password) > 72) {
		return new NextResponse(null, { status: 400 });
	}

	const passwordHash = await hashPassword(parsed.data.password);
	const recovery = createRecoveryCode();
	const created = await db.$transaction(async (transaction) => {
		if (await transaction.user.findFirst({ select: { id: true } }))
			return false;
		await transaction.user.create({
			data: {
				username: "admin",
				email: parsed.data.email.toLowerCase(),
				locale: parsed.data.locale,
				passwordHash,
				recoveryCodeHash: recovery.hash,
				role: "admin",
				isSystemAdmin: true,
			},
		});
		return true;
	});
	if (!created) return new NextResponse(null, { status: 409 });
	return NextResponse.json(
		{ recoveryCode: recovery.code },
		{
			status: 201,
			headers: { "Cache-Control": "no-store" },
		},
	);
}
