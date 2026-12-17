"use client";

import { Button } from "@/components/ui/button";
import { type AppLocale, pickLocaleText } from "@/lib/i18n";
import type { AlertPreferences } from "@/lib/usage/alert-preferences";
import { type FormEvent, useEffect, useState } from "react";

export function UsageAlertPreferences({ locale }: { locale: AppLocale }) {
	const [preferences, setPreferences] = useState<AlertPreferences>();
	const [status, setStatus] = useState<"saved" | "failed" | "loading">();
	const text = (pt: string, en: string) => pickLocaleText(locale, { pt, en });
	const labels: Record<keyof AlertPreferences, string> = {
		quota: text("Cota atingida", "Quota thresholds"),
		stale: text(
			"Medições desatualizadas ou sem horário",
			"Stale or undated measurements",
		),
		refreshFailures: text(
			"Falha ao atualizar alertas",
			"Alert refresh failures",
		),
		systemNotifications: text(
			"Notificações de cota no Windows e no navegador",
			"Quota notifications on Windows and in the browser",
		),
	};
	useEffect(() => {
		const controller = new AbortController();
		void fetch("/api/settings/alert-preferences", { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error();
				setPreferences(await response.json());
			})
			.catch(() => {
				if (!controller.signal.aborted) setStatus("failed");
			});
		return () => controller.abort();
	}, []);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setStatus("loading");
		try {
			const response = await fetch("/api/settings/alert-preferences", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(preferences),
			});
			setStatus(response.ok ? "saved" : "failed");
		} catch {
			setStatus("failed");
		}
	}

	return (
		<section className="space-y-3 rounded-xl border bg-card p-5">
			<h2 className="font-semibold">
				{text("Preferências de alertas de uso", "Usage alert preferences")}
			</h2>
			{preferences && (
				<form onSubmit={save} className="space-y-3">
					<fieldset disabled={status === "loading"} className="space-y-2">
						{(Object.keys(labels) as (keyof AlertPreferences)[]).map((key) => (
							<label key={key} className="flex items-center gap-2 text-sm">
								<input
									type="checkbox"
									checked={preferences[key]}
									onChange={(event) => {
										setPreferences({
											...preferences,
											[key]: event.target.checked,
										});
										setStatus(undefined);
									}}
								/>
								{labels[key]}
							</label>
						))}
					</fieldset>
					<Button type="submit" disabled={status === "loading"}>
						{text("Salvar preferências", "Save preferences")}
					</Button>
				</form>
			)}
			{status === "saved" && (
				<output className="block text-sm">
					{text("Preferências salvas.", "Preferences saved.")}
				</output>
			)}
			{status === "failed" && (
				<output className="block text-sm text-danger">
					{text(
						"Não foi possível processar as preferências.",
						"Could not process the preferences.",
					)}
				</output>
			)}
		</section>
	);
}
