import type { AppLocale } from "@/lib/i18n";

const authCopy = {
	pt_BR: [
		"Código de recuperação",
		"Guarde o código em local seguro. Ele aparece uma vez e permite redefinir a senha sem acesso ao e-mail.",
		"Copiar código",
		"Código copiado.",
		"Não foi possível copiar. Selecione o código e copie manualmente.",
		"Confira o código, o usuário e a senha. O código ou link pode ter expirado ou já ter sido usado.",
	],
	pt_PT: [
		"Código de recuperação",
		"Guarde o código num local seguro. É apresentado uma vez e permite redefinir a palavra-passe sem acesso ao e-mail.",
		"Copiar código",
		"Código copiado.",
		"Não foi possível copiar. Selecione o código e copie-o manualmente.",
		"Verifique o código, o utilizador e a palavra-passe. O código ou a ligação pode ter expirado ou já ter sido utilizado.",
	],
	en: [
		"Recovery code",
		"Keep this code somewhere safe. It is shown once and lets you reset your password without email access.",
		"Copy code",
		"Code copied.",
		"Could not copy. Select the code and copy it manually.",
		"Check the code, username and password. The code or link may have expired or already been used.",
	],
	es: [
		"Código de recuperación",
		"Guarda el código en un lugar seguro. Se muestra una vez y permite restablecer la contraseña sin acceso al correo.",
		"Copiar código",
		"Código copiado.",
		"No se pudo copiar. Selecciona el código y cópialo manualmente.",
		"Revisa el código, el usuario y la contraseña. El código o el enlace podría haber caducado o haberse utilizado.",
	],
	zh_CN: [
		"恢复代码",
		"请妥善保管此代码。代码仅显示一次，无需访问邮箱即可重置密码。",
		"复制代码",
		"代码已复制。",
		"无法复制，请选中代码并手动复制。",
		"请检查代码、用户名和密码。代码或链接可能已过期或已使用。",
	],
} satisfies Record<
	AppLocale,
	readonly [string, string, string, string, string, string]
>;

export function getRecoveryCopy(locale: AppLocale) {
	const [codeTitle, codeHint, copy, copied, failed, invalid] = authCopy[locale];
	return { codeTitle, codeHint, copy, copied, failed, invalid };
}
