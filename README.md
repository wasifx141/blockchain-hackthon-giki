# AvaCore

Deploy real, pre-tested smart contracts on Avalanche with **your own wallet**.

- **Phase 1:** Next.js + RainbowKit/wagmi + Foundry `SimpleVault` on Fuji
- **Phase 2:** Supported-chain registry (Fuji + Avalanche mainnet with risk gating), AI-ready contract rules, `POST /api/check-chain`
- **Phase 3:** Production compile pipeline — `POST /api/compile` returns ABI + bytecode for wallet deploy
- **Phase 4:** AI chat generation — `POST /api/chat` (OpenAI-compatible) with validate+compile gates before `readyToCompile`
- **Phase 5:** Gated deploy UI — `/chat` → `/deploy` compile → safety gates → wallet deploy → verified success
- **Phase 6:** Integration pack + `/dashboard` (pause/unpause, archive, re-download pack)
- **Phase 7:** Neon Postgres + Prisma — deployments persist across sessions/devices via `/api/deployments`
- **Multi-chain conversion:** Deterministic “Deploy to another chain” (same Solidity → new `chainId`, **no AI rewrite**)

Quality agreement: [`rules.md`](rules.md)  
AI runtime prompt: [`prompts/contract-generator.md`](prompts/contract-generator.md)  
AI long-form rules: [`prompts/system-contract-rules.md`](prompts/system-contract-rules.md)  
Chain registry: [`lib/chains.ts`](lib/chains.ts)  
Conversion handoff: [`lib/conversion/`](lib/conversion/)  
Compile pipeline: [`lib/pipeline/`](lib/pipeline/)  
AI layer: [`lib/ai/`](lib/ai/)  
Integration packs: [`lib/integration/`](lib/integration/)

---

## Prerequisites

- Node.js 20.9+
- npm
- Foundry (`forge`, `cast`, `anvil`)

```bash
# Install Foundry if needed
curl -L https://foundry.paradigm.xyz | bash
export PATH="$PATH:$HOME/.foundry/bin"
foundryup
forge --version
```

---

## Setup

```bash
git clone <this-repo>
cd blockchain-hackthon-giki

npm install
forge install

cp .env.example .env
cp .env.example .env.local
```

Edit both env files:

