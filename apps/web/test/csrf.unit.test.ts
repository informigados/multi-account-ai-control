import { enforceCsrfProtection } from "@/lib/security/csrf";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

describe("enforceCsrfProtection", () => {
	it("allows safe methods without origin", () => {
		const request = new NextRequest("http://localhost/api/health", {
			method: "GET",
		});

		const result = enforceCsrfProtection(request);
		expect(result).toBeNull();
	});

	it("blocks cross-site requests", async () => {
		const request = new NextRequest("http://localhost/api/accounts", {
			method: "POST",
			headers: {
				origin: "https://evil.example",
				host: "localhost",
				"sec-fetch-site": "cross-site",
			},
			body: JSON.stringify({}),
		});

		const result = enforceCsrfProtection(request);
		expect(result).not.toBeNull();
		expect(result?.status).toBe(403);
		expect(await result?.json()).toEqual({
			message: "CSRF protection blocked cross-site request.",
		});
	});

	it("accepts same-origin mutating request", () => {
		const request = new NextRequest("http://localhost/api/accounts", {
			method: "POST",
			headers: {
				origin: "http://localhost",
				host: "localhost",
				"sec-fetch-site": "same-origin",
			},
			body: JSON.stringify({}),
		});

		const result = enforceCsrfProtection(request);
		expect(result).toBeNull();
	});

	it("allows desktop webview requests without origin", () => {
		const request = new NextRequest("http://localhost/api/accounts", {
			method: "POST",
			headers: {
				host: "localhost",
				"user-agent": "Mozilla/5.0 (Windows NT 10.0) Tauri/2.0",
			},
			body: JSON.stringify({}),
		});

		const result = enforceCsrfProtection(request);
		expect(result).toBeNull();
	});
});
