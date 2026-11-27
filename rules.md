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

- Phase 1 proves the stack with one concrete, hand-written `SimpleVault` deployed manually via Foundry to Avalanche Fuji.
- Later phases may use an AI agent (API key) to generate Solidity from user requirements.
- We are **not** locking the product into a handful of fixed contract templates. Quality and deployability are enforced by a strong system prompt and a compile/deploy pipeline, not by forcing every contract into hard-coded molds.

---

## AI-generated Solidity constraints (binding for later phases)

Generated contracts must follow these rules so the server pipeline can compile and deploy them safely. Phase 1’s `SimpleVault` must already obey the same spirit so the project stays consistent.

1. **Inherit** OpenZeppelin `Ownable`, `Pausable`, and `ReentrancyGuard`.
2. **Pause semantics**: `pause()` may only block new deposits / contributions. `withdraw()` and any refund / claim functions must remain callable while paused so funds can never be trapped.
3. **Forbidden patterns**: no `selfdestruct`, no `delegatecall`, no arbitrary external calls unless clearly necessary and guarded.
4. **Ownership**: the constructor must set the deployer (`msg.sender`) as owner.
5. **Value movement**: all public / external functions that move value must use `nonReentrant`, and deposit-like functions must use `whenNotPaused` where relevant.
6. **Toolchain**: Solidity `^0.8.20` or higher; use only OpenZeppelin contracts already available in the project.
7. **Shape**: keep the contract single-file and relatively small so compilation (including solc-js later) stays reliable.
8. **Output**: valid Solidity that compiles with the project’s existing OpenZeppelin imports / remappings.

---

## Network defaults

- Primary test target: **Avalanche Fuji** (chain ID `43113`).
- Do not target mainnet unless a later phase explicitly requires it.
