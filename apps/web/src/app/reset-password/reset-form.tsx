"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { RecoveryCodeCard } from "@/features/auth/components/recovery-code-card";
import { getRecoveryCopy } from "@/lib/auth-copy";
import { type AppLocale, getDictionary } from "@/lib/i18n";
import { KeyRound, LogIn, Save } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

export function ResetPasswordForm({ locale }: { locale: AppLocale }) {
	const t = getDictionary(locale);
	const copy = getRecoveryCopy(locale);
	const searchParams = useSearchParams();
	const token = searchParams.get("token") ?? "";

	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [identifier, setIdentifier] = useState("");
	const [code, setCode] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [replacement, setReplacement] = useState("");

	async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);

		if (password !== confirmPassword) {
			setError(t.login.resetPasswordsMismatch);
			return;
		}

		setIsSubmitting(true);
		try {
			const response = await fetch("/api/auth/password-reset/confirm", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(
					token
						? { token, password }
						: { identifier, recoveryCode: code, password },
				),
			});
			if (!response.ok) {
				setError(
					response.status === 400 ? copy.invalid : t.login.resetErrorGeneric,
				);
				return;
			}

			const result = (await response.json()) as { recoveryCode: string };
			setReplacement(result.recoveryCode);
		} catch {
			setError(t.login.resetErrorGeneric);
		} finally {
			setIsSubmitting(false);
		}
	}

	return (
		<main className="grid min-h-screen place-items-center px-6">
			<div className="w-full max-w-md rounded-2xl border border-border bg-card/90 p-6 shadow-lg backdrop-blur md:p-8">
				<div className="mb-6 flex items-center gap-2">
					<span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
						<KeyRound className="h-4 w-4" />
					</span>
					<div>
						<h1 className="text-2xl font-semibold">{t.login.resetTitle}</h1>
						<p className="text-sm text-muted-foreground">
							{t.login.resetSubtitle}
						</p>
					</div>
				</div>

				{replacement ? (
					<div className="space-y-4">
						<p className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
							{t.login.resetSuccess}
						</p>
						<RecoveryCodeCard code={replacement} locale={locale} />
						<Link
							href="/login"
							className={buttonVariants({ variant: "outline" })}
						>
							<LogIn className="h-4 w-4" aria-hidden />
							{t.login.resetBackToLogin}
						</Link>
					</div>
				) : (
					<form onSubmit={onSubmit} className="space-y-4">
						{!token && (
							<>
								<label className="block space-y-1 text-sm">
									<span>{t.login.identifierLabel}</span>
									<input
										className="input-base"
										autoComplete="username"
										value={identifier}
										onChange={(event) => setIdentifier(event.target.value)}
										maxLength={180}
										required
									/>
								</label>
								<label className="block space-y-1 text-sm">
									<span>{copy.codeTitle}</span>
									<input
										className="input-base font-mono"
										autoCapitalize="none"
										value={code}
										onChange={(event) => setCode(event.target.value)}
										maxLength={39}
										required
									/>
								</label>
							</>
						)}
						<div className="space-y-2">
							<label
								className="text-sm text-muted-foreground"
								htmlFor="password"
							>
								{t.login.resetPasswordLabel}
							</label>
							<input
								id="password"
								type="password"
								autoComplete="new-password"
								minLength={12}
								maxLength={72}
								value={password}
								onChange={(event) => setPassword(event.target.value)}
								placeholder={t.login.resetPasswordPlaceholder}
								className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm outline-none ring-primary transition focus:ring-2"
								required
							/>
						</div>

						<div className="space-y-2">
							<label
								className="text-sm text-muted-foreground"
								htmlFor="confirm-password"
							>
								{t.login.resetConfirmPasswordLabel}
							</label>
							<input
								id="confirm-password"
								type="password"
								autoComplete="new-password"
								minLength={12}
								maxLength={72}
								value={confirmPassword}
								onChange={(event) => setConfirmPassword(event.target.value)}
								placeholder={t.login.resetPasswordPlaceholder}
								className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm outline-none ring-primary transition focus:ring-2"
								required
							/>
						</div>

						{error ? (
							<p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
								{error}
							</p>
						) : null}

						<Button type="submit" disabled={isSubmitting} className="w-full">
							<Save className="h-4 w-4" aria-hidden />
							{isSubmitting ? t.login.resetSubmitting : t.login.resetSubmit}
						</Button>
						<Link
							href="/login"
							className="inline-flex items-center gap-2 py-1 text-sm text-muted-foreground hover:underline"
						>
							<LogIn className="h-4 w-4" aria-hidden />
							{t.login.resetBackToLogin}
						</Link>
					</form>
				)}
			</div>
		</main>
	);
}
