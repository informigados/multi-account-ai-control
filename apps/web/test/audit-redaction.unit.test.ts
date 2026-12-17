import { sanitizeAuditMetadata } from "@/lib/security/audit-redaction";
import { describe, expect, it } from "vitest";

describe("audit redaction", () => {
	it("redacts sensitive keys recursively", () => {
		const sanitized = sanitizeAuditMetadata({
			token: "abc123",
			nested: {
				apiKey: "secret-key",
				normal: "safe",
			},
			arr: [
				{
					password: "my-password",
					label: "ok",
				},
			],
		});

		const value = sanitized as {
			token: string;
			nested: { apiKey: string; normal: string };
			arr: Array<{ password: string; label: string }>;
		};

		expect(value.token).toBe("[REDACTED]");
		expect(value.nested.apiKey).toBe("[REDACTED]");
		expect(value.nested.normal).toBe("safe");
		expect(value.arr[0]?.password).toBe("[REDACTED]");
		expect(value.arr[0]?.label).toBe("ok");
	});
});
