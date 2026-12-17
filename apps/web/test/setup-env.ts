const env = process.env as Record<string, string | undefined>;

env.NODE_ENV ??= "test";
env.DATABASE_URL ??= "file:./prisma/test.db";
env.APP_MASTER_KEY ??=
	"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
env.SESSION_SECRET ??= "test-session-secret-with-at-least-32-chars";
