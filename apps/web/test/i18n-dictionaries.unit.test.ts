import {
	type AppLocale,
	DEFAULT_LOCALE,
	SUPPORTED_LOCALES,
	getDictionary,
} from "@/lib/i18n";
import { describe, expect, it } from "vitest";

function listStringPaths(
	value: unknown,
	prefix = "",
	accumulator: string[] = [],
): string[] {
	if (typeof value === "string") {
		accumulator.push(prefix);
		return accumulator;
	}

	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return accumulator;
	}

	for (const [key, nested] of Object.entries(
		value as Record<string, unknown>,
	)) {
		const nextPrefix = prefix ? `${prefix}.${key}` : key;
		listStringPaths(nested, nextPrefix, accumulator);
	}

	return accumulator;
}

function getValueByPath(value: unknown, path: string): unknown {
	return path
		.split(".")
		.reduce<unknown>(
			(current, key) =>
				current && typeof current === "object"
					? (current as Record<string, unknown>)[key]
					: undefined,
			value,
		);
}

describe("i18n dictionaries", () => {
	it("keep the same key set across all supported locales", () => {
		const basePaths = listStringPaths(getDictionary(DEFAULT_LOCALE)).sort();
		expect(basePaths.length).toBeGreaterThan(0);

		for (const locale of SUPPORTED_LOCALES) {
			const localePaths = listStringPaths(
				getDictionary(locale as AppLocale),
			).sort();
			expect(localePaths).toEqual(basePaths);
		}
	});

	it("do not contain empty string values", () => {
		const basePaths = listStringPaths(getDictionary(DEFAULT_LOCALE));

		for (const locale of SUPPORTED_LOCALES) {
			const dictionary = getDictionary(locale as AppLocale);

			for (const path of basePaths) {
				const value = getValueByPath(dictionary, path);
				expect(typeof value).toBe("string");
				expect((value as string).trim().length).toBeGreaterThan(0);
			}
		}
	});
});
