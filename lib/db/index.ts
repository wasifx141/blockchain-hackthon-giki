/**
 * Prisma + Neon client (server-only).
 * Do not import this module from client components.
 */

import { PrismaNeonHttp } from "@prisma/adapter-neon";
import { PrismaClient } from "@/lib/generated/prisma";

export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

/**
 * Resolve DATABASE_URL or throw a clear config error.
 */
export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new DatabaseConfigError(
      "DATABASE_URL is not set. Create a Neon project, copy the pooled connection string into .env.local, then run npm run db:push.",
    );
  }
  return url;
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const connectionString = requireDatabaseUrl();
  // HTTP adapter — fits Next.js serverless (no WebSocket / ws package).
  const adapter = new PrismaNeonHttp(connectionString, {
    arrayMode: true,
    fullResults: true,
  });
  return new PrismaClient({ adapter });
}

/**
 * Prisma client for Neon.
 * In development, do not keep the client on globalThis. Next hot-reloads
 * this module but the old client stays cached, so a new schema field
 * (such as Deployment.simulation) is rejected until the process restarts.
 */
export function getDb(): PrismaClient {
  if (process.env.NODE_ENV !== "production") {
    return createPrismaClient();
  }
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }
  const client = createPrismaClient();
  globalForPrisma.prisma = client;
  return client;
}

export { PrismaClient };
export type { Deployment, DeploymentStatus, Prisma } from "@/lib/generated/prisma";
export { DeploymentStatus as DeploymentStatusEnum } from "@/lib/generated/prisma";
