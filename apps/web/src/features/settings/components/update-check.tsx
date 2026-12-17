"use client";

import { ExternalLink } from "@/components/external-link";
import { Button } from "@/components/ui/button";
import { APP_VERSION } from "@/lib/app-version";
import type { AppLocale } from "@/lib/i18n";
import { releasesUrl } from "@/lib/public-links";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

const updates = {
	pt_BR: [
		"Atualizações",
		"Versão instalada",
		"Verificar atualizações",
		"Verificando…",
		"Sua versão está atualizada.",
		"Nova versão disponível",
		"Não foi possível verificar agora.",
		"Ver versões disponíveis",
	],
	pt_PT: [
		"Atualizações",
		"Versão instalada",
		"Procurar atualizações",
		"A procurar…",
		"A versão instalada está atualizada.",
		"Está disponível uma nova versão",
		"Não foi possível verificar agora.",
		"Ver versões disponíveis",
	],
	en: [
		"Updates",
		"Installed version",
		"Check for updates",
		"Checking…",
		"Your version is up to date.",
		"New version available",
		"Could not check for updates right now.",
		"View releases",
	],
	es: [
		"Actualizaciones",
		"Versión instalada",
		"Buscar actualizaciones",
		"Buscando…",
		"Tu versión está actualizada.",
		"Hay una versión nueva",
		"No se pudieron comprobar las actualizaciones.",
		"Ver versiones disponibles",
	],
	zh_CN: [
		"更新",
		"已安装版本",
		"检查更新",
		"正在检查…",
		"当前已是最新版本。",
		"有新版本可用",
		"暂时无法检查更新。",
		"查看发布版本",
	],
} satisfies Record<AppLocale, readonly string[]>;

export function UpdateCheck({ locale }: { locale: AppLocale }) {
	const [
		heading,
		installed,
		checkLabel,
		checking,
		upToDate,
		available,
		failure,
		releases,
	] = updates[locale];
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	async function check() {
		setBusy(true);
		setMessage("");
		try {
			const response = await fetch("/api/updates");
			if (!response.ok) throw new Error();
			const result = (await response.json()) as {
				latest: string;
				updateAvailable: boolean;
			};
			setMessage(
				result.updateAvailable ? `${available} · v${result.latest}` : upToDate,
			);
		} catch {
			setMessage(failure);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="space-y-3 rounded-xl border bg-card p-5">
			<h2 className="text-xl font-semibold">{heading}</h2>
			<p className="text-sm text-muted-foreground">
				{installed} · v{APP_VERSION}
			</p>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button
					variant="outline"
					type="button"
					disabled={busy}
					onClick={() => void check()}
				>
					<RefreshCw
						className={`h-4 w-4 ${busy ? "animate-spin" : ""}`}
						aria-hidden
					/>
					{busy ? checking : checkLabel}
				</Button>
				<ExternalLink
					href={releasesUrl}
					className="text-sm text-primary hover:underline"
				>
					{releases}
				</ExternalLink>
			</div>
			<output className="block text-sm" aria-live="polite">
				{message}
			</output>
		</section>
	);
}
