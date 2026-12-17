import { randomUUID } from "node:crypto";
import { writeActivityLog } from "@/lib/audit/log";
import { db } from "@/lib/db";
import { createBackupArtifact } from "./artifact";

export const scheduleLogKey = "app.backup_schedule_log";
export const maxBackups = 30;
const backupIntervalMs = 24 * 60 * 60 * 1000;
let timer: ReturnType<typeof setInterval> | undefined;

export function startDesktopBackups() {
	if (timer) return;
	let running = false;
	async function tick() {
		if (running) return;
		running = true;
		try {
			await runDesktopBackup();
		} catch {
			console.error(
				"[backup] Could not create the scheduled encrypted backup. Check the local workspace and available disk space.",
			);
		} finally {
			running = false;
		}
	}
	setTimeout(() => void tick(), 2000).unref();
	timer = setInterval(() => void tick(), 60_000).unref();
}

export type ScheduledBackupEntry = {
	id: string;
	createdAt: string;
	label: string;
	sizeBytes: number;
	checksum: string;
	payload: string;
};

export function scheduleEntries(raw: unknown): ScheduledBackupEntry[] {
	if (!Array.isArray(raw)) return [];
	return raw.filter(
		(entry) =>
			typeof entry?.id === "string" && typeof entry?.payload === "string",
	) as ScheduledBackupEntry[];
}

export async function runDesktopBackup(now = Date.now()) {
	return db.$transaction(
		async (transaction) => {
			if (
				!(await transaction.user.findFirst({
					where: { isActive: true },
					select: { id: true },
				}))
			)
				return false;
			const setting = await transaction.appSetting.findUnique({
				where: { key: scheduleLogKey },
			});
			const entries = scheduleEntries(setting?.valueJson);
			if (
				entries.some(
					(entry) => now - Date.parse(entry.createdAt) < backupIntervalMs,
				)
			)
				return false;
			const { backupPayload, exportedAt } =
				await createBackupArtifact(transaction);
			const payload = JSON.stringify(backupPayload);
			const entry: ScheduledBackupEntry = {
				id: randomUUID(),
				createdAt: exportedAt.toISOString(),
				label: `Auto-backup ${exportedAt.toISOString().slice(0, 10)}`,
				sizeBytes: Buffer.byteLength(payload),
				checksum: backupPayload.payloadChecksum,
				payload,
			};
			const valueJson = [entry, ...entries].slice(0, maxBackups);
			await transaction.appSetting.upsert({
				where: { key: scheduleLogKey },
				create: { key: scheduleLogKey, valueJson },
				update: { valueJson },
			});
			await writeActivityLog(
				{
					entityType: "export",
					entityId: entry.id,
					eventType: "export_created",
					message: "Scheduled encrypted desktop backup saved",
					metadata: { exportType: "backup", scheduled: true },
				},
				transaction,
			);
			return true;
		},
		{ timeout: 30_000 },
	);
}
