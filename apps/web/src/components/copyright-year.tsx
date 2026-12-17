"use client";

import { useEffect, useState } from "react";

export function CopyrightYear({ initialYear }: { initialYear: number }) {
	const [year, setYear] = useState(initialYear);
	useEffect(() => {
		const refresh = () => setYear(new Date().getFullYear());
		refresh();
		const timer = setInterval(refresh, 60_000);
		return () => clearInterval(timer);
	}, []);
	return <span>{year} © Multi Account AI Control</span>;
}
