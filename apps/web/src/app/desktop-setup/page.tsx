import { getRequestLocale } from "@/lib/auth/locale";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { DesktopSetupForm } from "./setup-form";

export default async function DesktopSetupPage() {
	if (
		!process.env.MAAC_DESKTOP_TOKEN ||
		(await db.user.findFirst({ select: { id: true } }))
	) {
		redirect("/login");
	}

	const locale = await getRequestLocale();
	return (
		<main className="grid min-h-svh place-items-center px-4 py-8">
			<section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-lg sm:p-8">
				<img
					src="/brand/logo.svg"
					alt="Multi Account AI Control"
					className="h-10 w-auto dark:hidden"
				/>
				<img
					src="/brand/logo-dark.svg"
					alt="Multi Account AI Control"
					className="hidden h-10 w-auto dark:block"
				/>
				<DesktopSetupForm locale={locale} />
			</section>
		</main>
	);
}
