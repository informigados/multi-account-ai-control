"use client";

import { isMeasurementStale } from "@/features/usage/measurement-freshness";
import type { UsageSnapshotView } from "@/features/usage/usage-types";
import { type AppLocale, pickLocaleText } from "@/lib/i18n";
import { useSyncExternalStore } from "react";

let minute = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	if (timer === undefined) {
		const tick = () => {
			minute = Date.now();
			for (const notify of listeners) notify();
		};
		timer = setInterval(tick, 60_000);
		tick();
	}
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			clearInterval(timer);
			timer = undefined;
			minute = 0;
		}
	};
}

export function MeasurementDetails({
	measurement,
	locale,
}: {
	measurement: Pick<
		UsageSnapshotView,
		"measuredAt" | "resetAt" | "sourceType" | "measurementTimeKnown"
	> | null;
	locale: AppLocale;
}) {
	const now = useSyncExternalStore(
		subscribe,
		() => minute,
		() => 0,
	);
	const text = (pt: string, en: string, es: string, zhCN: string) =>
		pickLocaleText(locale, { pt, en, es, zhCN });
	if (!measurement) {
		return (
			<span>
				{text("Sem medição", "No measurement", "Sin medición", "暂无测量")}
			</span>
		);
	}
	const sources: Record<string, string> = {
		manual: text(
			"Registro manual",
			"Manual entry",
			"Registro manual",
			"手动记录",
		),
		import: text("Importação", "Import", "Importación", "导入"),
		connector: text("Integração", "Integration", "Integración", "集成"),
	};
	const source =
		sources[measurement.sourceType] ??
		text(
			"Origem desconhecida",
			"Unknown source",
			"Origen desconocido",
			"来源未知",
		);
	if (!measurement.measurementTimeKnown) {
		return (
			<span>
				{source} ·{" "}
				{text(
					"Horário da medição desconhecido",
					"Measurement time unknown",
					"Hora de medición desconocida",
					"测量时间未知",
				)}
			</span>
		);
	}
	const dateTime = new Intl.DateTimeFormat(locale.replace("_", "-"), {
		dateStyle: "short",
		timeStyle: "short",
		timeZone: now ? undefined : "UTC",
	}).format(Date.parse(measurement.measuredAt));
	return (
		<span className="inline-flex flex-wrap items-baseline gap-x-1.5">
			<span>{source}</span>
			<time dateTime={measurement.measuredAt}>{dateTime}</time>
			{now > 0 && isMeasurementStale(measurement, now) ? (
				<span className="font-medium text-warning">
					{text(
						"Medição desatualizada",
						"Stale measurement",
						"Medición desactualizada",
						"测量已过时",
					)}
				</span>
			) : null}
		</span>
	);
}
