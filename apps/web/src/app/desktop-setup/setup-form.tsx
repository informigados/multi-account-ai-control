"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { RecoveryCodeCard } from "@/features/auth/components/recovery-code-card";
import { type AppLocale, pickLocaleText } from "@/lib/i18n";
import { LogIn, ShieldPlus } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";

const translations = {
	pt_BR: [
		"Configure o administrador",
		"O usuário inicial é admin.",
		"E-mail",
		"Senha",
		"Use pelo menos 12 caracteres. O limite é de 72 bytes.",
		"Criar administrador",
		"Não foi possível criar o administrador. Confira os dados ou reabra o aplicativo.",
	],
	pt_PT: [
		"Configure o administrador",
		"O utilizador inicial é admin.",
		"E-mail",
		"Palavra-passe",
		"Use pelo menos 12 caracteres. O limite é de 72 bytes.",
		"Criar administrador",
		"Não foi possível criar o administrador. Verifique os dados ou reabra a aplicação.",
	],
	en: [
		"Set up your administrator",
		"The initial username is admin.",
		"Email",
		"Password",
		"Use at least 12 characters and at most 72 bytes.",
		"Create administrator",
		"Could not create the administrator. Check the details or reopen the app.",
	],
	es: [
		"Configura el administrador",
		"El usuario inicial es admin.",
		"Correo electrónico",
		"Contraseña",
		"Usa al menos 12 caracteres y un máximo de 72 bytes.",
		"Crear administrador",
		"No se pudo crear el administrador. Revisa los datos o vuelve a abrir la aplicación.",
	],
	zh_CN: [
		"设置管理员",
		"初始用户名为 admin。",
		"电子邮件",
		"密码",
		"请至少使用 12 个字符，最多 72 字节。",
		"创建管理员",
		"无法创建管理员。请检查输入或重新打开应用。",
	],
};

export function DesktopSetupForm({ locale }: { locale: AppLocale }) {
	const [
		title,
		subtitle,
		emailLabel,
		passwordLabel,
		hint,
		submitLabel,
		errorText,
	] = translations[locale];
	const [pending, setPending] = useState(false);
	const [error, setError] = useState(false);
	const [recoveryCode, setRecoveryCode] = useState("");

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const data = new FormData(event.currentTarget);
		setPending(true);
		setError(false);
		try {
			const response = await fetch("/api/auth/desktop-init", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-maac-launch-token": window.location.hash.slice(1),
				},
				body: JSON.stringify({
					email: data.get("email"),
					password: data.get("password"),
					locale,
				}),
			});
			if (!response.ok) throw new Error(String(response.status));
			const result = (await response.json()) as { recoveryCode: string };
			setRecoveryCode(result.recoveryCode);
		} catch {
			setError(true);
		} finally {
			setPending(false);
		}
	}

	if (recoveryCode) {
		return (
			<div className="space-y-4">
				<RecoveryCodeCard code={recoveryCode} locale={locale} />
				<Link href="/login" className={buttonVariants({ variant: "outline" })}>
					<LogIn className="h-4 w-4" aria-hidden />
					{pickLocaleText(locale, {
						pt: "Ir para o login",
						en: "Go to sign in",
					})}
				</Link>
			</div>
		);
	}

	return (
		<>
			<div className="space-y-1">
				<h1 className="text-xl font-semibold">{title}</h1>
				<p className="text-sm text-muted-foreground">{subtitle}</p>
			</div>
			<form className="space-y-4" onSubmit={submit}>
				<label className="block space-y-1 text-sm">
					<span>{emailLabel}</span>
					<input
						name="email"
						type="email"
						autoComplete="email"
						className="input-base"
						required
						maxLength={180}
					/>
				</label>
				<label className="block space-y-1 text-sm">
					<span>{passwordLabel}</span>
					<input
						name="password"
						type="password"
						autoComplete="new-password"
						className="input-base"
						aria-describedby="desktop-password-hint"
						required
						minLength={12}
						maxLength={72}
					/>
				</label>
				<p id="desktop-password-hint" className="text-xs text-muted-foreground">
					{hint}
				</p>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{errorText}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					<ShieldPlus className="h-4 w-4" aria-hidden />
					{submitLabel}
				</Button>
			</form>
		</>
	);
}