| Variable | Where used | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Frontend | From [cloud.walletconnect.com](https://cloud.walletconnect.com) |
| `NEXT_PUBLIC_FUJI_RPC_URL` | Frontend | Defaults to public Fuji RPC |
| `NEXT_PUBLIC_SEPOLIA_RPC_URL` | Frontend | Defaults to public Sepolia RPC |
| `NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL` | Frontend | Defaults to public Base Sepolia RPC |
| `NEXT_PUBLIC_AVALANCHE_RPC_URL` | Frontend | Defaults to public C-Chain RPC |
| `PRIVATE_KEY` | Foundry only | `0x…` hex. **Never** use `NEXT_PUBLIC_` |
| `FUJI_RPC_URL` | Foundry | Same public RPC is fine for Fuji deploys |
| `SNOWTRACE_API_KEY` | Verify / `POST /api/verify` | Avalanche Fuji + C-Chain (Routescan → Snowtrace). [routescan.io](https://routescan.io) |
| `ETHERSCAN_API_KEY` | Verify / `POST /api/verify` | Ethereum Sepolia. [etherscan.io/apis](https://etherscan.io/apis) |
| `BASESCAN_API_KEY` | Verify / `POST /api/verify` | Base Sepolia. [basescan.org/apis](https://basescan.org/apis) |
| `DATABASE_URL` | Next.js API | Neon **pooled** connection string (runtime) |
| `DATABASE_URL_UNPOOLED` | Prisma CLI | Neon **direct** URL for `db push` / migrate |
| `RESEND_API_KEY` | Auth email | From [resend.com](https://resend.com/api-keys) |
| `AUTH_EMAIL_FROM` | Auth email | `AvaCore <noreply@edupak.dev>` (edupak.dev verified in Resend) |
| `AUTH_SECRET` | Auth | Peppers OTP/session hashes (`openssl rand -base64 32`) |

Compiler note: solc-js is pinned to **0.8.24** (same as Foundry). See `.env.example` comment for `SOLC_VERSION`.

### Authentication (email OTP)

AvaCore is passwordless: sign up / sign in / recover with a 6-digit email code (Resend). Sessions use an httpOnly cookie. Wallet connect remains separate for signing deploys.

1. Set `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, and `AUTH_SECRET` in `.env.local`.
2. Send from an edupak.dev alias (e.g. `AvaCore <noreply@edupak.dev>`) — domain must be verified in Resend.
3. Push the latest Prisma schema (includes `User` / `Session` / ownership columns):

```bash
npm run db:generate
npm run db:push
```

In-app docs: [/docs/authentication](/docs/authentication).

### Neon database (Phase 7)

1. Create a free project at [console.neon.tech](https://console.neon.tech).
2. **Connect** → copy the **pooled** URL (`-pooler` in the hostname) into `DATABASE_URL`.
3. Copy the **direct / unpooled** URL into `DATABASE_URL_UNPOOLED`.
4. Push the Prisma schema:

```bash
npm run db:generate
npm run db:push
```

Without `DATABASE_URL`, verified deploys fail with `DB_ERROR` (no false success) and `/dashboard` cannot load rows.

---

## Supported chains

| Network | Chain ID | Notes |
| --- | --- | --- |
| Avalanche Fuji Testnet | `43113` | Primary / default |
| Ethereum Sepolia | `11155111` | First-class testnet |
| Base Sepolia | `84532` | First-class testnet |
| Avalanche C-Chain | `43114` | Real AVAX — UI-locked until “I understand the risks” |

Unsupported chains must be refused (UI + AI + compile). Use `POST /api/check-chain`, `lib/chains.ts`, or `POST /api/compile` (rejects before solc).

Registry helpers: `getChain` / `getSupportedChain`, `isSupportedChain`, `getSupportedChains`, `getConversionTargetChains`.

---

## Cross-chain conversion (deterministic, no AI)

AvaCore can redeploy the **same Solidity** on another first-class testnet. Conversion never calls the model and never rewrites source — only `chainId` changes for `POST /api/compile`.

| Piece | Behavior |
| --- | --- |
| Stored `source` on the Neon deployment | Required; legacy rows without source cannot convert |
| Dashboard **Deploy to another chain** | Pick target testnet → locked `/deploy` draft |
| `/deploy` when `conversionLocked` | Name / source / chain inputs locked; pay gas on the target |
| New row | Saves with `originalDeploymentId` pointing at the source deploy |

Targets come from `getConversionTargetChains` (Fuji, Sepolia, Base Sepolia — excludes the source chain and risk-gated mainnet).

### Test steps (Fuji → Sepolia)

1. Set RPCs + WalletConnect + `DATABASE_URL` in `.env` / `.env.local`; run `npm run db:push`; `npm run dev`.
2. Fund the wallet with **Fuji AVAX** and **Sepolia ETH** (see faucets below).
3. `/chat` → generate → `/deploy` on **Fuji** → verified success (Neon row must include `source`).
4. `/dashboard` → **Deploy to another chain** → select **Ethereum Sepolia** → **Continue to /deploy**.
5. On `/deploy`: target locked to `11155111`; compile without editing source.
6. Switch wallet to Sepolia; pass all safety gates; deploy; wait for verified success + pack.
7. Dashboard shows two rows (Fuji + Sepolia); Sepolia row shows **Converted from** (the Fuji deployment id).
8. Negative: a row with no stored source shows a disabled control + “Source not stored…”.
9. Negative: unsupported / same-chain targets are refused by `startCrossChainDeploy` / the registry.

---

## Get testnet funds

Fund the wallet you connect in the UI (and `PRIVATE_KEY` for Foundry Fuji scripts).

### Avalanche Fuji (AVAX)

1. [Avalanche faucet](https://faucet.avax.network/)
2. [Chainlink Fuji faucet](https://faucets.chain.link/fuji)
3. [QuickNode Fuji faucet](https://faucet.quicknode.com/avalanche/fuji)

```bash
source .env
cast balance $(cast wallet address --private-key "$PRIVATE_KEY") --rpc-url "$FUJI_RPC_URL"
```

### Ethereum Sepolia (ETH)

1. [Alchemy Sepolia faucet](https://www.alchemy.com/faucets/ethereum-sepolia)
2. [Google Cloud Web3 faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia)
3. [QuickNode Sepolia faucet](https://faucet.quicknode.com/ethereum/sepolia)

### Base Sepolia (ETH)

1. [Alchemy Base Sepolia faucet](https://www.alchemy.com/faucets/base-sepolia)
2. [Base docs faucet list](https://docs.base.org/chain/network-faucets)

---

## Run Foundry tests

```bash
export PATH="$PATH:$HOME/.foundry/bin"
forge test -vv
```

Expect all `SimpleVault` tests to pass.

---

## Compile pipeline (Phase 3)

Validates chain + source, compiles with solc-js (OZ from `node_modules`), returns ABI + bytecode. The user’s wallet still deploys.

### Smoke test (no server required)

```bash
npm run test:compile
```

Optional HTTP check (with `npm run dev` running):

```bash
COMPILE_URL=http://localhost:3000/api/compile npm run test:compile
```

### `POST /api/compile`

```bash
# Success — SimpleVault fixture on Fuji
SOURCE=$(jq -Rs . < fixtures/compile/SimpleVault.sol)
curl -s -X POST http://localhost:3000/api/compile \
  -H 'content-type: application/json' \
  -d "{\"source\":$SOURCE,\"contractName\":\"SimpleVault\",\"chainId\":43113}" \
  | jq '{success, contractName, chainId, bytecode:(.bytecode|length), deployHints, warnings}'

# Unsupported chain — refused before compile
curl -s -X POST http://localhost:3000/api/compile \
  -H 'content-type: application/json' \
  -d "{\"source\":$SOURCE,\"contractName\":\"SimpleVault\",\"chainId\":1}" \
  | jq '{success, code, message, supportedChains}'
```

Success shape (abbreviated):

```json
{
  "success": true,
  "abi": [],
  "bytecode": "0x…",
  "deployedBytecode": "0x…",
  "contractName": "SimpleVault",
  "chainId": 43113,
  "compiler": { "version": "0.8.24", "evmVersion": "cancun", "optimizer": { "enabled": true, "runs": 200 } },
  "warnings": [],
  "deployHints": {
    "requiresConstructorArgs": false,
    "constructorInputs": [],
    "isMainnet": false,
    "mainnetWarning": null,
    "estimatedBytecodeSize": 1804
  }
}
```

AI generators must emit raw Solidity in the format described in [`prompts/system-contract-rules.md`](prompts/system-contract-rules.md) (`source` + `contractName` + `chainId`).

---

## AI chat (Phase 4)

OpenAI-compatible provider via env (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`). Defaults target **Ollama**.

### Point at Ollama vs OpenAI

```bash
# Ollama (local)
ollama pull llama3.2
# .env / .env.local:
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_API_KEY=ollama
AI_MODEL=llama3.2

# OpenAI
# AI_BASE_URL=https://api.openai.com/v1
# AI_API_KEY=sk-...
# AI_MODEL=gpt-4o-mini
```

### `POST /api/chat`

```bash
curl -s -X POST http://localhost:3000/api/chat \
  -H 'content-type: application/json' \
  -d '{"sessionId":"demo-1","message":"Fuji tip jar: public tip, owner withdraw, pause blocks deposits only"}' \
  | jq '{message, readyToCompile, contractName, chainId, summary}'
```

When `readyToCompile` is true, send `contractSource` + `contractName` + `chainId` to `POST /api/compile`.  
If compile fails, call chat again with `compileError: { code, message, details }` so the model can fix the contract.

Flow: clarify → generate → server validateSource + compile gate → `readyToCompile` → `/deploy` → `/api/compile` → preflight gates → wallet deploy → verified success.

---

## UI routes (Phases 5–6)

| Route | Purpose |
| --- | --- |
| [`/`](http://localhost:3000/) | Connect, network switcher, `owner()` verify |
| [`/chat`](http://localhost:3000/chat) | AI generation (session stored in `sessionStorage`) |
| [`/deploy`](http://localhost:3000/deploy) | Compile → gates → wallet deploy → verify |
| [`/dashboard`](http://localhost:3000/dashboard) | Manage deployments + integration packs |

Handoff: chat saves a draft to `sessionStorage` and links with **Compile & Prepare Deployment**.

### `/deploy` safety gates (all required)

1. Wallet connected  
2. Wallet on the exact `chainId` used at compile (Switch network otherwise)  
3. Mainnet risk ack when targeting Avalanche C-Chain  
4. Deployment simulation (`estimateGas` on creation bytecode) — revert blocks deploy  
5. Native balance covers estimated gas (Fuji faucet links if low)  
6. Review screen + “contract will be immutable” checkbox  

**Deploy Contract** is hidden until every gate passes. After the wallet tx:

- Require `receipt.status === "success"`
- `getCode(address)` must be non-empty
- `owner()` must equal the connected wallet
- `POST /api/deployments` must succeed — only then show the verified success screen

Compile failures can **Fix in chat** (pending error consumed on `/chat`).

### Integration pack (Phase 6)

After verified success (and again from `/dashboard`), AvaCore offers:

| Artifact | Contents |
| --- | --- |
| `deployment.json` | address, abi, chainId, txHash, contractName, deployedAt, explorerUrl |
| `*Helpers.ts` | Curated viem read/write helpers (publicClient + walletClient) |
| `.env.public` | `NEXT_PUBLIC_CONTRACT_ADDRESS`, `NEXT_PUBLIC_CHAIN_ID`, … |
| `WIRE_IT_PROMPT.md` | Paste into Cursor / Lovable / v0 to wire the contract into an app |

Copy each file individually or **Download integration pack** (zip).

### `/dashboard`

- Lists deployments for the connected wallet via `GET /api/deployments`
- Status: **Active** / **Paused** (live `paused()` + DB `status`) / **Archived** (DB)
- Actions: Pause / Unpause (owner + correct chain → `PATCH` status), View integration pack, Archive, **Deploy to another chain**
- Conversion requires stored Solidity `source`; opens a locked `/deploy` draft (no AI)
- **Archive ≠ delete** — sets DB `status=archived`; on-chain contract is unchanged
- Archive confirm warns if the contract holds native AVAX (“Withdraw funds first”)
- Toggle **Show archived** to reveal soft-hidden rows

Deployments persist in **Neon Postgres** (Prisma). Same wallet on another device sees the same list.

---

## Deploy SimpleVault to Fuji

Full notes: [`docs/fuji-deploy.md`](docs/fuji-deploy.md). Mainnet deploy is intentionally not the default documented path.

```bash
export PATH="$PATH:$HOME/.foundry/bin"
source .env

forge script script/DeploySimpleVault.s.sol:DeploySimpleVault \
  --rpc-url "$FUJI_RPC_URL" \
  --private-key "$PRIVATE_KEY" \
  --broadcast \
  --verify \
  --chain 43113 \
  --verifier etherscan \
  --verifier-url https://api.routescan.io/v2/network/testnet/evm/43113/etherscan/api \
  --etherscan-api-key "$SNOWTRACE_API_KEY"
```

Copy the logged **SimpleVault deployed at:** address.

Explorer: [https://testnet.snowtrace.io](https://testnet.snowtrace.io)

In the app, open the deployment and click **Verify on Explorer** (uses `POST /api/verify` with the same key).

### Confirm `owner()` via cast

```bash
cast call <DEPLOYED_ADDRESS> "owner()(address)" --rpc-url "$FUJI_RPC_URL"
cast wallet address --private-key "$PRIVATE_KEY"
```

Both addresses must match.

---

## Run the Next.js app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000):

1. Connect your wallet on Fuji (mainnet stays locked until risk ack)
2. `/chat` — describe a contract; when ready, **Compile & Prepare Deployment**
3. `/deploy` — compile, pass every safety gate, confirm in wallet
4. Wait for verified success (on-chain checks + Neon save) — copy the integration pack or download the zip
5. `/dashboard` — pause/unpause, archive, re-open the pack, or **Deploy to another chain**
6. Optional: convert Fuji → Sepolia (same source, new chain) using the steps above
7. `/` — optional re-check `owner()` matches

---

## `POST /api/check-chain`

Used later by the AI layer to validate deploy targets **before** generation.

```bash
curl -s -X POST http://localhost:3000/api/check-chain \
  -H 'content-type: application/json' \
  -d '{"chainId":43113}'

curl -s -X POST http://localhost:3000/api/check-chain \
  -H 'content-type: application/json' \
  -d '{"chainId":1}'
```

---

## Project layout

```text
app/                        Next.js App Router UI + API routes
app/chat/                   AI chat UI
app/deploy/                 Gated compile + wallet deploy + verify UI
app/dashboard/              Owner deployments + pause/archive/packs/conversion
lib/conversion/             Deterministic cross-chain deploy draft handoff
app/api/check-chain/        Supported-chain check for the AI layer
app/api/compile/            Validate + solc-js → ABI/bytecode
app/api/chat/               AI contract generation (OpenAI-compatible)
app/api/deployments/        Persist / list / patch deployments (Neon)
components/                 AppShell, chat/deploy/dashboard UI
lib/chains.ts               Supported-chain registry (source of truth)
lib/pipeline/               Compile pipeline (validate, solc, post-checks)
lib/ai/                     Chat session, prompts, OpenAI client, orchestrator
lib/deploy/                 Deploy wizard types, preflight, verify, error copy
lib/db/                     Prisma client + deployment helpers (server-only)
lib/deployments/            Shared DeploymentRecord types (client-safe)
lib/integration/            Integration pack builders + zip
lib/client/                 Browser helpers (chat/compile/draft/deployments API)
lib/wagmi.ts                RainbowKit/wagmi config from registry
prisma/schema.prisma        Neon deployments schema
fixtures/compile/           Compile smoke-test Solidity fixtures
scripts/test-compile.mjs    npm run test:compile
contracts/SimpleVault.sol   Reference vault (EVM-portable)
test/SimpleVault.t.sol
script/DeploySimpleVault.s.sol
prompts/contract-generator.md
prompts/system-contract-rules.md
docs/fuji-deploy.md
rules.md
.env.example
```

---

## Checklist

- [ ] `forge test` green
- [ ] `npm run test:compile` green
- [ ] Fuji AVAX in deployer wallet
- [ ] Contract deployed; address on Snowtrace Fuji
- [ ] `cast call … owner()` equals deployer
- [ ] UI: connected on a supported chain; owner check shows **Match**
- [ ] Mainnet switcher hidden until risk acknowledgment
- [ ] `POST /api/check-chain` refuses unsupported IDs
- [ ] `POST /api/compile` succeeds for SimpleVault and refuses bad chain / dangerous source
- [ ] AI env configured (Ollama or OpenAI); `POST /api/chat` returns structured JSON
- [ ] `/chat` produces a ready draft and hands off to `/deploy`
- [ ] `/deploy` compiles; Deploy hidden until all gates pass
- [ ] Simulation revert / low balance / missing immutable ack block deploy
- [ ] After wallet tx: getCode + owner() pass before “Verified deployment”
- [ ] Neon `DATABASE_URL` set; `npm run db:push` applied
- [ ] Verified deploy saved via `POST /api/deployments`; explorer link works
- [ ] Missing DB config → `DB_ERROR` / no false success
- [ ] Integration pack copy + zip works from success screen
- [ ] `/dashboard` lists owner deploys across sessions; pause/unpause works as owner
- [ ] Archive sets DB archived; Show archived reveals; on-chain contract unchanged
- [ ] New deploy stores `source`; dashboard **Deploy to another chain** → locked `/deploy`
- [ ] Fuji → Sepolia conversion: compile + gated deploy; row has `originalDeploymentId`
- [ ] Missing source blocks conversion with a clear message (no AI rewrite path).
