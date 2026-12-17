import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "@/features/auth/components/login-form";
import {
	canSendRecoveryEmail,
	getAccessSettings,
} from "@/lib/auth/access-settings";
import { browserLocale } from "@/lib/auth/locale";
import { db } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { ShieldCheck } from "lucide-react";
import { headers } from "next/headers";

export default async function LoginPage() {
	const headerList = await headers();
	const acceptLanguage = headerList.get("accept-language");
	const locale = browserLocale(acceptLanguage);
	const t = getDictionary(locale);
	const desktopSetup = Boolean(
		process.env.MAAC_DESKTOP_TOKEN &&
			!(await db.user.findFirst({ select: { id: true } })),
	);
	const access = await getAccessSettings();

	return (
		<main className="grid min-h-svh place-items-center px-4 py-8">
			<div className="w-full max-w-md rounded-2xl border border-border bg-card/90 p-6 shadow-lg backdrop-blur md:p-8">
				<div className="mb-5 flex items-start justify-between gap-4">
					<h1>
						<img
							src="/brand/logo.svg"
							alt={t.login.title}
							className="h-11 w-auto max-w-full dark:hidden"
						/>
						<img
							src="/brand/logo-dark.svg"
							alt={t.login.title}
							className="hidden h-11 w-auto max-w-full dark:block"
						/>
					</h1>
					<ThemeToggle />
				</div>

				<div className="mb-5 flex items-center gap-2 rounded-md border border-info/20 bg-info/10 px-3 py-2 text-xs text-info">
					<ShieldCheck className="h-4 w-4" />
					{t.login.badge}
				</div>

				<LoginForm
					locale={locale}
					desktopSetup={desktopSetup}
					registration={access.registration}
					emailRecovery={canSendRecoveryEmail(access)}
				/>
			</div>
		</main>
	);
}
