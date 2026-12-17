import { GET as getAccountLogs } from "@/app/api/accounts/[id]/logs/route";
import {
	GET as getAccountNotes,
	POST as createAccountNote,
} from "@/app/api/accounts/[id]/notes/route";
import { GET as getLogs } from "@/app/api/logs/route";
import { DELETE as deleteNote, PUT as updateNote } from "@/app/api/notes/[id]/route";
import { db } from "@/lib/db";
import {
	buildAuthenticatedRequest,
	createTestUser,
	resetDatabase,
} from "./helpers/test-helpers";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

describe("API integration: notes and logs", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await db.$disconnect();
	});

	it("creates, updates and deletes notes while preserving audit trail", async () => {
		const user = await createTestUser();
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
				isActive: true,
			},
		});
		const account = await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Primary Account",
				identifier: "acct-primary",
				status: "active",
				priority: 5,
			},
		});

		const createRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/notes`,
			method: "POST",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				noteType: "operational",
				content: "Monitoring rotation configured.",
			},
		});

		const createResponse = await createAccountNote(createRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(createResponse.status).toBe(201);
		const createJson = (await createResponse.json()) as {
			note: { id: string; noteType: string; content: string };
		};
		expect(createJson.note.noteType).toBe("operational");
		expect(createJson.note.content).toContain("Monitoring rotation");

		const updateRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/notes/${createJson.note.id}`,
			method: "PUT",
			userId: user.id,
			includeCsrfHeaders: true,
			body: {
				noteType: "warning",
				content: "Usage threshold reached at 85%.",
			},
		});
		const updateResponse = await updateNote(updateRequest, {
			params: Promise.resolve({ id: createJson.note.id }),
		});
		expect(updateResponse.status).toBe(200);

		const notesListRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/notes?limit=2`,
			method: "GET",
			userId: user.id,
		});
		const notesListResponse = await getAccountNotes(notesListRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(notesListResponse.status).toBe(200);
		const notesListJson = (await notesListResponse.json()) as {
			notes: Array<{ id: string; noteType: string }>;
			page?: { nextCursor: string | null };
		};
		expect(notesListJson.notes).toHaveLength(1);
		expect(notesListJson.notes[0]?.noteType).toBe("warning");
		expect(notesListJson.page?.nextCursor ?? null).toBeNull();

		const deleteRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/notes/${createJson.note.id}`,
			method: "DELETE",
			userId: user.id,
			includeCsrfHeaders: true,
		});
		const deleteResponse = await deleteNote(deleteRequest, {
			params: Promise.resolve({ id: createJson.note.id }),
		});
		expect(deleteResponse.status).toBe(200);

		const remainingNotes = await db.note.count({
			where: { accountId: account.id },
		});
		expect(remainingNotes).toBe(0);

		const accountLogsRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/logs?limit=50`,
			method: "GET",
			userId: user.id,
		});
		const accountLogsResponse = await getAccountLogs(accountLogsRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(accountLogsResponse.status).toBe(200);
		const accountLogsJson = (await accountLogsResponse.json()) as {
			logs: Array<{ eventType: string }>;
		};
		const accountEventTypes = accountLogsJson.logs.map((log) => log.eventType);
		expect(accountEventTypes).toContain("note_created");
		expect(accountEventTypes).toContain("note_updated");
		expect(accountEventTypes).toContain("note_deleted");

		const accountFutureFrom = new Date(
			Date.now() + 24 * 60 * 60 * 1000,
		).toISOString();
		const accountFutureLogsRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/logs?limit=10&dateFrom=${encodeURIComponent(accountFutureFrom)}`,
			method: "GET",
			userId: user.id,
		});
		const accountFutureLogsResponse = await getAccountLogs(
			accountFutureLogsRequest,
			{
				params: Promise.resolve({ id: account.id }),
			},
		);
		expect(accountFutureLogsResponse.status).toBe(200);
		const accountFutureLogsJson = (await accountFutureLogsResponse.json()) as {
			logs: Array<{ eventType: string }>;
		};
		expect(accountFutureLogsJson.logs).toHaveLength(0);

		const globalLogsRequest = buildAuthenticatedRequest({
			url: "http://localhost/api/logs?eventType=note_deleted&limit=10",
			method: "GET",
			userId: user.id,
		});
		const globalLogsResponse = await getLogs(globalLogsRequest);
		expect(globalLogsResponse.status).toBe(200);
		const globalLogsJson = (await globalLogsResponse.json()) as {
			logs: Array<{ eventType: string }>;
			page?: { nextCursor: string | null };
		};
		expect(globalLogsJson.logs.length).toBeGreaterThanOrEqual(1);
		expect(globalLogsJson.logs[0]?.eventType).toBe("note_deleted");
		expect(globalLogsJson.page).toBeDefined();

		const futureFrom = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
		const futureLogsRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/logs?limit=10&dateFrom=${encodeURIComponent(futureFrom)}`,
			method: "GET",
			userId: user.id,
		});
		const futureLogsResponse = await getLogs(futureLogsRequest);
		expect(futureLogsResponse.status).toBe(200);
		const futureLogsJson = (await futureLogsResponse.json()) as {
			logs: Array<{ eventType: string }>;
		};
		expect(futureLogsJson.logs).toHaveLength(0);
	});

	it("supports notes cursor pagination", async () => {
		const user = await createTestUser();
		const provider = await db.provider.create({
			data: {
				name: "OpenAI",
				slug: "openai",
				connectorType: "manual",
				isActive: true,
			},
		});
		const account = await db.account.create({
			data: {
				providerId: provider.id,
				displayName: "Paginated Account",
				identifier: "acct-pagination",
				status: "active",
				priority: 5,
			},
		});

		await db.note.createMany({
			data: [
				{
					accountId: account.id,
					noteType: "general",
					content: "Note 1",
					createdBy: user.id,
				},
				{
					accountId: account.id,
					noteType: "warning",
					content: "Note 2",
					createdBy: user.id,
				},
				{
					accountId: account.id,
					noteType: "operational",
					content: "Note 3",
					createdBy: user.id,
				},
			],
		});

		const firstPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/notes?limit=2`,
			method: "GET",
			userId: user.id,
		});
		const firstPageResponse = await getAccountNotes(firstPageRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(firstPageResponse.status).toBe(200);
		const firstPageJson = (await firstPageResponse.json()) as {
			notes: Array<{ id: string }>;
			page: { nextCursor: string | null };
		};
		expect(firstPageJson.notes).toHaveLength(2);
		expect(firstPageJson.page.nextCursor).not.toBeNull();

		const secondPageRequest = buildAuthenticatedRequest({
			url: `http://localhost/api/accounts/${account.id}/notes?limit=2&cursor=${firstPageJson.page.nextCursor}`,
			method: "GET",
			userId: user.id,
		});
		const secondPageResponse = await getAccountNotes(secondPageRequest, {
			params: Promise.resolve({ id: account.id }),
		});
		expect(secondPageResponse.status).toBe(200);
		const secondPageJson = (await secondPageResponse.json()) as {
			notes: Array<{ id: string }>;
		};
		expect(secondPageJson.notes.length).toBeGreaterThanOrEqual(1);
	});
});
