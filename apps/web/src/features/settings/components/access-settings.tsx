"use client";

import { Button } from "@/components/ui/button";
import { RecoveryCodeCard } from "@/features/auth/components/recovery-code-card";
import { type AppLocale, pickLocaleText } from "@/lib/i18n";
import { type FormEvent, useEffect, useState } from "react";

type Smtp = { host: string; port: number; user: string; from: string };
type Access = {
	registration: boolean;
	emailRecovery: boolean;
	smtp: Smtp | null;
};

export function AccessSettings({
	locale,
	isAdmin,
}: { locale: AppLocale; isAdmin: boolean }) {
	const text = (pt: string, en: string) => pickLocaleText(locale, { pt, en });
	const [recoveryCode, setRecoveryCode] = useState("");
	const [access, setAccess] = useState<Access | null>(null);
	const [mode, setMode] = useState<"keep" | "edit" | "env">("keep");
	const [saving, setSaving] = useState(false);
	const [rotating, setRotating] = useState(false);
	const [accountStatus, setAccountStatus] = useState<"failed" | null>(null);
	const [workspaceStatus, setWorkspaceStatus] = useState<
		"failed" | "saved" | null
	>(null);

	useEffect(() => {
		if (!isAdmin) return;
		const controller = new AbortController();
		void fetch("/api/settings/account-access", {
			signal: controller.signal,
			cache: "no-store",
		})
			.then(async (response) => {
				if (!response.ok) throw new Error();
				const data = (await response.json()) as Access;
				if (!controller.signal.aborted) setAccess(data);
			})
			.catch(() => {
				if (!controller.signal.aborted) setWorkspaceStatus("failed");
			});
		return () => controller.abort();
	}, [isAdmin]);

	async function rotate(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const password = new FormData(form).get("password");
		setRotating(true);
		setAccountStatus(null);
		setRecoveryCode("");
		try {
			const response = await fetch("/api/auth/recovery-code", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ password }),
			});
			if (!response.ok) throw new Error();
			const result = (await response.json()) as { recoveryCode: string };
			setRecoveryCode(result.recoveryCode);
			form.reset();
		} catch {
			setAccountStatus("failed");
		} finally {
			setRotating(false);
		}
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!access) return;
		const form = event.currentTarget;
		const fields = new FormData(form);
		const registration = fields.get("registration") === "on";
		const emailRecovery = fields.get("emailRecovery") === "on";
		const host = String(fields.get("smtpHost") ?? "");
		const port = Number(fields.get("smtpPort"));
		const user = String(fields.get("smtpUser") ?? "");
		const from = String(fields.get("smtpFrom") ?? "");
		const password = String(fields.get("smtpPassword") ?? "");
		const smtp =
			mode === "edit"
				? { host, port, user, from, password: password || undefined }
				: mode === "env"
					? null
					: undefined;
		setSaving(true);
		setWorkspaceStatus(null);
		try {
			const response = await fetch("/api/settings/account-access", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ registration, emailRecovery, smtp }),
			});
			if (!response.ok) throw new Error();
			if (mode === "edit") {
				const passwordInput = form.elements.namedItem("smtpPassword");
				if (passwordInput instanceof HTMLInputElement) passwordInput.value = "";
			}
			setAccess({
				registration,
				emailRecovery,
				smtp: smtp === undefined ? access.smtp : smtp,
			});
			setMode("keep");
			setWorkspaceStatus("saved");
		} catch {
			setWorkspaceStatus("failed");
		} finally {
			setSaving(false);
		}
	}

	return (
		<article className="min-w-0 space-y-5 rounded-xl border border-border bg-card/80 p-5">
			<h2 className="text-lg font-semibold">
				{text(
					"Cadastro e recuperação de acesso",
					"Registration and account recovery",
				)}
			</h2>
			<form onSubmit={rotate} className="space-y-3">
				<label className="block space-y-1 text-sm">
					<span>{text("Senha atual", "Current password")}</span>
					<input
						className="input-base"
						type="password"
						autoComplete="current-password"
						name="password"
						required
					/>
				</label>
				<p className="text-xs text-muted-foreground">
					{text(
						"Gerar um novo código invalida o anterior.",
						"Generating a new code invalidates the previous one.",
					)}
				</p>
				<Button variant="outline" type="submit" disabled={rotating}>
					{text("Gerar código de recuperação", "Generate recovery code")}
				</Button>
				{accountStatus && (
					<p role="alert" className="text-sm text-danger">
						{text(
							"Confira sua senha e tente novamente.",
							"Check your password and try again.",
						)}
					</p>
				)}
			</form>
			{recoveryCode && <RecoveryCodeCard code={recoveryCode} locale={locale} />}
			{isAdmin && access && (
				<form onSubmit={save} className="space-y-3 border-t pt-4">
					<label className="flex items-start gap-2 text-sm">
						<input
							className="mt-1"
							name="registration"
							type="checkbox"
							defaultChecked={access.registration}
						/>
						<span>
							{text(
								"Permitir cadastro de novas contas de operador",
								"Allow new operator registrations",
							)}
						</span>
					</label>
					<label className="flex items-start gap-2 text-sm">
						<input
							className="mt-1"
							name="emailRecovery"
							type="checkbox"
							defaultChecked={access.emailRecovery}
						/>
						<span>
							{text("Permitir recuperação por e-mail", "Allow email recovery")}
						</span>
					</label>
					<label className="block space-y-1 text-sm">
						<span>{text("Configuração SMTP", "SMTP configuration")}</span>
						<select
							className="input-base"
							value={mode}
							onChange={(event) => setMode(event.target.value as typeof mode)}
						>
							<option value="keep">
								{access.smtp
									? text("Manter servidor salvo", "Keep saved server")
									: text(
											"Usar configuração do ambiente",
											"Use environment configuration",
										)}
							</option>
							<option value="edit">
								{text("Configurar servidor SMTP", "Configure SMTP server")}
							</option>
							{access.smtp && (
								<option value="env">
									{text(
										"Remover servidor salvo e usar ambiente",
										"Remove saved server and use environment",
									)}
								</option>
							)}
						</select>
					</label>
					{mode === "edit" && (
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<label className="block space-y-1 text-sm">
								<span>{text("Servidor", "Server")}</span>
								<input
									className="input-base"
									name="smtpHost"
									required
									defaultValue={access.smtp?.host}
								/>
							</label>
							<label className="block space-y-1 text-sm">
								<span>{text("Porta TLS/STARTTLS", "TLS/STARTTLS port")}</span>
								<input
									className="input-base"
									name="smtpPort"
									type="number"
									min={1}
									max={65535}
									required
									defaultValue={access.smtp?.port ?? 587}
								/>
							</label>
							<label className="block space-y-1 text-sm">
								<span>{text("Usuário SMTP", "SMTP username")}</span>
								<input
									className="input-base"
									name="smtpUser"
									required
									defaultValue={access.smtp?.user}
								/>
							</label>
							<label className="block space-y-1 text-sm">
								<span>{text("Remetente", "Sender")}</span>
								<input
									className="input-base"
									name="smtpFrom"
									type="email"
									required
									defaultValue={access.smtp?.from}
								/>
							</label>
							<label className="block space-y-1 text-sm sm:col-span-2">
								<span>{text("Senha SMTP", "SMTP password")}</span>
								<input
									className="input-base"
									name="smtpPassword"
									type="password"
									autoComplete="new-password"
									required={!access.smtp}
								/>
								{access.smtp && (
									<span className="text-xs text-muted-foreground">
										{text(
											"A senha salva pode ser mantida para o mesmo servidor, porta e usuário.",
											"The saved password can be kept for the same server, port and user.",
										)}
									</span>
								)}
							</label>
						</div>
					)}
					<Button type="submit" disabled={saving}>
						{text("Salvar opções de acesso", "Save access options")}
					</Button>
				</form>
			)}
			{workspaceStatus === "failed" && (
				<p role="alert" className="text-sm text-danger">
					{text(
						"Não foi possível carregar ou salvar as opções. Confira os dados do servidor e a senha SMTP.",
						"Could not load or save the options. Check the server information and SMTP password.",
					)}
				</p>
			)}
			{workspaceStatus === "saved" && (
				<output className="block text-sm text-success">
					{text("Opções salvas.", "Options saved.")}
				</output>
			)}
		</article>
	);
}
