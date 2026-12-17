/**
 * POST /api/export/backup/schedule
 *
 * Persists a backup snapshot into the AppSetting "app.backup_schedule_log"
 * (JSON array with retention, max N entries).
 *
 * GET /api/export/backup/schedule
 * Returns the list of scheduled backup entries (metadata only, no payload).
 *
 * DELETE /api/export/backup/schedule?id=<entryId>
 * Removes a specific backup entry by id.
 */
import { requireApiUser } from "@/lib/auth/require-auth";
import {
	type ScheduledBackupEntry,
	maxBackups,
	scheduleEntries,
	scheduleLogKey,
} from "@/lib/backup/scheduled";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { type NextRequest, NextResponse } from "next/server";

/** GET: list metadata (no payload exposed) — or download one entry */
export async function GET(request: NextRequest) {
	const user = await requireApiUser(request);
	if (!user)
		return NextResponse.json({ message: "Unauthorized." }, { status: 401 });

	const url = new URL(request.url);
	const downloadId = url.searchParams.get("id");
	const isDownload = url.searchParams.get("download") === "1";

	const setting = await db.appSetting.findUnique({
		where: { key: scheduleLogKey },
	});
	const entries = scheduleEntries(setting?.valueJson);

	// Download mode: return a specific entry's full payload
	if (isDownload && downloadId) {
		const entry = entries.find((e) => e.id === downloadId);
		if (!entry)
			return NextResponse.json(
				{ message: "Entry not found." },
				{ status: 404 },
			);
		return NextResponse.json({ payload: entry.payload }, { status: 200 });
	}

	// List mode: return metadata only
	const meta = entries.map(({ payload: _, ...rest }) => rest);

	return NextResponse.json({ entries: meta }, { status: 200 });
}

/** POST: save a new backup snapshot */
export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (!user)
		return NextResponse.json({ message: "Unauthorized." }, { status: 401 });

	const body = (await request.json().catch(() => null)) as {
		payload: string;
		label?: string;
		checksum?: string;
	} | null;

	if (!body?.payload || typeof body.payload !== "string") {
		return NextResponse.json(
			{ message: "payload (string) is required." },
			{ status: 400 },
		);
	}

	const newEntry: ScheduledBackupEntry = {
		id: crypto.randomUUID(),
		createdAt: new Date().toISOString(),
		label: body.label ?? `backup-${new Date().toISOString().slice(0, 10)}`,
		sizeBytes: Buffer.byteLength(body.payload, "utf8"),
		checksum: body.checksum ?? "",
		payload: body.payload,
	};

	await db.$transaction(async (transaction) => {
		const setting = await transaction.appSetting.findUnique({
			where: { key: scheduleLogKey },
		});
		const valueJson = [newEntry, ...scheduleEntries(setting?.valueJson)].slice(
			0,
			maxBackups,
		);
		await transaction.appSetting.upsert({
			where: { key: scheduleLogKey },
			create: { key: scheduleLogKey, valueJson },
			update: { valueJson },
		});
	});

	const { payload: _, ...meta } = newEntry;
	return NextResponse.json({ entry: meta }, { status: 201 });
}

/** DELETE ?id=<entryId>: remove one scheduled backup */
export async function DELETE(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;
	const user = await requireApiUser(request);
	if (!user)
		return NextResponse.json({ message: "Unauthorized." }, { status: 401 });

	const id = new URL(request.url).searchParams.get("id");
	if (!id)
		return NextResponse.json(
			{ message: "id query param required." },
			{ status: 400 },
		);

	const removed = await db.$transaction(async (transaction) => {
		const setting = await transaction.appSetting.findUnique({
			where: { key: scheduleLogKey },
		});
		const entries = scheduleEntries(setting?.valueJson);
		const filtered = entries.filter((entry) => entry.id !== id);
		if (filtered.length === entries.length) return false;
		await transaction.appSetting.update({
			where: { key: scheduleLogKey },
			data: { valueJson: filtered },
		});
		return true;
	});
	if (!removed) {
		return NextResponse.json({ message: "Entry not found." }, { status: 404 });
	}

	return NextResponse.json({ ok: true }, { status: 200 });
}
