import type { CSSProperties } from "react";

export function UsageMeter({
	label,
	percent,
}: { label: string; percent: number | null | undefined }) {
	return (
		<div className="space-y-1">
			<div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
				<span>{label}</span>
				<span>{percent == null ? "—" : `${percent.toFixed(1)}%`}</span>
			</div>
			{percent != null && (
				<div
					className="h-2 overflow-hidden rounded-full bg-muted"
					aria-hidden="true"
				>
					<div
						className={`progress-dynamic h-full ${percent >= 90 ? "bg-danger" : percent >= 70 ? "bg-warning" : "bg-success"}`}
						style={
							{
								"--pw": `${Math.min(100, Math.max(0, percent))}%`,
							} as CSSProperties
						}
					/>
				</div>
			)}
		</div>
	);
}
