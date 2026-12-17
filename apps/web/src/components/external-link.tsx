"use client";

import { cn } from "@/lib/utils";
import { ExternalLink as ExternalIcon } from "lucide-react";
import { type AnchorHTMLAttributes, useState } from "react";

type Props = Omit<
	AnchorHTMLAttributes<HTMLAnchorElement>,
	"href" | "onClick"
> & { href: string; failureMessage?: string };

export function ExternalLink({
	href,
	children,
	className,
	failureMessage,
	...props
}: Props) {
	const [failed, setFailed] = useState(false);
	return (
		<>
			<a
				{...props}
				href={href}
				target="_blank"
				rel="noopener noreferrer"
				className={cn(
					"inline-flex max-w-full items-center gap-1.5 break-words",
					className,
				)}
				onClick={(event) => {
					const desktop = (
						window as Window & {
							__TAURI_INTERNALS__?: {
								invoke: (
									command: string,
									args: { url: string },
								) => Promise<unknown>;
							};
						}
					).__TAURI_INTERNALS__;
					if (!desktop) return;
					event.preventDefault();
					setFailed(false);
					void desktop
						.invoke("open_external_url", { url: href })
						.catch(() => setFailed(true));
				}}
			>
				<span>{children}</span>
				<ExternalIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
			</a>
			{failed && (
				<output className="block text-xs text-danger">
					{failureMessage ?? href}
				</output>
			)}
		</>
	);
}
