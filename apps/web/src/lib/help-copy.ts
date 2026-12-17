import type { AppLocale } from "@/lib/i18n";

export const helpSections = [
	"access",
	"dashboard",
	"providers",
	"accounts",
	"data",
	"audit",
	"settings",
	"about",
] as const;
type HelpCopy = {
	title: string;
	intro: string;
	sections: Record<(typeof helpSections)[number], readonly [string, string]>;
};

export const helpCopy = {
	pt_BR: {
		title: "Ajuda",
		intro: "Encontre as principais funções e saiba onde acessar cada uma.",
		sections: {
			access: [
				"Login e recuperação",
				"No primeiro acesso ao aplicativo Windows, cadastre o administrador e guarde o código de recuperação. Em Esqueci minha senha, use o código ou solicite um link por e-mail quando o envio estiver configurado.",
			],
			dashboard: [
				"Painel",
				"Veja as contas que precisam de atenção, as medições recentes e os alertas. Cada leitura informa sua origem e, quando disponível, o horário da medição.",
			],
			providers: [
				"Provedores",
				"Use os provedores que já vêm cadastrados ou adicione um novo. Você pode editar o nome, o ícone, a cor e os dados do serviço.",
			],
			accounts: [
				"Contas",
				"Cadastre suas próprias contas, organize-as em grupos e registre medições. No Windows, você também pode visualizar e importar sessões compatíveis encontradas no computador.",
			],
			data: [
				"Dados e backups",
				"Importe ou exporte dados em JSON ou CSV. Baixe backups criptografados e use a simulação de restauração antes de confirmar a substituição dos dados.",
			],
			audit: [
				"Auditoria",
				"Consulte e filtre o histórico de alterações, importações e alertas. Use os detalhes da conta para ver as atividades relacionadas a ela.",
			],
			settings: [
				"Configurações",
				"Ajuste idioma, bloqueio por inatividade e alertas. Administradores também podem configurar cadastro, recuperação por e-mail e acesso de usuários.",
			],
			about: [
				"Sobre e atualizações",
				"Consulte a versão instalada e verifique se há uma versão mais recente. Abra a página de versões para baixar o instalador do Windows.",
			],
		},
	},
	pt_PT: {
		title: "Ajuda",
		intro: "Encontre as principais funções e saiba onde aceder a cada uma.",
		sections: {
			access: [
				"Início de sessão e recuperação",
				"Na primeira utilização da aplicação Windows, registe o administrador e guarde o código de recuperação. Se esquecer a palavra-passe, use o código ou peça uma ligação por e-mail quando o envio estiver configurado.",
			],
			dashboard: [
				"Painel",
				"Veja as contas que precisam de atenção, as medições recentes e os alertas. Cada medição indica a origem e, quando disponível, a data e hora da leitura.",
			],
			providers: [
				"Fornecedores",
				"Utilize os fornecedores já registados ou adicione um novo. Pode editar o nome, o ícone, a cor e os dados do serviço.",
			],
			accounts: [
				"Contas",
				"Registe as suas contas, organize-as em grupos e adicione medições. No Windows, também pode ver e importar sessões compatíveis encontradas no computador.",
			],
			data: [
				"Dados e cópias de segurança",
				"Importe ou exporte dados em JSON ou CSV. Descarregue cópias cifradas e simule o restauro antes de confirmar a substituição dos dados.",
			],
			audit: [
				"Auditoria",
				"Consulte e filtre o histórico de alterações, importações e alertas. Abra os detalhes de uma conta para ver as atividades relacionadas.",
			],
			settings: [
				"Definições",
				"Ajuste o idioma, o bloqueio por inatividade e os alertas. Os administradores podem configurar o registo, a recuperação por e-mail e o acesso dos utilizadores.",
			],
			about: [
				"Acerca da aplicação e atualizações",
				"Consulte a versão instalada e verifique se existe uma versão mais recente. Abra a página de versões para descarregar o instalador do Windows.",
			],
		},
	},
	en: {
		title: "Help",
		intro: "Find the main features and learn where to use them.",
		sections: {
			access: [
				"Sign-in and recovery",
				"When you first open the Windows app, create the administrator account and save the recovery code. Use Forgot password to enter the code or request an email link when email delivery is configured.",
			],
			dashboard: [
				"Dashboard",
				"Review accounts that need attention, recent readings, and alerts. Each reading shows its source and the measurement time when available.",
			],
			providers: [
				"Providers",
				"Use the built-in providers or add your own. You can edit a provider’s name, icon, color, and service details.",
			],
			accounts: [
				"Accounts",
				"Add your accounts, organize them into groups, and record usage. On Windows you can also review and import supported sessions found on your computer.",
			],
			data: [
				"Data and backups",
				"Import or export JSON or CSV, download encrypted backups, and preview a restore before replacing existing data.",
			],
			audit: [
				"Audit",
				"Browse and filter changes, imports, and alerts. Open an account’s details to see its related activity.",
			],
			settings: [
				"Settings",
				"Set the language, idle lock, and alert preferences. Administrators can also configure registration, email recovery, and user access.",
			],
			about: [
				"About and updates",
				"See the installed version and check whether a newer release is available. Open the releases page to download the Windows installer.",
			],
		},
	},
	es: {
		title: "Ayuda",
		intro: "Encuentra las funciones principales y descubre dónde usarlas.",
		sections: {
			access: [
				"Inicio de sesión y recuperación",
				"Al abrir por primera vez la aplicación para Windows, registra al administrador y guarda el código de recuperación. Si olvidas la contraseña, usa el código o solicita un enlace por correo cuando el envío esté configurado.",
			],
			dashboard: [
				"Panel",
				"Consulta las cuentas que requieren atención, las lecturas recientes y las alertas. Cada lectura indica su origen y, cuando está disponible, la hora de medición.",
			],
			providers: [
				"Proveedores",
				"Utiliza los proveedores incluidos o agrega uno nuevo. Puedes editar el nombre, el icono, el color y los datos del servicio.",
			],
			accounts: [
				"Cuentas",
				"Agrega tus cuentas, organízalas en grupos y registra su uso. En Windows también puedes revisar e importar las sesiones compatibles detectadas en el equipo.",
			],
			data: [
				"Datos y copias de seguridad",
				"Importa o exporta JSON o CSV, descarga copias cifradas y simula una restauración antes de reemplazar los datos existentes.",
			],
			audit: [
				"Auditoría",
				"Consulta y filtra los cambios, las importaciones y las alertas. Abre el detalle de la cuenta para ver su actividad.",
			],
			settings: [
				"Configuración",
				"Ajusta el idioma, el bloqueo por inactividad y las alertas. Los administradores también pueden configurar el registro, la recuperación por correo y el acceso de usuarios.",
			],
			about: [
				"Acerca de y actualizaciones",
				"Consulta la versión instalada y comprueba si hay una más reciente. En la página de versiones puedes descargar el instalador para Windows.",
			],
		},
	},
	zh_CN: {
		title: "帮助",
		intro: "了解主要功能及其所在的位置。",
		sections: {
			access: [
				"登录与恢复",
				"首次打开 Windows 应用时，请创建管理员账号并保存恢复代码。忘记密码时，可以使用恢复代码，或在邮件功能已配置时请求重置链接。",
			],
			dashboard: [
				"仪表盘",
				"查看需要关注的账号、最近的用量记录和提醒。记录会显示数据来源，并在可用时显示测量时间。",
			],
			providers: [
				"服务商",
				"使用预置的服务商，或添加新的服务商。可以编辑名称、图标、颜色和服务信息。",
			],
			accounts: [
				"账号",
				"添加自己的账号、分组管理并记录用量。在 Windows 上，还可以查看并导入本机检测到的受支持会话。",
			],
			data: [
				"数据与备份",
				"导入或导出 JSON 或 CSV，下载加密备份，并在替换现有数据前预览恢复结果。",
			],
			audit: [
				"审计",
				"查看和筛选变更、导入与提醒记录。打开账号详情即可查看相关活动。",
			],
			settings: [
				"设置",
				"调整语言、空闲锁定和提醒偏好。管理员还可以管理注册、邮件恢复及用户访问权限。",
			],
			about: [
				"关于和更新",
				"查看已安装版本并检查是否有新版本。打开发布页面即可下载 Windows 安装程序。",
			],
		},
	},
} satisfies Record<AppLocale, HelpCopy>;
