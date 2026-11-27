# ChainPilot database (Neon + Prisma)

## Setup

1. Create a free project at [https://console.neon.tech](https://console.neon.tech).
2. Open **Connect** → copy both URLs:
   - **Pooled** (hostname contains `-pooler`) → app runtime
   - **Direct / unpooled** → Prisma CLI (`db push` / migrate)
3. Add them to `.env.local` (never commit secrets):

```bash
DATABASE_URL=postgresql://USER:PASSWORD@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://USER:PASSWORD@ep-xxx.region.aws.neon.tech/neondb?sslmode=require
```

4. Generate client + push schema:

```bash
npm run db:generate
npm run db:push
```

## Notes

- Server-only: import `@/lib/db` / `@/lib/db/deployments` from API routes, never from client components.
- Schema: `prisma/schema.prisma` → table `deployments`.
- Columns include optional `source` (Solidity for cross-chain conversion) and `originalDeploymentId` (lineage).
- Generated client lives in `lib/generated/prisma` (created by `prisma generate`).
