import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import {
	alertPreferencesKey,
	alertPreferencesSchema,
	readAlertPreferences,
} from "@/lib/usage/alert-preferences";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
	const user = await requireApiUser(request);
	if (!user) return new NextResponse(null, { status: 401 });
	return NextResponse.json(await readAlertPreferences(user.id), {
		headers: { "Cache-Control": "no-store" },
	});
}

export async function PUT(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (!user) return new NextResponse(null, { status: 401 });
	const result = alertPreferencesSchema.safeParse(
		await request.json().catch(() => null),
	);
	if (!result.success) return new NextResponse(null, { status: 400 });
	const key = alertPreferencesKey(user.id);
	const valueJson = result.data;
	await db.appSetting.upsert({
		where: { key },
		create: { key, valueJson },
		update: { valueJson },
	});
	return new NextResponse(null, { status: 204 });
}
