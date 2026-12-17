import { AppShellHeader } from "@/components/app-shell-header";
import { ExternalLink } from "@/components/external-link";
import { SystemHealthPanel } from "@/features/settings/components/system-health-panel";
import { UpdateCheck } from "@/features/settings/components/update-check";
import { getServerSessionUser } from "@/lib/auth/require-auth";
import { getDictionary, pickLocaleText } from "@/lib/i18n";
import { publisherWebsite, repositoryUrl } from "@/lib/public-links";
import Image from "next/image";
import { redirect } from "next/navigation";

export default async function AboutPage() {
	const user = await getServerSessionUser();
	if (!user) redirect("/login");
	const { about } = getDictionary(user.locale).pages;
	const text = (pt: string, en: string, es: string, zhCN: string) =>
		pickLocaleText(user.locale, { pt, en, es, zhCN });
	return (
		<main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 pb-16 pt-8 md:px-10">
			<AppShellHeader
				username={user.username}
				locale={user.locale}
				currentPath="/about"
			/>
			<div>
				<h1 className="text-3xl font-semibold">{about.title}</h1>
				<p className="mt-2 text-sm text-muted-foreground">
					{about.description}
				</p>
			</div>
			<UpdateCheck locale={user.locale} />
			<SystemHealthPanel locale={user.locale} />
			<section className="space-y-3 rounded-xl border bg-card p-5">
				<h2 className="text-xl font-semibold">
					{text("Créditos", "Credits", "Créditos", "致谢")}
				</h2>
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					{[
						{
							name: "INformigados",
							website: publisherWebsite,
							image: "/authors/informigados.webp",
						},
						{
							name: "Alex Brito",
							website: "https://github.com/alexbritodev",
							image: "/authors/alex-brito-dev.webp",
						},
					].map(({ name, website, image }) => (
						<div
							className="flex min-w-0 items-center gap-3 rounded-lg border p-3"
							key={name}
						>
							<Image
								unoptimized
								src={image}
								alt=""
								width={48}
								height={48}
								className="h-12 w-12 shrink-0 rounded-full object-cover"
							/>
							<ExternalLink
								href={website}
								className="font-medium text-primary hover:underline"
							>
								{name}
							</ExternalLink>
						</div>
					))}
				</div>
				<ExternalLink
					href={repositoryUrl}
					className="text-sm text-primary hover:underline"
				>
					{text(
						"Ver repositório",
						"View repository",
						"Ver repositorio",
						"查看仓库",
					)}
				</ExternalLink>
			</section>
		</main>
	);
}
