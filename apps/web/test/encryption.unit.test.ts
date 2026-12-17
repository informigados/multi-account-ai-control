import { decryptSecret, encryptSecret, maskSecret } from "@/lib/security/encryption";
import { describe, expect, it } from "vitest";

describe("encryption", () => {
	it("encrypts and decrypts round-trip payload", () => {
		const plain = JSON.stringify({ apiKey: "sk-test-123", note: "sensitive" });
		const encrypted = encryptSecret(plain);
		const decrypted = decryptSecret(encrypted);

		expect(encrypted).not.toBe(plain);
		expect(decrypted).toBe(plain);
	});

	it("masks secret strings", () => {
		expect(maskSecret("abcdef", 2)).toBe("****ef");
		expect(maskSecret("ab", 4)).toBe("**");
	});
});
