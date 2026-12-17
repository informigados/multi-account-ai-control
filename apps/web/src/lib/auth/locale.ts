import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { type AppLocale, DEFAULT_LOCALE, normalizeLocale } from "@/lib/i18n";
import { cookies, headers } from "next/headers";

export function browserLocale(acceptLanguage: string | null): AppLocale {
	for (const part of (acceptLanguage ?? "").split(",")) {
		const [tag, weight] = part.trim().toLowerCase().split(";");
		if (weight && /^q=0(?:\.0+)?$/.test(weight.trim())) continue;
		if (tag === "pt-pt") return "pt_PT";
		switch (tag.split("-")[0]) {
			case "pt":
				return "pt_BR";
			case "en":
				return "en";
			case "es":
				return "es";
			case "zh":
				return "zh_CN";
		}
	}
	return DEFAULT_LOCALE;
}

export async function getAppDefaultLocale(): Promise<AppLocale> {
	let setting: { valueJson: unknown } | null = null;
	try {
		setting = await db.appSetting.findUnique({
			where: { key: "ui.locale.default" },
			select: { valueJson: true },
		});
	} catch {
		return DEFAULT_LOCALE;
	}

	if (
		!setting ||
		typeof setting.valueJson !== "object" ||
		setting.valueJson === null
	) {
		return DEFAULT_LOCALE;
	}

	const localeValue = (setting.valueJson as { locale?: unknown }).locale;
	if (typeof localeValue !== "string") {
		return DEFAULT_LOCALE;
	}

	return normalizeLocale(localeValue);
}

export async function getRequestLocale(): Promise<AppLocale> {
	const sessionToken = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
	const fallback = async () =>
		browserLocale((await headers()).get("accept-language"));
	if (!sessionToken) {
		return fallback();
	}

	const payload = verifySessionToken(sessionToken);
	if (!payload) {
		return fallback();
	}

	const user = await db.user.findUnique({
		where: { id: payload.sub, sessionVersion: payload.sessionVersion ?? 0 },
		select: { locale: true },
	});

	if (!user) {
		return fallback();
	}

	return normalizeLocale(user.locale);
}
