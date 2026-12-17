"use client";

import { Button } from "@/components/ui/button";
import { type AppLocale, getDictionary, pickLocaleText } from "@/lib/i18n";
import {
	CircleHelp,
	KeyRound,
	LogIn,
	Mail,
	Send,
	ShieldPlus,
	UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type LoginFormProps = {
	locale: AppLocale;
	desktopSetup: boolean;
	registration: boolean;
	emailRecovery: boolean;
};

export function LoginForm({
	locale,
	desktopSetup,
	registration,
	emailRecovery,
}: LoginFormProps) {
	const t = getDictionary(locale);
	const text = (pt: string, en: string) => pickLocaleText(locale, { pt, en });
	const router = useRouter();
	const [identifier, setIdentifier] = useState("");
	const [password, setPassword] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [showForgotPassword, setShowForgotPassword] = useState(false);
	const [resetIdentifier, setResetIdentifier] = useState("");
	const [isSendingReset, setIsSendingReset] = useState(false);
	const [resetFeedback, setResetFeedback] = useState<string | null>(null);
	const [resetError, setResetError] = useState<string | null>(null);

	async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setIsLoading(true);
		setError(null);

		try {
			const response = await fetch("/api/auth/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ identifier, password }),
			});

			if (!response.ok) {
				const payload = (await response.json().catch(() => null)) as {
					message?: string;
				} | null;

				if (response.status === 401) {
					setError(t.login.errorInvalidCredentials);
					return;
				}

				setError(payload?.message ?? t.login.errorLoginFailed);
				return;
			}

			router.push("/");
			router.refresh();
		} catch {
			setError(t.login.errorLoginFailed);
		} finally {
			setIsLoading(false);
		}
	}

	async function onRequestPasswordReset(
		event: React.FormEvent<HTMLFormElement>,
	) {
		event.preventDefault();
		setResetFeedback(null);
		setResetError(null);
		setIsSendingReset(true);

		try {
			const response = await fetch("/api/auth/password-reset/request", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ identifier: resetIdentifier }),
			});

			if (!response.ok) {
				setResetError(t.login.resetRequestError);
				return;
			}

			setResetFeedback(
				text(
					"Se a conta estiver ativa, o link será enviado ao e-mail cadastrado.",
					"If the account is active, a link will be sent to the address on file.",
				),
			);
		} catch {
			setResetError(t.login.resetRequestError);
		} finally {
			setIsSendingReset(false);
		}
	}

	return (
		<div className="space-y-4">
			{desktopSetup && (
				<p className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
					{text(
						"Primeiro acesso? Cadastre o administrador da área de trabalho.",
						"First time here? Set up your workspace administrator.",
					)}
				</p>
			)}
			<form onSubmit={onSubmit} className="space-y-4">
				<div className="space-y-2">
					<label
						htmlFor="identifier"
						className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
					>
						<Mail className="h-3.5 w-3.5" />
						{t.login.identifierLabel}
					</label>
					<input
						id="identifier"
						type="text"
						autoComplete="username"
						value={identifier}
						onChange={(event) => setIdentifier(event.target.value)}
						className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm outline-none ring-primary transition focus:ring-2"
						placeholder={t.login.identifierPlaceholder}
						required
					/>
				</div>

				<div className="space-y-2">
					<label
						htmlFor="password"
						className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
					>
						<KeyRound className="h-3.5 w-3.5" />
						{t.login.passwordLabel}
					</label>
					<input
						id="password"
						type="password"
						autoComplete="current-password"
						value={password}
						onChange={(event) => setPassword(event.target.value)}
						className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm outline-none ring-primary transition focus:ring-2"
						placeholder="••••••••"
						required
					/>
				</div>

				{error ? (
					<p
						aria-live="polite"
						className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
					>
						{error}
					</p>
				) : null}

				<Button type="submit" className="w-full" disabled={isLoading}>
					<LogIn className="h-4 w-4" aria-hidden />
					{isLoading ? t.login.submitting : t.login.submit}
				</Button>
			</form>

			<div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
				{desktopSetup ? (
					<Link
						href="/desktop-setup"
						className="inline-flex items-center gap-2 py-1 text-sm text-primary hover:underline"
						onClick={(event) => {
							const token = new URLSearchParams(
								window.location.hash.slice(1),
							).get("setup");
							if (!token) return;
							event.preventDefault();
							window.location.assign(
								`/desktop-setup#${encodeURIComponent(token)}`,
							);
						}}
					>
						<ShieldPlus className="h-4 w-4 shrink-0" aria-hidden />
						{text("Cadastrar administrador", "Set up administrator")}
					</Link>
				) : registration ? (
					<Link
						href="/register"
						className="inline-flex items-center gap-2 py-1 text-sm text-primary hover:underline"
					>
						<UserPlus className="h-4 w-4 shrink-0" aria-hidden />
						{text("Criar conta", "Create account")}
					</Link>
				) : null}
				<button
					type="button"
					aria-expanded={showForgotPassword}
					aria-controls={showForgotPassword ? "recovery-options" : undefined}
					className="inline-flex items-center gap-2 py-1 text-sm text-primary hover:underline"
					onClick={() => {
						setShowForgotPassword((value) => !value);
						setResetFeedback(null);
						setResetError(null);
					}}
				>
					<KeyRound className="h-4 w-4 shrink-0" aria-hidden />
					{t.login.forgotPassword}
				</button>
				<Link
					href="/help"
					className="inline-flex items-center gap-2 py-1 text-sm text-primary hover:underline"
				>
					<CircleHelp className="h-4 w-4" aria-hidden />
					{t.shell.nav.help}
				</Link>
			</div>

			{showForgotPassword ? (
				<div
					id="recovery-options"
					className="rounded-lg border border-border bg-muted/30 p-3"
				>
					<Link
						href="/reset-password"
						className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
					>
						<KeyRound className="h-4 w-4 shrink-0" aria-hidden />
						{text("Usar código de recuperação", "Use a recovery code")}
					</Link>
					{!emailRecovery && (
						<p className="mt-1 text-xs text-muted-foreground">
							{text(
								"O envio de e-mails depende da configuração feita pelo administrador.",
								"Email delivery requires configuration by the administrator.",
							)}
						</p>
					)}
					{emailRecovery && (
						<>
							<p className="mt-3 text-sm font-medium">
								{t.login.resetRequestTitle}
							</p>
							<p className="mt-1 text-xs text-muted-foreground">
								{text(
									"Informe seu e-mail ou usuário para receber o link no endereço cadastrado.",
									"Enter your email or username to receive a link at the address on file.",
								)}
							</p>
							<form
								className="mt-3 space-y-3"
								onSubmit={onRequestPasswordReset}
							>
								<div className="space-y-1.5">
									<label
										className="text-sm text-muted-foreground"
										htmlFor="reset-email"
									>
										{text("Usuário ou e-mail", "Username or email")}
									</label>
									<input
										id="reset-email"
										type="text"
										autoComplete="username"
										value={resetIdentifier}
										onChange={(event) => setResetIdentifier(event.target.value)}
										className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm outline-none ring-primary transition focus:ring-2"
										required
									/>
								</div>
								{resetFeedback ? (
									<p className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
										{resetFeedback}
									</p>
								) : null}
								{resetError ? (
									<p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
										{resetError}
									</p>
								) : null}
								<Button
									type="submit"
									variant="outline"
									disabled={isSendingReset}
								>
									<Send className="h-4 w-4" aria-hidden />
									{isSendingReset
										? t.login.resetRequestSubmitting
										: t.login.resetRequestSubmit}
								</Button>
							</form>
						</>
					)}
				</div>
			) : null}
		</div>
	);
}
