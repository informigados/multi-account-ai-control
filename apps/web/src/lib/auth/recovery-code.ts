import { createHash, randomBytes } from "node:crypto";

export function hashRecoveryCode(code: string) {
	return createHash("sha256")
		.update(code.replaceAll("-", "").toLowerCase())
		.digest("hex");
}

export function createRecoveryCode() {
	const secret = randomBytes(16).toString("hex");
	const code = secret.match(/.{4}/g)?.join("-") ?? secret;
	return { code, hash: hashRecoveryCode(code) };
}

export function accountIdentifierFilter(identifier: string) {
	return identifier.includes("@")
		? { OR: [{ email: identifier.toLowerCase() }, { email: identifier }] }
		: { username: identifier };
}
