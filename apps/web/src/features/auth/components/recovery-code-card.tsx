import { type AppLocale, pickLocaleText } from "@/lib/i18n";

export function RecoveryCodeCard({
	code,
	locale,
}: { code: string; locale: AppLocale }) {
	return (
		<section
			className="space-y-2 rounded-md border bg-muted/30 p-4"
			aria-live="polite"
		>
			<h2 className="text-base font-semibold">
				{pickLocaleText(locale, {
					pt: "Código de recuperação",
					en: "Recovery code",
				})}
			</h2>
			<p className="text-sm text-muted-foreground">
				{pickLocaleText(locale, {
					pt: "Guarde este código em lugar seguro. Ele aparece uma vez e permite redefinir a senha sem acesso ao e-mail.",
					en: "Keep this code somewhere safe. It is shown once and lets you reset your password without email.",
				})}
			</p>
			<output className="block select-all break-all rounded border bg-background p-2 font-mono text-sm">
				{code}
			</output>
		</section>
	);
}
