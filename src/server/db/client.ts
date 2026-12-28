import "server-only";
import net from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

// Node's happy-eyeballs default (250ms per address) is too aggressive for
// remote PostgreSQL endpoints such as Neon, which resolve to several addresses
// and can take over a second to accept a fresh connection. Give each address
// more time before falling back to the next one.
net.setDefaultAutoSelectFamilyAttemptTimeout(2_500);

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 30_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });
  return new PrismaClient({ adapter });
}

type PrismaClientInstance = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClientInstance;
};

function getPrismaClient(): PrismaClientInstance {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

/**
 * Lazily created Prisma client. The client (and environment validation) are
 * initialised on first property access so builds without DATABASE_URL still
 * succeed; the database is only required at request time.
 */
export const prisma: PrismaClientInstance = new Proxy(
  {} as PrismaClientInstance,
  {
    get(_target, property) {
      const client = getPrismaClient();
      const value = Reflect.get(client, property, client);
      return typeof value === "function" ? value.bind(client) : value;
    },
  },
);
