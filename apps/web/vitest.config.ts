import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	test: {
		environment: "node",
		globals: true,
		testTimeout: 15000,
		setupFiles: ["./test/setup-env.ts"],
		fileParallelism: false,
		include: ["test/**/*.test.ts"],
	},
});
