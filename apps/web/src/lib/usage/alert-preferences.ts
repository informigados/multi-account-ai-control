import { db } from "@/lib/db";
import { z } from "zod";

export const alertPreferencesSchema = z.object({
	quota: z.boolean(),
	stale: z.boolean(),
	refreshFailures: z.boolean(),
	systemNotifications: z.boolean(),
});
export type AlertPreferences = z.infer<typeof alertPreferencesSchema>;
export const defaultAlertPreferences: AlertPreferences = {
	quota: true,
	stale: true,
	refreshFailures: true,
	systemNotifications: true,
};

export function alertPreferencesKey(userId: string) {
	return `usage.alert_preferences.${userId}`;
}

export async function readAlertPreferences(userId: string) {
	const setting = await db.appSetting.findUnique({
		where: { key: alertPreferencesKey(userId) },
	});
	const saved = alertPreferencesSchema.safeParse(setting?.valueJson);
	return saved.success ? saved.data : defaultAlertPreferences;
}
