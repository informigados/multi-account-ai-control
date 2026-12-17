"use client";

import { MeasurementDetails } from "@/features/usage/components/measurement-details";
import { type AppLocale, pickLocaleText } from "@/lib/i18n";
import type { AlertPreferences } from "@/lib/usage/alert-preferences";
import type { readAccountAlert } from "@/lib/usage/quota-alerts";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Alert = NonNullable<ReturnType<typeof readAccountAlert>>;

function getDesktop() {
	return (
		window as Window & {
			__TAURI_INTERNALS__?: {
				invoke: (
					command: string,
					params: Record<string, string>,
				) => Promise<unknown>;
			};
		}
	).__TAURI_INTERNALS__;
}

async function notifyQuota(accountId: string, locale: AppLocale) {
	const desktop = getDesktop();
	if (
		!desktop &&
		!(
			typeof Notification !== "undefined" &&
			Notification.permission === "granted"
		)
	)
		return false;
	const response = await fetch("/api/usage/quota-alert", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ accountId }),
	});
	if (response.status !== 201) return response.status === 204;
	const { alert } = (await response.json()) as { alert: Alert };
	const prefix = pickLocaleText(locale, {
		pt: "Alerta de cota",
		en: "Quota alert",
		es: "Alerta de cuota",
		zhCN: "配额提醒",
	});
	const title = `${prefix} · ${alert.accountName}`;
	const body = `${alert.percent?.toFixed(1)}% · ${alert.threshold}%`;
	if (desktop) await desktop.invoke("send_quota_alert", { title, body });
	else new Notification(title, { body, tag: `quota-${alert.accountId}` });
	return true;
}

export function UsageAlerts({
	locale,
	measurementVersion,
}: { locale: AppLocale; measurementVersion: string }) {
	const [alerts, setAlerts] = useState<Alert[]>([]);
	const [failed, setFailed] = useState(false);
	const [showFailures, setShowFailures] = useState(true);
	const [systemNotifications, setSystemNotifications] = useState(true);
	const [expanded, setExpanded] = useState(false);
	const [canRequestNotifications, setCanRequestNotifications] = useState(false);
	const checked = useRef(new Map<string, string>());
	const text = (pt: string, en: string, es: string, zhCN: string) =>
		pickLocaleText(locale, { pt, en, es, zhCN });

	useEffect(() => {
		const controller = new AbortController();
		setCanRequestNotifications(
			!getDesktop() &&
				typeof Notification !== "undefined" &&
				Notification.permission === "default",
		);
		let loading = false;
		async function load() {
			if (loading) return;
			loading = true;
			try {
				const response = await fetch("/api/usage/quota-alert", {
					signal: controller.signal,
				});
				if (!response.ok) throw new Error("Alert status unavailable");
				const { alerts, preferences } = (await response.json()) as {
					alerts: Alert[];
					preferences: AlertPreferences;
				};
				if (controller.signal.aborted) return;
				setAlerts(alerts);
				setShowFailures(preferences.refreshFailures);
				setSystemNotifications(preferences.systemNotifications);
				setFailed(false);
				for (const alert of alerts) {
					if (controller.signal.aborted) break;
					const signature = `${alert.measurement.measuredAt}:${alert.threshold}:${alert.percent}`;
					if (
						preferences.systemNotifications &&
						!alert.stale &&
						checked.current.get(alert.accountId) !== signature &&
						(await notifyQuota(alert.accountId, locale).catch(() => false))
					) {
						checked.current.set(alert.accountId, signature);
					}
				}
			} catch {
				if (!controller.signal.aborted) setFailed(true);
			} finally {
				loading = false;
			}
		}
		void measurementVersion;
		void load();
		const timer = setInterval(() => void load(), 60_000);
		return () => {
			controller.abort();
			clearInterval(timer);
		};
	}, [locale, measurementVersion]);

	async function enableNotifications() {
		const permission = await Notification.requestPermission().catch(
			() => "default",
		);
		setCanRequestNotifications(permission === "default");
		if (permission !== "granted") return;
		for (const alert of alerts)
			if (!alert.stale)
				await notifyQuota(alert.accountId, locale).catch(() => false);
	}
	if (!(failed && showFailures) && alerts.length === 0) return null;

	return (
		<section
			className="min-w-0 rounded-xl border border-warning/30 bg-warning/10 p-4"
			aria-label={text(
				"Alertas de uso",
				"Usage alerts",
				"Alertas de uso",
				"用量提醒",
			)}
		>
			<h2 className="text-base font-semibold">
				{text("Alertas de uso", "Usage alerts", "Alertas de uso", "用量提醒")}
			</h2>
			{failed && showFailures && (
				<output className="mt-1 block text-sm">
					{text(
						"Falha ao atualizar os alertas.",
						"Could not refresh alerts.",
						"No se pudieron actualizar las alertas.",
						"无法刷新提醒。",
					)}
				</output>
			)}
			<ul className="mt-2 space-y-2">
				{(expanded ? alerts : alerts.slice(0, 4)).map((alert) => (
					<li
						key={alert.accountId}
						className="flex flex-wrap items-baseline gap-x-2 text-sm"
					>
						<Link
							href={`/accounts/${alert.accountId}`}
							className="break-all font-semibold hover:underline"
						>
							{alert.accountName}
						</Link>
						{!alert.stale && (
							<span>
								{text("Cota", "Quota", "Cuota", "配额")}{" "}
								{alert.percent?.toFixed(1)}% / {alert.threshold}%
							</span>
						)}
						<span className="text-xs text-muted-foreground">
							<MeasurementDetails
								measurement={alert.measurement}
								locale={locale}
							/>
						</span>
					</li>
				))}
			</ul>
			{alerts.length > 4 && (
				<button
					type="button"
					aria-expanded={expanded}
					className="mt-2 text-sm font-medium underline"
					onClick={() => setExpanded(!expanded)}
				>
					{expanded
						? text("Mostrar menos", "Show fewer", "Mostrar menos", "收起")
						: text("Mostrar todos", "Show all", "Mostrar todos", "显示全部")}
				</button>
			)}
			{systemNotifications &&
				canRequestNotifications &&
				alerts.some((alert) => !alert.stale) && (
					<button
						type="button"
						className="mt-2 block text-sm font-medium underline"
						onClick={() => void enableNotifications()}
					>
						{text(
							"Ativar notificações no navegador",
							"Enable browser notifications",
							"Activar notificaciones del navegador",
							"启用浏览器通知",
						)}
					</button>
				)}
		</section>
	);
}
