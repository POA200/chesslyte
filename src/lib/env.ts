import "server-only";
import { z } from "zod";
import { resolveAppUrl } from "@/lib/site";

const databaseUrlSchema = z
  .string()
  .min(1, "DATABASE_URL is required.")
  .refine(
    (value) =>
      value.startsWith("postgres://") || value.startsWith("postgresql://"),
    "DATABASE_URL must be a PostgreSQL connection string.",
  );

const serverEnvSchema = z.object({
  DATABASE_URL: databaseUrlSchema,
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  NEXT_PUBLIC_APP_URL: z.url().default(resolveAppUrl()),
});

type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | undefined;

/**
 * Validates server environment variables on first use rather than at import
 * time. This keeps `next build` independent of DATABASE_URL (Vercel can build
 * and collect pages before database credentials are configured); the error is
 * raised the first time a request actually needs the database.
 */
export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = serverEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    throw new Error(
      `Invalid environment variables:\n${details}\n\nCopy .env.example to .env and fill in the required values.`,
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export const env: ServerEnv = new Proxy({} as ServerEnv, {
  get(_target, property) {
    return Reflect.get(getServerEnv(), property);
  },
});
