import { getRequestLocale } from "@/lib/auth/locale";
import { ResetPasswordForm } from "./reset-form";

export default async function ResetPasswordPage() {
	return <ResetPasswordForm locale={await getRequestLocale()} />;
}
