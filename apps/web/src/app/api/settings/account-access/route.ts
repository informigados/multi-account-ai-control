import {
	ACCESS_SETTINGS_KEY,
	getAccessSettings,
} from "@/lib/auth/access-settings";
import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { encryptSecret } from "@/lib/security/encryption";
import { accessSettingsSchema } from "@/schemas/auth";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
	const user = await requireApiUser(request);
	if (user?.role !== "admin") return new NextResponse(null, { status: 403 });
	const { smtp, ...settings } = await getAccessSettings();
	return NextResponse.json(
		{
			...settings,
			smtp: smtp
				? { host: smtp.host, port: smtp.port, user: smtp.user, from: smtp.from }
				: null,
		},
		{ headers: { "Cache-Control": "no-store" } },
	);
}

export async function PUT(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (user?.role !== "admin") return new NextResponse(null, { status: 403 });

	const parsed = accessSettingsSchema.safeParse(
		await request.json().catch(() => null),
	);
	if (!parsed.success) return new NextResponse(null, { status: 400 });

	const { smtp, ...settings } = parsed.data;
	const current = await getAccessSettings();
	let savedSmtp = smtp === null ? undefined : current.smtp;
	if (smtp) {
		const { password, ...config } = smtp;
		const previous = current.smtp;
		const sameServer =
			previous?.host === config.host &&
			previous.user === config.user &&
			previous.port === config.port;
		if (!password && !sameServer)
			return new NextResponse(null, { status: 400 });
		savedSmtp = {
			...config,
			encryptedPassword: password
				? encryptSecret(password)
				: (previous?.encryptedPassword ?? ""),
		};
	}
	const valueJson = savedSmtp ? { ...settings, smtp: savedSmtp } : settings;
	await db.appSetting.upsert({
		where: { key: ACCESS_SETTINGS_KEY },
		create: { key: ACCESS_SETTINGS_KEY, valueJson },
		update: { valueJson },
	});
	return new NextResponse(null, { status: 204 });
}
