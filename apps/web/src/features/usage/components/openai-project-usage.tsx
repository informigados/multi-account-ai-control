"use client";

import type { AppLocale } from "@/lib/i18n";
import { pickLocaleText } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

export function OpenAiProjectUsage({
	accountId,
	locale,
}: { accountId: string; locale: AppLocale }) {
	const router = useRouter();
	const [status, setStatus] = useState("");
	const [pending, setPending] = useState(false);
	const text = (pt: string, en: string) => pickLocaleText(locale, { pt, en });

	async function refresh(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const adminKey = new FormData(form).get("adminKey");
		form.reset();
		setPending(true);
		try {
			const response = await fetch(`/api/accounts/${accountId}/openai-usage`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ adminKey }),
			});
			const result = (await response.json().catch(() => null)) as {
				observed?: boolean;
				code?: string;
			} | null;
			if (response.ok && result?.observed) {
				setStatus(text("Leitura registrada.", "Reading saved."));
				router.refresh();
			} else if (response.ok) {
				setStatus(
					text(
						"A API ainda não reportou atividade nas últimas 24 horas completas.",
						"The API has not reported activity in the last 24 complete hours.",
					),
				);
			} else if (result?.code === "credential_rejected") {
				setStatus(
					text(
						"A OpenAI recusou a chave administrativa.",
						"OpenAI rejected the admin key.",
					),
				);
			} else {
				setStatus(
					text(
						"Consulta indisponível. Confira o acesso ao projeto e tente novamente.",
						"Usage is unavailable. Check access to the project and try again.",
					),
				);
			}
		} catch {
			setStatus(text("Falha ao consultar o uso.", "Could not fetch usage."));
		} finally {
			setPending(false);
		}
	}

	return (
		<form onSubmit={refresh} className="space-y-2">
			<p className="text-xs text-muted-foreground">
				{text(
					"Consulta de tokens e requisições do projeto nas últimas 24 horas completas. A chave é usada somente nesta consulta.",
					"Fetch project tokens and requests over the last 24 complete hours. The key is used for this request only.",
				)}
			</p>
			<label className="block max-w-md text-sm">
				{text("Chave administrativa da OpenAI", "OpenAI admin key")}
				<input
					className="input-base mt-1"
					name="adminKey"
					type="password"
					autoComplete="off"
					required
					minLength={16}
					maxLength={512}
				/>
			</label>
			<button
				type="submit"
				disabled={pending}
				className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
			>
				{pending
					? text("Consultando…", "Fetching…")
					: text("Consultar uso do projeto", "Fetch project usage")}
			</button>
			{status && <output className="block text-sm">{status}</output>}
		</form>
	);
}
