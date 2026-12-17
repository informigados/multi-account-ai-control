import { z } from "zod";
import { userCreateSchema } from "./user";

const identifier = z.string().trim().min(1).max(180);
const newPassword = z
	.string()
	.min(12)
	.max(72)
	.refine((password) => new TextEncoder().encode(password).length <= 72);

export const passwordResetRequestSchema = z.union([
	z.object({ identifier }).transform((input) => input.identifier),
	z
		.object({ email: z.string().trim().email().max(180) })
		.transform((input) => input.email),
]);

export const passwordResetConfirmSchema = z.union([
	z.object({
		token: z.string().trim().min(16).max(512),
		password: newPassword,
	}),
	z.object({
		identifier,
		recoveryCode: z
			.string()
			.trim()
			.regex(/^(?:[a-f0-9]{32}|[a-f0-9]{4}(?:-[a-f0-9]{4}){7})$/i),
		password: newPassword,
	}),
]);

export const registrationSchema = userCreateSchema
	.pick({ username: true, email: true, locale: true })
	.extend({ password: newPassword });

export const accessSettingsSchema = z.object({
	registration: z.boolean(),
	emailRecovery: z.boolean(),
	smtp: z
		.object({
			host: z
				.string()
				.trim()
				.max(253)
				.regex(/^[a-z0-9.-]+$/i),
			port: z.number().int().min(1).max(65535),
			user: z.string().trim().min(1).max(256),
			from: z.string().trim().email().max(180),
			password: z.string().min(1).max(1024).optional(),
		})
		.nullable()
		.optional(),
});
