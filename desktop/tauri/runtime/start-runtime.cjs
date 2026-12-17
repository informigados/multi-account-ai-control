const { randomBytes, randomUUID, createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync, backup } = require("node:sqlite");

const appDataRoot = process.env.MAAC_DATA_DIR;
if (!appDataRoot || !path.isAbsolute(appDataRoot)) {
	throw new Error("Set MAAC_DATA_DIR to an absolute path.");
}
const previousDatabase = path.join(__dirname, "prisma", "local.db");
const previousSecrets = path.join(__dirname, "secrets.json");
let legacyKeys;
if (fs.existsSync(previousSecrets)) {
	try {
		legacyKeys = readSecrets(previousSecrets);
	} catch {
		console.error("[desktop] Leaving invalid legacy keys in the installation folder.");
	}
}
let identicalLegacyCopy = false;

function workspaceFingerprint(file) {
	const database = new DatabaseSync(file, { readOnly: true });
	const hash = createHash("sha256");
	try {
		const tables = database.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
		for (const table of tables) {
			hash.update(JSON.stringify(table));
			const name = table.name.replaceAll('"', '""');
			for (const row of database.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).iterate()) {
				hash.update(JSON.stringify(row));
			}
		}
		return hash.digest("hex");
	} finally {
		database.close();
	}
}

function resolveDataRoot() {
	const isolated = path.join(appDataRoot, "workspace");
	if (fs.existsSync(path.join(isolated, "secrets.json"))) return isolated;

	const current = path.join(appDataRoot, "prisma", "local.db");
	// Earlier versions could copy stale install resources into the user's data folder.
	// Recognize an unchanged copy and start in a separate location to preserve both files.
	if (
		fs.existsSync(current) && fs.existsSync(previousDatabase) &&
		!fs.existsSync(path.join(appDataRoot, "secrets.json"))
	) {
		try {
			identicalLegacyCopy = workspaceFingerprint(current) === workspaceFingerprint(previousDatabase);
			if (identicalLegacyCopy && !legacyKeys) return isolated;
		} catch (error) {
			console.error("[desktop] Could not compare the previous workspace:", error.message);
		}
	}
	return appDataRoot;
}

const dataRoot = resolveDataRoot();
const databasePath = path.join(dataRoot, "prisma", "local.db");
const secretsPath = path.join(dataRoot, "secrets.json");

async function restoreLegacyData() {
	if (dataRoot !== appDataRoot || !fs.existsSync(previousDatabase) || !legacyKeys) return;
	if (fs.existsSync(databasePath)) {
		if (identicalLegacyCopy && !fs.existsSync(secretsPath)) {
			fs.copyFileSync(previousSecrets, secretsPath, fs.constants.COPYFILE_EXCL);
		}
		return;
	}

	if (fs.existsSync(secretsPath)) {
		if (readSecrets(secretsPath).APP_MASTER_KEY !== legacyKeys.APP_MASTER_KEY) return;
	} else {
		fs.copyFileSync(previousSecrets, secretsPath, fs.constants.COPYFILE_EXCL);
	}
	const previous = new DatabaseSync(previousDatabase, { readOnly: true });
	const staging = path.join(path.dirname(databasePath), `migration-${randomUUID()}.db`);
	try {
		await backup(previous, staging);
		fs.linkSync(staging, databasePath);
	} finally {
		previous.close();
		fs.rmSync(staging, { force: true });
	}
}

function readSecrets(file) {
	const secrets = JSON.parse(fs.readFileSync(file, "utf8"));
	if (typeof secrets?.APP_MASTER_KEY !== "string" || typeof secrets.SESSION_SECRET !== "string" ||
		!(/^[a-f0-9]{64}$/i.test(secrets.APP_MASTER_KEY.trim()) || Buffer.from(secrets.APP_MASTER_KEY, "base64").length === 32) ||
		secrets.SESSION_SECRET.trim().length < 32) {
		throw new Error("Invalid desktop encryption keys.");
	}
	return secrets;
}

