import nodemailer from "nodemailer";

type SmtpConfig = {
	host: string;
	port: number;
	user: string;
	password: string;
	from: string;
};

export async function sendEmail(
	config: SmtpConfig,
	message: {
		to: string;
		subject: string;
		text: string;
	},
) {
	const transporter = nodemailer.createTransport({
		host: config.host,
		port: config.port,
		secure: config.port === 465,
		requireTLS: config.port !== 465,
		auth: { user: config.user, pass: config.password },
		connectionTimeout: 8_000,
		greetingTimeout: 8_000,
		socketTimeout: 12_000,
		disableFileAccess: true,
		disableUrlAccess: true,
	});
	await transporter.sendMail({ from: config.from, ...message });
}
