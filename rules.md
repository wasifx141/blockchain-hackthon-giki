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
- Later phases may use an AI agent (API key) to generate Solidity from user requirements.
- We are **not** locking the product into a handful of fixed contract templates. Quality and deployability are enforced by a strong system prompt and a compile/deploy pipeline, not by forcing every contract into hard-coded molds.

---

## AI-generated Solidity constraints

**Canonical prompt text:** [`prompts/system-contract-rules.md`](prompts/system-contract-rules.md)

Keep that file authoritative for the future AI system prompt. Summary (must stay in sync):

1. Inherit OpenZeppelin `Ownable`, `Pausable`, and `ReentrancyGuard`.
2. `pause()` only blocks new deposits / contributions; withdraw / refund / claim stay available.
3. No `selfdestruct`, no `delegatecall`, no unguarded arbitrary external calls.
4. Constructor sets deployer (`msg.sender`) as owner.
5. Value-moving functions: `nonReentrant`; deposit-like: `whenNotPaused`.
6. Solidity `^0.8.20+`; OpenZeppelin imports already in the project; single-file; EVM-portable.
7. Unsupported chains must be refused with the supported list (see `lib/chains.ts` and `POST /api/check-chain`).

`SimpleVault` is the reference implementation that already follows these rules.

---

## Network defaults

- Supported chains live in [`lib/chains.ts`](lib/chains.ts) — single source of truth.
- Primary / default: **Avalanche Fuji** (chain ID `43113`).
- **Avalanche C-Chain** (chain ID `43114`) is supported but locked in the UI behind an explicit risk acknowledgment; do not treat mainnet as the default path.
