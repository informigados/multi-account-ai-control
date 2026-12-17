import { CopyrightYear } from "@/components/copyright-year";
import { ExternalLink } from "@/components/external-link";
import { APP_VERSION } from "@/lib/app-version";
import type { AppLocale } from "@/lib/i18n";
import { getDictionary } from "@/lib/i18n";
import { publisherWebsite } from "@/lib/public-links";

type SiteFooterProps = {
	locale: AppLocale;
};

export function SiteFooter({ locale }: SiteFooterProps) {
	const t = getDictionary(locale);
	const year = new Date().getFullYear();

	return (
		<footer className="mt-8 border-t border-border/50 bg-card/40 px-6 py-6 backdrop-blur-sm">
			<div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-1.5 text-center text-xs text-muted-foreground md:px-10">
				<p className="flex items-center gap-1.5">
					<CopyrightYear initialYear={year} />
					<span aria-hidden className="opacity-40">
						•
					</span>
					<span className="rounded border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px]">
						v{APP_VERSION}
					</span>
				</p>
				<p>
					{t.footer.designedBy}{" "}
					<ExternalLink
						href={publisherWebsite}
						className="font-medium text-foreground/80 transition hover:text-foreground hover:underline"
					>
						INformigados
					</ExternalLink>
					.
				</p>
			</div>
		</footer>
	);
}
