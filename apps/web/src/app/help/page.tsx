import { AppShellHeader } from "@/components/app-shell-header";
import { getRequestLocale } from "@/lib/auth/locale";
import { getServerSessionUser } from "@/lib/auth/require-auth";
import { helpCopy, helpSections } from "@/lib/help-copy";
import { BookOpen, CornerDownRight } from "lucide-react";
import Link from "next/link";

export default async function HelpPage() {
	const user = await getServerSessionUser();
	const locale = user?.locale ?? (await getRequestLocale());
	const { title, intro, sections } = helpCopy[locale];
	return (
		<main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 pb-16 pt-8 md:px-10">
			{user && (
				<AppShellHeader
					username={user.username}
					locale={locale}
					currentPath="/help"
				/>
			)}
			<div>
				<h1 className="flex items-center gap-2 text-3xl font-semibold">
					<BookOpen className="h-6 w-6 shrink-0 text-primary" aria-hidden />
					{title}
				</h1>
				<p className="mt-2 text-sm text-muted-foreground">{intro}</p>
			</div>
			<nav aria-label={title} className="flex flex-wrap gap-2">
				{helpSections.map((section) => (
					<a
						href={`#${section}`}
						className="rounded-md border px-3 py-2 text-sm hover:bg-muted"
						key={section}
					>
						{sections[section][0]}
					</a>
				))}
			</nav>
			<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
				{helpSections.map((section) => {
					const [heading, description] = sections[section];
					const path =
						section === "access"
							? "/login"
							: section === "dashboard"
								? "/"
								: `/${section}`;
					return (
						<section
							key={section}
							id={section}
							className="scroll-mt-6 space-y-2 rounded-xl border bg-card p-4"
						>
							<h2 className="font-semibold">
								{user || section === "access" ? (
									<Link
										href={path}
										className="inline-flex items-center gap-2 text-primary hover:underline"
									>
										<CornerDownRight className="h-4 w-4 shrink-0" aria-hidden />
										{heading}
									</Link>
								) : (
									heading
								)}
							</h2>
							<p className="text-sm text-muted-foreground">{description}</p>
						</section>
					);
				})}
			</div>
		</main>
	);
}
