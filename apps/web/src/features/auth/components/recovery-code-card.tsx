"use client";

import { Button } from "@/components/ui/button";
import { getRecoveryCopy } from "@/lib/auth-copy";
import type { AppLocale } from "@/lib/i18n";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function RecoveryCodeCard({
	code,
	locale,
}: { code: string; locale: AppLocale }) {
	const copy = getRecoveryCopy(locale);
	const [result, setResult] = useState<{ code: string; copied: boolean }>();
	const copied = result?.code === code && result.copied;
	async function copyCode() {
		try {
			await navigator.clipboard.writeText(code);
			setResult({ code, copied: true });
		} catch {
			setResult({ code, copied: false });
		}
	}
	return (
		<section className="space-y-3 rounded-md border bg-muted/30 p-4">
			<h2 className="text-base font-semibold">{copy.codeTitle}</h2>
			<p className="text-sm text-muted-foreground">{copy.codeHint}</p>
			<div className="flex flex-wrap items-center gap-2">
				<output className="min-w-0 flex-1 basis-48 select-all break-all rounded border bg-background p-2 font-mono text-sm">
					{code}
				</output>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => void copyCode()}
				>
					{copied ? (
						<Check className="h-4 w-4" aria-hidden />
					) : (
						<Copy className="h-4 w-4" aria-hidden />
					)}
					{copy.copy}
				</Button>
			</div>
			<p aria-live="polite" className="text-xs text-muted-foreground">
				{result?.code === code ? (copied ? copy.copied : copy.failed) : null}
			</p>
		</section>
	);
}
