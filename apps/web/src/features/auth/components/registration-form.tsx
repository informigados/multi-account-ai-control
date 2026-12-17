"use client";

import { Button } from "@/components/ui/button";
import { type AppLocale, pickLocaleText } from "@/lib/i18n";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { RecoveryCodeCard } from "./recovery-code-card";

export function RegistrationForm({ locale }: { locale: AppLocale }) {
	const text = (pt: string, en: string) => pickLocaleText(locale, { pt, en });
	const [code, setCode] = useState("");
	const [pending, setPending] = useState(false);
	const [error, setError] = useState("");

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const data = new FormData(event.currentTarget);
		setPending(true);
		setError("");
		try {
			const response = await fetch("/api/auth/register", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ...Object.fromEntries(data), locale }),
			});
			if (response.status === 403) {
				setError(
					text(
						"O cadastro está desativado nesta área de trabalho.",
						"Registration is disabled for this workspace.",
					),
				);
				return;
			}
			if (!response.ok) throw new Error();
			const result = (await response.json()) as { recoveryCode: string };
			setCode(result.recoveryCode);
		} catch {
			setError(
				text(
					"Não foi possível cadastrar. Confira os dados e use um e-mail e um usuário disponíveis.",
					"Could not register. Check your details and choose an available email and username.",
				),
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<>
			<h1 className="text-xl font-semibold">
				{text("Crie sua conta", "Create your account")}
			</h1>
			{code ? (
				<RecoveryCodeCard code={code} locale={locale} />
			) : (
				<form onSubmit={submit} className="space-y-4">
					<label className="block space-y-1 text-sm">
						<span>{text("Nome de usuário", "Username")}</span>
						<input
							name="username"
							autoComplete="username"
							minLength={3}
							maxLength={40}
							pattern="[a-zA-Z0-9._\-]+"
							required
							className="input-base"
						/>
					</label>
					<label className="block space-y-1 text-sm">
						<span>{text("E-mail", "Email")}</span>
						<input
							name="email"
							type="email"
							autoComplete="email"
							maxLength={180}
							required
							className="input-base"
						/>
					</label>
					<label className="block space-y-1 text-sm">
						<span>{text("Senha", "Password")}</span>
						<input
							name="password"
							type="password"
							autoComplete="new-password"
							minLength={12}
							maxLength={72}
							required
							className="input-base"
						/>
					</label>
					{error && (
						<p role="alert" className="text-sm text-danger">
							{error}
						</p>
					)}
					<Button type="submit" className="w-full" disabled={pending}>
						{text("Cadastrar", "Create account")}
					</Button>
				</form>
			)}
			<Link
				className="inline-block text-sm text-primary hover:underline"
				href="/login"
			>
				{text("Ir para o login", "Go to sign in")}
			</Link>
		</>
	);
}
