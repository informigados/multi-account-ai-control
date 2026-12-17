export const localSessionConnectors = {
	"gemini-cli": {
		label: "Gemini CLI",
		providerSlugs: ["google-gemini-cli", "gemini-cli"],
	},
	codex: { label: "Codex", providerSlugs: ["codex-cli", "codex"] },
	zed: { label: "Zed", providerSlugs: ["zed"] },
	cursor: { label: "Cursor", providerSlugs: ["cursor"] },
	windsurf: { label: "Windsurf", providerSlugs: ["windsurf"] },
	"github-copilot": {
		label: "GitHub Copilot",
		providerSlugs: ["github-copilot"],
	},
} satisfies Record<string, { label: string; providerSlugs: string[] }>;

export type LocalSessionConnector = keyof typeof localSessionConnectors;

export function localProviderSlugs(connector: string) {
	return Object.hasOwn(localSessionConnectors, connector)
		? localSessionConnectors[connector as LocalSessionConnector].providerSlugs
		: [];
}

export function supportsLocalSession(providerSlug: string) {
	return Object.values(localSessionConnectors).some(({ providerSlugs }) =>
		providerSlugs.includes(providerSlug),
	);
}
