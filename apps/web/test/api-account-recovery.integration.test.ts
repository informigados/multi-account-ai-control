import { POST as confirm } from "@/app/api/auth/password-reset/confirm/route";
import { POST as requestReset } from "@/app/api/auth/password-reset/request/route";
import { GET as readSettings, PUT as saveSettings } from "@/app/api/settings/account-access/route";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/notifications/email";
import { resetRateLimitStoreForTests } from "@/lib/security/rate-limit";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { buildAuthenticatedRequest, createTestUser, resetDatabase } from "./helpers/test-helpers";

vi.mock("@/lib/notifications/email", () => ({ sendEmail: vi.fn() }));

beforeEach(async () => {
	await resetDatabase();
	resetRateLimitStoreForTests();
	vi.clearAllMocks();
});

afterAll(() => db.$disconnect());

function post(path: string, body: unknown) {
	return new NextRequest(`http://localhost${path}`, {
		method: "POST",
		headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

it("sends a one-time link to the saved email when recovery is requested by username", async () => {
	const admin = await createTestUser();
	const smtp = {
		host: "smtp.example.test",
		port: 587,
		user: "sender",
		password: "fixture-smtp-password",
		from: "sender@example.test",
	};
	const url = "http://localhost/api/settings/account-access";
	const put = buildAuthenticatedRequest({
		url,
		method: "PUT",
		userId: admin.id,
		includeCsrfHeaders: true,
		body: { registration: false, emailRecovery: true, smtp },
	});
	expect((await saveSettings(put)).status).toBe(204);
	const settings = await readSettings(buildAuthenticatedRequest({ url, method: "GET", userId: admin.id }));
	expect(await settings.text()).not.toContain(smtp.password);
	const stored = await db.appSetting.findUnique({ where: { key: "security.account_access" } });
	expect(JSON.stringify(stored?.valueJson)).not.toContain(smtp.password);

	const request = await requestReset(post("/api/auth/password-reset/request", { identifier: admin.username }));
	expect(request.status).toBe(200);
	expect(sendEmail).toHaveBeenCalledWith(smtp, expect.objectContaining({ to: admin.email }));
	const delivery = vi.mocked(sendEmail).mock.calls[0]?.[1];
	const link = delivery?.text.match(/https?:\/\/\S+/)?.[0];
	expect(link).toBeDefined();
	const token = new URL(link ?? "").searchParams.get("token");

	const reset = { token, password: "fixture-new-password" };
	const result = await confirm(post("/api/auth/password-reset/confirm", reset));
	expect(result.status).toBe(200);
	expect((await result.json()).recoveryCode).toMatch(/^(?:[a-f0-9]{4}-){7}[a-f0-9]{4}$/);
	expect((await confirm(post("/api/auth/password-reset/confirm", reset))).status).toBe(400);
});
