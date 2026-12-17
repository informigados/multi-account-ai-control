import { APP_VERSION } from "@/lib/app-version";
import { requireApiUser } from "@/lib/auth/require-auth";
import { type NextRequest, NextResponse } from "next/server";

function versionParts(value: string) {
	return /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value)?.slice(1).map(Number);
}

export async function GET(request: NextRequest) {
	if (!(await requireApiUser(request)))
		return new NextResponse(null, { status: 401 });
	try {
		const response = await fetch(
			"https://api.github.com/repos/informigados/multi-account-ai-control/releases/latest",
			{
				next: { revalidate: 300 },
				signal: AbortSignal.timeout(8000),
				headers: { Accept: "application/vnd.github+json" },
			},
		);
		if (!response.ok) return new NextResponse(null, { status: 503 });
		const release = (await response.json()) as {
			tag_name?: string;
			draft?: boolean;
			prerelease?: boolean;
		};
		const latest = versionParts(release.tag_name ?? "");
		const current = versionParts(APP_VERSION);
		if (!latest || !current || release.draft || release.prerelease)
			return new NextResponse(null, { status: 503 });
		const difference =
			latest
				.map((part, index) => part - current[index])
				.find((part) => part !== 0) ?? 0;
		return NextResponse.json(
			{ latest: latest.join("."), updateAvailable: difference > 0 },
			{ headers: { "Cache-Control": "no-store" } },
		);
	} catch {
		return new NextResponse(null, { status: 503 });
	}
}
