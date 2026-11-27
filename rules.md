# ChainPilot Project Rules

This file is the working agreement for humans and coding agents on ChainPilot.
Quality is the requirement. Speed is not an excuse for broken or shallow work.

---

## Quality over speed

- Prefer correct, well-tested, well-commented code over shortcuts.
- Never choose an approach only because it is easy if it trades off correctness, security, clarity, or maintainability.
- Do not ship half-working Solidity, fragile wallet config, or unverified deploy paths just to “move on.”
- If something is ambiguous, **ask** instead of assuming.
- This project is complex and important: use full engineering rigor on every phase.

---

## Keys and custody

- The user’s own wallet deploys contracts. Never introduce a custodial or server-held deploy key for user deployments.
- Secrets (`PRIVATE_KEY`, API keys) belong in local `.env` only — never commit them, never prefix them with `NEXT_PUBLIC_`.
- Frontend env vars may only expose safe public config (RPC URL, WalletConnect project id, etc.).

---

## Phase boundaries

- Phase 1 proved the stack with hand-written `SimpleVault` deployed via Foundry to Avalanche Fuji.
- Phase 2 adds a supported-chain registry (Fuji + Avalanche mainnet with UI risk gating) and AI-ready prompt rules.
- Phase 3 adds `POST /api/compile` (validate → solc-js → ABI/bytecode) as the deployment-prep gate before any wallet deploy UI.
- Phase 4 adds `POST /api/chat` (OpenAI-compatible) with a short runtime prompt and server-side validate+compile gates before `readyToCompile`.
- Phase 5 is the gated end-to-end UI: `/chat` → `/deploy` compile → preflight gates (wallet, chain, simulation, balance, immutable ack) → wallet `deployContract` → post-deploy `getCode` + `owner()` → `POST /api/deployments`. Never show “Deployed” unless verification **and** DB save both pass. No custodial keys.
- Phase 6 is the post-deploy experience: integration pack (`deployment.json`, viem helpers, `.env.public`, wire-it prompt, zip) on success + `/dashboard` to list owner deployments, pause/unpause, and soft-archive. **Archive ≠ delete** — it only hides in the dashboard; the contract stays on-chain forever.
- Phase 7 persists deployments in **Neon Postgres via Prisma** (`prisma/schema.prisma`, `lib/db/`, `/api/deployments`). Dashboard and deploy success must not use deployment localStorage. Mainnet risk ack may still use localStorage.
- **Cross-chain conversion** is deterministic only: same stored Solidity → `POST /api/compile` with a new `chainId`. Never call AI to rewrite source for conversion. Dashboard **Deploy to another chain** → locked `/deploy` draft (`lib/conversion/`, `originalDeploymentId` lineage).
- We are **not** locking the product into a handful of fixed contract templates. Quality and deployability are enforced by a strong system prompt and a compile/deploy pipeline, not by forcing every contract into hard-coded molds.

---

## AI-generated Solidity constraints

**Long-form rules:** [`prompts/system-contract-rules.md`](prompts/system-contract-rules.md)  
**Runtime chat prompt:** [`prompts/contract-generator.md`](prompts/contract-generator.md) (built by `lib/ai/build-system-prompt.ts`)

Chat marks `readyToCompile` only after local `validateSource` + `runCompilePipeline` succeed; the frontend still calls `POST /api/compile` for deploy prep. Summary (must stay in sync):

1. Inherit OpenZeppelin `Ownable`, `Pausable`, and `ReentrancyGuard`.
2. `pause()` only blocks new deposits / contributions; withdraw / refund / claim stay available.
3. No `selfdestruct`, no `delegatecall`, no unguarded arbitrary external calls.
4. Constructor sets deployer (`msg.sender`) as owner; prefer zero constructor args.
5. Value-moving functions: `nonReentrant`; deposit-like: `whenNotPaused`.
6. Solidity `^0.8.24` preferred; OpenZeppelin imports already in the project; single-file; EVM-portable.
7. Unsupported chains must be refused **before** generation (see `lib/chains.ts`, `POST /api/check-chain`).
8. Emit raw Solidity only (no markdown fences) so `/api/compile` can ingest it directly.

`SimpleVault` is the reference implementation that already follows these rules.

---

## Network defaults

- Supported chains live in [`lib/chains.ts`](lib/chains.ts) — single source of truth.
- Primary / default: **Avalanche Fuji** (chain ID `43113`).
- First-class testnets: **Ethereum Sepolia** (`11155111`), **Base Sepolia** (`84532`).
- **Avalanche C-Chain** (chain ID `43114`) is supported but locked in the UI behind an explicit risk acknowledgment; do not treat mainnet as the default path.
