import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { decryptSecret } from "@/lib/security/encryption";
import { accessSettingsSchema } from "@/schemas/auth";
import { z } from "zod";

export const ACCESS_SETTINGS_KEY = "security.account_access";
const savedSettingsSchema = accessSettingsSchema.omit({ smtp: true }).extend({
	smtp: z
		.object({
			host: z.string(),
			port: z.number(),
			user: z.string(),
			from: z.string(),
			encryptedPassword: z.string(),
		})
		.optional(),
});

export async function getAccessSettings() {
	const setting = await db.appSetting.findUnique({
		where: { key: ACCESS_SETTINGS_KEY },
	});
	const parsed = savedSettingsSchema.safeParse(setting?.valueJson);
	return parsed.success
		? parsed.data
		: { registration: false, emailRecovery: true, smtp: undefined };
}

export function canSendRecoveryEmail(
	settings: Awaited<ReturnType<typeof getAccessSettings>>,
) {
	if (!settings.emailRecovery) return false;
	const env = getEnv();
	return Boolean(
		settings.smtp ||
			(env.SMTP_HOST &&
				env.SMTP_PORT &&
				env.SMTP_USER &&
				env.SMTP_PASS &&
				env.SMTP_FROM),
	);
}

export async function getRecoverySmtp() {
	const { emailRecovery, smtp } = await getAccessSettings();
	if (!emailRecovery) return null;
	if (smtp) {
		const { encryptedPassword, ...config } = smtp;
		return { ...config, password: decryptSecret(encryptedPassword) };
	}

	const env = getEnv();
	if (
		!env.SMTP_HOST ||
		!env.SMTP_PORT ||
		!env.SMTP_USER ||
		!env.SMTP_PASS ||
		!env.SMTP_FROM
	)
		return null;
	return {
		host: env.SMTP_HOST,
		port: env.SMTP_PORT,
		user: env.SMTP_USER,
		password: env.SMTP_PASS,
		from: env.SMTP_FROM,
	};
}
