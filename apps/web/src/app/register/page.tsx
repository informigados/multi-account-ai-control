import { RegistrationForm } from "@/features/auth/components/registration-form";
import { getAccessSettings } from "@/lib/auth/access-settings";
import { getRequestLocale } from "@/lib/auth/locale";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function RegisterPage() {
	const locale = await getRequestLocale();
	if (!(await getAccessSettings()).registration) redirect("/login");
	return (
		<main className="grid min-h-svh place-items-center px-4 py-8">
			<section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-lg">
				<Link href="/login">
					<img
						src="/brand/mark.svg"
						alt="Multi Account AI Control"
						className="h-10 w-10"
					/>
				</Link>
				<RegistrationForm locale={locale} />
			</section>
		</main>
	);
}
