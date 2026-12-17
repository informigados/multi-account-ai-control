/**
 * POST /api/accounts/import-local
 *
 * Atomically creates an account from a locally detected session and
 * optionally persists the detected token as an encrypted secret blob.
 *
 * This endpoint completes the "Persistir token detectado de forma segura"
 * roadmap item (F.1) — the token never leaves the server unencrypted.
 *
 * Request body:
 *   {
 *     identifier:  string          // detected email / login
 *     displayName: string          // user-friendly name
 *     providerSlug: string         // "gemini-cli" | "codex" | "zed" | "cursor" | "windsurf" | "github-copilot"
 *     planName?:   string          // optional plan label
 *     rawToken?:   string          // full token value to encrypt and store (never echoed back)
 *   }
 *
 * On success: { account: AccountView, secretStored: boolean }
 */
import { presentAccount } from "@/features/accounts/account-presenter";
import { buildSecretBlob } from "@/features/accounts/secret-blob";
import { localProviderSlugs } from "@/features/providers/local-session-connectors";
import { writeActivityLog } from "@/lib/audit/log";
import { requireApiUser } from "@/lib/auth/require-auth";
import { db } from "@/lib/db";
import { enforceCsrfProtection } from "@/lib/security/csrf";
import { latestMeasurement } from "@/lib/usage/measurements";
import { Prisma } from "@prisma/client";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
	identifier: z.string().trim().min(1).max(255),
	displayName: z.string().trim().min(1).max(255),
	providerSlug: z
		.string()
		.min(1)
		.max(64)
		.transform((s) => s.toLowerCase()),
	planName: z.string().max(128).optional(),
	rawToken: z.string().min(1).max(8192).optional(),
});

export async function POST(request: NextRequest) {
	const csrfError = enforceCsrfProtection(request);
	if (csrfError) return csrfError;

	const user = await requireApiUser(request);
	if (!user)
		return NextResponse.json({ message: "Unauthorized." }, { status: 401 });

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return NextResponse.json({ message: "Invalid JSON." }, { status: 400 });
	}

	const parsed = bodySchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json(
			{ message: "Invalid payload.", issues: parsed.error.flatten() },
			{ status: 400 },
		);
	}

	const { identifier, displayName, providerSlug, planName, rawToken } =
		parsed.data;

	const slugs = localProviderSlugs(providerSlug);
	const providers = await db.provider.findMany({
		where: { slug: { in: [...slugs] }, isActive: true },
		select: { id: true, slug: true },
	});
	const provider = slugs
		.map((slug) => providers.find((entry) => entry.slug === slug))
		.find(Boolean);

	if (!provider) {
		return NextResponse.json(
			{
				message: "No active provider matches the detected client.",
				code: "provider_unavailable",
			},
			{ status: 422 },
		);
	}

	const include = {
		provider: {
			select: { id: true, name: true, slug: true, icon: true, color: true },
		},
		usageSnapshots: latestMeasurement,
	} satisfies Prisma.AccountInclude;
	const existing = await db.account.findFirst({
		where: {
			providerId: { in: providers.map((entry) => entry.id) },
			identifier,
		},
		orderBy: { id: "asc" },
		include,
	});
	if (existing) {
		return NextResponse.json({
			account: presentAccount(existing),
			secretStored: Boolean(existing.encryptedSecretBlob),
			created: false,
		});
	}

	const encryptedSecretBlob = rawToken
		? buildSecretBlob({ token: rawToken })
		: null;

	const account = await db.account
		.create({
			data: {
				identifier,
				displayName,
				providerId: provider.id,
				planName: planName ?? null,
				status: "active",
				priority: 3,
				encryptedSecretBlob: encryptedSecretBlob ?? undefined,
			},
			include,
		})
		.catch((error: unknown) => {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === "P2002"
			)
				return null;
			throw error;
		});
	if (!account) {
		const matched = await db.account.findUnique({
			where: { providerId_identifier: { providerId: provider.id, identifier } },
			include,
		});
		if (!matched)
			return NextResponse.json(
				{ message: "Account import conflict." },
				{ status: 409 },
			);
		return NextResponse.json({
			account: presentAccount(matched),
			secretStored: Boolean(matched.encryptedSecretBlob),
			created: false,
		});
	}

	await writeActivityLog({
		actorUserId: user.id,
		entityType: "account",
		entityId: account.id,
		eventType: "account_created",
		message: `Account imported from local ${providerSlug} session: ${displayName}`,
		metadata: {
			providerSlug,
			secretStored: Boolean(encryptedSecretBlob),
			source: "local_import",
		},
	});

	return NextResponse.json(
		{
			account: presentAccount(account),
			secretStored: Boolean(encryptedSecretBlob),
			created: true,
		},
		{ status: 201 },
	);
}
