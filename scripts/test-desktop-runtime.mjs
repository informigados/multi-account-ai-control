import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rm, symlink } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { backup, DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const runtime = fileURLToPath(new URL("../desktop/tauri/src-tauri/bundle-runtime/", import.meta.url));
const data = await mkdtemp(path.join(os.tmpdir(), "maac-desktop-test-"));
const password = randomBytes(20).toString("base64url");
const credentials = { identifier: "admin", password };
let child;
let endpoint;

async function closeRuntime() {
	if (!child || child.exitCode !== null || child.signalCode !== null) return;
	const exited = once(child, "exit");
	child.kill();
	await exited;
}

async function startRuntime(dataRoot = data, bundledRoot = runtime) {
	const reservation = net.createServer();
	reservation.listen(0, "127.0.0.1");
	await once(reservation, "listening");
	const { port } = reservation.address();
	await new Promise((resolve, reject) => {
		reservation.close((error) => error ? reject(error) : resolve());
	});
	endpoint = `http://127.0.0.1:${port}`;
	child = spawn(path.join(runtime, "node.exe"), ["start-runtime.cjs"], {
		cwd: bundledRoot,
		env: { ...process.env, MAAC_DATA_DIR: dataRoot, PORT: String(port), SMTP_HOST: "" },
		stdio: ["ignore", "pipe", "inherit"],
	});
	const output = createInterface({ input: child.stdout });
	const [line] = await Promise.race([
		once(output, "line"),
		once(child, "exit").then(([code]) => { throw new Error(`Runtime exited with code ${code}.`); }),
	]);
	const [, token, mode, readyId] = /^MAAC_START ([a-f0-9]{64}) (setup|login) ([a-f0-9]{32})$/.exec(line) ?? [];
	assert.ok(token);
	const headers = { "x-maac-launch-token": token };
	for (let attempt = 0; attempt < 60; attempt++) {
		const ready = await fetch(endpoint + "/api/auth/desktop-init?ready=1", {
			signal: AbortSignal.timeout(1000),
		}).catch(() => null);
		if (ready?.status === 204 && ready.headers.get("x-maac-ready") === readyId) {
			return { headers, mode };
		}
		if (child.exitCode !== null) throw new Error(`Runtime exited with code ${child.exitCode}.`);
		await delay(500);
	}
	throw new Error("Desktop runtime was not ready.");
}

function post(route, body, headers = {}, method = "POST") {
	return fetch(endpoint + route, {
		method,
		headers: { "content-type": "application/json", origin: endpoint, ...headers },
		body: JSON.stringify(body),
		redirect: "manual",
	});
}

try {
	const files = await readdir(runtime, { recursive: true });
	assert.equal(files.some((file) =>
		/^\.env(?:\.|$)|\.(?:db|sqlite3?)(?:-(?:wal|shm|journal))?$|\.enc$|^secrets\.json$/i
			.test(path.basename(file)),
	), false, "The installer must exclude development data and secrets.");
	const initial = await startRuntime();
	assert.equal(initial.mode, "setup");
	const loginPage = await fetch(endpoint + "/login");
	assert.equal(loginPage.status, 200);
	assert.match(await loginPage.text(), /Cadastrar administrador/);
	assert.equal((await fetch(endpoint + "/desktop-setup")).status, 200);
	assert.equal((await fetch(endpoint + "/brand/logo-dark.svg")).status, 200);
	assert.equal((await fetch(endpoint + "/favicon.svg")).status, 200);
	assert.equal((await fetch(endpoint + "/api/health")).status, 200);
	const admin = { email: "desktop@example.test", password, locale: "pt_BR" };
	assert.equal((await post("/api/auth/desktop-init", admin)).status, 403);
	const created = await post("/api/auth/desktop-init", admin, initial.headers);
	assert.equal(created.status, 201);
	const { recoveryCode } = await created.json();
	assert.match(recoveryCode, /^(?:[a-f0-9]{4}-){7}[a-f0-9]{4}$/);
	assert.equal((await post("/api/auth/desktop-init", admin, initial.headers)).status, 409);

	const loggedIn = await post("/api/auth/login", credentials);
	assert.equal(loggedIn.status, 200);
	const cookie = loggedIn.headers.get("set-cookie")?.split(";")[0];
	assert.ok(cookie);
	const catalog = await fetch(endpoint + "/api/providers?limit=100", { headers: { cookie } });
	assert.equal(catalog.status, 200);
	const { providers } = await catalog.json();
	assert.ok(providers.length >= 30);
	assert.ok(providers.every((provider) => provider.isActive && /^#[a-f0-9]{6}$/i.test(provider.color)));
	for (const icon of new Set(providers.map((provider) => provider.icon))) {
		const asset = await fetch(endpoint + icon);
		assert.equal(asset.status, 200, icon);
		assert.ok((await asset.arrayBuffer()).byteLength > 0, icon);
	}
	for (const page of ["/", "/providers", "/accounts", "/data", "/audit", "/settings", "/about", "/help"]) {
		const response = await fetch(endpoint + page, { headers: { cookie }, redirect: "manual" });
		assert.equal(response.status, 200, page);
		assert.ok((await response.text()).includes("<main"), page);
	}

	const member = { username: "operator", email: "member@example.test", password };
	assert.equal((await post("/api/auth/register", member)).status, 403);
	assert.equal((await post("/api/settings/account-access", { registration: true, emailRecovery: false }, { cookie }, "PUT")).status, 204);
	const memberResponse = await post("/api/auth/register", { ...member, role: "admin" });
	assert.equal(memberResponse.status, 201);
	assert.match((await memberResponse.json()).recoveryCode, /^(?:[a-f0-9]{4}-){7}[a-f0-9]{4}$/);
	const memberLogin = await post("/api/auth/login", { identifier: member.email, password });
	assert.equal((await memberLogin.json()).user.role, "operator");
	assert.equal((await post("/api/auth/password-reset/request", { identifier: member.username })).status, 503);

	const newPassword = randomBytes(20).toString("base64url");
	const reset = await post("/api/auth/password-reset/confirm", { identifier: "admin", recoveryCode, password: newPassword });
	assert.equal(reset.status, 200);
	assert.notEqual((await reset.json()).recoveryCode, recoveryCode);
	assert.equal((await post("/api/auth/password-reset/confirm", { identifier: "admin", recoveryCode, password })).status, 400);
	assert.equal((await fetch(endpoint + "/api/auth/me", { headers: { cookie } })).status, 401);

	const expired = await fetch(endpoint + "/login", { headers: { cookie: "maac_session=expired" }, redirect: "manual" });
	assert.equal(expired.status, 200);
	const keys = await readFile(path.join(data, "secrets.json"), "utf8");
	await closeRuntime();

	const restarted = await startRuntime();
	assert.equal(restarted.mode, "login");
	assert.equal(await readFile(path.join(data, "secrets.json"), "utf8"), keys);
	assert.equal((await post("/api/auth/login", { identifier: admin.email, password: newPassword })).status, 200);
	const setup = await fetch(endpoint + "/desktop-setup", { redirect: "manual" });
	// Next can send a client-side redirect after it has started streaming.
	if (setup.status === 307) {
		assert.match(setup.headers.get("location") ?? "", /\/login$/);
	} else {
		assert.equal(setup.status, 200);
		assert.match(await setup.text(), /NEXT_REDIRECT[^<]{0,100}\/login/);
	}
	await closeRuntime();

	const legacyRoot = path.join(data, "legacy-resources");
	const orphanRoot = path.join(data, "orphaned-profile");
	await mkdir(path.join(legacyRoot, "prisma"), { recursive: true });
	await mkdir(path.join(orphanRoot, "prisma"), { recursive: true });
	await copyFile(path.join(runtime, "start-runtime.cjs"), path.join(legacyRoot, "start-runtime.cjs"));
	await cp(path.join(runtime, "migrations"), path.join(legacyRoot, "migrations"), { recursive: true });
	await symlink(path.join(runtime, "apps"), path.join(legacyRoot, "apps"), "junction");
	const activeDatabase = path.join(orphanRoot, "prisma", "local.db");
	const legacyDatabase = path.join(legacyRoot, "prisma", "local.db");
	const source = new DatabaseSync(path.join(data, "prisma", "local.db"), { readOnly: true });
	try {
		await backup(source, legacyDatabase);
	} finally {
		source.close();
	}
	const before = await readFile(legacyDatabase);
	assert.equal((await startRuntime(path.join(data, "fresh-profile"), legacyRoot)).mode, "setup");
	await closeRuntime();

	await copyFile(legacyDatabase, activeDatabase);
	assert.equal((await startRuntime(orphanRoot, legacyRoot)).mode, "setup");
	await closeRuntime();
	assert.deepEqual(await readFile(activeDatabase), before);
	assert.deepEqual(await readFile(legacyDatabase), before);

	const upgradeRoot = path.join(data, "upgrade-from-1.4.0");
	const upgradeDatabase = path.join(upgradeRoot, "prisma", "local.db");
	await mkdir(path.dirname(upgradeDatabase), { recursive: true });
	await copyFile(legacyDatabase, upgradeDatabase);
	await copyFile(path.join(data, "secrets.json"), path.join(upgradeRoot, "secrets.json"));
	const previousVersion = new DatabaseSync(upgradeDatabase);
	try {
		previousVersion.exec(`
			BEGIN;
			DROP INDEX "UsageSnapshot_accountId_measurementTimeKnown_measuredAt_idx";
			ALTER TABLE "UsageSnapshot" DROP COLUMN "measurementTimeKnown";
			DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261217010000_usage_measurement_time';
			DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261217020000_provider_catalog';
			DELETE FROM "Provider" WHERE "slug" <> 'zed';
			UPDATE "Provider" SET "name" = 'Custom Zed', "color" = '#ABCD12', "isActive" = false WHERE "slug" = 'zed';
			DELETE FROM "AppSetting" WHERE "key" = 'app.backup_schedule_log';
			INSERT INTO "Provider" ("id", "name", "slug", "connectorType", "updatedAt") VALUES ('legacy-provider', 'Legacy', 'legacy', 'manual', CURRENT_TIMESTAMP);
			INSERT INTO "Account" ("id", "providerId", "displayName", "identifier", "updatedAt") VALUES ('legacy-account', 'legacy-provider', 'Legacy account', 'legacy-account', CURRENT_TIMESTAMP);
			INSERT INTO "UsageSnapshot" ("id", "accountId", "sourceType", "usedPercent") VALUES ('legacy-reading', 'legacy-account', 'manual', 0);
			COMMIT;
		`);
	} finally {
		previousVersion.close();
	}
	assert.equal((await startRuntime(upgradeRoot)).mode, "login");
	const migrated = new DatabaseSync(upgradeDatabase, { readOnly: true });
	try {
		const reading = migrated.prepare('SELECT measurementTimeKnown, usedPercent FROM "UsageSnapshot" WHERE id = ?').get("legacy-reading");
		assert.equal(reading.measurementTimeKnown, 1);
		assert.equal(reading.usedPercent, 0);
		const zed = migrated.prepare('SELECT name, color, isActive FROM "Provider" WHERE slug = ?').get("zed");
		assert.equal(zed.name, "Custom Zed");
		assert.equal(zed.color, "#ABCD12");
		assert.equal(zed.isActive, 0);
		assert.ok(migrated.prepare('SELECT id FROM "Provider" WHERE slug = ?').get("deepseek"));
	} finally {
		migrated.close();
	}
	const upgradeLogin = await post("/api/auth/login", { identifier: admin.email, password: newPassword });
	assert.equal(upgradeLogin.status, 200);
	const upgradedCookie = upgradeLogin.headers.get("set-cookie")?.split(";")[0];
	assert.ok(upgradedCookie);
	let scheduled;
	for (let attempt = 0; attempt < 30; attempt++) {
		const jobs = await fetch(endpoint + "/api/export/backup/schedule", { headers: { cookie: upgradedCookie } });
		const data = await jobs.json();
		if (data.entries?.[0]?.checksum) {
			scheduled = data.entries[0];
			break;
		}
		await delay(500);
	}
	assert.ok(scheduled, "An upgraded workspace must produce an encrypted backup without visiting the Dashboard");
	await closeRuntime();
	console.log("Packaged runtime passed first launch, authentication, restart, upgrade from 1.4.0, and background backup.");
} finally {
	await closeRuntime();
	await rm(data, { recursive: true, force: true });
}
