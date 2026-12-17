import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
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

async function startRuntime() {
	const reservation = net.createServer();
	reservation.listen(0, "127.0.0.1");
	await once(reservation, "listening");
	const { port } = reservation.address();
	await new Promise((resolve, reject) => {
		reservation.close((error) => error ? reject(error) : resolve());
	});
	endpoint = `http://127.0.0.1:${port}`;
	child = spawn(path.join(runtime, "node.exe"), ["start-runtime.cjs"], {
		cwd: runtime,
		env: { ...process.env, MAAC_DATA_DIR: data, PORT: String(port) },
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

function post(route, body, headers = {}) {
	return fetch(endpoint + route, {
		method: "POST",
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
	assert.equal((await fetch(endpoint + "/desktop-setup")).status, 200);
	assert.equal((await fetch(endpoint + "/brand/logo-dark.svg")).status, 200);
	assert.equal((await fetch(endpoint + "/favicon.svg")).status, 200);
	assert.equal((await fetch(endpoint + "/api/health")).status, 200);
	const admin = { email: "desktop@example.test", password, locale: "pt_BR" };
	assert.equal((await post("/api/auth/desktop-init", admin)).status, 403);
	assert.equal((await post("/api/auth/desktop-init", admin, initial.headers)).status, 201);
	assert.equal((await post("/api/auth/desktop-init", admin, initial.headers)).status, 409);

	const loggedIn = await post("/api/auth/login", credentials);
	assert.equal(loggedIn.status, 200);
	const cookie = loggedIn.headers.get("set-cookie")?.split(";")[0];
	assert.ok(cookie);
	for (const page of ["/", "/providers", "/accounts", "/data", "/audit", "/settings", "/about"]) {
		const response = await fetch(endpoint + page, { headers: { cookie }, redirect: "manual" });
		assert.equal(response.status, 200, page);
		assert.ok((await response.text()).includes("<main"), page);
	}

	const expired = await fetch(endpoint + "/login", { headers: { cookie: "maac_session=expired" }, redirect: "manual" });
	assert.equal(expired.status, 200);
	const keys = await readFile(path.join(data, "secrets.json"), "utf8");
	await closeRuntime();

	const restarted = await startRuntime();
	assert.equal(restarted.mode, "login");
	assert.equal(await readFile(path.join(data, "secrets.json"), "utf8"), keys);
	assert.equal((await post("/api/auth/login", credentials)).status, 200);
	const setup = await fetch(endpoint + "/desktop-setup", { redirect: "manual" });
	// Next can send a client-side redirect after it has started streaming.
	if (setup.status === 307) {
		assert.match(setup.headers.get("location") ?? "", /\/login$/);
	} else {
		assert.equal(setup.status, 200);
		assert.match(await setup.text(), /NEXT_REDIRECT[^<]{0,100}\/login/);
	}
	console.log("Packaged runtime passed first launch, authentication, protected pages, and restart checks.");
} finally {
	await closeRuntime();
	await rm(data, { recursive: true, force: true });
}
