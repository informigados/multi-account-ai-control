import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cp, mkdir, readdir, realpath, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const webRoot = path.join(repoRoot, "apps", "web");
const nextRoot = path.join(webRoot, ".next");
const tauriRoot = path.join(repoRoot, "desktop", "tauri");
const srcRoot = path.join(tauriRoot, "src-tauri");
const runtimeRoot = path.join(srcRoot, "bundle-runtime");
const launcherRoot = path.join(srcRoot, "launcher-dist");

async function clearGeneratedDirectory(root) {
	const expectedParent = await realpath(srcRoot);
	await mkdir(root, { recursive: true });
	const resolved = await realpath(root);
	if (resolved !== path.join(expectedParent, path.basename(root))) {
		throw new Error(`Unexpected build directory: ${resolved}`);
	}
	const entries = await readdir(resolved);
	await Promise.all(entries.map((entry) => rm(path.join(resolved, entry), { recursive: true, force: true })));
}

async function main() {
	if (process.platform !== "win32" || process.arch !== "x64") {
		throw new Error("Build the Windows x64 installer from Windows x64.");
	}

	const npmCli = process.env.npm_execpath ??
		path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
	const build = spawnSync(process.execPath, [npmCli, "--prefix", webRoot, "run", "build"], {
		cwd: repoRoot,
		stdio: "inherit",
		env: {
			...process.env,
			DATABASE_URL: "file:./build.db",
			APP_MASTER_KEY: randomBytes(32).toString("hex"),
			SESSION_SECRET: randomBytes(32).toString("hex"),
		},
	});
	if (build.error) throw build.error;
	if (build.status !== 0) throw new Error(`Next build failed (exit ${build.status}).`);

	await clearGeneratedDirectory(runtimeRoot);
	await clearGeneratedDirectory(launcherRoot);
	await cp(path.join(nextRoot, "standalone"), runtimeRoot, {
		recursive: true,
		dereference: true,
		filter: (source) => {
			const name = path.basename(source);
			return !/^\.env(?:\.|$)|\.(?:db|sqlite3?)(?:-(?:wal|shm|journal))?$|\.enc$|^secrets\.json$/i.test(name);
		},
	});
	const app = path.join(runtimeRoot, "apps", "web");
	await Promise.all([
		cp(path.join(nextRoot, "static"), path.join(app, ".next", "static"), { recursive: true }),
		cp(path.join(webRoot, "public"), path.join(app, "public"), { recursive: true }),
		cp(path.join(repoRoot, "prisma", "migrations"), path.join(runtimeRoot, "migrations"), { recursive: true }),
		cp(path.join(tauriRoot, "runtime", "start-runtime.cjs"), path.join(runtimeRoot, "start-runtime.cjs")),
		cp(path.join(path.dirname(require.resolve("node-win-x64/package.json")), "bin", "node.exe"), path.join(runtimeRoot, "node.exe")),
		cp(path.join(tauriRoot, "runtime", "NODE-LICENSE"), path.join(runtimeRoot, "NODE-LICENSE")),
		cp(path.join(tauriRoot, "launcher", "index.html"), path.join(launcherRoot, "index.html")),
		cp(path.join(webRoot, "public", "brand", "mark.svg"), path.join(launcherRoot, "mark.svg")),
	]);
	console.log(`Desktop runtime prepared at ${runtimeRoot}`);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
