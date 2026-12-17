import { SESSION_COOKIE_NAME, createSessionToken } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { User } from "@prisma/client";
import { NextRequest } from "next/server";

type AuthenticatedRequestOptions = {
	url: string;
	method: "GET" | "POST" | "PUT" | "DELETE";
	userId: string;
	body?: unknown;
	includeCsrfHeaders?: boolean;
	extraHeaders?: Record<string, string>;
};

export async function resetDatabase() {
	await db.usageSnapshot.deleteMany();
	await db.note.deleteMany();
	await db.account.deleteMany();
	await db.provider.deleteMany();
	await db.activityLog.deleteMany();
	await db.import.deleteMany();
	await db.appSetting.deleteMany();
	await db.user.deleteMany();
}

export async function createTestUser(input?: Partial<User>) {
	return db.user.create({
		data: {
			username: input?.username ?? "tester",
			email: input?.email ?? "tester@local.dev",
			passwordHash: input?.passwordHash ?? "hash",
			role: input?.role ?? "admin",
			locale: input?.locale ?? "pt_BR",
			isActive: input?.isActive ?? true,
			isSystemAdmin: input?.isSystemAdmin ?? false,
		},
	});
}

export function buildAuthenticatedRequest({
	url,
	method,
	userId,
	body,
	includeCsrfHeaders = false,
	extraHeaders,
}: AuthenticatedRequestOptions) {
	const token = createSessionToken(userId);
	const headers = new Headers();
	headers.set("cookie", `${SESSION_COOKIE_NAME}=${token}`);

	if (body !== undefined) {
		headers.set("content-type", "application/json");
	}

	if (includeCsrfHeaders) {
		headers.set("origin", "http://localhost");
		headers.set("host", "localhost");
		headers.set("sec-fetch-site", "same-origin");
	}

	if (extraHeaders) {
		for (const [headerName, headerValue] of Object.entries(extraHeaders)) {
			headers.set(headerName, headerValue);
		}
	}

	return new NextRequest(url, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}
