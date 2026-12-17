"use client";

import type { AppLocale } from "@/lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";

type UseAccountsAutoRefreshOptions = {
	/** Interval in minutes. 0 = disabled. */
	intervalMinutes: number;
	locale: AppLocale;
	/** Called on each tick. Should re-fetch account usage. */
	onRefresh: () => Promise<boolean>;
	/** Skip first immediate tick on mount? Default false */
	skipInitial?: boolean;
};

type AutoRefreshState = {
	lastRefreshedAt: Date | null;
	isRefreshing: boolean;
	/** Human-readable "X min ago" label */
	sinceLabel: string;
};

export function useAccountsAutoRefresh({
	intervalMinutes,
	locale,
	onRefresh,
	skipInitial = false,
}: UseAccountsAutoRefreshOptions): AutoRefreshState {
	const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const [sinceLabel, setSinceLabel] = useState("");
	const onRefreshRef = useRef(onRefresh);
	useEffect(() => {
		onRefreshRef.current = onRefresh;
	}, [onRefresh]);

	// Run one tick
	const pending = useRef(false);
	const runTick = useCallback(async () => {
		if (pending.current) return;
		pending.current = true;
		setIsRefreshing(true);
		try {
			if (await onRefreshRef.current()) setLastRefreshedAt(new Date());
		} finally {
			pending.current = false;
			setIsRefreshing(false);
		}
	}, []);

	// Main interval
	useEffect(() => {
		if (intervalMinutes <= 0) return;

		if (!skipInitial) {
			void runTick();
		}

		const ms = intervalMinutes * 60 * 1000;
		const id = setInterval(() => void runTick(), ms);
		return () => clearInterval(id);
	}, [intervalMinutes, skipInitial, runTick]);

	// Update "X min ago" label every 30 seconds
	useEffect(() => {
		const relativeTime = new Intl.RelativeTimeFormat(locale.replace("_", "-"), {
			numeric: "auto",
		});
		function update() {
			if (!lastRefreshedAt) {
				setSinceLabel("");
				return;
			}
			const diffMs = Date.now() - lastRefreshedAt.getTime();
			const diffMin = Math.floor(diffMs / 60_000);
			setSinceLabel(relativeTime.format(-Math.max(0, diffMin), "minute"));
		}

		update();
		const id = setInterval(update, 30_000);
		return () => clearInterval(id);
	}, [lastRefreshedAt, locale]);

	return { lastRefreshedAt, isRefreshing, sinceLabel };
}
