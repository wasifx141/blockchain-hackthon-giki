# ChainPilot

Deploy real, pre-tested smart contracts on Avalanche with **your own wallet**.

- **Phase 1:** Next.js + RainbowKit/wagmi + Foundry `SimpleVault` on Fuji
- **Phase 2:** Supported-chain registry (Fuji + Avalanche mainnet with risk gating), AI-ready contract rules, `POST /api/check-chain`
- **Phase 3:** Production compile pipeline — `POST /api/compile` returns ABI + bytecode for wallet deploy
- **Phase 4:** AI chat generation — `POST /api/chat` (OpenAI-compatible) with validate+compile gates before `readyToCompile`
- **Phase 5:** `/chat` UI — generate contracts via the chat API
- **Phase 6:** `/deploy` UI — recompile + wallet `deployContract` (no custodial key)

Quality agreement: [`rules.md`](rules.md)  
AI runtime prompt: [`prompts/contract-generator.md`](prompts/contract-generator.md)  
AI long-form rules: [`prompts/system-contract-rules.md`](prompts/system-contract-rules.md)  
Chain registry: [`lib/chains.ts`](lib/chains.ts)  
Compile pipeline: [`lib/pipeline/`](lib/pipeline/)  
AI layer: [`lib/ai/`](lib/ai/)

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
| `NEXT_PUBLIC_AVALANCHE_RPC_URL` | Frontend | Defaults to public C-Chain RPC |
| `PRIVATE_KEY` | Foundry only | `0x…` hex. **Never** use `NEXT_PUBLIC_` |
| `FUJI_RPC_URL` | Foundry | Same public RPC is fine for Fuji deploys |
| `SNOWTRACE_API_KEY` | Verify | Placeholder `verify` often works on Fuji |

Compiler note: solc-js is pinned to **0.8.24** (same as Foundry). See `.env.example` comment for `SOLC_VERSION`.

---

## Supported chains

| Network | Chain ID | Notes |
| --- | --- | --- |
| Avalanche Fuji Testnet | `43113` | Primary / default |
| Avalanche C-Chain | `43114` | Real AVAX — UI-locked until “I understand the risks” |

Unsupported chains must be refused (UI + AI + compile). Use `POST /api/check-chain`, `lib/chains.ts`, or `POST /api/compile` (rejects before solc).

---

## Get Fuji test AVAX

Fund the address that owns `PRIVATE_KEY` (gas for deploy):

1. [Avalanche community faucet](https://faucet-community.avax-test.network/)
2. [Chainlink Fuji faucet](https://faucets.chain.link/fuji)
3. [QuickNode Fuji faucet](https://faucet.quicknode.com/avalanche/fuji)

Confirm balance:

```bash
source .env
cast balance $(cast wallet address --private-key "$PRIVATE_KEY") --rpc-url "$FUJI_RPC_URL"
```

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

Flow: clarify → generate → server validateSource + compile gate → `readyToCompile` → UI `/deploy` → `/api/compile` → wallet deploy.

---

## UI routes (Phases 5–6)

| Route | Purpose |
| --- | --- |
| [`/`](http://localhost:3000/) | Connect, network switcher, `owner()` verify |
| [`/chat`](http://localhost:3000/chat) | AI generation (session stored in `sessionStorage`) |
| [`/deploy`](http://localhost:3000/deploy) | Compile draft + deploy with connected wallet |

Handoff: when chat marks a draft ready, it saves to `sessionStorage` and links to `/deploy`. Compile failures can “Fix in chat” (pending error consumed on `/chat`).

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
  --verifier-url https://api-testnet.snowtrace.io/api \
  --etherscan-api-key "${SNOWTRACE_API_KEY:-verify}"
```

Copy the logged **SimpleVault deployed at:** address.

Explorer: [https://testnet.snowtrace.io](https://testnet.snowtrace.io)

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
2. `/chat` — describe a contract; when ready, open Deploy
3. `/deploy` — Compile, confirm in wallet, copy the address
4. `/` — paste address and confirm `owner()` matches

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
app/chat/                   Phase 5 AI chat UI
app/deploy/                 Phase 6 compile + wallet deploy UI
app/api/check-chain/        Supported-chain check for the AI layer
app/api/compile/            Validate + solc-js → ABI/bytecode
app/api/chat/               AI contract generation (OpenAI-compatible)
components/                 AppShell, ChatPanel, DeployPanel, wallet UI
lib/chains.ts               Supported-chain registry (source of truth)
lib/pipeline/               Compile pipeline (validate, solc, post-checks)
lib/ai/                     Chat session, prompts, OpenAI client, orchestrator
lib/client/                 Browser helpers (chat/compile/deploy draft)
lib/wagmi.ts                RainbowKit/wagmi config from registry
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
- [ ] `/deploy` compiles, deploys via wallet, shows explorer link
