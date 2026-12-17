export async function register() {
	if (process.env.NEXT_RUNTIME === "nodejs") {
		if (!process.env.MAAC_DESKTOP_READY_ID) return;
		const { startDesktopBackups } = await import("@/lib/backup/scheduled");
		startDesktopBackups();
	}
}