function configureSecrets(hasUsers) {
	if (!fs.existsSync(secretsPath)) {
		if (hasUsers) throw new Error("The encryption keys for this database are missing.");
		const staging = path.join(dataRoot, `secrets-${randomUUID()}.tmp`);
		try {
			fs.writeFileSync(staging, JSON.stringify({
				APP_MASTER_KEY: randomBytes(32).toString("hex"),
				SESSION_SECRET: randomBytes(48).toString("hex"),
			}), { mode: 0o600, flag: "wx" });
			fs.linkSync(staging, secretsPath);
		} finally {
			fs.rmSync(staging, { force: true });
		}
	}

	const secrets = readSecrets(secretsPath);
	process.env.APP_MASTER_KEY = secrets.APP_MASTER_KEY;
	process.env.SESSION_SECRET = secrets.SESSION_SECRET;
}

function initializeDatabase() {
	const database = new DatabaseSync(databasePath);
	const migrationsRoot = path.join(__dirname, "migrations");
	try {
		database.exec("PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE");
		const tables = new Set(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => name));
		const userColumns = tables.has("User") ?
			new Set(database.prepare("PRAGMA table_info(User)").all().map(({ name }) => name)) : new Set();
		const legacy = tables.has("User") && !tables.has("_prisma_migrations");
		const baseline = new Set();
		if (legacy) {
			const initialTables = ["User", "Provider", "Account", "UsageSnapshot", "Note", "ActivityLog", "Import", "AppSetting"];
			if (!initialTables.every((table) => tables.has(table)) || userColumns.has("locale") !== userColumns.has("isSystemAdmin")) {
				throw new Error("The existing desktop database schema is incomplete.");
			}
			baseline.add("20260411113000_init");
			if (userColumns.has("locale")) baseline.add("20260412093000_user_locale_system_admin");
			if (tables.has("PasswordResetToken")) baseline.add("20260412203000_password_reset_tokens");
		}
		database.exec(`
			CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
				"id" TEXT PRIMARY KEY NOT NULL, "checksum" TEXT NOT NULL,
				"finished_at" DATETIME, "migration_name" TEXT NOT NULL, "logs" TEXT,
				"rolled_back_at" DATETIME, "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
				"applied_steps_count" INTEGER NOT NULL DEFAULT 0
			)
		`);
		const active = database.prepare('SELECT migration_name, finished_at FROM "_prisma_migrations" WHERE rolled_back_at IS NULL').all();
		if (active.some(({ finished_at }) => finished_at === null)) {
			throw new Error("The desktop database contains an unfinished migration.");
		}
		const completed = new Set(active.map(({ migration_name }) => migration_name));
		const migrations = fs.readdirSync(migrationsRoot, { withFileTypes: true })
			.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
		if (active.some(({ migration_name }) => !migrations.includes(migration_name))) {
			throw new Error("The desktop database was opened by a newer version.");
		}
		const record = database.prepare('INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count) VALUES (?, ?, current_timestamp, ?, ?)');
		for (const migration of migrations) {
			if (completed.has(migration)) continue;
			const sql = fs.readFileSync(path.join(migrationsRoot, migration, "migration.sql"), "utf8");
			if (!baseline.has(migration)) database.exec(sql);
			record.run(randomUUID(), createHash("sha256").update(sql).digest("hex"), migration, baseline.has(migration) ? 0 : 1);
		}
		const hasUsers = Boolean(database.prepare('SELECT 1 FROM "User" LIMIT 1').get());
		configureSecrets(hasUsers);
		database.exec("COMMIT");
		return hasUsers;
	} finally {
		database.close();
	}
}

async function main() {
	fs.mkdirSync(path.dirname(databasePath), { recursive: true });
	await restoreLegacyData();
	const hasUsers = initializeDatabase();
	process.env.DATABASE_URL = `file:${databasePath.split(path.sep).join("/")}`;
	process.env.MAAC_DESKTOP_TOKEN = randomBytes(32).toString("hex");
	process.env.MAAC_DESKTOP_READY_ID = randomBytes(16).toString("hex");
	process.env.HOSTNAME = "127.0.0.1";
	process.env.PORT ||= "4173";
	process.env.APP_BASE_URL = `http://127.0.0.1:${process.env.PORT}`;
	process.env.NODE_ENV = "production";
	delete process.env.__NEXT_PRIVATE_STANDALONE_CONFIG;

	console.log(`MAAC_START ${process.env.MAAC_DESKTOP_TOKEN} ${hasUsers ? "login" : "setup"} ${process.env.MAAC_DESKTOP_READY_ID}`);
	require("./apps/web/server.js");
}

main().catch((error) => {
	console.error("[desktop] Startup failed:", error.message);
	process.exitCode = 1;
});
